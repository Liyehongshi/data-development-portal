package com.ruoyi.auth.portal;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Component;
import com.ruoyi.common.redis.service.RedisService;

@Component
class PortalOidcLogin
{
    static final String COOKIE = "RUOYI_PORTAL_LOGIN";
    private static final String CACHE_PREFIX = "portal_oidc_grant:";
    private final PortalOidcSettings settings;
    private final RedisService redis;

    PortalOidcLogin(PortalOidcSettings settings, RedisService redis)
    {
        this.settings = settings;
        this.redis = redis;
    }

    void complete(HttpServletResponse response, Authentication authentication) throws IOException
    {
        if (!(authentication.getPrincipal() instanceof OidcUser identity) || !settings.users().containsKey(identity.getSubject()))
        {
            redirect(response, "unmapped");
            return;
        }
        String grant = UUID.randomUUID().toString();
        redis.setCacheObject(CACHE_PREFIX + grant, settings.users().get(identity.getSubject()), 60L, TimeUnit.SECONDS);
        cookie(response, grant, Duration.ofSeconds(60));
        redirect(response, "complete");
    }

    String consume(HttpServletResponse response, String grant)
    {
        cookie(response, "", Duration.ZERO);
        if (grant == null || !grant.matches("[0-9a-f-]{36}"))
        {
            return null;
        }
        Object username = redis.redisTemplate.opsForValue().getAndDelete(CACHE_PREFIX + grant);
        return username instanceof String name ? name : null;
    }

    void redirect(HttpServletResponse response, String status) throws IOException
    {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.sendRedirect(settings.portalOrigin() + "/login?oidc=" + status);
    }

    private void cookie(HttpServletResponse response, String grant, Duration maxAge)
    {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(COOKIE, grant).path("/")
                .httpOnly(true).secure("https".equals(settings.portalOrigin().getScheme()))
                .sameSite("Lax").maxAge(maxAge).build().toString());
    }
}
