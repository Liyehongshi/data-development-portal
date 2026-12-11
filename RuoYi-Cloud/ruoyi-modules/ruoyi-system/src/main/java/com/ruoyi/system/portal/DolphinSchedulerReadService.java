package com.ruoyi.system.portal;

import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import com.ruoyi.common.core.exception.ServiceException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.DefaultUriBuilderFactory;

@Service
public class DolphinSchedulerReadService
{
    private static final Pattern LOG_SECRET = Pattern.compile(
            "(?i)([\"']?(?:password|passwd|pwd|token|api[_-]?key|secret|sessionId)[\"']?\\s*[:=]\\s*)"
                    + "(?:\"(?:\\\\[^\\r\\n]|[^\"\\\\\\r\\n])*+(?:\"|(?=\\r?$))|'(?:\\\\[^\\r\\n]|[^'\\\\\\r\\n])*+(?:'|(?=\\r?$))|[^\\s,;]+)",
            Pattern.MULTILINE);
    private static final Pattern LOG_AUTHORIZATION = Pattern.compile("(?i)(authorization[\"']?[ \\t]*[:=][ \\t]*)[^\\r\\n]*");
    private static final int MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
    static final int MAX_RESOURCE_BYTES = 1024 * 1024;
    private static final Set<String> PROJECT_FIELDS = Set.of("id", "name", "description", "userName", "createTime",
            "updateTime", "defCount", "instRunningCount");
    private static final Set<String> INSTANCE_FIELDS = Set.of("id", "name", "state", "startTime", "endTime", "duration",
            "executorName", "host", "commandType", "scheduleTime", "runTimes", "recovery", "dryRun",
            "workflowDefinitionVersion", "workerGroup", "tenantCode");
    private static final Set<String> WORKFLOW_FIELDS = Set.of("name", "description", "version", "releaseState",
            "scheduleReleaseState", "userName", "updateTime");
    private static final Set<String> SCHEDULE_FIELDS = Set.of("id", "crontab", "startTime", "endTime", "timezoneId",
            "releaseState", "missedFirePolicy", "failureStrategy", "workflowDefinitionName", "workerGroup", "tenantCode",
            "environmentName", "createTime", "updateTime");
    private static final Set<String> FINISHED_WORKFLOW_STATES = Set.of("PAUSE", "STOP", "FAILURE", "SUCCESS");
    private static final Set<String> WORKFLOW_STATES = Set.of("PAUSE", "STOP", "FAILURE", "SUCCESS",
            "SUBMITTED_SUCCESS", "RUNNING_EXECUTION", "READY_PAUSE", "READY_STOP", "SERIAL_WAIT", "FAILOVER");

    private final JsonMapper json = JsonMapper.builder().build();
    private final JsonNode bindings;
    private final RestClient client;

    public DolphinSchedulerReadService(@Value("${data-portal.scheduler.api-url:}") String apiUrl,
            @Value("${data-portal.scheduler.user-bindings:}") String configuredBindings)
    {
        bindings = parseBindings(json, configuredBindings);
        if (apiUrl.isBlank())
        {
            client = null;
            return;
        }
        URI endpoint = URI.create(apiUrl);
        if (endpoint.getHost() == null || !("http".equals(endpoint.getScheme()) || "https".equals(endpoint.getScheme()))
                || endpoint.getUserInfo() != null || endpoint.getQuery() != null || endpoint.getFragment() != null)
        {
            throw new IllegalArgumentException("Invalid DolphinScheduler API base URL");
        }
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NEVER).connectTimeout(Duration.ofSeconds(4)).build());
        factory.setReadTimeout(Duration.ofSeconds(10));
        client = RestClient.builder().requestFactory(factory)
                .uriBuilderFactory(new DefaultUriBuilderFactory(apiUrl.replaceAll("/+$", ""))).build();
    }

    ObjectNode projects(long userId, boolean admin, int pageNo, int pageSize, String search)
    {
        return projects(userId, admin, null, pageNo, pageSize, search);
    }

    ObjectNode projects(long userId, boolean admin, String sessionId, int pageNo, int pageSize, String search)
    {
        Credential credential = verifyIdentity(userId, admin, sessionId);
        var request = client.get().uri(builder -> builder.path("/projects")
                .queryParam("pageNo", Math.max(1, pageNo)).queryParam("pageSize", boundPageSize(pageSize))
                .queryParam("searchVal", "{search}").build(search == null ? "" : search));
        return page(readData(request, credential), PROJECT_FIELDS, true);
    }

    ObjectNode createProject(long userId, boolean admin, String sessionId, String name, String description)
    {
        if (name == null || name.isBlank() || name.strip().length() > 100
                || (description != null && description.length() > 255))
        {
            throw new ServiceException("项目名称或描述无效", 400);
        }
        if (sessionId == null || sessionId.isBlank())
        {
            throw new ServiceException("DolphinScheduler 会话尚未建立", 403);
        }
        Credential credential = verifyIdentity(userId, admin, sessionId);
        var form = new LinkedMultiValueMap<String, String>();
        form.add("projectName", name.strip());
        if (description != null)
        {
            form.add("description", description);
        }
        var request = client.post().uri("/projects").contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form);
        return project(readData(request, credential));
    }

    ObjectNode workflows(long userId, boolean admin, String sessionId, String projectCode, int pageNo, int pageSize,
            String search)
    {
        validateProjectCode(projectCode);
        Credential credential = verifyIdentity(userId, admin, sessionId);
        var request = client.get().uri(builder -> builder.path("/projects/{code}/workflow-definition")
                .queryParam("pageNo", Math.max(1, pageNo)).queryParam("pageSize", boundPageSize(pageSize))
                .queryParam("searchVal", "{search}").build(projectCode, search == null ? "" : search));
        return page(readData(request, credential), WORKFLOW_FIELDS, true);
    }

    ObjectNode createShellWorkflow(long userId, boolean admin, String sessionId, String projectCode,
            DolphinSchedulerPortalController.WorkflowInput input)
    {
        return saveDag(userId, admin, sessionId, projectCode, null, new DolphinSchedulerDag.Input(
                input.name(), input.description(),
                List.of(new DolphinSchedulerDag.Node("new-1", input.taskName(), input.script(), 120, 100)),
                List.of(), null));
    }

    ObjectNode dag(long userId, boolean admin, String sessionId, String projectCode, String workflowCode)
    {
        validateProjectCode(projectCode);
        validateWorkflowCode(workflowCode);
        JsonNode data = nativeDag(projectCode, workflowCode, verifyIdentity(userId, admin, sessionId));
        return projectDag(data, DolphinSchedulerDag.editable(data));
    }

    private ObjectNode projectDag(JsonNode data, boolean editable)
    {
        JsonNode definition = data.path("workflowDefinition");
        if (!data.path("taskDefinitionList").isArray() || !data.path("workflowTaskRelationList").isArray())
        {
            throw malformedResponse();
        }
        ObjectNode result = recordWithCode(definition, WORKFLOW_FIELDS).put("editable", editable);
        var nodes = result.putArray("nodes");
        var edges = result.putArray("edges");
        Map<String, JsonNode> locations = new HashMap<>();
        for (JsonNode location : DolphinSchedulerDag.structured(definition.path("locations")))
        {
            locations.put(location.path("taskCode").asString(""), location);
        }
        for (JsonNode task : data.path("taskDefinitionList"))
        {
            String id = positiveCode(task.path("code"));
            JsonNode location = locations.getOrDefault(id, json.createObjectNode());
            int index = nodes.size();
            ObjectNode node = nodes.addObject().put("id", id).put("name", task.path("name").asString(""))
                    .put("type", task.path("taskType").asString(""))
                    .put("x", location.path("x").doubleValue(60 + index % 4 * 200))
                    .put("y", location.path("y").doubleValue(60 + index / 4 * 120));
            DolphinSchedulerTaskTypes.project(node.path("type").asString(""), DolphinSchedulerDag.taskParams(task), node);
        }
        for (JsonNode relation : data.path("workflowTaskRelationList"))
        {
            if (!"0".equals(relation.path("preTaskCode").asString("")))
            {
                edges.addObject().put("source", positiveCode(relation.path("preTaskCode")))
                        .put("target", positiveCode(relation.path("postTaskCode")));
            }
        }
        return result;
    }

    ObjectNode saveDag(long userId, boolean admin, String sessionId, String projectCode, String workflowCode,
            DolphinSchedulerDag.Input input)
    {
        validateProjectCode(projectCode);
        DolphinSchedulerDag.validate(input);
        if (sessionId == null || sessionId.isBlank())
        {
            throw new ServiceException("DolphinScheduler 会话尚未建立", 403);
        }
        Credential credential = verifyIdentity(userId, admin, sessionId);
        JsonNode current = json.createObjectNode();
        if (workflowCode != null)
        {
            validateWorkflowCode(workflowCode);
            current = nativeDag(projectCode, workflowCode, credential);
            if (!DolphinSchedulerDag.editable(current))
            {
                throw new ServiceException("此工作流只能在门户中查看，请使用原生工作台管理", 409);
            }
            if (input.version() == null || input.version() != current.path("workflowDefinition").path("version").intValue(-1))
            {
                throw new ServiceException("工作流版本已更新，请重新打开后再编辑", 409);
            }
        }
        var form = dagForm(input, current, projectCode, credential);
        var request = workflowCode == null
                ? client.post().uri("/projects/{code}/workflow-definition", projectCode)
                : client.put().uri("/projects/{code}/workflow-definition/{workflow}", projectCode, workflowCode);
        return recordWithCode(readData(request.contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form), credential),
                WORKFLOW_FIELDS);
    }

    private JsonNode nativeDag(String projectCode, String workflowCode, Credential credential)
    {
        return readData(client.get().uri("/projects/{code}/workflow-definition/{workflow}", projectCode, workflowCode),
                credential);
    }

    WorkflowAccess workflowAccess(long userId, boolean admin, String sessionId, String projectCode, String workflowCode,
            boolean requiresSession)
    {
        validateProjectCode(projectCode);
        validateWorkflowCode(workflowCode);
        if (requiresSession && (sessionId == null || sessionId.isBlank()))
        {
            throw new ServiceException("DolphinScheduler 会话尚未建立", 428);
        }
        Credential credential = verifyIdentity(userId, admin, sessionId);
        JsonNode definition = nativeDag(projectCode, workflowCode, credential).path("workflowDefinition");
        if (!projectCode.equals(definition.path("projectCode").asString(""))
                || !workflowCode.equals(definition.path("code").asString("")))
        {
            throw new ServiceException("工作流不属于当前项目", 404);
        }
        return new WorkflowAccess(projectCode, workflowCode, definition.path("releaseState").asString(""),
                definition.path("name").asString(""), credential);
    }

    void releaseWorkflow(WorkflowAccess workflow, String state)
    {
        validateReleaseState(state);
        readResultData(workflowForm(client.post().uri("/projects/{project}/workflow-definition/{code}/release",
                workflow.project(), workflow.code()), "releaseState", state), workflow.credential());
    }

    void copyWorkflow(WorkflowAccess workflow)
    {
        readResultData(workflowForm(client.post().uri("/projects/{project}/workflow-definition/batch-copy",
                workflow.project()), "codes", workflow.code(), "targetProjectCode", workflow.project()),
                workflow.credential());
    }

    ArrayNode runWorkflow(WorkflowAccess workflow, String strategy)
    {
        requireOnline(workflow);
        validateFailureStrategy(strategy);
        var form = new LinkedMultiValueMap<String, String>();
        form.set("workflowDefinitionCode", workflow.code());
        form.set("scheduleTime", "");
        form.set("failureStrategy", strategy);
        form.set("warningType", "NONE");
        form.set("workflowInstancePriority", "MEDIUM");
        applyWorkflowPreferences(form, workflow.project(), workflow.credential());
        JsonNode ids = readResultData(client.post().uri("/projects/{project}/executors/start-workflow-instance",
                workflow.project()).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form), workflow.credential());
        if (!(ids instanceof ArrayNode instances) || instances.isEmpty()) throw malformedResponse();
        for (JsonNode id : instances)
        {
            if (!id.isIntegralNumber() || !id.canConvertToInt() || id.intValue() <= 0) throw malformedResponse();
        }
        return instances;
    }

    void deleteWorkflow(WorkflowAccess workflow, String confirmedName)
    {
        if (workflow.name().isBlank() || !workflow.name().equals(confirmedName))
        {
            throw DolphinSchedulerDag.invalid("请输入与当前工作流完全一致的名称");
        }
        if (!"OFFLINE".equals(workflow.state()))
        {
            throw new ServiceException("请先下线工作流", 409);
        }
        int pageNo = 1;
        while (true)
        {
            JsonNode page = readData(client.get().uri("/projects/{project}/workflow-instances"
                    + "?workflowDefinitionCode={code}&pageNo={page}&pageSize=100",
                    workflow.project(), workflow.code(), pageNo), workflow.credential());
            JsonNode instances = page.path("totalList");
            if (!instances.isArray() || !page.path("total").isIntegralNumber()) throw malformedResponse();
            for (JsonNode instance : instances)
            {
                if (!FINISHED_WORKFLOW_STATES.contains(instance.path("state").asString("")))
                {
                    throw new ServiceException("该工作流有尚未结束的实例，暂不能删除", 409);
                }
            }
            if (instances.isEmpty() || pageNo * 100L >= page.path("total").longValue()) break;
            pageNo++;
        }
        readResultData(client.delete().uri("/projects/{project}/workflow-definition/{code}",
                workflow.project(), workflow.code()), workflow.credential());
    }

    ObjectNode workflowSchedule(WorkflowAccess workflow)
    {
        JsonNode schedule = findSchedule(workflow);
        return schedule == null ? null : selectFields(schedule, SCHEDULE_FIELDS).put("workflowReleaseState", workflow.state());
    }

    ObjectNode projectSchedules(long userId, boolean admin, String sessionId, String projectCode, int pageNo,
            int pageSize, String search)
    {
        validateProjectCode(projectCode);
        Credential credential = verifyIdentity(userId, admin, sessionId);
        return pageWithWorkflowCode(nativeSchedules(projectCode, "0", pageNo, pageSize, search, credential), SCHEDULE_FIELDS);
    }

    ArrayNode previewSchedule(WorkflowAccess workflow, ScheduleInput input)
    {
        JsonNode dates = readResultData(workflowForm(client.post().uri("/projects/{project}/schedules/preview",
                workflow.project()), "schedule", scheduleExpression(input)), workflow.credential());
        if (!(dates instanceof ArrayNode values)) throw malformedResponse();
        return values;
    }

    ObjectNode saveSchedule(WorkflowAccess workflow, ScheduleInput input)
    {
        String schedule = scheduleExpression(input);
        JsonNode current = findSchedule(workflow);
        Integer currentId = current == null ? null : current.path("id").intValue();
        if (!java.util.Objects.equals(input.id(), currentId))
        {
            throw new ServiceException("定时配置已变化，请重新打开后再操作", 409);
        }
        if (current == null) requireOnline(workflow);
        else requireOfflineSchedule(current);
        var form = new LinkedMultiValueMap<String, String>();
        form.add("schedule", schedule);
        form.add("failureStrategy", input.failureStrategy());
        if (current == null)
        {
            form.add("workflowDefinitionCode", workflow.code());
            applyWorkflowPreferences(form, workflow.project(), workflow.credential());
        }
        else
        {
            for (String key : List.of("workerGroup", "tenantCode", "environmentCode", "warningType",
                    "warningGroupId", "workflowInstancePriority"))
            {
                JsonNode value = current.path(key);
                if (value.isTextual() || value.isIntegralNumber()) form.add(key, value.asString());
            }
        }
        var request = current == null ? client.post().uri("/projects/{project}/schedules", workflow.project())
                : client.put().uri("/projects/{project}/schedules/{id}", workflow.project(), currentId);
        return selectFields(readData(request.contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form),
                workflow.credential()), SCHEDULE_FIELDS).put("workflowReleaseState", workflow.state());
    }

    void releaseSchedule(WorkflowAccess workflow, int id, String state)
    {
        validateReleaseState(state);
        if ("ONLINE".equals(state)) requireOnline(workflow);
        requireSchedule(workflow, id);
        readResultData(client.post().uri("/projects/{project}/schedules/{id}/{state}", workflow.project(), id,
                "ONLINE".equals(state) ? "online" : "offline"), workflow.credential());
    }

    void deleteSchedule(WorkflowAccess workflow, int id)
    {
        requireOfflineSchedule(requireSchedule(workflow, id));
        readResultData(client.delete().uri("/projects/{project}/schedules/{id}", workflow.project(), id),
                workflow.credential());
    }

    private JsonNode findSchedule(WorkflowAccess workflow)
    {
        JsonNode result = nativeSchedules(workflow.project(), workflow.code(), 1, 2, null, workflow.credential())
                .path("totalList");
        if (!result.isArray() || result.size() > 1) throw malformedResponse();
        if (result.isEmpty()) return null;
        JsonNode schedule = result.path(0);
        if (!workflow.code().equals(schedule.path("workflowDefinitionCode").asString(""))
                || !schedule.path("id").isIntegralNumber() || schedule.path("id").intValue(-1) < 1)
        {
            throw malformedResponse();
        }
        return schedule;
    }

    private JsonNode nativeSchedules(String project, String code, int pageNo, int pageSize, String search, Credential credential)
    {
        return readData(client.get().uri("/projects/{project}/schedules"
                + "?workflowDefinitionCode={code}&pageNo={pageNo}&pageSize={pageSize}&searchVal={search}",
                project, code, Math.max(1, pageNo), boundPageSize(pageSize), search == null ? "" : search), credential);
    }

    private JsonNode requireSchedule(WorkflowAccess workflow, int id)
    {
        JsonNode schedule = findSchedule(workflow);
        if (schedule == null || schedule.path("id").intValue() != id)
        {
            throw new ServiceException("定时配置已变化，请重新打开后再操作", 409);
        }
        return schedule;
    }

    private String scheduleExpression(ScheduleInput input)
    {
        try
        {
            if (!input.startTime().matches("[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}")
                    || !input.endTime().matches("[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}")
                    || !LocalDateTime.parse(input.startTime().replace(' ', 'T'))
                            .isBefore(LocalDateTime.parse(input.endTime().replace(' ', 'T'))))
            {
                throw DolphinSchedulerDag.invalid("开始时间必须早于结束时间");
            }
            ZoneId.of(input.timezoneId());
        }
        catch (DateTimeException | NullPointerException ex)
        {
            throw DolphinSchedulerDag.invalid("请填写有效的起止时间和时区");
        }
        if (input.crontab() == null || input.crontab().isBlank() || input.crontab().length() > 120
                || input.missedFirePolicy() == null
                || !Set.of("SKIP_MISSED", "FIRE_ONCE_NOW", "FIRE_ALL_MISSED").contains(input.missedFirePolicy()))
        {
            throw DolphinSchedulerDag.invalid("请填写 Cron 表达式并选择漏调度策略");
        }
        validateFailureStrategy(input.failureStrategy());
        return json.createObjectNode().put("startTime", input.startTime()).put("endTime", input.endTime())
                .put("timezoneId", input.timezoneId()).put("crontab", input.crontab().strip())
                .put("missedFirePolicy", input.missedFirePolicy()).toString();
    }

    private static RestClient.RequestHeadersSpec<?> workflowForm(RestClient.RequestBodySpec request, String... fields)
    {
        var form = new LinkedMultiValueMap<String, String>();
        for (int i = 0; i < fields.length; i += 2) form.add(fields[i], fields[i + 1]);
        return request.contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form);
    }

    private static void requireOnline(WorkflowAccess workflow)
    {
        if (!"ONLINE".equals(workflow.state())) throw new ServiceException("请先上线工作流", 409);
    }

    private static void requireOfflineSchedule(JsonNode schedule)
    {
        if (!"OFFLINE".equals(schedule.path("releaseState").asString("")))
            throw new ServiceException("请先下线定时", 409);
    }

    private static void validateReleaseState(String state)
    {
        if (!"ONLINE".equals(state) && !"OFFLINE".equals(state))
            throw DolphinSchedulerDag.invalid("无效的发布状态");
    }

    private static void validateFailureStrategy(String strategy)
    {
        if (!"END".equals(strategy) && !"CONTINUE".equals(strategy))
            throw DolphinSchedulerDag.invalid("无效的失败策略");
    }

    record WorkflowAccess(String project, String code, String state, String name, Credential credential) {}
    public record ScheduleInput(Integer id, String crontab, String startTime, String endTime, String timezoneId,
            String missedFirePolicy, String failureStrategy) {}

    ArrayNode dagDatasources(long userId, boolean admin, String sessionId, String type)
    {
        return dagDatasources(type, verifyIdentity(userId, admin, sessionId));
    }

    private ArrayNode dagDatasources(String type, Credential credential)
    {
        if (!DolphinSchedulerTaskTypes.DATABASE_TYPES.contains(type))
        {
            throw DolphinSchedulerDag.invalid("不支持此 SQL 数据源类型");
        }
        JsonNode data = readResultData(client.get().uri("/datasources/list?type={type}", type), credential);
        if (!data.isArray()) throw malformedResponse();
        ArrayNode result = json.createArrayNode();
        for (JsonNode source : data)
        {
            if (source.path("id").isIntegralNumber() && source.path("name").isTextual())
            {
                result.addObject().put("id", source.path("id").intValue()).put("name", source.path("name").asString());
            }
        }
        return result;
    }

    private LinkedMultiValueMap<String, String> dagForm(DolphinSchedulerDag.Input input, JsonNode current,
            String projectCode, Credential credential)
    {
        Map<String, JsonNode> existing = new HashMap<>();
        for (JsonNode task : current.path("taskDefinitionList"))
        {
            existing.put(positiveCode(task.path("code")), task);
        }
        int newCount = 0;
        Map<String, Set<Integer>> allowedSources = new HashMap<>();
        for (DolphinSchedulerDag.Node node : input.nodes())
        {
            if (node.id().startsWith("new-")) newCount++;
            else if (!existing.containsKey(node.id())) throw DolphinSchedulerDag.invalid("任务编码不属于当前工作流");
            else if (!node.taskType().equals(existing.get(node.id()).path("taskType").asString("")))
            {
                throw DolphinSchedulerDag.invalid("已有节点不能修改任务类型");
            }
            if ("SQL".equals(node.taskType()))
            {
                Set<Integer> allowed = allowedSources.computeIfAbsent(node.datasourceType(), type -> {
                    Set<Integer> ids = new HashSet<>();
                    dagDatasources(type, credential).forEach(source -> ids.add(source.path("id").intValue()));
                    return ids;
                });
                if (!allowed.contains(node.datasourceId()))
                {
                    throw new ServiceException("SQL 数据源不可用或当前用户无权访问", 403);
                }
            }
        }
        JsonNode codes = json.createArrayNode();
        JsonNode preferences = json.createObjectNode();
        if (newCount > 0)
        {
            var generate = client.get().uri("/projects/{code}/task-definition/gen-task-codes?genNum={count}",
                    projectCode, newCount);
            codes = readResultData(generate, credential);
            if (!codes.isArray() || codes.size() != newCount) throw malformedResponse();
            preferences = enabledPreferences(projectCode, credential);
        }
        int nextCode = 0;
        Map<String, ObjectNode> tasks = new HashMap<>();
        var definitions = json.createArrayNode();
        var locations = json.createArrayNode();
        for (DolphinSchedulerDag.Node node : input.nodes())
        {
            boolean isNew = node.id().startsWith("new-");
            ObjectNode task = isNew
                    ? DolphinSchedulerDag.newTask(Long.parseLong(positiveCode(codes.path(nextCode++))), node.taskType())
                    : (ObjectNode) existing.get(node.id()).deepCopy();
            if (isNew) applyTaskPreferences(task, preferences);
            ObjectNode params = (ObjectNode) DolphinSchedulerDag.taskParams(task).deepCopy();
            DolphinSchedulerTaskTypes.apply(node, params, isNew);
            task.set("taskParams", params);
            task.put("name", node.name().strip());
            tasks.put(node.id(), task);
            definitions.add(task);
            locations.addObject().set("taskCode", task.path("code")).put("x", node.x()).put("y", node.y());
        }
        var relations = json.createArrayNode();
        Set<String> targets = new HashSet<>();
        for (DolphinSchedulerDag.Edge edge : input.edges())
        {
            targets.add(edge.target());
            relations.add(relation(tasks.get(edge.source()), tasks.get(edge.target()), current));
        }
        for (DolphinSchedulerDag.Node node : input.nodes())
        {
            if (!targets.contains(node.id())) relations.add(relation(null, tasks.get(node.id()), current));
        }
        var form = new LinkedMultiValueMap<String, String>();
        form.add("name", input.name().strip());
        form.add("description", input.description() == null ? "" : input.description());
        form.add("taskDefinitionJson", definitions.toString());
        form.add("taskRelationJson", relations.toString());
        form.add("locations", locations.toString());
        JsonNode definition = current.path("workflowDefinition");
        if (definition.isObject())
        {
            JsonNode globals = definition.path("globalParams");
            form.add("globalParams", globals.isArray() ? globals.toString() : globals.asString("[]"));
            form.add("timeout", definition.path("timeout").asString("0"));
            form.add("executionType", definition.path("executionType").asString("PARALLEL"));
        }
        return form;
    }

    private ObjectNode relation(ObjectNode source, ObjectNode target, JsonNode current)
    {
        long sourceCode = source == null ? 0 : Long.parseLong(positiveCode(source.path("code")));
        long targetCode = Long.parseLong(positiveCode(target.path("code")));
        for (JsonNode existing : current.path("workflowTaskRelationList"))
        {
            if (Long.toString(sourceCode).equals(existing.path("preTaskCode").asString(""))
                    && Long.toString(targetCode).equals(existing.path("postTaskCode").asString("")))
            {
                return (ObjectNode) existing.deepCopy();
            }
        }
        ObjectNode relation = json.createObjectNode().put("name", "").put("preTaskCode", sourceCode)
                .put("preTaskVersion", source == null ? 0 : source.path("version").intValue(0))
                .put("postTaskCode", targetCode).put("postTaskVersion", target.path("version").intValue(0))
                .put("conditionType", "NONE");
        relation.putObject("conditionParams");
        return relation;
    }

    private static void validateWorkflowCode(String code)
    {
        if (!validCode(code)) throw DolphinSchedulerDag.invalid("工作流编码无效");
    }

    ObjectNode workflowInstances(long userId, boolean admin, String projectCode, int pageNo, int pageSize)
    {
        return workflowInstances(userId, admin, null, projectCode, pageNo, pageSize);
    }

    ObjectNode workflowInstances(long userId, boolean admin, String sessionId, String projectCode, int pageNo,
            int pageSize)
    {
        return workflowInstances(userId, admin, sessionId, projectCode, pageNo, pageSize, null, null, null);
    }

    ObjectNode workflowInstances(long userId, boolean admin, String sessionId, String projectCode, int pageNo,
            int pageSize, String workflowCode, String search, String state)
    {
        validateProjectCode(projectCode);
        if (workflowCode != null) validateWorkflowCode(workflowCode);
        if (state != null && !WORKFLOW_STATES.contains(state)) throw DolphinSchedulerDag.invalid("无效的实例状态");
        Credential credential = verifyIdentity(userId, admin, sessionId);
        var request = client.get().uri(builder -> {
            builder.path("/projects/{project}/workflow-instances")
                    .queryParam("pageNo", Math.max(1, pageNo)).queryParam("pageSize", boundPageSize(pageSize));
            Map<String, String> values = new HashMap<>();
            values.put("project", projectCode);
            if (workflowCode != null) builder.queryParam("workflowDefinitionCode", workflowCode);
            if (state != null) builder.queryParam("stateType", state);
            if (search != null)
            {
                builder.queryParam("searchVal", "{search}");
                values.put("search", search);
            }
            return builder.build(values);
        });
        return pageWithWorkflowCode(readData(request, credential), INSTANCE_FIELDS);
    }

    InstanceAccess instanceAccess(long userId, boolean admin, String sessionId, String projectCode, int id, boolean write)
    {
        validateProjectCode(projectCode);
        if (id < 1) throw DolphinSchedulerDag.invalid("无效的工作流实例编号");
        if (write && (sessionId == null || sessionId.isBlank()))
            throw new ServiceException("DolphinScheduler 会话尚未建立", 428);
        Credential credential = verifyIdentity(userId, admin, sessionId);
        JsonNode data = readData(client.get().uri("/projects/{project}/workflow-instances/{id}", projectCode, id), credential);
        if (!projectCode.equals(data.path("projectCode").asString("")) || data.path("id").intValue(-1) != id)
            throw new ServiceException("工作流实例不属于当前项目", 404);
        return new InstanceAccess(projectCode, id, data, credential);
    }

    ObjectNode instanceDag(InstanceAccess instance)
    {
        JsonNode data = instance.data().path("dagData");
        return projectDag(data, FINISHED_WORKFLOW_STATES.contains(instance.state()) && DolphinSchedulerDag.compatible(data))
                .put("version", instance.data().path("workflowDefinitionVersion").intValue(-1));
    }

    ObjectNode saveInstanceDag(InstanceAccess instance, DolphinSchedulerDag.Input input)
    {
        JsonNode dag = instance.data().path("dagData");
        if (!FINISHED_WORKFLOW_STATES.contains(instance.state()) || !DolphinSchedulerDag.compatible(dag))
            throw new ServiceException("当前实例只能查看，不能编辑", 409);
        if (input.version() == null || input.version() != instance.data().path("workflowDefinitionVersion").intValue(-1))
            throw new ServiceException("实例版本已变化，请重新打开", 409);
        DolphinSchedulerDag.validate(input);
        var form = dagForm(input, dag, instance.project(), instance.credential());
        form.remove("name");
        form.remove("description");
        form.remove("executionType");
        JsonNode globals = instance.data().path("globalParams");
        if (globals.isArray()) form.set("globalParams", globals.toString());
        else if (globals.isTextual()) form.set("globalParams", globals.asString());
        if (instance.data().path("timeout").isIntegralNumber())
            form.set("timeout", instance.data().path("timeout").asString());
        form.add("syncDefine", "false");
        var request = client.put().uri("/projects/{project}/workflow-instances/{id}", instance.project(), instance.id())
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form);
        return recordWithCode(readData(request, instance.credential()), WORKFLOW_FIELDS);
    }

    void controlInstance(InstanceAccess instance, String action)
    {
        if (action == null) throw DolphinSchedulerDag.invalid("无效的实例操作");
        boolean allowed = switch (action)
        {
            case "REPEAT_RUNNING" -> FINISHED_WORKFLOW_STATES.contains(instance.state());
            case "START_FAILURE_TASK_PROCESS" -> "FAILURE".equals(instance.state());
            case "RECOVER_SUSPENDED_PROCESS" -> "PAUSE".equals(instance.state()) || "STOP".equals(instance.state());
            case "PAUSE", "STOP" -> "RUNNING_EXECUTION".equals(instance.state());
            default -> throw DolphinSchedulerDag.invalid("无效的实例操作");
        };
        if (!allowed) throw new ServiceException("实例状态已变化，请刷新后再操作", 409);
        readResultData(workflowForm(client.post().uri("/projects/{project}/executors/execute", instance.project()),
                "workflowInstanceId", Integer.toString(instance.id()), "executeType", action), instance.credential());
    }

    void deleteInstance(InstanceAccess instance, String name)
    {
        if (name == null || !name.equals(instance.data().path("name").asString("")))
            throw DolphinSchedulerDag.invalid("请输入与当前实例完全一致的名称");
        if (!FINISHED_WORKFLOW_STATES.contains(instance.state()))
            throw new ServiceException("尚未结束的实例不能删除", 409);
        readResultData(client.delete().uri("/projects/{project}/workflow-instances/{id}", instance.project(), instance.id()),
                instance.credential());
    }

    record InstanceAccess(String project, int id, JsonNode data, Credential credential)
    {
        String state()
        {
            return data.path("state").asString("");
        }
    }

    ObjectNode taskLog(long userId, boolean admin, String sessionId, int taskInstanceId, int skipLineNum, int limit)
    {
        if (taskInstanceId < 1 || skipLineNum < 0 || limit < 1 || limit > 500 || skipLineNum > Integer.MAX_VALUE - limit)
        {
            throw new ServiceException("日志分段参数无效", 400);
        }
        if (sessionId == null || sessionId.isBlank())
        {
            throw new ServiceException("DolphinScheduler 会话尚未建立", 403);
        }
        Credential credential = verifyIdentity(userId, admin, sessionId);
        var request = client.get().uri(builder -> builder.path("/log/detail")
                .queryParam("taskInstanceId", taskInstanceId).queryParam("skipLineNum", skipLineNum)
                .queryParam("limit", limit).build());
        JsonNode data = readData(request, credential);
        String message = data.path("message").stringValue(null);
        if (message == null || message.length() > 262144 || !data.path("lineNum").isIntegralNumber()
                || !data.path("lineNum").canConvertToInt() || data.path("lineNum").intValue() < 0)
        {
            throw malformedResponse();
        }
        message = LOG_AUTHORIZATION.matcher(message).replaceAll("$1[REDACTED]");
        message = LOG_SECRET.matcher(message).replaceAll("$1[REDACTED]");
        return json.createObjectNode().put("lineNum", data.path("lineNum").intValue()).put("message", message);
    }

    void uploadResource(long userId, boolean admin, String sessionId, String name, byte[] content)
    {
        validateResourceName(name);
        if (content.length == 0 || content.length > MAX_RESOURCE_BYTES)
        {
            throw new ServiceException("文件大小必须介于 1 字节和 1 MiB 之间", 400);
        }
        Credential credential = resourceCredential(userId, admin, sessionId);
        var form = new LinkedMultiValueMap<String, Object>();
        form.add("type", "FILE");
        form.add("name", name);
        form.add("currentDir", resourceBase(credential));
        form.add("file", new ByteArrayResource(content)
        {
            @Override
            public String getFilename()
            {
                return name;
            }
        });
        readResultData(client.post().uri("/resources").contentType(MediaType.MULTIPART_FORM_DATA).body(form),
                credential);
    }

    byte[] downloadResource(long userId, boolean admin, String sessionId, String name)
    {
        validateResourceName(name);
        Credential credential = resourceCredential(userId, admin, sessionId);
        String path = resourceBase(credential).replaceAll("/+$", "") + "/" + name;
        try
        {
            return client.get().uri(builder -> builder.path("/resources/download")
                    .queryParam("fullName", "{path}").build(path)).header(credential.header(), credential.value())
                    .exchange((request, response) -> {
                        checkNativeStatus(response.getStatusCode().value());
                        MediaType type = response.getHeaders().getContentType();
                        if (type == null || !MediaType.APPLICATION_OCTET_STREAM.isCompatibleWith(type))
                        {
                            throw malformedResponse();
                        }
                        byte[] bytes = response.getBody().readNBytes(MAX_RESOURCE_BYTES + 1);
                        if (bytes.length > MAX_RESOURCE_BYTES)
                        {
                            throw new ServiceException("文件超过 1 MiB 下载上限", 413);
                        }
                        return bytes;
                    });
        }
        catch (RestClientException ex)
        {
            throw malformedResponse();
        }
    }

    private static void validateResourceName(String name)
    {
        if (name == null || !name.matches("[A-Za-z0-9][A-Za-z0-9_-]{0,95}\\.[A-Za-z0-9]{1,12}"))
        {
            throw new ServiceException("资源文件名无效", 400);
        }
    }

    private Credential resourceCredential(long userId, boolean admin, String sessionId)
    {
        if (sessionId == null || sessionId.isBlank())
        {
            throw new ServiceException("DolphinScheduler 会话尚未建立", 403);
        }
        return verifyIdentity(userId, admin, sessionId);
    }

    private String resourceBase(Credential credential)
    {
        JsonNode base = readResultData(client.get().uri("/resources/base-dir?type=FILE"), credential);
        String path = base.stringValue(null);
        if (path == null || path.isBlank() || path.length() > 2048)
        {
            throw malformedResponse();
        }
        return path;
    }

    boolean hasUserBinding(long userId)
    {
        JsonNode id = bindings.path(Long.toString(userId)).path("nativeUserId");
        return id.isIntegralNumber() && id.canConvertToInt() && id.intValue() >= 0;
    }


    record ProjectAccess(String code, Credential credential) {}
    public record ParameterInput(String name, String value, String dataType) {}
    public record TaskFilters(String taskName, String workflowInstanceName, Integer workflowInstanceId,
            String state, String executorName, String host, String startDate, String endDate, String executeType) {}

    private static final Set<String> PARAMETER_TYPES = Set.of("VARCHAR", "INTEGER", "LONG", "FLOAT", "DOUBLE",
            "DATE", "TIME", "TIMESTAMP", "BOOLEAN", "LIST", "FILE");
    private static final Set<String> PARAMETER_FIELDS = Set.of("paramName", "paramValue", "paramDataType",
            "createUser", "modifyUser", "createTime", "updateTime");
    private static final Set<String> TASK_FIELDS = Set.of("name", "taskType", "version", "description", "workerGroup",
            "taskPriority", "flag", "failRetryTimes", "failRetryInterval", "updateTime");
    private static final Set<String> TASK_INSTANCE_FIELDS = Set.of("id", "name", "workflowInstanceId", "workflowInstanceName",
            "taskType", "state", "submitTime", "startTime", "endTime", "duration", "retryTimes", "dryRun", "executorName",
            "host", "appLink", "taskExecuteType");
    private static final Set<String> PREFERENCE_FIELDS = Set.of("taskPriority", "tenant", "workerGroup", "environmentCode",
            "failRetryTimes", "failRetryInterval", "warningType", "alertGroups", "cpuQuota", "memoryMax",
            "timeoutFlag", "timeoutNotifyStrategy", "timeout");

    ProjectAccess projectAccess(long userId, boolean admin, String sessionId, String code, boolean write)
    {
        validateProjectCode(code);
        if (write && (sessionId == null || sessionId.isBlank()))
            throw new ServiceException("DolphinScheduler 会话尚未建立", 428);
        return new ProjectAccess(code, verifyIdentity(userId, admin, sessionId));
    }

    void deleteProject(ProjectAccess project, String confirmedName)
    {
        String name = readData(client.get().uri("/projects/{project}", project.code()), project.credential())
                .path("name").asString("");
        if (name.isBlank() || !name.equals(confirmedName))
        {
            throw DolphinSchedulerDag.invalid("请输入与当前项目完全一致的名称");
        }
        readResultData(client.delete().uri("/projects/{project}", project.code()), project.credential());
    }

    ObjectNode projectOverview(ProjectAccess project, String startDate, String endDate)
    {
        Credential credential = project.credential();
        ObjectNode result = json.createObjectNode();
        result.set("project", project(readData(client.get().uri("/projects/{project}", project.code()), credential)));
        result.set("workflows", projectAnalysis(project, "workflow-state-count", "workflowInstanceStatusCounts", startDate, endDate));
        result.set("tasks", projectAnalysis(project, "task-state-count", "taskInstanceStatusCounts", startDate, endDate));
        result.set("definitions", projectAnalysis(project, "define-user-count", "userList", null, null));
        return result;
    }

    private ArrayNode projectAnalysis(ProjectAccess project, String endpoint, String field, String startDate, String endDate)
    {
        JsonNode data = readData(client.get().uri(builder -> builder.path("/projects/analysis/" + endpoint)
                .queryParam("projectCode", project.code()).queryParamIfPresent("startDate", java.util.Optional.ofNullable(startDate))
                .queryParamIfPresent("endDate", java.util.Optional.ofNullable(endDate)).build()), project.credential()).path(field);
        ArrayNode result = json.createArrayNode();
        if (data.isNull() || data.isMissingNode()) return result;
        if (!data.isArray()) throw malformedResponse();
        for (JsonNode row : data) result.add(selectFields(row, Set.of("state", "userName", "count")));
        return result;
    }

    ObjectNode projectParameters(ProjectAccess project, int pageNo, int pageSize, String search, String type)
    {
        var request = client.get().uri(builder -> builder.path("/projects/{project}/project-parameter")
                .queryParam("pageNo", Math.max(pageNo, 1)).queryParam("pageSize", boundPageSize(pageSize))
                .queryParamIfPresent("searchVal", java.util.Optional.ofNullable(search))
                .queryParamIfPresent("projectParameterDataType", java.util.Optional.ofNullable(type)).build(project.code()));
        return page(readData(request, project.credential()), PARAMETER_FIELDS, true);
    }

    void saveProjectParameter(ProjectAccess project, String code, ParameterInput input)
    {
        if (input.name() == null || input.name().isBlank() || input.name().length() > 100
                || input.value() == null || input.value().length() > 8192 || input.dataType() == null
                || !PARAMETER_TYPES.contains(input.dataType()))
            throw DolphinSchedulerDag.invalid("项目参数名称、值或类型无效");
        RestClient.RequestBodySpec request;
        if (code == null)
            request = client.post().uri("/projects/{project}/project-parameter", project.code());
        else
        {
            validateWorkflowCode(code);
            request = client.put().uri("/projects/{project}/project-parameter/{code}", project.code(), code);
        }
        readResultData(workflowForm(request, "projectParameterName", input.name().trim(),
                "projectParameterValue", input.value(), "projectParameterDataType", input.dataType()), project.credential());
    }

    void deleteProjectParameter(ProjectAccess project, String code)
    {
        validateWorkflowCode(code);
        readResultData(workflowForm(client.post().uri("/projects/{project}/project-parameter/delete", project.code()),
                "code", code), project.credential());
    }

    ObjectNode projectPreferences(ProjectAccess project)
    {
        JsonNode data = readResultData(client.get().uri("/projects/{project}/project-preference", project.code()), project.credential());
        ObjectNode result = json.createObjectNode();
        result.put("state", data == null ? 0 : data.path("state").intValue(0));
        ObjectNode preferences = result.putObject("preferences");
        if (data != null && data.path("preferences").isTextual())
        {
            try
            {
                JsonNode parsed = json.readTree(data.path("preferences").asString());
                if (parsed == null || !parsed.isObject()) throw malformedResponse();
                preferences.setAll((ObjectNode) parsed);
                JsonNode environment = preferences.path("environmentCode");
                if (environment.isIntegralNumber()) preferences.put("environmentCode", environment.asString());
            }
            catch (tools.jackson.core.JacksonException ex)
            {
                throw malformedResponse();
            }
        }
        return result;
    }

    void saveProjectPreferences(ProjectAccess project, JsonNode input)
    {
        if (!input.isObject() || input.toString().length() > 8192)
            throw DolphinSchedulerDag.invalid("项目偏好配置无效");
        ObjectNode merged = (ObjectNode) projectPreferences(project).path("preferences");
        for (String field : PREFERENCE_FIELDS)
        {
            if (input.has(field)) merged.set(field, input.get(field));
        }
        JsonNode environment = merged.path("environmentCode");
        if (environment.isTextual())
        {
            if (!validCode(environment.asString()) && !"-1".equals(environment.asString()))
                throw DolphinSchedulerDag.invalid("环境编码无效");
            merged.put("environmentCode", Long.parseLong(environment.asString()));
        }
        readResultData(workflowForm(client.put().uri("/projects/{project}/project-preference", project.code()),
                "projectPreferences", merged.toString()), project.credential());
    }

    void setProjectPreferenceState(ProjectAccess project, boolean enabled)
    {
        readResultData(workflowForm(client.post().uri("/projects/{project}/project-preference", project.code()),
                "state", enabled ? "1" : "0"), project.credential());
    }

    private JsonNode enabledPreferences(String code, Credential credential)
    {
        JsonNode result = projectPreferences(new ProjectAccess(code, credential));
        return result.path("state").intValue(0) == 1 ? result.path("preferences") : json.createObjectNode();
    }

    private void applyWorkflowPreferences(LinkedMultiValueMap<String, String> form, String code, Credential credential)
    {
        JsonNode preferences = enabledPreferences(code, credential);
        Map<String, String> fields = Map.of("taskPriority", "workflowInstancePriority", "warningType", "warningType",
                "alertGroups", "warningGroupId", "workerGroup", "workerGroup", "tenant", "tenantCode",
                "environmentCode", "environmentCode");
        fields.forEach((key, target) -> {
            JsonNode value = preferences.path(key);
            if (value.isIntegralNumber() || (value.isTextual() && !value.asString().isBlank()))
                form.set(target, value.asString());
        });
    }

    private void applyTaskPreferences(ObjectNode task, JsonNode preferences)
    {
        for (String key : List.of("taskPriority", "workerGroup"))
        {
            JsonNode value = preferences.path(key);
            if (value.isTextual() && !value.asString().isBlank()) task.set(key, value);
        }
        for (String key : List.of("failRetryTimes", "failRetryInterval", "cpuQuota", "memoryMax"))
        {
            JsonNode value = preferences.path(key);
            if (value.isIntegralNumber() && value.canConvertToInt()) task.set(key, value);
        }
        String environment = preferences.path("environmentCode").asString("");
        if (validCode(environment) || "-1".equals(environment)) task.put("environmentCode", Long.parseLong(environment));
        if (preferences.path("timeoutFlag").booleanValue(false) && preferences.path("timeout").intValue(0) > 0)
        {
            boolean warn = false;
            boolean fail = false;
            for (JsonNode strategy : preferences.path("timeoutNotifyStrategy"))
            {
                warn |= "WARN".equals(strategy.asString());
                fail |= "FAILED".equals(strategy.asString());
            }
            task.put("timeoutFlag", "OPEN").put("timeout", preferences.path("timeout").intValue())
                    .put("timeoutNotifyStrategy", warn && fail ? "WARNFAILED" : fail ? "FAILED" : "WARN");
        }
    }

    ArrayNode workflowTasks(ProjectAccess project, String workflow)
    {
        validateWorkflowCode(workflow);
        JsonNode tasks = nativeDag(project.code(), workflow, project.credential()).path("taskDefinitionList");
        if (!tasks.isArray()) throw malformedResponse();
        ArrayNode result = json.createArrayNode();
        for (JsonNode task : tasks) result.add(recordWithCode(task, TASK_FIELDS));
        return result;
    }

    ObjectNode projectTaskInstances(ProjectAccess project, int pageNo, int pageSize, TaskFilters filters)
    {
        String executeType = filters.executeType() == null ? "BATCH" : filters.executeType();
        if (!Set.of("BATCH", "STREAM").contains(executeType)) throw DolphinSchedulerDag.invalid("任务运行类型无效");
        var request = client.get().uri(builder -> builder.path("/projects/{project}/task-instances")
                .queryParam("pageNo", Math.max(pageNo, 1)).queryParam("pageSize", boundPageSize(pageSize))
                .queryParam("taskExecuteType", executeType)
                .queryParamIfPresent("taskName", java.util.Optional.ofNullable(filters.taskName()))
                .queryParamIfPresent("workflowInstanceName", java.util.Optional.ofNullable(filters.workflowInstanceName()))
                .queryParamIfPresent("workflowInstanceId", java.util.Optional.ofNullable(filters.workflowInstanceId()))
                .queryParamIfPresent("stateType", java.util.Optional.ofNullable(filters.state()))
                .queryParamIfPresent("host", java.util.Optional.ofNullable(filters.host()))
                .queryParamIfPresent("executorName", java.util.Optional.ofNullable(filters.executorName()))
                .queryParamIfPresent("startDate", java.util.Optional.ofNullable(filters.startDate()))
                .queryParamIfPresent("endDate", java.util.Optional.ofNullable(filters.endDate())).build(project.code()));
        return page(readData(request, project.credential()), TASK_INSTANCE_FIELDS, false);
    }

    void forceTaskSuccess(ProjectAccess project, int id)
    {
        if (id < 1) throw DolphinSchedulerDag.invalid("无效的任务实例编号");
        readResultData(client.post().uri("/projects/{project}/task-instances/{id}/force-success", project.code(), id),
                project.credential());
    }

    void verifySession(long userId, boolean admin, String sessionId)
    {
        verifyIdentity(userId, admin, sessionId);
    }

    private Credential verifyIdentity(long userId, boolean admin, String sessionId)
    {
        if (client == null)
        {
            throw new ServiceException("DolphinScheduler 服务尚未配置", 503);
        }
        JsonNode binding = bindings.path(Long.toString(userId));
        String token = binding.path("token").stringValue(null);
        JsonNode expectedId = binding.path("nativeUserId");
        if (!hasUserBinding(userId))
        {
            throw new ServiceException("当前用户未绑定 DolphinScheduler 身份", 403);
        }
        if (sessionId == null && (token == null || token.isBlank()))
        {
            throw new ServiceException("DolphinScheduler 会话尚未建立", 428);
        }
        Credential credential = sessionId == null ? new Credential("token", token)
                : new Credential("sessionId", sessionId);
        JsonNode user;
        try
        {
            user = readData(client.get().uri("/users/get-user-info"), credential);
        }
        catch (ServiceException ex)
        {
            if (sessionId != null && Integer.valueOf(403).equals(ex.getCode()))
            {
                throw new ServiceException("DolphinScheduler 会话已过期", 428);
            }
            throw ex;
        }
        String userType = user.path("userType").stringValue("");
        boolean allowedType = "GENERAL_USER".equals(userType) || (admin && "ADMIN_USER".equals(userType));
        if (!user.path("id").isIntegralNumber() || !user.path("id").canConvertToInt()
                || user.path("id").intValue() != expectedId.intValue() || !allowedType)
        {
            throw new ServiceException("DolphinScheduler 身份绑定不匹配", 403);
        }
        return credential;
    }

    private JsonNode readData(RestClient.RequestHeadersSpec<?> request, Credential credential)
    {
        JsonNode data = readResultData(request, credential);
        if (!data.isObject())
        {
            throw malformedResponse();
        }
        return data;
    }

    private JsonNode readResultData(RestClient.RequestHeadersSpec<?> request, Credential credential)
    {
        try
        {
            JsonNode result = request.header(credential.header(), credential.value()).exchange((httpRequest, response) -> {
                checkNativeStatus(response.getStatusCode().value());
                byte[] body = response.getBody().readNBytes(MAX_RESPONSE_BYTES + 1);
                if (body.length > MAX_RESPONSE_BYTES)
                {
                    throw malformedResponse();
                }
                return json.readTree(new String(body, StandardCharsets.UTF_8));
            });
            if (result == null || !result.isObject() || !result.path("code").isIntegralNumber())
            {
                throw malformedResponse();
            }
            int code = result.path("code").intValue(-1);
            if (code == 10137)
            {
                throw new ServiceException("请先删除项目内的工作流定义", 409);
            }
            if (code == 30001 || code == 30002 || code == 30003)
            {
                throw new ServiceException("DolphinScheduler 拒绝了此操作", 403);
            }
            if (code == 10019)
            {
                throw new ServiceException("项目名称已存在", 409);
            }
            if (code == 10168)
            {
                throw new ServiceException("当前项目中已存在同名工作流", 409);
            }
            if (code == 50020)
            {
                throw DolphinSchedulerDag.invalid("DolphinScheduler 拒绝了节点参数，请核对该任务类型的原生配置");
            }
            if (code == 10140)
            {
                throw DolphinSchedulerDag.invalid("Cron 表达式无效，请使用 Quartz 格式");
            }
            if (code == 50003 || code == 50001 || code == 10018)
            {
                throw new ServiceException("项目或工作流不存在", 404);
            }
            if (code == 10023 || code == 50023 || code == 50004 || code == 10204 || code == 50006)
            {
                throw new ServiceException("当前工作流、实例或调度状态不允许此操作，请刷新后重试", 409);
            }
            if (code != 0)
            {
                throw new ServiceException("DolphinScheduler 拒绝了请求或数据不可用", 502);
            }
            return result.path("data");
        }
        catch (JacksonException | RestClientException ex)
        {
            throw malformedResponse();
        }
    }

    private static void checkNativeStatus(int status)
    {
        if (status == 401 || status == 403)
        {
            throw new ServiceException("DolphinScheduler 原生凭据失效或无权访问", 403);
        }
        if (status < 200 || status >= 300)
        {
            throw malformedResponse();
        }
    }

    private ObjectNode page(JsonNode nativePage, Set<String> fields, boolean withCode)
    {
        JsonNode records = nativePage.path("totalList");
        if (!records.isArray() || !nativePage.path("total").isIntegralNumber())
        {
            throw malformedResponse();
        }
        ObjectNode result = json.createObjectNode();
        for (String field : Set.of("total", "currentPage", "pageSize", "totalPage"))
        {
            if (nativePage.path(field).isIntegralNumber())
            {
                result.set(field, nativePage.get(field));
            }
        }
        var rows = result.putArray("totalList");
        for (JsonNode record : records)
        {
            if (!record.isObject())
            {
                throw malformedResponse();
            }
            rows.add(withCode ? recordWithCode(record, fields) : selectFields(record, fields));
        }
        return result;
    }

    private ObjectNode project(JsonNode record)
    {
        return recordWithCode(record, PROJECT_FIELDS);
    }

    private ObjectNode pageWithWorkflowCode(JsonNode nativePage, Set<String> fields)
    {
        ObjectNode result = page(nativePage, fields, false);
        var rows = result.withArray("totalList");
        int index = 0;
        for (JsonNode record : nativePage.path("totalList"))
        {
            JsonNode code = record.path("workflowDefinitionCode");
            if (!code.isMissingNode() && !code.isNull())
                ((ObjectNode) rows.path(index)).put("workflowDefinitionCode", positiveCode(code));
            index++;
        }
        return result;
    }

    private ObjectNode recordWithCode(JsonNode record, Set<String> fields)
    {
        return selectFields(record, fields).put("code", positiveCode(record.path("code")));
    }

    private static String positiveCode(JsonNode code)
    {
        String value = code.asString("");
        if (!(code.isIntegralNumber() || code.isTextual()) || !validCode(value))
        {
            throw malformedResponse();
        }
        return value;
    }

    private ObjectNode selectFields(JsonNode record, Set<String> fields)
    {
        ObjectNode row = json.createObjectNode();
        for (String field : fields)
        {
            JsonNode value = record.path(field);
            if (value.isTextual() || value.isIntegralNumber() || value.isNull())
            {
                row.set(field, value);
            }
        }
        return row;
    }

    private static JsonNode parseBindings(JsonMapper json, String value)
    {
        if (value.isBlank())
        {
            return json.createObjectNode();
        }
        try
        {
            JsonNode configured = json.readTree(value);
            if (configured != null && configured.isObject())
            {
                return configured;
            }
        }
        catch (JacksonException ex)
        {
            // Jackson parse errors can contain credential fragments.
        }
        throw new IllegalArgumentException("Invalid DolphinScheduler user bindings");
    }

    private static int boundPageSize(int size)
    {
        return Math.max(1, Math.min(size, 100));
    }

    private static void validateProjectCode(String value)
    {
        if (!validCode(value))
        {
            throw new ServiceException("项目编码无效", 400);
        }
    }

    private static boolean validCode(String value)
    {
        return value.matches("[1-9][0-9]{0,18}")
                && (value.length() < 19 || value.compareTo(Long.toString(Long.MAX_VALUE)) <= 0);
    }

    private static ServiceException malformedResponse()
    {
        return new ServiceException("DolphinScheduler 上游服务暂时不可用", 502);
    }

    private record Credential(String header, String value) {}
}
