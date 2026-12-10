package com.ruoyi.system.portal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.security.annotation.RequiresLogin;
import com.ruoyi.common.security.utils.SecurityUtils;
import com.ruoyi.system.api.model.LoginUser;

@RestController
@RequestMapping("/portal/seatunnel")
@EnableConfigurationProperties(SeatunnelPortalController.Settings.class)
public class SeatunnelPortalController
{
    private static final String TICKET_PREFIX = "portal-seatunnel:ticket:";

    private final Settings settings;
    private final StringRedisTemplate bindings;
    private final PortalService portal;

    public SeatunnelPortalController(Settings settings, StringRedisTemplate bindings, PortalService portal)
    {
        this.settings = settings;
        this.bindings = bindings;
        this.portal = portal;
    }

    @PostMapping("/ticket")
    @RequiresLogin
    public ResponseEntity<AjaxResult> ticket(@RequestParam(defaultValue = "seatunnel-home") String target)
    {
        LoginUser user = SecurityUtils.getLoginUser();
        Integer componentUserId = user == null ? null : settings.users().get(user.getUserid());
        if (!settings.enabled() || user == null || !user.isIdentityProviderLogin() || componentUserId == null)
        {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).cacheControl(CacheControl.noStore())
                    .body(AjaxResult.error("请使用统一身份登录，并确认账号已绑定 SeaTunnel Web"));
        }
        String path = portal.ticketPath(target, "seatunnel");
        String ticket = UUID.randomUUID().toString();
        bindings.opsForValue().set(TICKET_PREFIX + ticket,
                PortalBinding.encode(componentUserId.toString(), path), Duration.ofSeconds(30));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(AjaxResult.success(Map.of("ticket", ticket)));
    }

    @PostMapping("/exchange")
    public ResponseEntity<Map<String, Object>> exchange(@RequestParam String ticket,
            @RequestHeader(value = "X-Seatunnel-Service-Key", required = false) String serviceKey)
    {
        if (!settings.enabled() || serviceKey == null || !MessageDigest.isEqual(
                settings.serviceKey().getBytes(StandardCharsets.UTF_8), serviceKey.getBytes(StandardCharsets.UTF_8)))
        {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).cacheControl(CacheControl.noStore()).build();
        }
        if (!ticket.matches("[a-f0-9-]{36}"))
        {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).build();
        }
        String[] binding = PortalBinding.decode(bindings.opsForValue().getAndDelete(TICKET_PREFIX + ticket), 2);
        if (binding == null)
        {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).cacheControl(CacheControl.noStore()).build();
        }
        try
        {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(Map.of("userId", Integer.valueOf(binding[0]), "path", binding[1]));
        }
        catch (NumberFormatException ex)
        {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).cacheControl(CacheControl.noStore()).build();
        }
    }

    @ConfigurationProperties("data-portal.seatunnel")
    public record Settings(String apiUrl, String portalOrigin, String serviceKey, Map<Long, Integer> users)
    {
        public Settings
        {
            users = users == null ? Map.of() : Map.copyOf(users);
        }

        boolean enabled()
        {
            return serviceKey != null && serviceKey.length() >= 32;
        }
    }
}
