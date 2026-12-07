package org.apache.seatunnel.admin.security.portal;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.apache.seatunnel.admin.controller.BaseController;
import org.apache.seatunnel.admin.service.SessionService;
import org.apache.seatunnel.admin.service.UsersService;
import org.apache.seatunnel.communal.bean.po.SessionPO;
import org.apache.seatunnel.communal.bean.po.UserPO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.web.util.WebUtils;

import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Component
public class PortalWebSession {
    private static final String COOKIE = "SeatunnelPortalSession";
    private static final String ID_PREFIX = "portal-";
    private static final Duration LIFETIME = Duration.ofMinutes(30);

    private final SessionService sessions;
    private final UsersService users;
    private final boolean secure;

    public PortalWebSession(SessionService sessions, UsersService users,
                            @Value("${seatunnel.portal.workbench-origin:}") String origin) {
        this.sessions = sessions;
        this.users = users;
        this.secure = origin.startsWith("https://");
    }

    public UserPO user(HttpServletRequest request) {
        String id = cookieId(request);
        if (id == null) {
            return null;
        }
        SessionPO session = sessions.getById(id);
        if (session == null || session.getLastLoginTime() == null
                || session.getLastLoginTime().toInstant().plus(LIFETIME).isBefore(Instant.now())) {
            return null;
        }
        return activeUser(session.getUserId());
    }

    public String start(int userId, HttpServletRequest request) {
        if (activeUser(userId) == null) {
            return null;
        }
        String oldId = cookieId(request);
        SessionPO session = new SessionPO();
        session.setId(ID_PREFIX + UUID.randomUUID());
        session.setUserId(userId);
        session.setLastLoginTime(new Date());
        session.setIp(BaseController.getClientIpAddress(request));
        if (!sessions.save(session)) {
            return null;
        }
        if (oldId != null) {
            sessions.removeById(oldId);
        }
        return cookie(session.getId(), LIFETIME);
    }

    public String end(HttpServletRequest request) {
        String id = cookieId(request);
        if (id != null) {
            sessions.removeById(id);
        }
        return cookie("", Duration.ZERO);
    }

    private UserPO activeUser(int userId) {
        UserPO user = users.getById(userId);
        return user != null && user.getState() == 1 ? user : null;
    }

    private String cookieId(HttpServletRequest request) {
        Cookie cookie = WebUtils.getCookie(request, COOKIE);
        return cookie != null && cookie.getValue().matches(ID_PREFIX + "[0-9a-f-]{36}") ? cookie.getValue() : null;
    }

    private String cookie(String value, Duration maxAge) {
        return ResponseCookie.from(COOKIE, value).path("/").httpOnly(true)
                .secure(secure).sameSite("Lax").maxAge(maxAge).build().toString();
    }
}
