package com.ruoyi.system.portal;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.SQLTimeoutException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.security.annotation.RequiresLogin;
import com.ruoyi.common.security.utils.SecurityUtils;
import com.ruoyi.system.service.ISysMenuService;

@RestController
@RequiresLogin
@RequestMapping("/portal/doris/workbench")
@EnableConfigurationProperties(DorisWorkbenchController.Settings.class)
public class DorisWorkbenchController
{
    private static final Logger AUDIT = LoggerFactory.getLogger(DorisWorkbenchController.class);
    private static final String READ = "doris:workbench:read";
    private static final String EXECUTE = "doris:workbench:execute";
    private static final Pattern JDBC_ENDPOINT = Pattern.compile("jdbc:mysql://[A-Za-z0-9.-]+:[0-9]{1,5}/?");
    private static final int MAX_OBJECTS = 5000;

    private final Settings settings;
    private final ISysMenuService menus;
    private final Semaphore slots;

    public DorisWorkbenchController(Settings settings, ISysMenuService menus)
    {
        this.settings = settings;
        this.menus = menus;
        this.slots = new Semaphore(settings.concurrency());
    }

    @GetMapping("/catalogs")
    public ResponseEntity<AjaxResult> catalogs()
    {
        return run("catalogs", null, null, null, READ,
                (connection, trace, start) -> names(connection, "SHOW CATALOGS", 2));
    }

    @GetMapping("/databases")
    public ResponseEntity<AjaxResult> databases(@RequestParam String catalog)
    {
        return run("databases", catalog, null, null, READ,
                (connection, trace, start) -> names(connection, "SHOW DATABASES", 1).stream()
                        .filter(name -> !DorisReadOnlySql.systemDatabase(name)).toList());
    }

    @GetMapping("/tables")
    public ResponseEntity<AjaxResult> tables(@RequestParam String catalog, @RequestParam String database)
    {
        return run("tables", catalog, database, null, READ,
                (connection, trace, start) -> names(connection, "SHOW FULL TABLES", 1));
    }

    @GetMapping("/columns")
    public ResponseEntity<AjaxResult> columns(@RequestParam String catalog, @RequestParam String database,
            @RequestParam String table)
    {
        return run("columns", catalog, database, table, READ, (connection, trace, start) -> {
            List<Field> fields = new ArrayList<>();
            try (Statement statement = connection.createStatement();
                    ResultSet result = statement.executeQuery("DESCRIBE " + identifier(table)))
            {
                while (result.next())
                {
                    fields.add(new Field(result.getString(1), result.getString(2),
                            "YES".equalsIgnoreCase(result.getString(3))));
                }
            }
            return fields;
        });
    }

    @PostMapping("/preview")
    public ResponseEntity<AjaxResult> preview(@RequestBody Preview input)
    {
        return run("preview", input.catalog(), input.database(), input.table(), READ, (connection, trace, start) -> {
            int limit = input.limit() == null ? Math.min(50, settings.maxRows()) : input.limit();
            if (input.catalog() == null || input.database() == null || limit < 1 || limit > settings.maxRows())
            {
                throw new IllegalArgumentException("请选择库表和有效的预览行数");
            }
            return result(connection, "SELECT * FROM " + identifier(input.table()) + " LIMIT " + (limit + 1),
                    limit, trace, start);
        });
    }

    @PostMapping("/query")
    public ResponseEntity<AjaxResult> query(@RequestBody Query input)
    {
        return run("query", input.catalog(), input.database(), null, EXECUTE, (connection, trace, start) -> {
            if (input.catalog() == null || input.database() == null)
            {
                throw new IllegalArgumentException("请选择 Catalog 和数据库");
            }
            return result(connection, DorisReadOnlySql.statement(input.sql(), input.mode()),
                    settings.maxRows(), trace, start);
        });
    }

    private ResponseEntity<AjaxResult> run(String operation, String catalog, String database, String table,
            String permission, Operation action)
    {
        long start = System.nanoTime();
        String trace = UUID.randomUUID().toString();
        var user = SecurityUtils.getLoginUser();
        Long userId = user == null ? null : user.getUserid();
        var account = userId == null ? null : DorisPortalController.configuredAccount(settings.users(), userId);
        String outcome = "FAILED";
        try
        {
            if (userId == null || !user.isIdentityProviderLogin() || !allowed(userId, permission) || account == null)
            {
                outcome = "FORBIDDEN";
                return failure(403, "Doris 工作台未授权或缺少只读绑定", trace);
            }
            if (!JDBC_ENDPOINT.matcher(settings.jdbcUrl()).matches())
            {
                outcome = "UNAVAILABLE";
                return failure(503, "Doris 工作台尚未配置连接", trace);
            }
            if (DorisReadOnlySql.systemDatabase(database))
            {
                outcome = "FORBIDDEN";
                return failure(403, "工作台不开放 Doris 系统库", trace);
            }
            if (!slots.tryAcquire())
            {
                outcome = "BUSY";
                return failure(429, "查询并发已达上限，请稍后重试", trace);
            }
            try (Connection connection = connect(account))
            {
                try (Statement setup = connection.createStatement())
                {
                    setup.execute("SET query_timeout = " + settings.timeoutSeconds());
                    if (catalog != null)
                    {
                        setup.execute("SWITCH " + identifier(catalog));
                    }
                    if (database != null)
                    {
                        setup.execute("USE " + identifier(database));
                    }
                }
                Object data = action.apply(connection, trace, start);
                outcome = "OK";
                return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(AjaxResult.success(data));
            }
            finally
            {
                slots.release();
            }
        }
        catch (IllegalArgumentException exception)
        {
            outcome = "INVALID";
            return failure(400, exception.getMessage(), trace);
        }
        catch (SQLException exception)
        {
            String state = exception.getSQLState();
            String message = String.valueOf(exception.getMessage()).toLowerCase(java.util.Locale.ROOT);
            if (exception instanceof SQLTimeoutException || message.contains("timeout") || message.contains("timed out"))
            {
                outcome = "TIMEOUT";
                return failure(504, "Doris 查询超时", trace);
            }
            if (state != null && state.startsWith("08"))
            {
                outcome = "UNAVAILABLE";
                return failure(503, "Doris 服务暂时不可用", trace);
            }
            if ("28000".equals(state) || message.contains("denied") || message.contains("privilege"))
            {
                outcome = "FORBIDDEN";
                return failure(403, "Doris 已拒绝访问，请检查账号授权", trace);
            }
            outcome = "DORIS_ERROR";
            return failure(422, "Doris 无法执行操作，请检查 SQL 或库表名称", trace);
        }
        finally
        {
            if ("preview".equals(operation) || "query".equals(operation))
            {
                AUDIT.info("Doris workbench trace={} operation={} portalUser={} dorisUser={} catalog={} database={} table={} elapsedMs={} outcome={}",
                        trace, operation, userId, account == null ? null : auditValue(account.username()),
                        auditValue(catalog), auditValue(database), auditValue(table), elapsed(start), outcome);
            }
        }
    }

    private boolean allowed(Long userId, String permission)
    {
        if (SecurityUtils.isAdmin(userId))
        {
            return true;
        }
        var permissions = menus.selectMenuPermsByUserId(userId);
        return permissions.contains("portal:entry:doris-workbench") && permissions.contains(READ)
                && permissions.contains(permission);
    }

    private Connection connect(DorisPortalController.Account account) throws SQLException
    {
        Properties properties = new Properties();
        properties.setProperty("user", account.username());
        properties.setProperty("password", account.password());
        properties.setProperty("connectTimeout", "3000");
        properties.setProperty("socketTimeout", String.valueOf((settings.timeoutSeconds() + 3) * 1000));
        properties.setProperty("allowMultiQueries", "false");
        return DriverManager.getConnection(settings.jdbcUrl(), properties);
    }

    private static List<String> names(Connection connection, String sql, int nameColumn) throws SQLException
    {
        List<String> items = new ArrayList<>();
        try (Statement statement = connection.createStatement(); ResultSet result = statement.executeQuery(sql))
        {
            while (result.next())
            {
                if (items.size() == MAX_OBJECTS)
                {
                    throw new IllegalArgumentException("当前目录对象过多");
                }
                items.add(result.getString(nameColumn));
            }
        }
        return items;
    }

    private QueryResult result(Connection connection, String sql, int limit, String trace, long start) throws SQLException
    {
        // Connector/J drains an unfinished streaming result on close. Abort the dedicated
        // physical connection first and leave its statement/result to the driver in that case.
        try
        {
            Statement statement = connection.createStatement(ResultSet.TYPE_FORWARD_ONLY, ResultSet.CONCUR_READ_ONLY);
            statement.setFetchSize(Integer.MIN_VALUE);
            ResultSet result = statement.executeQuery(sql);
            QueryResult response = readResult(result, limit, trace, start);
            if (response.truncated())
            {
                connection.abort(Runnable::run);
            }
            else
            {
                result.close();
                statement.close();
            }
            return response;
        }
        catch (SQLException | RuntimeException failure)
        {
            try
            {
                connection.abort(Runnable::run);
            }
            catch (SQLException cleanup)
            {
                failure.addSuppressed(cleanup);
            }
            throw failure;
        }
    }

    private QueryResult readResult(ResultSet result, int limit, String trace, long start) throws SQLException
    {
        var metadata = result.getMetaData();
        List<Column> columns = new ArrayList<>();
        long bytes = 512;
        for (int column = 1; column <= metadata.getColumnCount(); column++)
        {
            String name = metadata.getColumnLabel(column);
            String type = metadata.getColumnTypeName(column);
            bytes += jsonBudget(name) + jsonBudget(type) + 24;
            if (bytes > settings.maxBytes())
            {
                throw new IllegalArgumentException("结果列超过允许的大小");
            }
            columns.add(new Column(name, type));
        }
        List<List<String>> rows = new ArrayList<>();
        while (result.next())
        {
            if (rows.size() == limit)
            {
                return new QueryResult(columns, rows, true, elapsed(start), trace);
            }
            List<String> row = new ArrayList<>(columns.size());
            bytes += 4;
            for (int column = 1; column <= columns.size(); column++)
            {
                String value = result.getString(column);
                bytes += jsonBudget(value);
                if (bytes > settings.maxBytes())
                {
                    return new QueryResult(columns, rows, true, elapsed(start), trace);
                }
                row.add(value);
            }
            rows.add(row);
        }
        return new QueryResult(columns, rows, false, elapsed(start), trace);
    }

    private static long jsonBudget(String value)
    {
        // Six bytes per UTF-16 code unit covers JSON escaping, including non-ASCII.
        return value == null ? 5 : 3 + 6L * value.length();
    }

    private static String identifier(String name)
    {
        if (name == null || name.isBlank() || name.length() > 256 || name.chars().anyMatch(Character::isISOControl))
        {
            throw new IllegalArgumentException("库表标识无效");
        }
        return "`" + name.replace("`", "``") + "`";
    }

    private static String auditValue(String value)
    {
        if (value == null)
        {
            return null;
        }
        return value.substring(0, Math.min(value.length(), 128)).replaceAll("[\\p{Cntrl}\\p{Zl}\\p{Zp}]", "_");
    }

    private static long elapsed(long start)
    {
        return (System.nanoTime() - start) / 1_000_000;
    }

    private static ResponseEntity<AjaxResult> failure(int code, String message, String trace)
    {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(AjaxResult.error(code, message + "（追踪 ID " + trace + "）"));
    }

    @FunctionalInterface
    private interface Operation
    {
        Object apply(Connection connection, String trace, long start) throws SQLException;
    }

    @ConfigurationProperties("data-portal.doris.workbench")
    public record Settings(String jdbcUrl, Map<Long, DorisPortalController.Account> users,
            Integer timeoutSeconds, Integer maxRows, Integer maxBytes, Integer concurrency)
    {
        public Settings
        {
            jdbcUrl = jdbcUrl == null ? "" : jdbcUrl;
            users = users == null ? Map.of() : Map.copyOf(users);
            timeoutSeconds = bounded(timeoutSeconds, 8, 1, 25);
            maxRows = bounded(maxRows, 1000, 1, 5000);
            maxBytes = bounded(maxBytes, 2_000_000, 4096, 10_000_000);
            concurrency = bounded(concurrency, 4, 1, 32);
        }

        private static int bounded(Integer value, int fallback, int minimum, int maximum)
        {
            return value == null ? fallback : Math.max(minimum, Math.min(maximum, value));
        }
    }

    public record Preview(String catalog, String database, String table, Integer limit) {}
    public record Query(String catalog, String database, String sql, String mode) {}
    public record Field(String name, String type, boolean nullable) {}
    public record Column(String name, String type) {}
    public record QueryResult(List<Column> columns, List<List<String>> rows, boolean truncated, long elapsedMs,
            String traceId) {}
}
