package org.apache.seatunnel.plugin.datasource.extended.builder;

import com.google.auto.service.AutoService;
import org.apache.seatunnel.plugin.datasource.api.hocon.AbstractJdbcBatchBuilder;

@AutoService(org.apache.seatunnel.plugin.datasource.api.hocon.DataSourceHoconBuilder.class)
public class SqlServerBatchBuilder extends AbstractJdbcBatchBuilder {

    @Override
    protected String defaultDriver() {
        return "com.microsoft.sqlserver.jdbc.SQLServerDriver";
    }

    @Override
    public String pluginName() {
        return "JDBC-SQLSERVER";
    }
}
