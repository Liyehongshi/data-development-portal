package org.apache.seatunnel.admin.controller;

import jakarta.annotation.Resource;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.apache.commons.lang3.StringUtils;
import org.apache.seatunnel.admin.aspect.AccessLogAnnotation;
import org.apache.seatunnel.admin.security.Authenticator;
import org.apache.seatunnel.admin.security.portal.PortalWebSession;
import org.apache.seatunnel.admin.service.SessionService;
import org.apache.seatunnel.admin.service.UsersService;
import org.apache.seatunnel.communal.bean.dto.UserDTO;
import org.apache.seatunnel.communal.bean.entity.Result;
import org.apache.seatunnel.communal.bean.po.UserPO;
import org.apache.seatunnel.communal.constant.Constant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.*;

import java.util.Map;


/**
 * login controller
 */
@RestController
@RequestMapping("/api/v1")
public class SeaTunnelLoginController extends BaseController {

    @Resource
    private SessionService sessionService;

    @Resource
    private Authenticator authenticator;

    @Resource
    private UsersService usersService;

    @Resource
    private PortalWebSession portalSessions;

    @Value("${seatunnel.portal.enabled:false}")
    private boolean portalEnabled;

    /**
     * login
     *
     * @param userDTO     userDTO
     * @param request      request
     * @param response     response
     * @return login result
     */

    @PostMapping(value = "/login")
    @AccessLogAnnotation(ignoreRequestArgs = {"userPassword", "request", "response"})
    public Result<Boolean> login(@RequestBody UserDTO userDTO,
                                 HttpServletRequest request,
                                 HttpServletResponse response) {
        if (portalEnabled) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            return Result.buildFailure("Use the portal to sign in");
        }
        // user name check
        if (StringUtils.isEmpty(userDTO.getUserName())) {
            throw new RuntimeException("user name is null");
        }

        String ip = getClientIpAddress(request);

        // verify username and password
        Map<String, String> cookieMap = authenticator.authenticate(userDTO.getUserName(), userDTO.getUserPassword(), ip);

        for (Map.Entry<String, String> cookieEntry : cookieMap.entrySet()) {
            Cookie cookie = new Cookie(cookieEntry.getKey(), cookieEntry.getValue());
            cookie.setHttpOnly(true);
            response.addCookie(cookie);
        }

        return Result.buildSuc();
    }

    /**
     * sign out
     *
     * @param loginUserPO login user
     * @param request   request
     * @return sign out result
     */
    @PostMapping(value = "/signOut")
    @AccessLogAnnotation(ignoreRequestArgs = {"loginUser", "request", "response"})
    public Result<Boolean> signOut(UserPO loginUserPO,
                                   HttpServletRequest request, HttpServletResponse response) {
        if (portalEnabled) {
            response.addHeader(HttpHeaders.SET_COOKIE, portalSessions.end(request));
            return Result.buildSuc();
        }
        String ip = getClientIpAddress(request);
        sessionService.signOut(ip, loginUserPO);
        // clear session
        request.removeAttribute(Constant.SESSION_USER);
        return Result.buildSuc();
    }

}
