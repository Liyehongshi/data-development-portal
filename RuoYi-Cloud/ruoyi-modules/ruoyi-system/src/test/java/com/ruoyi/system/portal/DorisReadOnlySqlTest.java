package com.ruoyi.system.portal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class DorisReadOnlySqlTest
{
    @Test
    void acceptsSelectWithQuotedTextAndCte()
    {
        assertEquals("SELECT ';--@' AS note", DorisReadOnlySql.statement(" SELECT ';--@' AS note; ", "query"));
        assertEquals("EXPLAIN WITH n AS (SELECT 1 AS id) SELECT id FROM n",
                DorisReadOnlySql.statement("WITH n AS (SELECT 1 AS id) SELECT id FROM n", "explain"));
        assertEquals("EXPLAIN SELECT 1", DorisReadOnlySql.statement("EXPLAIN SELECT 1", "explain"));
    }

    @Test
    void acceptsLongQuotedValues()
    {
        String sql = "SELECT '" + "ordinary".repeat(1000) + "''".repeat(2000) + "'";
        assertEquals(sql, DorisReadOnlySql.statement(sql, "query"));
    }

    @Test
    void rejectsAnythingOutsideTheReadOnlyContract()
    {
        for (String sql : new String[] { "", "SHOW CATALOGS", "DELETE FROM orders", "SELECT 1; SELECT 2",
                "SELECT 1 /* comment */", "EXPLAIN UPDATE orders SET id = 2", "SELECT 1 INTO x" })
        {
            assertThrows(IllegalArgumentException.class, () -> DorisReadOnlySql.statement(sql, "query"), sql);
        }
    }
}
