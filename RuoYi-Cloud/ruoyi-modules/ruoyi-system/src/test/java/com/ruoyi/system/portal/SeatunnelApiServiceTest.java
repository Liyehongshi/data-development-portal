package com.ruoyi.system.portal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import com.alibaba.fastjson2.JSONObject;
import org.junit.jupiter.api.Test;

class SeatunnelApiServiceTest
{
    @Test
    void normalizesSnowflakeIdentifiersWithoutChangingPagination()
    {
        JSONObject response = JSONObject.parseObject("""
                {
                  "code": 0,
                  "data": {
                    "bizData": [{
                      "id": 2382752952944640000,
                      "jobDefinitionId": 2382752952944640001,
                      "jobEngineId": 2382752952944640002,
                      "jobName": "daily-sync"
                    }],
                    "pagination": {
                      "total": 1,
                      "pageNo": 1,
                      "pageSize": 20
                    }
                  }
                }
                """);

        JSONObject data = SeatunnelApiService.normalizeIdentifiers(response).getJSONObject("data");
        JSONObject row = data.getJSONArray("bizData").getJSONObject(0);
        assertInstanceOf(String.class, row.get("id"));
        assertInstanceOf(String.class, row.get("jobDefinitionId"));
        assertInstanceOf(String.class, row.get("jobEngineId"));
        assertEquals("2382752952944640000", row.getString("id"));
        assertEquals(1, data.getJSONObject("pagination").getIntValue("total"));
        assertEquals(20, data.getJSONObject("pagination").getIntValue("pageSize"));
    }
}
