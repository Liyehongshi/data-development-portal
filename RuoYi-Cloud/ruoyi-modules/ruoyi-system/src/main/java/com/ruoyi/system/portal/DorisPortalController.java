package com.ruoyi.system.portal;

import java.net.HttpCookie;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;
import com.ruoyi.common.core.constant.CacheConstants;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.redis.service.RedisService;
import com.ruoyi.common.security.annotation.RequiresLogin;
import com.ruoyi.common.security.utils.SecurityUtils;
import com.ruoyi.system.api.model.LoginUser;

@RestController
@RequestMapping("/portal/doris")
@EnableConfigurationProperties(DorisPortalController.Settings.class)
public class DorisPortalController
{
    private static final String SERVICE_HEADER = "X-Doris-Portal-Service-Key";
    private static final String TICKET_PREFIX = "portal-doris:ticket:";
    private static final String SESSION_PREFIX = "portal-doris:session:";
    private static final String PORTAL_COOKIE = "PORTAL_DORIS_SESSION";
    private static final String DORIS_COOKIE = "PALO_SESSION_ID";
    private static final Duration SESSION_DURATION = Duration.ofHours(8);

    private final Settings settings;
    private final RedisService redis;
    private final RestClient doris;
    private final PortalService portal;

    public DorisPortalController(Settings settings, RedisService redis, PortalService portal)
    {
        this.settings = settings;
        this.redis = redis;
        this.portal = portal;
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build());
        factory.setReadTimeout(Duration.ofSeconds(6));
        this.doris = RestClient.builder().requestFactory(factory).build();
    }

    @PostMapping("/ticket")
    @RequiresLogin
    public ResponseEntity<AjaxResult> ticket(@RequestParam(defaultValue = "doris-console") String target)
    {
        LoginUser user = SecurityUtils.getLoginUser();
        String path = portal.ticketPath(target, "doris");
        if (!settings.enabled() || account(user, target) == null)
        {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).cacheControl(CacheControl.noStore())
                    .body(AjaxResult.error("请使用统一身份登录，并确认账号已绑定 Doris"));
        }
        String ticket = UUID.randomUUID().toString();
        redis.setCacheObject(TICKET_PREFIX + ticket, Map.of("portalToken", user.getToken(), "path", path, "target", target),
                30L, TimeUnit.SECONDS);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(AjaxResult.success(Map.of("ticket", ticket)));
    }

    @PostMapping("/session")
    public ResponseEntity<Void> session(@RequestParam String ticket,
            @RequestHeader(value = SERVICE_HEADER, required = false) String serviceKey,
            @RequestHeader(value = HttpHeaders.ORIGIN, required = false) String origin)
    {
        if (!trustedProxy(serviceKey) || !settings.portalOrigin().equals(origin))
        {
            return deny(HttpStatus.FORBIDDEN);
        }
        if (!uuid(ticket))
        {
            return deny(HttpStatus.BAD_REQUEST);
        }
        Object payload = redis.redisTemplate.opsForValue().getAndDelete(TICKET_PREFIX + ticket);
        if (!(payload instanceof Map<?, ?> binding) || !(binding.get("portalToken") instanceof String portalToken)
                || !(binding.get("path") instanceof String path) || !(binding.get("target") instanceof String target))
        {
            return deny(HttpStatus.UNAUTHORIZED);
        }
        Account account = account(portalUser(portalToken), target);
        if (account == null)
        {
            return deny(HttpStatus.UNAUTHORIZED);
        }

        try
        {
            var response = doris.post().uri(settings.apiOrigin().resolve("/rest/v1/login"))
                    .headers(headers -> headers.setBasicAuth(account.username(), account.password(), StandardCharsets.UTF_8))
                    .retrieve().toBodilessEntity();
            String nativeSession = response.getHeaders().getOrEmpty(HttpHeaders.SET_COOKIE).stream()
                    .flatMap(header -> HttpCookie.parse(header).stream())
                    .filter(cookie -> DORIS_COOKIE.equals(cookie.getName()) && uuid(cookie.getValue()))
                    .map(HttpCookie::getValue).findFirst().orElse(null);
            if (nativeSession != null)
            {
                String session = UUID.randomUUID().toString();
                redis.setCacheObject(SESSION_PREFIX + session,
                        Map.of("portalToken", portalToken, "nativeSession", nativeSession, "target", target),
                        SESSION_DURATION.toHours(), TimeUnit.HOURS);
                URI location = UriComponentsBuilder.fromPath("/portal/ready").queryParam("path", "{path}")
                        .encode().buildAndExpand(path).toUri();
                return ResponseEntity.status(HttpStatus.SEE_OTHER).cacheControl(CacheControl.noStore())
                        .location(location)
                        .header(HttpHeaders.SET_COOKIE, cookie(PORTAL_COOKIE, session), cookie(DORIS_COOKIE, nativeSession))
                        .build();
            }
        }
        catch (RestClientException | IllegalArgumentException ex)
        {
            // The login response and the mapped credentials are private to this service.
        }
        return deny(HttpStatus.BAD_GATEWAY);
    }

    @GetMapping("/session/check")
    public ResponseEntity<Void> check(
            @RequestHeader(value = SERVICE_HEADER, required = false) String serviceKey,
            @CookieValue(value = PORTAL_COOKIE, required = false) String session,
            @CookieValue(value = DORIS_COOKIE, required = false) String nativeSession)
    {
        if (!trustedProxy(serviceKey))
        {
            return deny(HttpStatus.FORBIDDEN);
        }
        if (uuid(session) && uuid(nativeSession))
        {
            Object payload = redis.getCacheObject(SESSION_PREFIX + session);
            if (payload instanceof Map<?, ?> binding && nativeSession.equals(binding.get("nativeSession"))
                    && binding.get("portalToken") instanceof String portalToken
                    && binding.get("target") instanceof String target)
            {
                Account account = account(portalUser(portalToken), target);
                if (account != null)
                {
                    return ResponseEntity.noContent().cacheControl(CacheControl.noStore())
                            .header("X-Doris-Account", account.username()).build();
                }
            }
        }
        return deny(HttpStatus.UNAUTHORIZED);
    }

    private LoginUser portalUser(String token)
    {
        return redis.getCacheObject(CacheConstants.LOGIN_TOKEN_KEY + token);
    }

    private Account account(LoginUser user, String target)
    {
        if (user == null || user.getUserid() == null || user.getToken() == null || !user.isIdentityProviderLogin())
        {
            return null;
        }
        var permissions = user.getPermissions();
        if (!SecurityUtils.isAdmin(user.getUserid()) && (permissions == null
                || !(permissions.contains("*:*:*") || permissions.contains("portal:entry:" + target))))
        {
            return null;
        }
        Account account = settings.users().get(user.getUserid());
        return account != null && account.username() != null && !account.username().isBlank()
                && account.password() != null && !account.password().isBlank() ? account : null;
    }

    private boolean trustedProxy(String serviceKey)
    {
        return settings.enabled() && serviceKey != null && MessageDigest.isEqual(
                settings.serviceKey().getBytes(StandardCharsets.UTF_8), serviceKey.getBytes(StandardCharsets.UTF_8));
    }

    private String cookie(String name, String value)
    {
        boolean secure = "https".equals(settings.browserOrigin().getScheme());
        return ResponseCookie.from(name, value).httpOnly(true).secure(secure).sameSite("Lax")
                .path("/").maxAge(SESSION_DURATION).build().toString();
    }

    private static boolean uuid(String value)
    {
        return value != null && value.matches("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}");
    }

    private static ResponseEntity<Void> deny(HttpStatus status)
    {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).build();
    }

    @ConfigurationProperties("data-portal.doris")
    public record Settings(URI apiOrigin, URI browserOrigin, String portalOrigin, String serviceKey, Map<Long, Account> users)
    {
        public Settings
        {
            users = users == null ? Map.of() : Map.copyOf(users);
        }

        boolean enabled()
        {
            return apiOrigin != null && apiOrigin.isAbsolute() && apiOrigin.getHost() != null
                    && browserOrigin != null && browserOrigin.isAbsolute() && browserOrigin.getHost() != null
                    && portalOrigin != null && !portalOrigin.isBlank() && serviceKey != null && serviceKey.length() >= 32;
        }
    }

    public record Account(String username, String password) {}
}
