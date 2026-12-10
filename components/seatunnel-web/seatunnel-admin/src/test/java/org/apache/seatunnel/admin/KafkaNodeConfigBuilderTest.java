package org.apache.seatunnel.admin;

import com.typesafe.config.Config;
import com.typesafe.config.ConfigFactory;
import org.apache.seatunnel.admin.builder.NonJdbcNodeConfigBuilder;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.communal.bean.vo.DataSourceVO;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class KafkaNodeConfigBuilderTest {

    private final NonJdbcNodeConfigBuilder builder = new NonJdbcNodeConfigBuilder();

    @Test
    void buildsJsonSchemaForKafkaSource() {
        Map<String, Object> extraParams = new LinkedHashMap<>();
        extraParams.put(
                "schema",
                "{\"order_id\":\"bigint\",\"customer_name\":\"string\","
                        + "\"amount\":\"decimal(10,2)\",\"event_time\":\"timestamp\"}");
        Config data = ConfigFactory.parseMap(Map.of(
                "sourceTable", "portal_realtime_orders",
                "startMode", "earliest",
                "format", "json",
                "extraParams", extraParams));

        Config config = builder.buildSource(DbType.KAFKA, dataSource(), data);

        assertEquals("portal_realtime_orders", config.getString("topic"));
        assertEquals("earliest", config.getString("start_mode"));
        assertEquals("json", config.getString("format"));
        assertEquals("bigint", config.getString("schema.fields.order_id"));
        assertEquals("string", config.getString("schema.fields.customer_name"));
        assertEquals("decimal(10,2)", config.getString("schema.fields.amount"));
        assertEquals("timestamp", config.getString("schema.fields.event_time"));
    }

    @Test
    void rejectsInvalidKafkaSchema() {
        Map<String, Object> extraParams = new LinkedHashMap<>();
        extraParams.put("schema", "{\"invalid field\":\"string\"}");
        Config data = ConfigFactory.parseMap(Map.of(
                "sourceTable", "portal_realtime_orders",
                "extraParams", extraParams));

        assertThrows(
                IllegalArgumentException.class,
                () -> builder.buildSource(DbType.KAFKA, dataSource(), data));
    }

    private DataSourceVO dataSource() {
        DataSourceVO dataSource = new DataSourceVO();
        dataSource.setConnectionParams(
                "{\"bootstrapServers\":\"kafka:9092\",\"securityProtocol\":\"PLAINTEXT\"}");
        return dataSource;
    }
}
