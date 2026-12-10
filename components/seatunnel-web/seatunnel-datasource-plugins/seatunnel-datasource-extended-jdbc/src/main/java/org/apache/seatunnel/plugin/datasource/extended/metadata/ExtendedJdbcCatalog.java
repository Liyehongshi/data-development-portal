package org.apache.seatunnel.plugin.datasource.extended.metadata;

import org.apache.commons.lang3.StringUtils;
import org.apache.seatunnel.communal.BaseConnectionParam;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.plugin.datasource.api.jdbc.AbstractJdbcCatalog;
import org.apache.seatunnel.plugin.datasource.api.jdbc.JdbcConnectionProvider;
import org.apache.seatunnel.plugin.datasource.api.jdbc.TablePath;
import org.apache.seatunnel.plugin.datasource.api.modal.DataSourceTableColumn;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

public class ExtendedJdbcCatalog extends AbstractJdbcCatalog {

    private final DbType dbType;

    public ExtendedJdbcCatalog(BaseConnectionParam param,
            JdbcConnectionProvider connectionManager, DbType dbType) {
        super(param, connectionManager);
        this.dbType = dbType;
    }

    @Override
    protected String applyLimit(String sql, int limit) {
        if (dbType == DbType.SQLSERVER) {
            return "SELECT TOP " + limit + " * FROM (" + sql + ") portal_limit";
        }
        return sql + " LIMIT " + limit;
    }

    @Override
    protected String getListTableSql(String databaseName) {
        return switch (dbType) {
            case CLICKHOUSE -> "SELECT name FROM system.tables WHERE database = currentDatabase() ORDER BY name";
            case SQLSERVER -> String.format(
                    "SELECT TABLE_SCHEMA, TABLE_NAME FROM INFORMATION_SCHEMA.TABLES "
                            + "WHERE TABLE_CATALOG = '%s' AND TABLE_TYPE IN ('BASE TABLE','VIEW') "
                            + "ORDER BY TABLE_SCHEMA, TABLE_NAME",
                    literal(databaseName));
            default -> throw new UnsupportedOperationException("Unsupported catalog type: " + dbType);
        };
    }

    @Override
    protected String getTableName(ResultSet rs) throws SQLException {
        if (rs.getMetaData().getColumnCount() == 1) {
            return rs.getString(1);
        }
        String schemaName = rs.getString(1);
        String tableName = rs.getString(2);
        return StringUtils.isBlank(schemaName) ? tableName : schemaName + "." + tableName;
    }

    @Override
    protected String getSelectColumnsSql(TablePath tablePath) {
        if (dbType == DbType.CLICKHOUSE) {
            return String.format(
                    "SELECT name, type, comment, position FROM system.columns "
                            + "WHERE database = currentDatabase() AND table = '%s' ORDER BY position",
                    literal(tablePath.getTableName()));
        }
        return String.format(
                "SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, ORDINAL_POSITION "
                        + "FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_CATALOG = '%s' "
                        + "AND TABLE_SCHEMA = '%s' AND TABLE_NAME = '%s' ORDER BY ORDINAL_POSITION",
                literal(tablePath.getDatabaseName()),
                literal(tablePath.getSchemaName()),
                literal(tablePath.getTableName()));
    }

    @Override
    protected String getSpecifiedColumnSql(TablePath tablePath,
            List<DataSourceTableColumn> columns) {
        if (dbType != DbType.CLICKHOUSE) {
            return getSelectColumnsSql(tablePath);
        }
        String selected = columns.stream()
                .map(DataSourceTableColumn::getColumnName)
                .filter(StringUtils::isNotBlank)
                .map(this::literal)
                .map(name -> "'" + name + "'")
                .collect(Collectors.joining(", "));
        return String.format(
                "SELECT name, type, comment, position FROM system.columns "
                        + "WHERE database = currentDatabase() AND table = '%s' "
                        + "AND name IN (%s) ORDER BY position",
                literal(tablePath.getTableName()), selected);
    }

    @Override
    protected DataSourceTableColumn buildColumn(Map<String, Object> item) {
        String columnName = text(item, "name", "COLUMN_NAME");
        String columnType = text(item, "type", "COLUMN_TYPE", "DATA_TYPE");
        String nullable = text(item, "IS_NULLABLE");
        String comment = text(item, "comment", "COLUMN_COMMENT");
        String columnKey = text(item, "COLUMN_KEY");
        int position = number(item, 0, "position", "ORDINAL_POSITION");
        return DataSourceTableColumn.builder()
                .columnName(columnName)
                .columnType(columnType)
                .sourceType(columnType)
                .isNullable(nullable)
                .columnComment(comment)
                .columnKey(columnKey)
                .ordinalPosition(position)
                .build();
    }

    @Override
    protected String quoteIdentifier(String identifier) {
        if (dbType == DbType.SQLSERVER) {
            return "[" + identifier + "]";
        }
        return "`" + identifier + "`";
    }

    private String text(Map<String, Object> item, String... keys) {
        for (String key : keys) {
            for (Map.Entry<String, Object> entry : item.entrySet()) {
                if (entry.getKey().equalsIgnoreCase(key) && entry.getValue() != null) {
                    return String.valueOf(entry.getValue());
                }
            }
        }
        return "";
    }

    private int number(Map<String, Object> item, int fallback, String... keys) {
        String value = text(item, keys);
        try {
            return value.isBlank() ? fallback : Integer.parseInt(value);
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private String literal(String value) {
        return value == null ? "" : value.replace("'", "''");
    }
}
