package com.ruoyi.system.portal;

import java.net.URI;
import java.net.HttpCookie;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONException;
import com.alibaba.fastjson2.JSONObject;
import com.ruoyi.common.core.exception.ServiceException;
import com.ruoyi.common.core.utils.StringUtils;
import com.ruoyi.common.security.auth.AuthUtil;
import com.ruoyi.common.security.utils.SecurityUtils;

@Service
@EnableConfigurationProperties(PortalProperties.class)
public class PortalService
{
    private static final Logger log = LoggerFactory.getLogger(PortalService.class);
    private static final String WORKFLOW_PERMISSION = "portal:entry:scheduler-runs";
    private static final String PROJECTS_PERMISSION = "portal:entry:scheduler-projects";
    private final PortalProperties settings;
    private final RestClient client;

    public PortalService(PortalProperties settings)
    {
        this.settings = settings;
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(6));
        client = RestClient.builder().requestFactory(factory).build();
    }

    public Entry entry(String target, String project, String instance)
    {
        PortalProperties.Target destination = getTarget(target);
        if (StringUtils.isNotBlank(instance)
                && (!"scheduler-runs".equals(target) || !validInstance(instance)))
        {
            throw new ServiceException("运行实例标识无效");
        }
        PortalProperties.Workspace workspace = settings.workspaces().get(destination.workspace());
        if (workspace == null || StringUtils.isBlank(workspace.origin()))
        {
            return new Entry("unconfigured", null, null, null, null, null, null, null);
        }
        String origin = origin(workspace.origin());
        if (StringUtils.isNotBlank(destination.dashboardId()))
        {
            if (!"superset".equals(destination.workspace()))
            {
                throw new ServiceException("该入口的看板配置无效");
            }
            return new Entry("report", null, null, origin, dashboardId(destination.dashboardId()), null, null, null);
        }
        String path = destination.path();
        if (StringUtils.isBlank(path))
        {
            return new Entry("unconfigured", null, null, null, null, null, null, null);
        }
        String ticketService = switch (destination.workspace())
        {
            case "seatunnel", "doris" -> destination.workspace();
            default -> null;
        };
        if (ticketService != null)
        {
            path = ticketPath(target, ticketService);
        }
        String login = StringUtils.isBlank(workspace.loginPath()) ? null : localUrl(origin, workspace.loginPath());
        String projectCode = null;
        String projectPicker = null;
        if (path.contains("{project}"))
        {
            PortalProperties.Scheduler scheduler = settings.scheduler();
            projectCode = validProject(project) ? project : scheduler == null ? null : scheduler.projectCode();
            projectPicker = localUrl(origin, "/dolphinscheduler/ui/projects/list");
            if (!validProject(projectCode))
            {
                return new Entry("project-required", projectPicker, login, origin, null, null, null, projectPicker);
            }
            path = path.replace("{project}", projectCode);
        }
        if (StringUtils.isNotBlank(instance))
        {
            path = path.replaceFirst("/$", "") + "/" + instance;
        }
        return new Entry("frame", localUrl(origin, path), login, origin, null, ticketService, projectCode, projectPicker);
    }

    private static boolean validInstance(String instance)
    {
        return instance.matches("[1-9][0-9]{0,18}")
                && (instance.length() < 19 || instance.compareTo(Long.toString(Long.MAX_VALUE)) <= 0);
    }

    String ticketPath(String target, String workspace)
    {
        PortalProperties.Target destination = getTarget(target);
        String path = destination.path();
        if (!workspace.equals(destination.workspace()) || StringUtils.isBlank(path))
        {
            throw new ServiceException("入口与组件不匹配");
        }
        if (path.indexOf('{') >= 0 || path.indexOf('}') >= 0)
        {
            throw new ServiceException("该入口需要先选择项目，无法用组件票据直接打开");
        }
        return localPath(path);
    }

    public RecentRuns recentRuns()
    {
        if (!AuthUtil.hasPermi(WORKFLOW_PERMISSION))
        {
            return new RecentRuns("forbidden", List.of());
        }
        PortalProperties.Scheduler scheduler = settings.scheduler();
        if (scheduler == null || !validProject(scheduler.projectCode())
                || StringUtils.isAnyBlank(scheduler.apiUrl(), scheduler.token()))
        {
            return new RecentRuns("unconfigured", List.of());
        }
        try
        {
            String endpoint = baseUrl(scheduler.apiUrl()) + "/projects/" + scheduler.projectCode()
                    + "/workflow-instances?pageNo=1&pageSize=10";
            String payload = client.get().uri(URI.create(endpoint)).header("token", scheduler.token())
                    .retrieve().body(String.class);
            JSONObject result = JSON.parseObject(payload);
            JSONObject data = result == null || result.getIntValue("code", -1) != 0 ? null : result.getJSONObject("data");
            JSONArray records = data == null ? null : data.getJSONArray("totalList");
            if (records == null)
            {
                return new RecentRuns("unavailable", List.of());
            }
            List<WorkflowRun> runs = new ArrayList<>();
            for (int index = 0; index < records.size(); index++)
            {
                JSONObject row = records.getJSONObject(index);
                runs.add(new WorkflowRun(row.getLong("id"), row.getString("name"), row.getString("state"),
                        row.getString("startTime"), row.getString("endTime"), row.getString("duration")));
            }
            return new RecentRuns("ready", runs);
        }
        catch (RestClientException | IllegalArgumentException ex)
        {
            log.warn("DolphinScheduler recent runs could not be loaded ({})", ex.getClass().getSimpleName());
            return new RecentRuns("unavailable", List.of());
        }
    }

    public JSONObject schedulerProjects(int pageNo, int pageSize, String searchVal)
    {
        AuthUtil.checkPermi(PROJECTS_PERMISSION);
        PortalProperties.Scheduler scheduler = requireScheduler();
        int page = Math.max(1, pageNo);
        int size = Math.max(1, Math.min(100, pageSize));
        if (!SecurityUtils.isAdmin())
        {
            return schedulerAuthorizedProjects(schedulerApiUrl(scheduler), searchVal, page, size);
        }
        String search = StringUtils.isBlank(searchVal) ? "" : encodeQuery(searchVal);
        String endpoint = schedulerApiUrl(scheduler) + "/projects?pageNo=" + page + "&pageSize=" + size
                + "&searchVal=" + search;
        return schedulerData(endpoint, "DolphinScheduler 项目列表暂时不可用");
    }

    public JSONObject schedulerWorkflowInstances(String projectCode, int pageNo, int pageSize)
    {
        AuthUtil.checkPermi(WORKFLOW_PERMISSION);
        PortalProperties.Scheduler scheduler = requireScheduler();
        if (!validProject(projectCode))
        {
            throw new ServiceException("项目编号无效");
        }
        if (!SecurityUtils.isAdmin() && !projectCode.equals(scheduler.projectCode()))
        {
            throw new ServiceException("无权访问该项目");
        }
        int page = Math.max(1, pageNo);
        int size = Math.max(1, Math.min(100, pageSize));
        String endpoint = schedulerApiUrl(scheduler) + "/projects/" + projectCode
                + "/workflow-instances?pageNo=" + page + "&pageSize=" + size;
        return schedulerData(endpoint, "DolphinScheduler 工作流实例列表暂时不可用");
    }

    public String guestToken(String target)
    {
        PortalProperties.Target destination = getTarget(target);
        PortalProperties.Superset superset = settings.superset();
        if (!"superset".equals(destination.workspace()) || StringUtils.isBlank(destination.dashboardId())
                || superset == null || StringUtils.isAnyBlank(superset.apiUrl(), superset.username(), superset.password()))
        {
            throw new ServiceException("该看板的嵌入服务尚未配置");
        }
        String dashboard = dashboardId(destination.dashboardId());
        try
        {
            String api = baseUrl(superset.apiUrl()) + "/api/v1/security";
            String accessToken = postToken(api + "/login", null, Map.of("username", superset.username(),
                    "password", superset.password(), "provider", "db", "refresh", false), "access_token", null);
            Csrf csrf = csrf(api + "/csrf_token/", accessToken);
            return postToken(api + "/guest_token/", accessToken, Map.of(
                    "user", Map.of("username", SecurityUtils.getUsername()),
                    "resources", List.of(Map.of("type", "dashboard", "id", dashboard)), "rls", List.of()), "token", csrf);
        }
        catch (RestClientException | IllegalArgumentException ex)
        {
            log.warn("Superset guest token could not be issued ({})", ex.getClass().getSimpleName());
            throw new ServiceException("Superset 看板暂时不可用");
        }
    }

    private Csrf csrf(String url, String bearer)
    {
        ResponseEntity<String> response = client.get().uri(URI.create(url)).headers(headers -> headers.setBearerAuth(bearer))
                .retrieve().toEntity(String.class);
        JSONObject body = JSON.parseObject(response.getBody());
        String token = body == null ? null : body.getString("result");
        List<String> cookies = response.getHeaders().getOrEmpty(HttpHeaders.SET_COOKIE).stream()
                .flatMap(value -> HttpCookie.parse(value).stream()).map(HttpCookie::toString).toList();
        if (StringUtils.isBlank(token) || cookies.isEmpty())
        {
            throw new ServiceException("Superset 看板暂时不可用");
        }
        return new Csrf(token, String.join("; ", cookies), url);
    }

    private String postToken(String url, String bearer, Map<String, Object> request, String field, Csrf csrf)
    {
        String payload = client.post().uri(URI.create(url)).contentType(MediaType.APPLICATION_JSON)
                .headers(headers -> {
                    if (bearer != null)
                    {
                        headers.setBearerAuth(bearer);
                    }
                    if (csrf != null)
                    {
                        headers.set("X-CSRFToken", csrf.token());
                        headers.set(HttpHeaders.COOKIE, csrf.cookie());
                        headers.set(HttpHeaders.REFERER, csrf.referer());
                    }
                })
                .body(request).retrieve().body(String.class);
        JSONObject response = JSON.parseObject(payload);
        String token = response == null ? null : response.getString(field);
        if (StringUtils.isBlank(token))
        {
            throw new ServiceException("Superset 看板暂时不可用");
        }
        return token;
    }

    private PortalProperties.Target getTarget(String key)
    {
        if (!key.matches("[a-z][a-z0-9-]{0,63}"))
        {
            throw new ServiceException("入口标识无效");
        }
        AuthUtil.checkPermi("portal:entry:" + key);
        PortalProperties.Target target = settings.targets().get(key);
        if (target == null || StringUtils.isBlank(target.workspace()))
        {
            throw new ServiceException("该入口尚未配置");
        }
        return target;
    }

    private PortalProperties.Scheduler requireScheduler()
    {
        PortalProperties.Scheduler scheduler = settings.scheduler();
        if (scheduler == null || StringUtils.isAnyBlank(scheduler.apiUrl(), scheduler.token()))
        {
            throw new ServiceException("DolphinScheduler 服务尚未配置");
        }
        schedulerApiUrl(scheduler);
        return scheduler;
    }

    private static String schedulerApiUrl(PortalProperties.Scheduler scheduler)
    {
        try
        {
            return baseUrl(scheduler.apiUrl());
        }
        catch (IllegalArgumentException ex)
        {
            throw new ServiceException("DolphinScheduler 服务配置错误");
        }
    }

    private JSONObject schedulerAuthorizedProjects(String api, String searchVal, int page, int size)
    {
        String allowedProject = settings.scheduler().projectCode();
        List<JSONObject> matches = new ArrayList<>();
        if (validProject(allowedProject))
        {
            int upstreamPage = 1;
            int upstreamTotal;
            do
            {
                String endpoint = api + "/projects?pageNo=" + upstreamPage
                        + "&pageSize=100&searchVal=";
                JSONObject data = schedulerData(endpoint, "DolphinScheduler 项目列表暂时不可用");
                JSONArray rows = data.getJSONArray("totalList");
                if (rows != null)
                {
                    for (int index = 0; index < rows.size(); index++)
                    {
                        JSONObject row = rows.getJSONObject(index);
                        String name = row.getString("name");
                        if (allowedProject.equals(row.getString("code"))
                                && (StringUtils.isBlank(searchVal)
                                        || (name != null && name.contains(searchVal))))
                        {
                            matches.add(row);
                        }
                    }
                }
                upstreamTotal = data.getIntValue("total");
                upstreamPage++;
            }
            while ((upstreamPage - 1) * 100 < upstreamTotal && upstreamPage <= 100);
        }
        int from = Math.min((page - 1) * size, matches.size());
        int to = Math.min(from + size, matches.size());
        JSONObject result = new JSONObject();
        result.put("total", matches.size());
        result.put("totalList", new JSONArray(matches.subList(from, to)));
        return result;
    }

    private JSONObject schedulerData(String endpoint, String message)
    {
        try
        {
            String payload = client.get().uri(URI.create(endpoint))
                    .header("token", settings.scheduler().token()).retrieve().body(String.class);
            JSONObject result = JSON.parseObject(payload);
            JSONObject data = result == null || result.getIntValue("code", -1) != 0 ? null
                    : result.getJSONObject("data");
            if (data == null)
            {
                throw new ServiceException(message);
            }
            return data;
        }
        catch (RestClientException | IllegalArgumentException | JSONException ex)
        {
            log.warn("DolphinScheduler data could not be loaded ({})", ex.getClass().getSimpleName());
            throw new ServiceException(message);
        }
    }

    private static String encodeQuery(String value)
    {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    static boolean validProject(String projectCode)
    {
        if (projectCode == null || !projectCode.matches("[0-9]{1,19}"))
        {
            return false;
        }
        try
        {
            Long.parseLong(projectCode);
            return true;
        }
        catch (NumberFormatException ex)
        {
            return false;
        }
    }

    private static String dashboardId(String value)
    {
        try
        {
            return UUID.fromString(value).toString();
        }
        catch (IllegalArgumentException ex)
        {
            throw new ServiceException("看板嵌入标识无效");
        }
    }

    private static String origin(String value)
    {
        URI uri = URI.create(baseUrl(value));
        if (!uri.getPath().isEmpty())
        {
            throw new ServiceException("原生工作台地址必须为站点源地址");
        }
        return uri.toString();
    }

    private static String baseUrl(String value)
    {
        URI uri = URI.create(value);
        if (!("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) || uri.getHost() == null
                || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null)
        {
            throw new IllegalArgumentException("Invalid workspace URL");
        }
        return uri.toString().replaceFirst("/+$", "");
    }

    private static String localUrl(String origin, String path)
    {
        return origin + localPath(path);
    }

    private static String localPath(String path)
    {
        URI target;
        try
        {
            target = URI.create(path);
        }
        catch (IllegalArgumentException ex)
        {
            throw new ServiceException("原生工作台路径无效");
        }
        if (!path.startsWith("/") || path.startsWith("//") || target.getRawAuthority() != null
                || path.indexOf('\\') >= 0 || target.isAbsolute())
        {
            throw new ServiceException("原生工作台路径无效");
        }
        return path;
    }

    public record Entry(String mode, String url, String loginUrl, String origin, String dashboardId, String ticketService,
            String project, String projectPicker) {}

    public record RecentRuns(String status, List<WorkflowRun> runs) {}

    public record WorkflowRun(Long id, String name, String state, String startTime, String endTime, String duration) {}

    private record Csrf(String token, String cookie, String referer) {}
}
