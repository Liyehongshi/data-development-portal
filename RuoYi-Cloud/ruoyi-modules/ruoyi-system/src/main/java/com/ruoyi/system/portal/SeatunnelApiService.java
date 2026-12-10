package com.ruoyi.system.portal;

import java.net.HttpCookie;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.ruoyi.common.core.exception.ServiceException;
import com.ruoyi.common.core.utils.StringUtils;
import com.ruoyi.common.security.auth.AuthUtil;
import com.ruoyi.common.security.utils.SecurityUtils;
import com.ruoyi.system.api.model.LoginUser;

@Service
public class SeatunnelApiService
{
    private static final Logger log = LoggerFactory.getLogger(SeatunnelApiService.class);
    private static final String VIEW_PERMISSION = "portal:entry:seatunnel-home";
    private static final String DATASOURCE_WRITE_PERMISSION = "portal:seatunnel:datasource:write";
    private static final String JOB_WRITE_PERMISSION = "portal:seatunnel:job:write";
    private static final String JOB_EXECUTE_PERMISSION = "portal:seatunnel:job:execute";
    private static final String CONNECTOR_INSTALL_PERMISSION =
            SeatunnelConnectorService.INSTALL_PERMISSION;
    private static final String TICKET_PREFIX = "portal-seatunnel:ticket:";
    private static final String SESSION_PREFIX = "portal-seatunnel:session:";
    private static final Duration TICKET_TTL = Duration.ofSeconds(30);
    private static final Duration SESSION_TTL = Duration.ofMinutes(25);
    private static final Set<String> IDENTIFIER_KEYS = Set.of(
            "id", "jobDefinitionId", "jobInstanceId", "jobEngineId", "scheduleId", "clientId");

    private final SeatunnelPortalController.Settings settings;
    private final StringRedisTemplate redis;
    private final PortalService portal;
    private final RestClient client;

    public SeatunnelApiService(SeatunnelPortalController.Settings settings, StringRedisTemplate redis,
            PortalService portal)
    {
        this.settings = settings;
        this.redis = redis;
        this.portal = portal;
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(20));
        this.client = RestClient.builder().requestFactory(factory).build();
    }

    public JSONObject dataSourcePage(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/page", body, Access.VIEW);
    }

    public JSONObject dataSourceAll()
    {
        return forward(HttpMethod.GET, "/api/v1/data-source/all", null, Access.VIEW);
    }

    public JSONObject dataSourceOptions(String dbType)
    {
        return forward(HttpMethod.GET, "/api/v1/data-source/option?dbType=" + encode(dbType),
                null, Access.VIEW);
    }

    public JSONObject dataSourceDetail(long id)
    {
        return forward(HttpMethod.GET, "/api/v1/data-source/" + id, null, Access.VIEW);
    }

    public JSONObject dataSourceCreate(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source", body, Access.DATASOURCE_WRITE);
    }

    public JSONObject dataSourceUpdate(long id, JSONObject body)
    {
        return scalarIdentifier(
                forward(HttpMethod.PUT, "/api/v1/data-source/" + id, body, Access.DATASOURCE_WRITE));
    }

    public JSONObject dataSourceDelete(long id)
    {
        return forward(HttpMethod.DELETE, "/api/v1/data-source/" + id, null, Access.DATASOURCE_WRITE);
    }

    public JSONObject dataSourceBatchDelete(List<Long> ids)
    {
        return forward(HttpMethod.DELETE, "/api/v1/data-source/batch", ids, Access.DATASOURCE_WRITE);
    }

    public JSONObject dataSourceTest(long id)
    {
        return forward(HttpMethod.GET, "/api/v1/data-source/" + id + "/connect-test",
                null, Access.DATASOURCE_WRITE);
    }

    public JSONObject dataSourceTestParams(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/connect-test-with-param",
                body, Access.DATASOURCE_WRITE);
    }

    public JSONObject dataSourceBatchTest(List<Long> ids)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/batch-connect-test",
                ids, Access.DATASOURCE_WRITE);
    }

    public JSONObject pluginConfig(String pluginType)
    {
        return forward(HttpMethod.GET,
                "/api/v1/data-source/plugin/config?pluginType=" + encode(pluginType),
                null, Access.VIEW);
    }

    public JSONObject installPlugin(String pluginType)
    {
        return forward(HttpMethod.POST,
                "/api/v1/data-source/plugin/config/install?pluginType=" + encode(pluginType),
                Map.of(), Access.DATASOURCE_WRITE);
    }

    public JSONObject kafkaTopics(long id)
    {
        return forward(HttpMethod.GET, "/api/v1/data-source/kafka/" + id + "/topics",
                null, Access.VIEW);
    }

    public JSONObject kafkaMessages(long id, String topic)
    {
        return forward(HttpMethod.GET,
                "/api/v1/data-source/kafka/" + id + "/messages?topic=" + encode(topic),
                null, Access.VIEW);
    }

    public JSONObject kafkaConfiguration(long id, String topic, String startMode)
    {
        return forward(HttpMethod.GET,
                "/api/v1/data-source/kafka/" + id + "/configuration?topic=" + encode(topic)
                        + "&startMode=" + encode(startMode),
                null, Access.VIEW);
    }

    public JSONObject batchJobs(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/job/batch-definition/page", body, Access.VIEW);
    }

    public JSONObject batchUniqueId()
    {
        return scalarIdentifier(forward(HttpMethod.GET,
                "/api/v1/job/batch-definition/get-unique-id", null, Access.JOB_WRITE));
    }

    public JSONObject batchDetail(long id)
    {
        return forward(HttpMethod.GET, "/api/v1/job/batch-definition/" + id, null, Access.VIEW);
    }

    public JSONObject batchSave(JSONObject body)
    {
        return scalarIdentifier(forward(HttpMethod.POST,
                "/api/v1/job/batch-definition/saveOrUpdate", body, Access.JOB_WRITE));
    }

    public JSONObject batchDelete(long id)
    {
        return forward(HttpMethod.DELETE, "/api/v1/job/batch-definition/" + id,
                null, Access.JOB_WRITE);
    }

    public JSONObject batchHocon(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/job/batch-definition/buildHoconConfig",
                body, Access.VIEW);
    }

    public JSONObject batchExecute(long id)
    {
        return scalarIdentifier(forward(HttpMethod.GET,
                "/api/v1/executor/execute?jobDefineId=" + id, null, Access.JOB_EXECUTE));
    }

    public JSONObject streamJobs(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/job/stream-definition/page", body, Access.VIEW);
    }

    public JSONObject streamDetail(long id)
    {
        return forward(HttpMethod.GET, "/api/v1/job/stream-definition/" + id, null, Access.VIEW);
    }

    public JSONObject streamCreate(JSONObject body)
    {
        return scalarIdentifier(forward(HttpMethod.POST, "/api/v1/job/stream-definition",
                body, Access.JOB_WRITE));
    }

    public JSONObject streamUpdate(long id, JSONObject body)
    {
        return scalarIdentifier(forward(HttpMethod.PUT, "/api/v1/job/stream-definition/" + id,
                body, Access.JOB_WRITE));
    }

    public JSONObject streamDelete(long id)
    {
        return forward(HttpMethod.DELETE, "/api/v1/job/stream-definition/" + id,
                null, Access.JOB_WRITE);
    }

    public JSONObject streamHocon(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/job/stream-definition/hocon", body, Access.VIEW);
    }

    public JSONObject streamExecute(long id)
    {
        return scalarIdentifier(forward(HttpMethod.POST,
                "/api/v1/job/stream-instance/execute/" + id, null, Access.JOB_EXECUTE));
    }

    public JSONObject streamRuntime(long id)
    {
        return forward(HttpMethod.GET,
                "/api/v1/job/stream-instance/definition/" + id + "/latest", null, Access.VIEW);
    }

    public JSONObject streamStop(long id, boolean savepoint)
    {
        return scalarIdentifier(forward(HttpMethod.POST,
                "/api/v1/job/stream-instance/" + id + "/stop?savepoint=" + savepoint,
                null, Access.JOB_EXECUTE));
    }

    public JSONObject streamInstances(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/job/stream-instance/page", body, Access.VIEW);
    }

    public JSONObject instances(JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/job/batch-instance/page", body, Access.VIEW);
    }

    public JSONObject instanceDetail(long id)
    {
        return forward(HttpMethod.GET, "/api/v1/job/batch-instance/" + id, null, Access.VIEW);
    }

    public JSONObject instanceLog(long id)
    {
        return forward(HttpMethod.GET, "/api/v1/job/batch-instance/" + id + "/log",
                null, Access.VIEW);
    }

    public JSONObject metricsSummary(String timeRange, String taskType)
    {
        return forward(HttpMethod.GET, "/api/v1/job/metrics/summary?timeRange=" + encode(timeRange)
                + "&taskType=" + encode(taskType), null, Access.VIEW);
    }

    public JSONObject metricsCharts(String timeRange, String taskType)
    {
        return forward(HttpMethod.GET, "/api/v1/job/metrics/charts?timeRange=" + encode(timeRange)
                + "&taskType=" + encode(taskType), null, Access.VIEW);
    }

    public JSONObject scheduleStart(long id)
    {
        return forward(HttpMethod.GET,
                "/api/v1/job/schedule/start-schedule?scheduleId=" + id,
                null, Access.JOB_EXECUTE);
    }

    public JSONObject scheduleStop(long id)
    {
        return forward(HttpMethod.GET,
                "/api/v1/job/schedule/stop-schedule?scheduleId=" + id,
                null, Access.JOB_EXECUTE);
    }

    public JSONObject scheduleTimes(String cron)
    {
        return forward(HttpMethod.GET, "/api/v1/job/schedule/last5-execution-times?cron=" + encode(cron),
                null, Access.VIEW);
    }

    public JSONObject tables(long id, String matchMode, String keyword)
    {
        String path = StringUtils.isBlank(matchMode)
                ? "/api/v1/data-source/catalog/list/" + id
                : "/api/v1/data-source/catalog/listByMatchMode/" + id
                        + "?matchMode=" + encode(matchMode) + "&keyword=" + encode(keyword);
        return forward(HttpMethod.GET, path, null, Access.VIEW);
    }

    public JSONObject columns(long id, JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/catalog/column/" + id,
                body, Access.VIEW);
    }

    public JSONObject preview(long id, JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/catalog/getTop20Data/" + id,
                body, Access.VIEW);
    }

    public JSONObject count(long id, JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/catalog/count/" + id,
                body, Access.VIEW);
    }

    public JSONObject sqlTemplate(long id, JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/catalog/sql-template/" + id,
                body, Access.VIEW);
    }

    public JSONObject resolveSql(long id, JSONObject body)
    {
        return forward(HttpMethod.POST, "/api/v1/data-source/catalog/resolve-sql/" + id,
                body, Access.VIEW);
    }

    private JSONObject forward(HttpMethod method, String path, Object body, Access access)
    {
        return forward(method, path, body, access, true);
    }

    private JSONObject forward(HttpMethod method, String path, Object body, Access access, boolean retry)
    {
        requireAccess(access);
        long userId = currentUser().getUserid();
        String cookie = sessionCookie(userId);
        try
        {
            RestClient.RequestBodySpec request = client.method(method)
                    .uri(URI.create(apiUrl() + path))
                    .header(HttpHeaders.COOKIE, cookie)
                    .accept(MediaType.APPLICATION_JSON);
            if (body != null)
            {
                request.contentType(MediaType.APPLICATION_JSON).body(body);
            }
            String payload = request.retrieve().body(String.class);
            JSONObject result = JSON.parseObject(payload);
            if (result == null)
            {
                throw new ServiceException("SeaTunnel Web 返回为空");
            }
            return normalizeIdentifiers(result);
        }
        catch (HttpClientErrorException.Unauthorized ex)
        {
            redis.delete(SESSION_PREFIX + userId);
            if (retry)
            {
                return forward(method, path, body, access, false);
            }
            throw new ServiceException("SeaTunnel Web 会话已失效，请重新登录");
        }
        catch (RestClientException ex)
        {
            log.warn("SeaTunnel Web request could not be completed ({})", ex.getClass().getSimpleName());
            throw new ServiceException("SeaTunnel Web 暂时不可用");
        }
    }

    private String sessionCookie(long userId)
    {
        String key = SESSION_PREFIX + userId;
        String cached = redis.opsForValue().get(key);
        if (StringUtils.isNotBlank(cached))
        {
            return cached;
        }
        String ticket = newTicket();
        LinkedMultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("ticket", ticket);
        try
        {
            ResponseEntity<String> response = client.post()
                    .uri(URI.create(apiUrl() + "/portal/session"))
                    .header(HttpHeaders.ORIGIN, settings.portalOrigin())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .toEntity(String.class);
            String cookie = response.getHeaders().getOrEmpty(HttpHeaders.SET_COOKIE).stream()
                    .flatMap(value -> HttpCookie.parse(value).stream())
                    .filter(item -> "SeatunnelPortalSession".equals(item.getName()))
                    .map(item -> item.getName() + "=" + item.getValue())
                    .findFirst()
                    .orElseThrow(() -> new ServiceException("SeaTunnel Web 会话建立失败"));
            redis.opsForValue().set(key, cookie, SESSION_TTL);
            return cookie;
        }
        catch (RestClientException ex)
        {
            log.warn("SeaTunnel Web session exchange failed ({})", ex.getClass().getSimpleName());
            throw new ServiceException("SeaTunnel Web 会话建立失败");
        }
    }

    private String newTicket()
    {
        LoginUser user = currentUser();
        Integer componentUserId = user == null ? null : settings.users().get(user.getUserid());
        if (!settings.enabled() || componentUserId == null || !user.isIdentityProviderLogin())
        {
            throw new ServiceException("请使用统一身份登录，并确认账号已绑定 SeaTunnel Web");
        }
        String path = portal.ticketPath("seatunnel-home", "seatunnel");
        String ticket = UUID.randomUUID().toString();
        redis.opsForValue().set(TICKET_PREFIX + ticket,
                PortalBinding.encode(componentUserId.toString(), path), TICKET_TTL);
        return ticket;
    }

    private void requireAccess(Access access)
    {
        AuthUtil.checkPermi(access.permission());
        if (StringUtils.isAnyBlank(settings.apiUrl(), settings.portalOrigin(), settings.serviceKey()))
        {
            throw new ServiceException("SeaTunnel Web 服务尚未配置");
        }
    }

    static JSONObject normalizeIdentifiers(JSONObject result)
    {
        normalizeIdentifiersInNode(result);
        return result;
    }

    private static void normalizeIdentifiersInNode(Object value)
    {
        if (value instanceof JSONObject object)
        {
            for (String key : object.keySet())
            {
                Object child = object.get(key);
                if (IDENTIFIER_KEYS.contains(key) && child instanceof Number number)
                {
                    object.put(key, number.toString());
                }
                else
                {
                    normalizeIdentifiersInNode(child);
                }
            }
        }
        else if (value instanceof JSONArray array)
        {
            for (Object child : array)
            {
                normalizeIdentifiersInNode(child);
            }
        }
    }

    private static JSONObject scalarIdentifier(JSONObject result)
    {
        Object data = result.get("data");
        if (data instanceof Number number)
        {
            result.put("data", number.toString());
        }
        return result;
    }

    private static LoginUser currentUser()
    {
        LoginUser user = SecurityUtils.getLoginUser();
        if (user == null)
        {
            throw new ServiceException("请先登录");
        }
        return user;
    }

    private String apiUrl()
    {
        return settings.apiUrl().replaceFirst("/+$", "");
    }

    private static String encode(String value)
    {
        return URLEncoder.encode(value == null ? "" : value, StandardCharsets.UTF_8);
    }

    public JSONObject dataSourceForm(String pluginType)
    {
        return pluginConfig(pluginType);
    }

    public Map<String, Object> capabilities()
    {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("configured",
                !StringUtils.isAnyBlank(settings.apiUrl(), settings.portalOrigin(), settings.serviceKey()));
        result.put("view", AuthUtil.hasPermi(VIEW_PERMISSION));
        result.put("datasourceWrite", AuthUtil.hasPermi(DATASOURCE_WRITE_PERMISSION));
        result.put("jobWrite", AuthUtil.hasPermi(JOB_WRITE_PERMISSION));
        result.put("jobExecute", AuthUtil.hasPermi(JOB_EXECUTE_PERMISSION));
        result.put("connectorInstall", AuthUtil.hasPermi(CONNECTOR_INSTALL_PERMISSION));
        result.put("streamExecute", AuthUtil.hasPermi(JOB_EXECUTE_PERMISSION));
        result.put("datasource", true);
        result.put("batch", true);
        result.put("stream", true);
        result.put("instances", true);
        result.put("metrics", true);
        result.put("catalog", true);
        result.put("schedule", true);
        return result;
    }

    private enum Access
    {
        VIEW(VIEW_PERMISSION),
        DATASOURCE_WRITE(DATASOURCE_WRITE_PERMISSION),
        JOB_WRITE(JOB_WRITE_PERMISSION),
        JOB_EXECUTE(JOB_EXECUTE_PERMISSION);

        private final String permission;

        Access(String permission)
        {
            this.permission = permission;
        }

        String permission()
        {
            return permission;
        }
    }
}
