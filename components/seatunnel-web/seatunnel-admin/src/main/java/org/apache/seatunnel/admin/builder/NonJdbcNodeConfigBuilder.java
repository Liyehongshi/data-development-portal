package org.apache.seatunnel.admin.builder;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONArray;
import com.alibaba.fastjson.JSONObject;
import com.typesafe.config.Config;
import com.typesafe.config.ConfigFactory;
import com.typesafe.config.ConfigValueFactory;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.communal.bean.vo.DataSourceVO;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
public class NonJdbcNodeConfigBuilder {

    public boolean supports(DbType dbType) {
        return dbType == DbType.KAFKA || dbType == DbType.MONGO || dbType == DbType.REDIS;
    }

    public Config buildSource(DbType dbType, DataSourceVO dataSource, Config data) {
        JSONObject connection = JSON.parseObject(dataSource.getConnectionParams());
        return switch (dbType) {
            case KAFKA -> kafkaSource(connection, data);
            case MONGO -> mongoSource(connection, data);
            case REDIS -> redisSource(connection, data);
            default -> throw new IllegalArgumentException("Unsupported non-JDBC source: " + dbType);
        };
    }

    public Config buildSink(DbType dbType, DataSourceVO dataSource, Config data) {
        JSONObject connection = JSON.parseObject(dataSource.getConnectionParams());
        return switch (dbType) {
            case KAFKA -> kafkaSink(connection, data);
            case MONGO -> mongoSink(connection, data);
            case REDIS -> redisSink(connection, data);
            default -> throw new IllegalArgumentException("Unsupported non-JDBC sink: " + dbType);
        };
    }

    private Config mongoSource(JSONObject connection, Config data) {
        Config config = ConfigFactory.empty()
                .withValue("uri", value(connection.getString("uri")))
                .withValue("database", value(connection.getString("database")))
                .withValue("collection", value(table(data, "sourceTable")))
                .withValue("flat.sync-string", ConfigValueFactory.fromAnyRef(true))
                .withValue("schema.fields.data", ConfigValueFactory.fromAnyRef("string"));
        return optionalValue(optionalValue(config, option(data, "query", null), "match.query"),
                option(data, "projection", null), "match.projection");
    }

    private Config mongoSink(JSONObject connection, Config data) {
        return ConfigFactory.empty()
                .withValue("uri", value(connection.getString("uri")))
                .withValue("database", value(connection.getString("database")))
                .withValue("collection", value(table(data, "targetTable")))
                .withValue("data_save_mode", ConfigValueFactory.fromAnyRef(
                        data.hasPath("dataSaveMode") ? data.getString("dataSaveMode") : "APPEND_DATA"));
    }

    private Config redisSource(JSONObject connection, Config data) {
        Config config = redisConnection(connection)
                .withValue("keys", value(table(data, "sourceTable")))
                .withValue("data_type", ConfigValueFactory.fromAnyRef(option(data, "dataType", "string")))
                .withValue("format", ConfigValueFactory.fromAnyRef(option(data, "format", "text")));
        Integer batchSize = optionInt(data, "batchSize");
        if (batchSize != null) {
            config = config.withValue("batch_size", ConfigValueFactory.fromAnyRef(batchSize));
        }
        return config;
    }

    private Config redisSink(JSONObject connection, Config data) {
        Config config = redisConnection(connection)
                .withValue("key", value(table(data, "targetTable")))
                .withValue("data_type", ConfigValueFactory.fromAnyRef(option(data, "dataType", "string")))
                .withValue("format", ConfigValueFactory.fromAnyRef(option(data, "format", "json")));
        String valueField = option(data, "valueField", null);
        if (valueField != null) {
            config = config.withValue("value_field", value(valueField));
        }
        Long expire = optionLong(data, "expire");
        if (expire != null) {
            config = config.withValue("expire", ConfigValueFactory.fromAnyRef(expire));
        }
        return config;
    }

    private Config kafkaSource(JSONObject connection, Config data) {
        String startMode = kafkaStartMode(option(data, "startMode",
                data.hasPath("startMode") ? data.getString("startMode") : "earliest"));
        Config config = kafkaConnection(connection)
                .withValue("topic", value(table(data, "sourceTable")))
                .withValue("consumer.group", value(option(data, "consumerGroup",
                        "SeaTunnel-Consumer-Group")))
                .withValue("start_mode", value(startMode))
                .withValue("format", value(option(data, "format", "json")))
                .withValue("commit_on_checkpoint", ConfigValueFactory.fromAnyRef(true));
        String schema = option(data, "schema", null);
        if (schema != null) {
            config = config.withValue("schema", kafkaSchema(schema).root());
        }
        return config;
    }

    private Config kafkaSink(JSONObject connection, Config data) {
        return kafkaConnection(connection)
                .withValue("topic", value(table(data, "targetTable")))
                .withValue("format", value(option(data, "format", "json")))
                .withValue("semantics", value(option(data, "semantics", "NON")));
    }

    private Config kafkaConnection(JSONObject connection) {
        String bootstrapServers = option(connection, "bootstrapServers", null);
        if (bootstrapServers == null) {
            throw new IllegalArgumentException("Kafka bootstrap.servers is required");
        }
        String protocol = option(connection, "securityProtocol", "PLAINTEXT").toUpperCase(Locale.ROOT);
        if (!List.of("PLAINTEXT", "SSL").contains(protocol)) {
            throw new IllegalArgumentException("Kafka security.protocol must be PLAINTEXT or SSL");
        }
        Map<String, String> kafkaConfig = new LinkedHashMap<>();
        kafkaConfig.put("security.protocol", protocol);
        kafkaConfig.put("allow.auto.create.topics", "false");
        return ConfigFactory.empty()
                .withValue("bootstrap.servers", value(bootstrapServers))
                .withValue("kafka.config", ConfigValueFactory.fromMap(kafkaConfig));
    }

    private Config kafkaSchema(String schemaJson) {
        JSONObject fields;
        try {
            fields = JSON.parseObject(schemaJson);
        } catch (Exception error) {
            throw new IllegalArgumentException("Kafka schema must be a JSON object", error);
        }
        if (fields == null || fields.isEmpty()) {
            throw new IllegalArgumentException("Kafka schema fields cannot be empty");
        }

        Map<String, String> fieldTypes = new LinkedHashMap<>();
        fields.forEach((name, type) -> {
            String fieldName = name == null ? "" : name.trim();
            String fieldType = type == null ? "" : String.valueOf(type).trim();
            if (!fieldName.matches("[A-Za-z_][A-Za-z0-9_]*")) {
                throw new IllegalArgumentException(
                        "Kafka schema field name is invalid: " + fieldName);
            }
            if (fieldType.isEmpty()) {
                throw new IllegalArgumentException(
                        "Kafka schema field type is empty: " + fieldName);
            }
            fieldTypes.put(fieldName, fieldType);
        });
        return ConfigFactory.empty()
                .withValue("fields", ConfigValueFactory.fromMap(fieldTypes));
    }

    private String kafkaStartMode(String value) {
        if (value == null || value.isBlank() || "initial".equalsIgnoreCase(value)) {
            return "earliest";
        }
        if (List.of("earliest", "latest", "group_offsets").contains(value.toLowerCase(Locale.ROOT))) {
            return value.toLowerCase(Locale.ROOT);
        }
        throw new IllegalArgumentException("Kafka start_mode must be earliest, latest or group_offsets");
    }

    private Config redisConnection(JSONObject connection) {
        String mode = connection.getString("mode");
        Config config = ConfigFactory.empty()
                .withValue("mode", ConfigValueFactory.fromAnyRef(mode == null ? "SINGLE" : mode));
        if ("CLUSTER".equalsIgnoreCase(mode)) {
            List<String> nodes = strings(connection.getJSONArray("nodes"));
            config = config.withValue("nodes", ConfigValueFactory.fromIterable(nodes));
        } else {
            config = config.withValue("host", value(connection.getString("host")))
                    .withValue("port", ConfigValueFactory.fromAnyRef(connection.getIntValue("port") == 0
                            ? 6379 : connection.getIntValue("port")))
                    .withValue("db_num", ConfigValueFactory.fromAnyRef(connection.getIntValue("dbNum")));
        }
        if (connection.getString("user") != null && !connection.getString("user").isBlank()) {
            config = config.withValue("user", value(connection.getString("user")));
        }
        if (connection.getString("auth") != null && !connection.getString("auth").isEmpty()) {
            config = config.withValue("auth", value(connection.getString("auth")));
        }
        return config;
    }

    private Config optionalValue(Config config, String value, String key) {
        return value != null && !value.isBlank()
                ? config.withValue(key, value(value))
                : config;
    }

    private String table(Config data, String key) {
        if (data.hasPath(key) && !data.getString(key).isBlank()) {
            return data.getString(key);
        }
        if (data.hasPath("table_list")) {
            List<String> tables = data.getStringList("table_list");
            if (!tables.isEmpty() && !tables.get(0).isBlank()) {
                return tables.get(0);
            }
        }
        throw new IllegalArgumentException(key + " is required");
    }

    private List<String> strings(JSONArray values) {
        List<String> result = new ArrayList<>();
        if (values != null) {
            values.forEach(item -> {
                String value = String.valueOf(item).trim();
                if (!value.isEmpty()) result.add(value);
            });
        }
        return result;
    }

    private String option(Config data, String key, String fallback) {
        if (data.hasPath("extraParams." + key)) {
            String extra = data.getString("extraParams." + key);
            if (extra != null && !extra.isBlank()) return extra.trim();
        }
        if (data.hasPath(key)) {
            String direct = data.getString(key);
            if (direct != null && !direct.isBlank()) return direct.trim();
        }
        return fallback;
    }

    private String option(JSONObject data, String key, String fallback) {
        Object value = data.get(key);
        if (value == null) return fallback;
        String text = String.valueOf(value).trim();
        return text.isEmpty() ? fallback : text;
    }

    private Integer optionInt(Config data, String key) {
        String value = option(data, key, null);
        if (value == null) return null;
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException error) {
            throw new IllegalArgumentException(key + " must be an integer");
        }
    }

    private Long optionLong(Config data, String key) {
        String value = option(data, key, null);
        if (value == null) return null;
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw new IllegalArgumentException(key + " must be a long");
        }
    }

    private com.typesafe.config.ConfigValue value(String value) {
        return ConfigValueFactory.fromAnyRef(value == null ? "" : value);
    }
}
