package org.apache.seatunnel.admin.security.portal;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.apache.seatunnel.communal.bean.po.UserPO;
import org.apache.seatunnel.communal.constant.Constant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@ConditionalOnProperty(name = "seatunnel.portal.enabled", havingValue = "true")
class PortalSessionFilter extends OncePerRequestFilter {
    private final PortalWebSession sessions;
    private final String workbenchOrigin;

    PortalSessionFilter(PortalWebSession sessions, @Value("${seatunnel.portal.workbench-origin}") String workbenchOrigin) {
        this.sessions = sessions;
        this.workbenchOrigin = workbenchOrigin;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getServletPath();
        return !path.startsWith("/api/") && !path.equals("/ws") && !path.startsWith("/ws/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        String fetchSite = request.getHeader("Sec-Fetch-Site");
        if ("/api/v1/login".equals(request.getServletPath())
                || (origin != null && !workbenchOrigin.equals(origin))
                || (fetchSite != null && !"same-origin".equals(fetchSite) && !"none".equals(fetchSite))) {
            response.sendError(HttpServletResponse.SC_FORBIDDEN);
            return;
        }
        UserPO user = sessions.user(request);
        if (user == null) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }
        request.setAttribute(Constant.SESSION_USER, user);
        chain.doFilter(request, response);
    }
}
