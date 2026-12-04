package com.ruoyi.auth.portal;

import java.util.Map;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import com.ruoyi.auth.service.SysLoginService;
import com.ruoyi.common.core.domain.R;
import com.ruoyi.common.security.service.TokenService;

@RestController
class PortalOidcController
{
    private final PortalOidcSettings settings;
    private final PortalOidcLogin login;
    private final SysLoginService userLogin;
    private final TokenService tokenService;

    PortalOidcController(PortalOidcSettings settings, PortalOidcLogin login, SysLoginService userLogin, TokenService tokenService)
    {
        this.settings = settings;
        this.login = login;
        this.userLogin = userLogin;
        this.tokenService = tokenService;
    }

    @GetMapping("/portal-oidc/config")
    R<?> config(HttpServletResponse response)
    {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        return R.ok(Map.of("enabled", settings.enabled(), "required", settings.requireSso(),
                "endSessionUrl", settings.endSessionUrl() == null ? "" : settings.endSessionUrl()));
    }

    @PostMapping("/portal-oidc/exchange")
    R<?> exchange(@CookieValue(value = PortalOidcLogin.COOKIE, required = false) String grant,
            @RequestHeader(value = HttpHeaders.ORIGIN, required = false) String origin, HttpServletResponse response)
    {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        if (!settings.enabled() || !settings.portalOrigin().toString().equals(origin))
        {
            return R.fail("统一登录会话无效");
        }
        String username = login.consume(response, grant);
        if (username == null)
        {
            return R.fail("统一登录已过期，请重新登录");
        }
        return R.ok(tokenService.createToken(userLogin.loginFromIdentityProvider(username)));
    }
}
