package com.ruoyi.system.portal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import com.ruoyi.common.core.exception.ServiceException;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class DolphinSchedulerReadServiceTest
{
    private static final String CODE = "9223372036854775806";
    private static final String BINDINGS = "{\"42\":{\"nativeUserId\":7,\"token\":\"fixture-token\"}}";
    private final List<String> requests = Collections.synchronizedList(new ArrayList<>());
    private HttpServer upstream;
    private volatile int identityStatus = 200;
    private volatile String formBody;
    private volatile String contentType;
    private volatile String identity = "{\"code\":0,\"data\":{\"id\":7,\"userType\":\"GENERAL_USER\"}}";
    private volatile String page = "{\"code\":0,\"data\":{\"total\":1,\"totalList\":[{\"code\":" + CODE
            + ",\"name\":\"test\",\"password\":\"fixture-private\"}]}}";

    @BeforeEach
    void startUpstream() throws IOException
    {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/dolphinscheduler/", exchange -> {
            try (exchange)
            {
                requests.add(exchange.getRequestMethod() + " " + exchange.getRequestURI());
                if ("POST".equals(exchange.getRequestMethod()))
                {
                    formBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                    contentType = exchange.getRequestHeaders().getFirst("Content-Type");
                }
                boolean identify = exchange.getRequestURI().getPath().endsWith("/users/get-user-info");
                byte[] bytes = (identify ? identity : page).getBytes(StandardCharsets.UTF_8);
                boolean authenticated = "fixture-token".equals(exchange.getRequestHeaders().getFirst("token"))
                        || "fixture-session".equals(exchange.getRequestHeaders().getFirst("sessionId"));
                int status = authenticated
                        ? (identify ? identityStatus : 200) : 401;
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(status, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
        upstream.start();
    }

    @AfterEach
    void stopUpstream()
    {
        upstream.stop(0);
    }

    @Test
    void preservesLargeCodeAcrossResponseAndRequest()
    {
        var service = service();
        var project = service.projects(42, false, 0, 1000, "a&b").path("totalList").get(0);
        assertTrue(project.path("code").isTextual());
        assertEquals(CODE, project.path("code").stringValue());
        assertFalse(project.has("password"));
        service.workflowInstances(42, false, project.path("code").stringValue(), 2, 20);
        assertEquals(List.of("GET /dolphinscheduler/users/get-user-info",
                "GET /dolphinscheduler/projects?pageNo=1&pageSize=100&searchVal=a%26b",
                "GET /dolphinscheduler/users/get-user-info",
                "GET /dolphinscheduler/projects/" + CODE + "/workflow-instances?pageNo=2&pageSize=20"), requests);
    }

    @Test
    void rejectsMissingBindingAndInvalidProjectBeforeCallingUpstream()
    {
        assertEquals(403, assertThrows(ServiceException.class, () -> service().projects(43, false, 1, 20, null)).getCode());
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service().workflowInstances(42, false, "9223372036854775808", 1, 20)).getCode());
        assertTrue(requests.isEmpty());
    }

    @Test
    void rejectsMismatchedAndElevatedIdentity()
    {
        identity = "{\"code\":0,\"data\":{\"id\":8,\"userType\":\"GENERAL_USER\"}}";
        assertEquals(403, assertThrows(ServiceException.class, () -> service().projects(42, false, 1, 20, null)).getCode());
        identity = "{\"code\":0,\"data\":{\"id\":7,\"userType\":\"ADMIN_USER\"}}";
        assertEquals(403, assertThrows(ServiceException.class, () -> service().projects(42, false, 1, 20, null)).getCode());
        assertEquals(2, requests.size());
        assertTrue(requests.stream().allMatch(path -> path.endsWith("/users/get-user-info")));
    }

    @Test
    void rejectsExpiredCredentialsAndDoesNotExposeNativeBusinessErrors()
    {
        identityStatus = 401;
        assertEquals(403, assertThrows(ServiceException.class, () -> service().projects(42, false, 1, 20, null)).getCode());
        identityStatus = 200;
        page = "{\"code\":10001,\"msg\":\"fixture-private\"}";
        var error = assertThrows(ServiceException.class, () -> service().projects(42, false, 1, 20, null));
        assertEquals(502, error.getCode());
        assertFalse(error.getMessage().contains("fixture-private"));
    }

    @Test
    void requestsReconnectOnlyForMissingOrExpiredNativeSession()
    {
        var scheduler = new DolphinSchedulerReadService("http://127.0.0.1:" + upstream.getAddress().getPort()
                + "/dolphinscheduler", "{\"42\":{\"nativeUserId\":7}}");
        assertEquals(428, assertThrows(ServiceException.class, () -> scheduler.projects(42, false, 1, 20, null)).getCode());
        assertTrue(requests.isEmpty());
        assertEquals(428, assertThrows(ServiceException.class,
                () -> scheduler.projects(42, false, "expired-session", 1, 20, null)).getCode());
        identity = "{\"code\":0,\"data\":{\"id\":8,\"userType\":\"GENERAL_USER\"}}";
        assertEquals(403, assertThrows(ServiceException.class,
                () -> scheduler.projects(42, false, "fixture-session", 1, 20, null)).getCode());
    }

    @Test
    void createsProjectWithFormEncodingAndPreservesCode()
    {
        page = "{\"code\":0,\"data\":{\"code\":" + CODE
                + ",\"name\":\"a & b\",\"privateField\":\"fixture-private\"}}";
        var result = service().createProject(42, false, "fixture-session", " a & b ", "x=y+z");
        assertEquals(CODE, result.path("code").stringValue());
        assertFalse(result.has("privateField"));
        assertTrue(contentType.startsWith("application/x-www-form-urlencoded"));
        assertEquals("projectName=a+%26+b&description=x%3Dy%2Bz", formBody);
        assertEquals(List.of("GET /dolphinscheduler/users/get-user-info", "POST /dolphinscheduler/projects"),
                requests);
    }

    @Test
    void rejectsTokenOnlyWritesAndInvalidInputBeforeCallingUpstream()
    {
        assertEquals(403, assertThrows(ServiceException.class,
                () -> service().createProject(42, false, null, "test", null)).getCode());
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service().createProject(42, false, "fixture-session", " ", null)).getCode());
        assertTrue(requests.isEmpty());
    }

    @Test
    void mapsNativeProjectWriteErrorsWithoutExposingNativeMessages()
    {
        var service = service();
        for (int code : List.of(30001, 30002, 10019))
        {
            page = "{\"code\":" + code + ",\"msg\":\"fixture-private\"}";
            var error = assertThrows(ServiceException.class,
                    () -> service.createProject(42, false, "fixture-session", "test", null));
            assertEquals(code == 10019 ? 409 : 403, error.getCode());
            assertFalse(error.getMessage().contains("fixture-private"));
        }
        assertEquals(3, requests.stream().filter(path -> path.startsWith("POST ")).count());
    }

    @Test
    void readsBoundedLogSegmentWithRedaction()
    {
        page = "{\"code\":0,\"data\":{\"lineNum\":3,\"message\":"
                + "\"ready\\r\\npassword='fixture secret'\\r\\nAuthorization: Bearer fixture-token\"}}";
        var result = service().taskLog(42, false, "fixture-session", 17, 200, 50);
        assertEquals(3, result.path("lineNum").intValue());
        assertEquals("ready\r\npassword=[REDACTED]\r\nAuthorization: [REDACTED]",
                result.path("message").stringValue());
        assertEquals(List.of("GET /dolphinscheduler/users/get-user-info",
                "GET /dolphinscheduler/log/detail?taskInstanceId=17&skipLineNum=200&limit=50"), requests);
    }

    @Test
    void redactsEscapedQuotesWithoutRemovingFollowingFields()
    {
        var result = tools.jackson.databind.json.JsonMapper.builder().build().createObjectNode();
        result.put("code", 0).putObject("data").put("lineNum", 2).put("message",
                "password=\"a\\\"tail\" result=ok\r\ntoken='b\\'tail' status=ok");
        page = result.toString();
        var log = service().taskLog(42, false, "fixture-session", 17, 0, 50);
        assertEquals("password=[REDACTED] result=ok\r\ntoken=[REDACTED] status=ok",
                log.path("message").stringValue());
    }

    @Test
    void rejectsInvalidLogRequestBeforeCallingUpstream()
    {
        var service = service();
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service.taskLog(42, false, "fixture-session", 17, 0, 501)).getCode());
        assertEquals(400, assertThrows(ServiceException.class,
                () -> service.taskLog(42, false, "fixture-session", 17, Integer.MAX_VALUE, 1)).getCode());
        assertEquals(403, assertThrows(ServiceException.class,
                () -> service.taskLog(42, false, null, 17, 0, 200)).getCode());
        assertTrue(requests.isEmpty());
    }

    private DolphinSchedulerReadService service()
    {
        return new DolphinSchedulerReadService(
                "http://127.0.0.1:" + upstream.getAddress().getPort() + "/dolphinscheduler", BINDINGS);
    }
}
