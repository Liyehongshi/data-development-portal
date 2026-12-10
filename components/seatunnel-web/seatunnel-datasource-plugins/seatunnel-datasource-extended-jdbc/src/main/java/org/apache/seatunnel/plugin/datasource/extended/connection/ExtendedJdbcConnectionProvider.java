package org.apache.seatunnel.plugin.datasource.extended.connection;

import org.apache.seatunnel.plugin.datasource.api.jdbc.AbstractJdbcConnectionProvider;
import org.apache.seatunnel.plugin.datasource.extended.param.ExtendedJdbcConnectionParam;

public class ExtendedJdbcConnectionProvider
        extends AbstractJdbcConnectionProvider<ExtendedJdbcConnectionParam> {

    private final String driverClass;

    public ExtendedJdbcConnectionProvider(String driverClass) {
        this.driverClass = driverClass;
    }

    @Override
    protected String defaultDriverClass() {
        return driverClass;
    }

    @Override
    protected String resolveDriverLocation(ExtendedJdbcConnectionParam param) {
        if (param.getDriverLocation() == null || param.getDriverLocation().isBlank()) {
            throw new IllegalArgumentException("JDBC driver file is required");
        }
        return defaultBaseUrl() + param.getDriverLocation();
    }
}
