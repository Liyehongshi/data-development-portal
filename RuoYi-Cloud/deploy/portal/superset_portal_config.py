"""Extend the existing Superset configuration with the embedded dashboard feature."""

from copy import deepcopy
from hashlib import sha256
import json
import os
from pathlib import Path

from superset.config import TALISMAN_CONFIG as DEFAULT_TALISMAN_CONFIG

base_config = Path(os.environ.get("PORTAL_SUPERSET_BASE_CONFIG", "/site/superset_config.py"))
exec(compile(base_config.read_bytes(), str(base_config), "exec"))

FEATURE_FLAGS = {**globals().get("FEATURE_FLAGS", {}), "EMBEDDED_SUPERSET": True}
GUEST_TOKEN_JWT_SECRET = os.environ["PORTAL_SUPERSET_GUEST_SECRET"]
GUEST_TOKEN_JWT_EXP_SECONDS = 300
GUEST_ROLE_NAME = os.environ.get("PORTAL_SUPERSET_GUEST_ROLE", "Public")
TALISMAN_CONFIG = deepcopy(globals().get("TALISMAN_CONFIG", DEFAULT_TALISMAN_CONFIG))
TALISMAN_CONFIG["content_security_policy"]["frame-ancestors"] = ["'self'", os.environ["PORTAL_ORIGIN"]]

OIDC_ISSUER = os.environ.get("PORTAL_SUPERSET_OIDC_ISSUER", "").rstrip("/")
if OIDC_ISSUER:
    from flask import g, request
    from flask_appbuilder import expose
    from flask_appbuilder.security.manager import AUTH_OAUTH
    from flask_appbuilder.security.views import AuthOAuthView
    from flask_login import current_user, logout_user
    from superset.security import SupersetSecurityManager

    AUTH_TYPE = AUTH_OAUTH
    AUTH_USER_REGISTRATION = True
    AUTH_USER_REGISTRATION_ROLE = None
    AUTH_ROLES_SYNC_AT_LOGIN = True
    AUTH_ROLES_MAPPING = json.loads(os.environ["PORTAL_SUPERSET_OIDC_ROLES"])
    if not isinstance(AUTH_ROLES_MAPPING, dict) or not AUTH_ROLES_MAPPING or not all(
        isinstance(group, str) and group and isinstance(roles, list) and roles
        and all(isinstance(role, str) and role for role in roles)
        for group, roles in AUTH_ROLES_MAPPING.items()
    ):
        raise ValueError("PORTAL_SUPERSET_OIDC_ROLES must map authorized groups to Superset roles")

    OAUTH_PROVIDERS = [{
        "name": "keycloak",
        "token_key": "access_token",
        "icon": "fa-key",
        "remote_app": {
            "client_id": os.environ["PORTAL_SUPERSET_OIDC_CLIENT_ID"],
            "client_secret": os.environ["PORTAL_SUPERSET_OIDC_CLIENT_SECRET"],
            "server_metadata_url": OIDC_ISSUER + "/.well-known/openid-configuration",
            "client_kwargs": {"scope": "openid profile email", "code_challenge_method": "S256"},
        },
    }]
    TALISMAN_CONFIG["frame_options"] = None
    SESSION_COOKIE_NAME = "superset_workbench"
    SESSION_COOKIE_SAMESITE = "Lax"
    TALISMAN_CONFIG["session_cookie_secure"] = os.environ["PORTAL_SUPERSET_PUBLIC_URL"].startswith("https://")

    class PortalOAuthView(AuthOAuthView):
        @expose("/login/")
        @expose("/login/<provider>")
        def login(self, provider=None):
            if provider == "keycloak" and current_user.is_authenticated and request.args.get("next") == "/portal/connected":
                logout_user()
                g.user = current_user
            return super().login(provider)

    class PortalSecurityManager(SupersetSecurityManager):
        authoauthview = PortalOAuthView

        def get_oauth_user_info(self, provider, response=None):
            if provider != "keycloak":
                return super().get_oauth_user_info(provider, response)

            user = self.oauth_remotes[provider].userinfo()
            subject = user.get("sub")
            verified_subject = ((response or {}).get("userinfo") or {}).get("sub")
            if not isinstance(subject, str) or not subject or subject != verified_subject:
                raise ValueError("Keycloak user info did not match the authenticated subject")
            groups = user.get("groups")
            authorized = [group for group in groups if isinstance(group, str) and group in AUTH_ROLES_MAPPING] if isinstance(groups, list) else []
            if not authorized:
                raise ValueError("This Keycloak identity has no Superset workbench role")
            account = sha256(f"{OIDC_ISSUER}\0{subject}".encode()).hexdigest()[:48]
            return {
                "username": "kc_" + account,
                "email": user.get("email"),
                "first_name": user.get("given_name") or user.get("preferred_username") or "Keycloak",
                "last_name": user.get("family_name") or "",
                "role_keys": authorized,
            }

    CUSTOM_SECURITY_MANAGER = PortalSecurityManager
