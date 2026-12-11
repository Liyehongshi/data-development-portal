package com.ruoyi.system.portal;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.ruoyi.common.core.constant.CacheConstants;
import com.ruoyi.common.core.exception.ServiceException;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.redis.service.RedisService;
import com.ruoyi.common.security.annotation.RequiresLogin;
import com.ruoyi.common.security.annotation.RequiresPermissions;
import com.ruoyi.common.security.utils.SecurityUtils;
import com.ruoyi.system.api.model.LoginUser;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/portal/dolphinscheduler")
class DolphinSchedulerSessionController
{
    private static final String TICKET_PREFIX = "portal-scheduler:ticket:";
    private static final String SESSION_PREFIX = "portal-scheduler:session:";
    private static final String GENERATION_PREFIX = "portal-scheduler:generation:";
    private static final RedisScript<String> ISSUE_GENERATION = RedisScript.of("""
            local current = redis.call('GETEX', KEYS[1], 'EX', 3600)
            if current then return current end
            redis.call('SET', KEYS[1], ARGV[1], 'EX', 3600)
            return ARGV[1]
            """, String.class);
    private static final RedisScript<Long> STORE_SESSION = RedisScript.of("""
            if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
            redis.call('SET', KEYS[2], ARGV[2], 'EX', 3600)
            return 1
            """, Long.class);
    private final DolphinSchedulerReadService scheduler;
    private final StringRedisTemplate sessions;
    private final RedisService redis;
    private final String serviceKey;
    private final String origin;

    DolphinSchedulerSessionController(DolphinSchedulerReadService scheduler, StringRedisTemplate sessions,
            RedisService redis, @Value("${data-portal.scheduler.session-service-key:}") String serviceKey,
            @Value("${data-portal.workspaces.scheduler.origin:}") String origin)
    {
        this.scheduler = scheduler;
        this.sessions = sessions;
        this.redis = redis;
        this.serviceKey = serviceKey;
        this.origin = origin;
    }

    @PostMapping("/session-ticket")
    @RequiresLogin
    @RequiresPermissions("portal:entry:scheduler-projects")
    public ResponseEntity<AjaxResult> ticket()
    {
        LoginUser user = SecurityUtils.getLoginUser();
        if (serviceKey.length() < 32 || !eligible(user) || origin.isBlank())
        {
            throw new ServiceException("请使用统一身份登录并确认 DolphinScheduler 身份已绑定", 403);
        }
        URI browserOrigin = URI.create(origin);
        if (!("https".equals(browserOrigin.getScheme()) || "http".equals(browserOrigin.getScheme()))
                || browserOrigin.getHost() == null || browserOrigin.getUserInfo() != null
                || browserOrigin.getQuery() != null || browserOrigin.getFragment() != null
                || !browserOrigin.getPath().matches("/?"))
        {
            throw new ServiceException("DolphinScheduler 工作台地址配置无效", 503);
        }
        String ticket = UUID.randomUUID().toString();
        String generationKey = sessionKey(GENERATION_PREFIX, user.getToken());
        String generation = sessions.execute(ISSUE_GENERATION, List.of(generationKey), UUID.randomUUID().toString());
        if (generation == null)
        {
            throw new ServiceException("DolphinScheduler 会话已取消，请重新连接", 409);
        }
        sessions.opsForValue().set(TICKET_PREFIX + ticket, user.getToken() + ":" + generation, Duration.ofMinutes(2));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(AjaxResult.success(
                Map.of("url", browserOrigin.resolve("/portal/api-connect#" + ticket).toString())));
    }

    @PostMapping("/session-exchange")
    public ResponseEntity<Void> exchange(@RequestParam String ticket,
            @RequestHeader(value = "X-Scheduler-Service-Key", required = false) String key,
            @RequestHeader(value = "X-Scheduler-Native-Session", required = false) String session)
    {
        if (serviceKey.length() < 32 || key == null || !MessageDigest.isEqual(
                serviceKey.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8)))
        {
            return status(403);
        }
        if (!uuid(ticket) || !uuid(session))
        {
            return status(400);
        }
        String ticketValue = sessions.opsForValue().getAndDelete(TICKET_PREFIX + ticket);
        int separator = ticketValue == null ? -1 : ticketValue.lastIndexOf(':');
        if (separator < 0)
        {
            return status(401);
        }
        String portalSession = ticketValue.substring(0, separator);
        String generation = ticketValue.substring(separator + 1);
        LoginUser user = redis.getCacheObject(CacheConstants.LOGIN_TOKEN_KEY + portalSession);
        if (!eligible(user))
        {
            return status(403);
        }
        try
        {
            scheduler.verifySession(user.getUserid(), SecurityUtils.isAdmin(user.getUserid()), session);
        }
        catch (ServiceException ex)
        {
            return status(Integer.valueOf(403).equals(ex.getCode()) ? 403 : 502);
        }
        Long stored = sessions.execute(STORE_SESSION,
                List.of(sessionKey(GENERATION_PREFIX, portalSession), sessionKey(SESSION_PREFIX, portalSession)),
                generation, session);
        return status(Long.valueOf(1).equals(stored) ? 204 : 401);
    }

    @PostMapping("/session-revoke")
    @RequiresLogin
    public ResponseEntity<Void> revoke()
    {
        LoginUser user = SecurityUtils.getLoginUser();
        if (user != null && user.getToken() != null)
        {
            sessions.delete(List.of(sessionKey(GENERATION_PREFIX, user.getToken()),
                    sessionKey(SESSION_PREFIX, user.getToken())));
        }
        return status(204);
    }

    String currentSession()
    {
        LoginUser user = SecurityUtils.getLoginUser();
        return serviceKey.length() >= 32 && eligible(user)
                ? sessions.opsForValue().get(sessionKey(SESSION_PREFIX, user.getToken())) : null;
    }

    private static String sessionKey(String prefix, String portalSession)
    {
        return prefix + "{" + portalSession + "}";
    }

    private boolean eligible(LoginUser user)
    {
        return user != null && user.getUserid() != null && user.getToken() != null
                && user.isIdentityProviderLogin() && scheduler.hasUserBinding(user.getUserid());
    }

    private static boolean uuid(String value)
    {
        return value != null && value.matches("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    }

    private static ResponseEntity<Void> status(int status)
    {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).build();
    }
}
