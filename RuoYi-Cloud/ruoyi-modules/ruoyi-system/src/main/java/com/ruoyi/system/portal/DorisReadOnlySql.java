package com.ruoyi.system.portal;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import net.sf.jsqlparser.JSQLParserException;
import net.sf.jsqlparser.parser.CCJSqlParserUtil;
import net.sf.jsqlparser.schema.Table;
import net.sf.jsqlparser.statement.select.Select;
import net.sf.jsqlparser.util.TablesNamesFinder;

final class DorisReadOnlySql
{
    private static final Pattern TOKENS = Pattern.compile(
            "'(?:''|[^'\\\\])*+'|\"(?:\"\"|[^\"\\\\])*+\"|`(?:``|[^`\\\\])*+`"
                    + "|[a-zA-Z_][a-zA-Z_0-9]*|/\\*|--|[^\\s]");
    private static final Pattern EXPLAIN = Pattern.compile("(?i)^EXPLAIN\\s+");
    private static final Set<String> SYSTEM_DATABASES = Set.of("information_schema", "mysql", "__internal_schema");
    private static final Set<String> RESTRICTED = Set.of("INTO", "OUTFILE", "DUMPFILE", "LOCK",
            "SLEEP", "BENCHMARK", "LOAD_FILE", "#", "--", "/*", "@", ";", "'", "\"", "`", "\\");

    private DorisReadOnlySql()
    {
    }

    static boolean systemDatabase(String name)
    {
        return name != null && SYSTEM_DATABASES.contains(name.toLowerCase(Locale.ROOT));
    }

    static String statement(String sql, String mode)
    {
        if (sql == null || sql.isBlank() || sql.length() > 16_384
                || !("query".equals(mode) || "explain".equals(mode)))
        {
            throw new IllegalArgumentException("请输入一条只读 SQL");
        }
        String statement = sql.strip();
        if (statement.endsWith(";"))
        {
            statement = statement.substring(0, statement.length() - 1).stripTrailing();
        }
        var explainPrefix = EXPLAIN.matcher(statement);
        boolean explain = explainPrefix.find();
        if (explain)
        {
            statement = statement.substring(explainPrefix.end());
        }
        var tokens = TOKENS.matcher(statement);
        while (tokens.find())
        {
            if (RESTRICTED.contains(tokens.group().toUpperCase(Locale.ROOT)))
            {
                throw new IllegalArgumentException("SQL 包含工作台不支持的语法");
            }
        }
        try
        {
            var statements = CCJSqlParserUtil.parseStatements(statement).getStatements();
            if (statements.size() != 1 || !(statements.get(0) instanceof Select))
            {
                throw new IllegalArgumentException("工作台仅支持单条 SELECT 或 EXPLAIN SELECT");
            }
            new TablesNamesFinder()
            {
                @Override
                public void visit(Table table)
                {
                    String database = table.getSchemaName();
                    if (database != null && systemDatabase(database.replace("`", "").replace("\"", "")))
                    {
                        throw new IllegalArgumentException("工作台不开放 Doris 系统库");
                    }
                    super.visit(table);
                }
            }.getTableList(statements.get(0));
        }
        catch (JSQLParserException exception)
        {
            throw new IllegalArgumentException("SQL 语法无效或超出工作台支持范围");
        }
        return explain || "explain".equals(mode) ? "EXPLAIN " + statement : statement;
    }
}
