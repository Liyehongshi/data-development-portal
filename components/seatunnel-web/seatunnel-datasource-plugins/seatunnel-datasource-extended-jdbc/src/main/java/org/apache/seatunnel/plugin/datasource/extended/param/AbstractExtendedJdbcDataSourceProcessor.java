package org.apache.seatunnel.plugin.datasource.extended.param;

import org.apache.seatunnel.communal.BaseConnectionParam;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.plugin.datasource.api.hocon.DataSourceHoconBuilder;
import org.apache.seatunnel.plugin.datasource.api.hocon.DataSourceHoconBuilderFactory;
import org.apache.seatunnel.plugin.datasource.api.jdbc.AbstractDataSourceProcessor;
import org.apache.seatunnel.plugin.datasource.api.jdbc.JdbcCatalog;
import org.apache.seatunnel.plugin.datasource.api.jdbc.JdbcConnectionProvider;
import org.apache.seatunnel.plugin.datasource.api.jdbc.JdbcParamConverter;
import org.apache.seatunnel.plugin.datasource.extended.connection.ExtendedJdbcConnectionProvider;
import org.apache.seatunnel.plugin.datasource.extended.metadata.ExtendedJdbcCatalog;

public abstract class AbstractExtendedJdbcDataSourceProcessor extends AbstractDataSourceProcessor {

    private final DbType dbType;
    private final JdbcConnectionProvider connectionManager;
    private final JdbcParamConverter paramConverter;

    protected AbstractExtendedJdbcDataSourceProcessor(DbType dbType,
            String driverClass) {
        this.dbType = dbType;
        this.connectionManager = new ExtendedJdbcConnectionProvider(driverClass);
        this.paramConverter = new ExtendedJdbcParamConverter(dbType);
    }

    @Override
    public DataSourceHoconBuilder getQueryBuilder(String pluginName) {
        return DataSourceHoconBuilderFactory.getBuilder(pluginName);
    }

    @Override
    public JdbcConnectionProvider getConnectionManager() {
        return connectionManager;
    }

    @Override
    public JdbcParamConverter getParamConverter() {
        return paramConverter;
    }

    @Override
    public JdbcCatalog getMetadataService(BaseConnectionParam connectionParam) {
        return new ExtendedJdbcCatalog(connectionParam, connectionManager, dbType);
    }

    @Override
    public DbType getDbType() {
        return dbType;
    }
}
