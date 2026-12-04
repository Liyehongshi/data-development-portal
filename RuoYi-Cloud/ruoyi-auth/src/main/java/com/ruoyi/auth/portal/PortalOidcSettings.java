package com.ruoyi.auth.portal;

import java.net.URI;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("portal-oidc")
public record PortalOidcSettings(boolean enabled, boolean requireSso, String issuer, String clientId,
        String clientSecret, URI redirectUri, URI portalOrigin, String endSessionUrl, Map<String, String> users)
{
    public PortalOidcSettings
    {
        users = users == null ? Map.of() : Map.copyOf(users);
    }
}
