package org.apache.seatunnel.admin.service;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.mongodb.ConnectionString;
import com.mongodb.MongoClientSettings;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import org.apache.seatunnel.communal.DbType;
import org.bson.Document;
import org.springframework.stereotype.Service;
import redis.clients.jedis.DefaultJedisClientConfig;
import redis.clients.jedis.HostAndPort;
import redis.clients.jedis.Jedis;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@Service
public class NonJdbcDataSourceConnector {

    private static final int CONNECTION_TIMEOUT_MS = 5000;

    public boolean supports(DbType dbType) {
        return dbType == DbType.MONGO || dbType == DbType.REDIS;
    }

    public String connectionParams(DbType dbType, String json) {
        if (dbType == DbType.MONGO) {
            MongoConfig config = mongoConfig(json);
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("type", dbType.name());
            result.put("uri", config.uri());
            result.put("database", config.database());
            return JSON.toJSONString(result);
        }
        if (dbType == DbType.REDIS) {
            RedisConfig config = redisConfig(json);
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("type", dbType.name());
            result.put("mode", config.mode());
            result.put("host", config.host());
            result.put("port", config.port());
            result.put("user", config.user());
            result.put("auth", config.auth());
            result.put("dbNum", config.dbNum());
            result.put("nodes", config.nodes());
            return JSON.toJSONString(result);
        }
        throw new IllegalArgumentException("Unsupported non-JDBC data source: " + dbType);
    }

    public boolean checkConnection(DbType dbType, String json) {
        return dbType == DbType.MONGO ? checkMongo(json) : checkRedis(json);
    }

    public String displayAddress(DbType dbType, String json) {
        if (dbType == DbType.MONGO) {
            MongoConfig config = mongoConfig(json);
            ConnectionString connection = new ConnectionString(config.uri());
            String hosts = connection.getHosts().stream()
                    .map(host -> host.contains(":") ? "[" + host + "]" : host)
                    .collect(java.util.stream.Collectors.joining(","));
            return hosts + "/" + config.database();
        }
        RedisConfig config = redisConfig(json);
        return "CLUSTER".equals(config.mode())
                ? String.join(",", config.nodes())
                : config.host() + ":" + config.port();
    }

    private boolean checkMongo(String json) {
        MongoConfig config = mongoConfig(json);
        MongoClientSettings settings = MongoClientSettings.builder()
                .applyConnectionString(new ConnectionString(config.uri()))
                .applyToClusterSettings(builder -> builder.serverSelectionTimeout(CONNECTION_TIMEOUT_MS,
                        TimeUnit.MILLISECONDS))
                .applyToSocketSettings(builder -> builder.connectTimeout(CONNECTION_TIMEOUT_MS,
                        TimeUnit.MILLISECONDS).readTimeout(CONNECTION_TIMEOUT_MS, TimeUnit.MILLISECONDS))
                .build();
        try (MongoClient client = MongoClients.create(settings)) {
            client.getDatabase(config.database()).runCommand(new Document("ping", 1));
            return true;
        } catch (Exception error) {
            throw new IllegalStateException("MongoDB 连接失败：" + safeMessage(error), error);
        }
    }

    private boolean checkRedis(String json) {
        RedisConfig config = redisConfig(json);
        DefaultJedisClientConfig.Builder clientConfigBuilder = DefaultJedisClientConfig.builder()
                .connectionTimeoutMillis(CONNECTION_TIMEOUT_MS)
                .socketTimeoutMillis(CONNECTION_TIMEOUT_MS);
        boolean hasUser = config.user() != null && !config.user().isBlank();
        boolean hasPassword = config.auth() != null && !config.auth().isEmpty();
        if (hasUser) {
            clientConfigBuilder.user(config.user());
        }
        if (hasUser || hasPassword) {
            clientConfigBuilder.password(config.auth() == null ? "" : config.auth());
        }
        DefaultJedisClientConfig clientConfig = clientConfigBuilder.build();
        try {
            if ("CLUSTER".equals(config.mode())) {
                HostAndPort node = hostAndPort(config.nodes().get(0));
                try (Jedis jedis = new Jedis(node, clientConfig)) {
                    jedis.ping();
                }
            } else {
                try (Jedis jedis = new Jedis(new HostAndPort(config.host(), config.port()), clientConfig)) {
                    if (config.dbNum() > 0) {
                        jedis.select(config.dbNum());
                    }
                    jedis.ping();
                }
            }
            return true;
        } catch (Exception error) {
            throw new IllegalStateException("Redis 连接失败：" + safeMessage(error), error);
        }
    }

    private MongoConfig mongoConfig(String json) {
        JSONObject params = JSON.parseObject(json == null ? "{}" : json);
        String uri = text(params, "uri", 4096);
        String database = text(params, "database", 128);
        if (uri == null || !(uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://"))) {
            throw new IllegalArgumentException("MongoDB URI 必须以 mongodb:// 或 mongodb+srv:// 开头");
        }
        if (database == null) {
            throw new IllegalArgumentException("请输入 MongoDB 数据库名称");
        }
        try {
            new ConnectionString(uri);
        } catch (Exception error) {
            throw new IllegalArgumentException("MongoDB URI 格式无效");
        }
        return new MongoConfig(uri, database);
    }

    private RedisConfig redisConfig(String json) {
        JSONObject params = JSON.parseObject(json == null ? "{}" : json);
        String mode = value(params.getString("mode")).toUpperCase(Locale.ROOT);
        if (mode.isEmpty()) mode = "SINGLE";
        if (!List.of("SINGLE", "CLUSTER").contains(mode)) {
            throw new IllegalArgumentException("Redis 模式请选择 SINGLE 或 CLUSTER");
        }
        String host = text(params, "host", 255);
        int port = number(params.get("port"), 6379, "Redis 端口");
        String user = text(params, "user", 255);
        String auth = params.getString("auth");
        if (auth != null && auth.length() > 1024) {
            throw new IllegalArgumentException("Redis 密码过长");
        }
        int dbNum = number(params.get("dbNum"), 0, "Redis 数据库编号");
        if (dbNum < 0 || dbNum > 255) {
            throw new IllegalArgumentException("Redis 数据库编号须在 0 到 255 之间");
        }
        List<String> nodes = nodes(params.get("nodes"));
        if ("CLUSTER".equals(mode)) {
            if (nodes.isEmpty()) {
                throw new IllegalArgumentException("Redis Cluster 至少需要一个 host:port 节点");
            }
            host = null;
        } else if (host == null || !host.matches("[a-zA-Z0-9._-]{1,255}")) {
            throw new IllegalArgumentException("请输入有效 Redis 主机地址");
        }
        if (port < 1 || port > 65535) {
            throw new IllegalArgumentException("Redis 端口须在 1 到 65535 之间");
        }
        return new RedisConfig(mode, host, port, user, auth, dbNum, nodes);
    }

    private List<String> nodes(Object value) {
        List<String> result = new ArrayList<>();
        if (value == null) return result;
        if (value instanceof List<?> list) {
            list.stream().map(String::valueOf).map(String::trim).filter(item -> !item.isEmpty())
                    .forEach(result::add);
        } else {
            for (String item : String.valueOf(value).split("[,\\r\\n]+")) {
                if (!item.isBlank()) result.add(item.trim());
            }
        }
        for (String node : result) {
            try {
                HostAndPort parsed = hostAndPort(node);
                if (parsed.getPort() < 1 || parsed.getPort() > 65535) throw new IllegalArgumentException();
            } catch (Exception error) {
                throw new IllegalArgumentException("Redis Cluster 节点须使用 host:port 格式");
            }
        }
        return List.copyOf(result);
    }

    private HostAndPort hostAndPort(String value) {
        int separator = value.lastIndexOf(':');
        if (separator <= 0 || separator == value.length() - 1) {
            throw new IllegalArgumentException("Redis 节点须使用 host:port 格式");
        }
        String host = value.substring(0, separator);
        int port = Integer.parseInt(value.substring(separator + 1));
        return new HostAndPort(host, port);
    }

    private int number(Object value, int defaultValue, String label) {
        if (value == null || String.valueOf(value).isBlank()) return defaultValue;
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (NumberFormatException error) {
            throw new IllegalArgumentException(label + "必须是整数");
        }
    }

    private String text(JSONObject params, String key, int maxLength) {
        String value = value(params.getString(key));
        if (value.length() > maxLength) {
            throw new IllegalArgumentException(key + " 过长");
        }
        return value.isEmpty() ? null : value;
    }

    private String value(String value) {
        return value == null ? "" : value.trim();
    }

    private String safeMessage(Exception error) {
        String message = error.getMessage();
        if (message == null || message.isBlank()) return error.getClass().getSimpleName();
        return message.replaceAll("mongodb(?:\\+srv)?://\\S+", "mongodb://***");
    }

    private record MongoConfig(String uri, String database) {}

    private record RedisConfig(String mode, String host, int port, String user, String auth, int dbNum,
            List<String> nodes) {}
}
