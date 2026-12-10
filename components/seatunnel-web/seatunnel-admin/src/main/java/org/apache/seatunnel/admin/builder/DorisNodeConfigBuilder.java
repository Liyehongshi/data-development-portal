package org.apache.seatunnel.admin.builder;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.typesafe.config.Config;
import com.typesafe.config.ConfigFactory;
import com.typesafe.config.ConfigValueFactory;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.communal.bean.vo.DataSourceVO;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class DorisNodeConfigBuilder {

    private static final int DEFAULT_HTTP_PORT = 8030;

    public boolean supports(DbType dbType) {
        return dbType == DbType.DORIS;
    }

    public Config buildSource(DbType dbType, DataSourceVO dataSource, Config data) {
        JSONObject connection = connection(dataSource);
        return baseConfig(connection)
                .withValue("database", value(connection.getString("database")))
                .withValue("table", value(table(data, "sourceTable")))
                .withValue("doris.batch.size", ConfigValueFactory.fromAnyRef(1024));
    }

    public Config buildSink(DbType dbType, DataSourceVO dataSource, Config data) {
        JSONObject connection = connection(dataSource);
        return baseConfig(connection)
                .withValue("database", value(connection.getString("database")))
                .withValue("table", value(table(data, "targetTable")))
                .withValue("sink.label-prefix", value("seatunnel-web"))
                .withValue("doris.config", ConfigValueFactory.fromMap(Map.of(
                        "format", "json",
                        "read_json_by_line", "true")))
                .withValue("data_save_mode", value(string(data, "dataSaveMode", "APPEND_DATA")))
                .withValue("schema_save_mode", value(
                        string(data, "schemaSaveMode", "CREATE_SCHEMA_WHEN_NOT_EXIST")))
                .withValue("sink.enable-2pc", ConfigValueFactory.fromAnyRef(false));
    }

    private Config baseConfig(JSONObject connection) {
        String host = connection.getString("host");
        if (host == null || host.isBlank()) {
            throw new IllegalArgumentException("Doris host is required");
        }
        int queryPort = connection.getIntValue("port") == 0 ? 9030 : connection.getIntValue("port");
        String fenodes = connection.getString("fenodes");
        if (fenodes == null || fenodes.isBlank()) {
            fenodes = host + ":" + DEFAULT_HTTP_PORT;
        }
        return ConfigFactory.empty()
                .withValue("fenodes", value(fenodes))
                .withValue("query-port", ConfigValueFactory.fromAnyRef(queryPort))
                .withValue("username", value(connection.getString("user")))
                .withValue("password", value(connection.getString("password")));
    }

    private JSONObject connection(DataSourceVO dataSource) {
        JSONObject connection = JSON.parseObject(dataSource.getConnectionParams());
        if (connection == null) {
            throw new IllegalArgumentException("Doris data source connection is empty");
        }
        return connection;
    }

    private String table(Config data, String key) {
        if (data.hasPath(key) && !data.getString(key).isBlank()) {
            return stripDatabase(data.getString(key));
        }
        if (data.hasPath("table_list")) {
            var tables = data.getStringList("table_list");
            if (!tables.isEmpty() && !tables.get(0).isBlank()) {
                return stripDatabase(tables.get(0));
            }
        }
        throw new IllegalArgumentException(key + " is required");
    }

    private String stripDatabase(String table) {
        int separator = table.lastIndexOf('.');
        return separator >= 0 ? table.substring(separator + 1) : table;
    }

    private String string(Config data, String key, String fallback) {
        return data.hasPath(key) && !data.getString(key).isBlank()
                ? data.getString(key) : fallback;
    }

    private com.typesafe.config.ConfigValue value(String value) {
        return ConfigValueFactory.fromAnyRef(value == null ? "" : value);
    }
}
