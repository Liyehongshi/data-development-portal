package org.apache.seatunnel.plugin.datasource.extended.param;

import com.google.auto.service.AutoService;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.plugin.datasource.api.jdbc.DataSourceProcessor;

@AutoService(DataSourceProcessor.class)
public class SqlServerDataSourceProcessor extends AbstractExtendedJdbcDataSourceProcessor {

    public SqlServerDataSourceProcessor() {
        super(DbType.SQLSERVER, "com.microsoft.sqlserver.jdbc.SQLServerDriver");
    }

    @Override
    public DataSourceProcessor create() {
        return new SqlServerDataSourceProcessor();
    }
}
