package com.ruoyi.system.portal;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import com.ruoyi.common.core.exception.ServiceException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

public final class DolphinSchedulerDag
{
    private static final int MAX_NODES = 32;
    private static final int MAX_EDGES = 256;
    private static final JsonMapper JSON = JsonMapper.builder().build();

    public record Node(String id, String name, String script, double x, double y, String type,
            String url, String httpMethod, String httpBody, String datasourceType, Integer datasourceId,
            Integer sqlType, String deployMode, String taskParamsJson)
    {
        Node(String id, String name, String script, double x, double y)
        {
            this(id, name, script, x, y, "SHELL", null, null, null, null, null, null, null, null);
        }

        String taskType()
        {
            return type == null ? "SHELL" : type;
        }
    }

    public record Edge(String source, String target) {}

    public record Input(String name, String description, List<Node> nodes, List<Edge> edges, Integer version) {}

    static void validate(Input input)
    {
        if (!validName(input.name()) || (input.description() != null && input.description().length() > 255)
                || input.nodes() == null || input.nodes().isEmpty() || input.nodes().size() > MAX_NODES
                || input.edges() == null || input.edges().size() > MAX_EDGES)
        {
            throw invalid("请输入工作流名称，并添加 1 至 32 个任务和至多 256 条依赖");
        }
        Set<String> names = new HashSet<>();
        Map<String, Integer> incoming = new HashMap<>();
        Map<String, List<String>> outgoing = new HashMap<>();
        for (Node node : input.nodes())
        {
            if (node == null || node.id() == null || !node.id().matches("(?:new-[A-Za-z0-9-]{1,36}|[1-9][0-9]{0,18})")
                    || !validName(node.name()) || !names.add(node.name().strip())
                    || !validCoordinate(node.x()) || !validCoordinate(node.y())
                    || incoming.putIfAbsent(node.id(), 0) != null)
            {
                throw invalid("任务名称必须唯一，节点位置必须有效");
            }
            DolphinSchedulerTaskTypes.validate(node);
            outgoing.put(node.id(), new ArrayList<>());
        }
        Set<Edge> distinct = new HashSet<>();
        for (Edge edge : input.edges())
        {
            if (edge == null || !incoming.containsKey(edge.source()) || !incoming.containsKey(edge.target())
                    || edge.source().equals(edge.target()) || !distinct.add(edge))
            {
                throw invalid("任务依赖包含无效端点、自连接或重复连线");
            }
            outgoing.get(edge.source()).add(edge.target());
            incoming.compute(edge.target(), (id, count) -> count + 1);
        }
        var ready = new ArrayDeque<String>();
        incoming.forEach((id, count) -> {
            if (count == 0) ready.add(id);
        });
        int visited = 0;
        while (!ready.isEmpty())
        {
            visited++;
            for (String target : outgoing.get(ready.remove()))
            {
                if (incoming.compute(target, (id, count) -> count - 1) == 0) ready.add(target);
            }
        }
        if (visited != input.nodes().size())
        {
            throw invalid("任务依赖形成环路，请删除其中一条连线");
        }
    }

    private static boolean validName(String value)
    {
        return value != null && !value.isBlank() && value.strip().length() <= 100;
    }

    private static boolean validCoordinate(double coordinate)
    {
        return Double.isFinite(coordinate) && Math.abs(coordinate) <= 100000;
    }

    static boolean editable(JsonNode data)
    {
        return "OFFLINE".equals(data.path("workflowDefinition").path("releaseState").asString("")) && compatible(data);
    }

    static boolean compatible(JsonNode data)
    {
        JsonNode tasks = data.path("taskDefinitionList");
        JsonNode relations = data.path("workflowTaskRelationList");
        if (!tasks.isArray() || tasks.isEmpty() || tasks.size() > MAX_NODES
                || !relations.isArray() || relations.size() > MAX_EDGES)
        {
            return false;
        }
        for (JsonNode task : tasks)
        {
            if (!DolphinSchedulerTaskTypes.editable(task, taskParams(task))) return false;
        }
        for (JsonNode relation : relations)
        {
            if (!"NONE".equals(relation.path("conditionType").asString("NONE"))) return false;
        }
        return true;
    }

    static JsonNode taskParams(JsonNode task)
    {
        return structured(task.path("taskParams"));
    }

    static JsonNode structured(JsonNode value)
    {
        if (!value.isTextual()) return value;
        try
        {
            return JSON.readTree(value.asString());
        }
        catch (tools.jackson.core.JacksonException ex)
        {
            throw new ServiceException("DolphinScheduler 定义格式无法读取", 502);
        }
    }

    static ObjectNode newTask(long code, String type)
    {
        ObjectNode task = JSON.createObjectNode().put("code", code)
                .put("taskType", type).put("taskExecuteType", "BATCH").put("flag", "YES")
                .put("taskPriority", "MEDIUM").put("workerGroup", "default").put("environmentCode", -1)
                .put("failRetryInterval", 1).put("failRetryTimes", 0).put("delayTime", 0)
                .put("timeoutFlag", "CLOSE").put("timeout", 0).put("cpuQuota", -1).put("memoryMax", -1);
        ObjectNode params = task.putObject("taskParams");
        params.putArray("localParams");
        params.putArray("resourceList");
        return task;
    }

    static ServiceException invalid(String message)
    {
        return new ServiceException(message, 400);
    }
}
