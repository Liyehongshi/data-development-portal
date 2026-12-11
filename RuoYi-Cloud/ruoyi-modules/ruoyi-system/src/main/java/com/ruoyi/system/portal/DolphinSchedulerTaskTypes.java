package com.ruoyi.system.portal;

import java.net.URI;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

final class DolphinSchedulerTaskTypes
{
    static final Set<String> DATABASE_TYPES = Set.of("MYSQL", "POSTGRESQL", "DORIS", "CLICKHOUSE");
    private static final Set<String> HTTP_METHODS = Set.of("GET", "POST", "PUT", "DELETE");
    private static final Set<String> ENGINE_MODES = Set.of("client", "cluster");
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final List<Option> FORMS = List.of(new Option("SHELL", "Shell", "form"),
            new Option("PYTHON", "Python", "form"), new Option("HTTP", "HTTP", "form"),
            new Option("SQL", "SQL", "form"), new Option("SEATUNNEL", "SeaTunnel", "form"));
    // Batch plugins whose node parameters can be supplied through the native taskParams contract.
    private static final Set<String> JSON_TYPES = Set.of("ALIYUN_SERVERLESS_SPARK", "CHUNJUN",
            "DATA_FACTORY", "DATASYNC", "DATAX", "DINKY", "DMS", "DVC", "EMR", "EMR_SERVERLESS",
            "FLINK", "GRPC", "HIVECLI", "JAVA", "JUPYTER", "K8S", "KUBEFLOW", "LINKIS", "MLFLOW",
            "MR", "OPENMLDB", "PROCEDURE", "REMOTESHELL", "SAGEMAKER", "SPARK", "SQOOP", "ZEPPELIN");
    private static final List<Option> NATIVE = List.of(new Option("SUB_WORKFLOW", "子工作流", "native"),
            new Option("DEPENDENT", "跨工作流依赖", "native"), new Option("CONDITIONS", "条件", "native"),
            new Option("SWITCH", "Switch 分支", "native"), new Option("FLINK_STREAM", "Flink 流任务", "native"));

    public record Option(String type, String label, String mode) {}

    private DolphinSchedulerTaskTypes() {}

    static List<Option> catalog()
    {
        return Stream.concat(Stream.concat(FORMS.stream(),
                JSON_TYPES.stream().sorted().map(type -> new Option(type, type, "json"))), NATIVE.stream()).toList();
    }

    static void validate(DolphinSchedulerDag.Node node)
    {
        boolean valid = switch (node.taskType())
        {
            case "SHELL", "PYTHON" -> requiredText(node.script());
            case "HTTP" -> validHttpUrl(node.url()) && node.httpMethod() != null
                    && HTTP_METHODS.contains(node.httpMethod()) && optionalText(node.httpBody());
            case "SQL" -> requiredText(node.script()) && node.datasourceType() != null
                    && DATABASE_TYPES.contains(node.datasourceType()) && node.datasourceId() != null
                    && node.datasourceId() > 0 && node.sqlType() != null && (node.sqlType() == 0 || node.sqlType() == 1);
            case "SEATUNNEL" -> requiredText(node.script()) && node.deployMode() != null
                    && ENGINE_MODES.contains(node.deployMode());
            default -> {
                if (!JSON_TYPES.contains(node.taskType())) yield false;
                if (node.taskParamsJson() == null || node.taskParamsJson().isBlank()) yield !node.id().startsWith("new-");
                jsonParams(node.taskParamsJson());
                yield true;
            }
        };
        if (!valid) throw DolphinSchedulerDag.invalid("请检查 " + node.taskType() + " 节点的配置");
    }

    static boolean editable(JsonNode task, JsonNode params)
    {
        if (!params.isObject()) return false;
        return switch (task.path("taskType").asString(""))
        {
            case "SHELL", "PYTHON" -> true;
            case "HTTP" -> HTTP_METHODS.contains(params.path("httpMethod").asString("")) && validHttpUrl(params.path("url").asString(""));
            case "SQL" -> DATABASE_TYPES.contains(params.path("type").asString(""))
                    && "SCRIPT".equals(params.path("sqlSource").asString("SCRIPT"));
            case "SEATUNNEL" -> "seatunnel.sh".equals(params.path("startupScript").asString(""))
                    && params.path("useCustom").asBoolean(false)
                    && ENGINE_MODES.contains(params.path("deployMode").asString(""));
            default -> JSON_TYPES.contains(task.path("taskType").asString(""))
                    && "BATCH".equals(task.path("taskExecuteType").asString("BATCH"));
        };
    }

    static void project(String type, JsonNode params, ObjectNode node)
    {
        switch (type)
        {
            case "SHELL", "PYTHON" -> node.put("script", params.path("rawScript").asString(""));
            case "HTTP" -> node.put("url", params.path("url").asString(""))
                    .put("httpMethod", params.path("httpMethod").asString(""))
                    .put("httpBody", params.path("httpBody").asString(""));
            case "SQL" -> node.put("script", params.path("sql").asString(""))
                    .put("datasourceType", params.path("type").asString(""))
                    .put("datasourceId", params.path("datasource").intValue(0))
                    .put("sqlType", params.path("sqlType").asInt(0));
            case "SEATUNNEL" -> node.put("script", params.path("rawScript").asString(""))
                    .put("deployMode", params.path("deployMode").asString(""));
            default -> { }
        }
    }

    static void apply(DolphinSchedulerDag.Node node, ObjectNode params, boolean isNew)
    {
        switch (node.taskType())
        {
            case "SHELL", "PYTHON" -> params.put("rawScript", node.script());
            case "HTTP" -> {
                params.put("url", node.url().strip()).put("httpMethod", node.httpMethod())
                        .put("httpBody", node.httpBody() == null ? "" : node.httpBody());
                if (isNew)
                {
                    params.put("httpCheckCondition", "STATUS_CODE_DEFAULT").put("condition", "")
                            .put("connectTimeout", 60000).put("socketTimeout", 60000).putArray("httpParams");
                }
            }
            case "SQL" -> {
                params.put("sql", node.script()).put("type", node.datasourceType())
                        .put("datasource", node.datasourceId()).put("sqlType", node.sqlType());
                if (isNew)
                {
                    params.put("sqlSource", "SCRIPT").put("sendEmail", false);
                    params.putArray("preStatements");
                    params.putArray("postStatements");
                }
            }
            case "SEATUNNEL" -> {
                params.put("rawScript", node.script()).put("deployMode", node.deployMode());
                if (isNew) params.put("startupScript", "seatunnel.sh").put("useCustom", true).put("others", "");
            }
            default -> {
                if (node.taskParamsJson() != null && !node.taskParamsJson().isBlank())
                {
                    params.setAll(jsonParams(node.taskParamsJson()));
                }
            }
        }
    }

    private static ObjectNode jsonParams(String value)
    {
        if (value.length() <= 32768)
        {
            try
            {
                JsonNode parsed = JSON.readTree(value);
                if (parsed instanceof ObjectNode object) return object;
            }
            catch (JacksonException ex)
            {
                // Keep the caller's parameter values out of the error payload.
            }
        }
        throw DolphinSchedulerDag.invalid("原生任务参数必须是 JSON 对象，且最多 32768 字符");
    }

    private static boolean requiredText(String value)
    {
        return value != null && !value.isBlank() && optionalText(value);
    }

    private static boolean optionalText(String value)
    {
        return value == null || value.length() <= 16000;
    }

    private static boolean validHttpUrl(String value)
    {
        if (value == null || value.length() > 2048) return false;
        try
        {
            URI url = URI.create(value.strip());
            return url.getHost() != null && url.getUserInfo() == null
                    && ("http".equalsIgnoreCase(url.getScheme()) || "https".equalsIgnoreCase(url.getScheme()));
        }
        catch (IllegalArgumentException ex)
        {
            return false;
        }
    }
}
