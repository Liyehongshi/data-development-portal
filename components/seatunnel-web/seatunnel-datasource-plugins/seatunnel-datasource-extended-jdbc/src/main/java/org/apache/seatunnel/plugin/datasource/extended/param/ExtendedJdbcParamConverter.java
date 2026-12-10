package org.apache.seatunnel.plugin.datasource.extended.param;

import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.communal.utils.JSONUtils;
import org.apache.seatunnel.plugin.datasource.api.jdbc.JdbcParamConverter;

public class ExtendedJdbcParamConverter implements JdbcParamConverter {

    private final DbType dbType;

    public ExtendedJdbcParamConverter(DbType dbType) {
        this.dbType = dbType;
    }

    @Override
    public ExtendedJdbcConnectionParam createConnectionParams(String connectionJson) {
        ExtendedJdbcConnectionParam param =
                JSONUtils.parseObject(connectionJson, ExtendedJdbcConnectionParam.class);
        if (param == null) {
            throw new IllegalArgumentException("JDBC connection parameters are empty");
        }
        param.setDbType(dbType);
        param.setDriver(driverClass());
        param.setUrl(buildUrl(param));
        return param;
    }

    private String buildUrl(ExtendedJdbcConnectionParam param) {
        return switch (dbType) {
            case DORIS, STARROCKS -> String.format("jdbc:mysql://%s:%s/%s",
                    param.getHost(), param.getPort(), param.getDatabase());
            case CLICKHOUSE -> String.format("jdbc:clickhouse://%s:%s/%s",
                    param.getHost(), param.getPort(), param.getDatabase());
            case SQLSERVER -> String.format(
                    "jdbc:sqlserver://%s:%s;databaseName=%s;encrypt=false;trustServerCertificate=true",
                    param.getHost(), param.getPort(), param.getDatabase());
            default -> throw new IllegalArgumentException("Unsupported extended JDBC type: " + dbType);
        };
    }

    private String driverClass() {
        return switch (dbType) {
            case DORIS, STARROCKS -> "com.mysql.cj.jdbc.Driver";
            case CLICKHOUSE -> "com.clickhouse.jdbc.ClickHouseDriver";
            case SQLSERVER -> "com.microsoft.sqlserver.jdbc.SQLServerDriver";
            default -> throw new IllegalArgumentException("Unsupported extended JDBC type: " + dbType);
        };
    }
}
