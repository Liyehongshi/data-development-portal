package org.apache.seatunnel.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.seatunnel.admin.dag.StreamDagAssembler;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class StreamDagAssemblerTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    void preservesSeparateKafkaTopicAndDorisTargetTable() throws Exception {
        String definition = """
                {
                  "source": {
                    "dbType": "KAFKA",
                    "connectorType": "Kafka",
                    "datasourceId": "101",
                    "pluginName": "Kafka",
                    "startMode": "earliest",
                    "stopMode": "never",
                    "schemaChange": "true",
                    "extraParams": [
                      {"key": "consumerGroup", "value": "portal-kafka-stream"},
                      {"key": "format", "value": "json"},
                      {"key": "schema", "value": "{\\"order_id\\":\\"bigint\\"}"}
                    ]
                  },
                  "target": {
                    "dbType": "DORIS",
                    "connectorType": "Doris",
                    "datasourceId": "202",
                    "pluginName": "Doris",
                    "tableName": "doris_orders",
                    "dataSaveMode": "APPEND_DATA",
                    "batchSize": "1000",
                    "schemaSaveMode": "CREATE_SCHEMA_WHEN_NOT_EXIST",
                    "enableUpsert": "true"
                  },
                  "tableMatch": {
                    "mode": "1",
                    "tables": ["portal_orders"]
                  }
                }
                """;

        JsonNode dag = MAPPER.readTree(StreamDagAssembler.assemble(definition, "STREAMING", 91001L));
        JsonNode sink = dag.path("nodes").get(1).path("data");

        assertEquals("doris_orders", sink.path("targetTable").asText());
        assertEquals("portal_orders", sink.path("table_list").get(0).asText());
    }
}
