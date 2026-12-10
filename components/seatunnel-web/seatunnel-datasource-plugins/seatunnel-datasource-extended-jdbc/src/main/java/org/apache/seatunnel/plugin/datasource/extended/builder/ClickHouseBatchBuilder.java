package org.apache.seatunnel.plugin.datasource.extended.builder;

import com.google.auto.service.AutoService;
import org.apache.seatunnel.plugin.datasource.api.hocon.AbstractJdbcBatchBuilder;

@AutoService(org.apache.seatunnel.plugin.datasource.api.hocon.DataSourceHoconBuilder.class)
public class ClickHouseBatchBuilder extends AbstractJdbcBatchBuilder {

    @Override
    protected String defaultDriver() {
        return "com.clickhouse.jdbc.ClickHouseDriver";
    }

    @Override
    public String pluginName() {
        return "JDBC-CLICKHOUSE";
    }
}
