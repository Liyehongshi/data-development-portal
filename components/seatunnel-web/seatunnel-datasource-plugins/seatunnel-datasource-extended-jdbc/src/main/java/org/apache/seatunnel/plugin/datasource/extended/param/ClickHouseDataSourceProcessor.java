package org.apache.seatunnel.plugin.datasource.extended.param;

import com.google.auto.service.AutoService;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.plugin.datasource.api.jdbc.DataSourceProcessor;

@AutoService(DataSourceProcessor.class)
public class ClickHouseDataSourceProcessor extends AbstractExtendedJdbcDataSourceProcessor {

    public ClickHouseDataSourceProcessor() {
        super(DbType.CLICKHOUSE, "com.clickhouse.jdbc.ClickHouseDriver");
    }

    @Override
    public DataSourceProcessor create() {
        return new ClickHouseDataSourceProcessor();
    }
}
