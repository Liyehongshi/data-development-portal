package org.apache.seatunnel.plugin.datasource.extended.param;

import com.google.auto.service.AutoService;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.plugin.datasource.api.jdbc.DataSourceProcessor;
import org.apache.seatunnel.plugin.datasource.mysql.param.MySQLDataSourceProcessor;

@AutoService(DataSourceProcessor.class)
public class DorisDataSourceProcessor extends MySQLDataSourceProcessor {

    @Override
    public DbType getDbType() {
        return DbType.DORIS;
    }

    @Override
    public DataSourceProcessor create() {
        return new DorisDataSourceProcessor();
    }
}
