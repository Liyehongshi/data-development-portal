package org.apache.seatunnel.admin.security.portal;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.URI;
import java.util.regex.Pattern;

@RestController
@ConditionalOnProperty(name = "seatunnel.portal.enabled", havingValue = "true")
class PortalSessionController {
    /**
     * 票据只能落到本源的绝对路径。这里排除了反斜杠、空白、大括号和插入符等
     * URI.create 会直接拒绝的字符，避免配置写错时抛 500。
     */
    private static final Pattern LANDING = Pattern.compile("/(?!/)[A-Za-z0-9._~%!$&'()*+,;=:@/?#-]*");

    private final String origin;
    private final String serviceKey;
    private final RestClient portal;
    private final PortalWebSession sessions;

    PortalSessionController(@Value("${seatunnel.portal.origin}") String origin,
                            @Value("${seatunnel.portal.service-key}") String serviceKey,
                            @Value("${seatunnel.portal.exchange-url}") String exchangeUrl,
                            PortalWebSession sessions) {
        this.origin = origin;
        this.serviceKey = serviceKey;
        this.sessions = sessions;
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);
        this.portal = RestClient.builder().baseUrl(exchangeUrl).requestFactory(factory).build();
    }

    @CrossOrigin(origins = "${seatunnel.portal.origin}", allowCredentials = "true")
    @PostMapping(value = "/portal/session", consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    ResponseEntity<Void> exchange(@RequestParam String ticket,
                                  @RequestHeader(value = HttpHeaders.ORIGIN, required = false) String requestOrigin,
                                  HttpServletRequest request) {
        if (!origin.equals(requestOrigin) || !ticket.matches("[a-f0-9-]{36}")) {
            return response(HttpStatus.FORBIDDEN).build();
        }
        UserBinding binding;
        try {
            var form = new LinkedMultiValueMap<String, String>();
            form.add("ticket", ticket);
            binding = portal.post().header("X-Seatunnel-Service-Key", serviceKey)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form)
                    .retrieve().body(UserBinding.class);
        } catch (RestClientException error) {
            return response(HttpStatus.UNAUTHORIZED).build();
        }
        if (binding == null || binding.path() == null || !LANDING.matcher(binding.path()).matches()) {
            return response(HttpStatus.UNAUTHORIZED).build();
        }
        URI landing;
        try {
            landing = URI.create(binding.path());
        } catch (IllegalArgumentException error) {
            return response(HttpStatus.UNAUTHORIZED).build();
        }
        String cookie = sessions.start(binding.userId(), request);
        if (cookie == null) {
            return response(HttpStatus.FORBIDDEN).build();
        }
        return response(HttpStatus.SEE_OTHER).header(HttpHeaders.SET_COOKIE, cookie)
                .location(landing).build();
    }

    @GetMapping("/portal/session/check")
    ResponseEntity<Void> check(HttpServletRequest request) {
        return response(sessions.user(request) == null ? HttpStatus.UNAUTHORIZED : HttpStatus.NO_CONTENT).build();
    }

    private ResponseEntity.BodyBuilder response(HttpStatus status) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore());
    }

    private record UserBinding(int userId, String path) {}
}
