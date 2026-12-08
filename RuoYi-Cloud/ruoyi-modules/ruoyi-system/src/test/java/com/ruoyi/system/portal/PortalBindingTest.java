package com.ruoyi.system.portal;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import com.alibaba.fastjson2.JSON;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;

class PortalBindingTest
{
    @Test
    void decodesCurrentAndPreviousStringFormats()
    {
        String[] fields = { "portal-token", "/QueryProfile", "doris-profiles" };
        String value = PortalBinding.encode(fields);
        assertArrayEquals(fields, PortalBinding.decode(value, fields.length));
        assertArrayEquals(fields, PortalBinding.decode(JSON.toJSONString(value), fields.length));
        assertNull(PortalBinding.decode("{\"target\":\"old-map\"}", fields.length));
    }

    @Test
    void roundTripsThroughRedisAndConsumesTicketOnlyOnce()
    {
        String host = System.getenv("PORTAL_TEST_REDIS_HOST");
        assumeTrue(host != null && !host.isBlank(), "Set PORTAL_TEST_REDIS_HOST to run the Redis integration test");
        int port = Integer.parseInt(System.getenv().getOrDefault("PORTAL_TEST_REDIS_PORT", "6379"));
        var factory = new LettuceConnectionFactory(new RedisStandaloneConfiguration(host, port));
        factory.afterPropertiesSet();
        try
        {
            var redis = new StringRedisTemplate(factory);
            var values = redis.opsForValue();
            for (String[] fields : new String[][] {
                { "portal-token", "/QueryProfile", "doris-profiles" },
                { "42", "/sync/stream-link-up/" }
            })
            {
                String key = "portal-test:" + UUID.randomUUID();
                try
                {
                    values.set(key, PortalBinding.encode(fields), Duration.ofSeconds(30));
                    assertArrayEquals(fields, PortalBinding.decode(values.get(key), fields.length));
                    assertArrayEquals(fields, PortalBinding.decode(values.getAndDelete(key), fields.length));
                    assertNull(values.getAndDelete(key));
                }
                finally
                {
                    redis.delete(key);
                }
            }
        }
        finally
        {
            factory.destroy();
        }
    }
}
