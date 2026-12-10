package org.apache.seatunnel.admin.dag;


import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.extern.slf4j.Slf4j;

@Slf4j
public final class StreamDagAssembler {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final String FIELD_SOURCE = "source";
    private static final String FIELD_TARGET = "target";
    private static final String FIELD_TABLE_MATCH = "tableMatch";

    private StreamDagAssembler() {
    }

    public static String assemble(String definitionJson, String jobMode, Long clientId) {
        try {
            return doAssemble(definitionJson, jobMode, clientId);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            log.error("Assemble whole-sync DAG failed", e);
            throw new IllegalStateException("Assemble whole-sync DAG failed", e);
        }
    }

    private static String doAssemble(String definitionJson, String jobMode, Long clientId)
            throws Exception {

        JsonNode root = MAPPER.readTree(definitionJson);

        long ts = System.currentTimeMillis();
        String sourceId = "source-" + ts;
        String sinkId = "sink-" + ts;

        ArrayNode nodes = MAPPER.createArrayNode();
        ObjectNode sourceNode =
                (ObjectNode) new SourceNodeBuilder().build(root, sourceId, jobMode);
        if (clientId != null) {
            ((ObjectNode) sourceNode.get("data")).put("clientId", clientId);
        }
        nodes.add(sourceNode);
        nodes.add(new SinkNodeBuilder().build(root, sinkId, jobMode));

        ArrayNode edges = MAPPER.createArrayNode();
        edges.add(EdgeBuilder.build(sourceId, sinkId));

        ObjectNode dag = MAPPER.createObjectNode();
        dag.set("nodes", nodes);
        dag.set("edges", edges);

        return MAPPER.writeValueAsString(dag);
    }

    /* ====================== common ====================== */

    private static JsonNode requireNode(JsonNode parent, String fieldName) {
        JsonNode node = parent.get(fieldName);
        if (node == null || node.isNull()) {
            throw new IllegalArgumentException(
                    "Required node '" + fieldName + "' is missing"
            );
        }
        return node;
    }

    private static String requireText(JsonNode node, String fieldName) {
        JsonNode valueNode = node.get(fieldName);
        if (valueNode == null || valueNode.asText().trim().isEmpty()) {
            throw new IllegalArgumentException(
                    "Required field '" + fieldName + "' is empty"
            );
        }
        return valueNode.asText();
    }

    private static void appendExtraParams(
            ObjectNode data,
            JsonNode parentNode,
            String nodeType
    ) {
        JsonNode extraParams = parentNode.get("extraParams");

        if (extraParams == null || !extraParams.isArray()) {
            return;
        }

        ObjectNode paramsObject = MAPPER.createObjectNode();

        for (JsonNode param : extraParams) {
            String key = requireText(param, "key");
            String value = requireText(param, "value");

            paramsObject.put(key, value);
        }

        data.set("extraParams", paramsObject);
    }

    /* ====================== abstract builder ====================== */

    abstract static class AbstractNodeBuilder {

        abstract String nodeType();

        abstract JsonNode extractNode(JsonNode root);

        abstract void fillCustomFields(ObjectNode data, JsonNode node);

        ObjectNode build(JsonNode root, String nodeId, String jobMode) {

            JsonNode tableMatch = requireNode(root, FIELD_TABLE_MATCH);
            JsonNode nodeData = extractNode(root);

            ObjectNode node = MAPPER.createObjectNode();
            node.put("id", nodeId);

            ObjectNode data = MAPPER.createObjectNode();

            data.put("nodeType", nodeType());
            data.put("dbType", requireText(nodeData, "dbType"));
            data.put("connectorType", requireText(nodeData, "connectorType"));
            data.put("mode", requireText(tableMatch, "mode"));
            data.put("jobMode", jobMode);
            data.put("wholeSync", true);
            data.put("pluginName", requireText(nodeData, "pluginName"));
            data.put("keyword", tableMatch.path("keyword").asText(""));
            JsonNode tables = tableMatch.get("tables");
            if (tables != null && tables.isArray()) {
                data.set("table_list", tables);
            }

            fillCustomFields(data, nodeData);

            appendExtraParams(data, nodeData, nodeType());

            node.set("data", data);
            return node;
        }
    }

    /* ====================== source ====================== */

    static class SourceNodeBuilder extends AbstractNodeBuilder {

        @Override
        String nodeType() {
            return "source";
        }

        @Override
        JsonNode extractNode(JsonNode root) {
            return requireNode(root, FIELD_SOURCE);
        }

        @Override
        void fillCustomFields(ObjectNode data, JsonNode source) {
            data.put("sourceId", requireText(source, "datasourceId"));
            String startupMode = source.path("startupMode")
                    .asText(source.path("startMode").asText());
            data.put("startMode", startupMode);
            data.put("startupMode", startupMode);
            data.put("stopMode", source.path("stopMode").asText());
            data.put("schemaChange", source.path("schemaChange").asText());
        }
    }

    /* ====================== sink ====================== */

    static class SinkNodeBuilder extends AbstractNodeBuilder {

        @Override
        String nodeType() {
            return "sink";
        }

        @Override
        JsonNode extractNode(JsonNode root) {
            return requireNode(root, FIELD_TARGET);
        }

        @Override
        void fillCustomFields(ObjectNode data, JsonNode target) {
            data.put("sinkId", requireText(target, "datasourceId"));
            String targetTable = target.path("tableName").asText(target.path("table").asText(""));
            if (!targetTable.isBlank()) {
                data.put("targetTable", targetTable);
            }
            data.put("dataSaveMode", target.path("dataSaveMode").asText());
            data.put("batchSize", target.path("batchSize").asText());
            data.put("exactlyOnce", target.path("exactlyOnce").asText());
            data.put("schemaSaveMode", target.path("schemaSaveMode").asText());
            data.put("enableUpsert", target.path("enableUpsert").asText());
        }
    }

    /* ====================== edge ====================== */

    static class EdgeBuilder {

        static ObjectNode build(String sourceId, String sinkId) {
            ObjectNode edge = MAPPER.createObjectNode();
            edge.put("id", "edge-" + sourceId + "-" + sinkId);
            edge.put("source", sourceId);
            edge.put("target", sinkId);
            return edge;
        }
    }
}
