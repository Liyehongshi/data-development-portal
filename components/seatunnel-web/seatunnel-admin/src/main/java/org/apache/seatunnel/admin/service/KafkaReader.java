package org.apache.seatunnel.admin.service;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.typesafe.config.ConfigRenderOptions;
import com.typesafe.config.ConfigValueFactory;
import org.apache.kafka.clients.admin.Admin;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.KafkaException;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.ByteArrayDeserializer;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;

@Service
public class KafkaReader {
    private static final int MAX_RECORDS = 20;
    private static final int MAX_PREVIEW_BYTES = 4096;
    private static final Duration METADATA_TIMEOUT = Duration.ofSeconds(4);
    private static final Duration CLOSE_TIMEOUT = Duration.ofMillis(500);
    private static final Pattern BROKER = Pattern.compile("(?:[a-zA-Z0-9._-]+|\\[[0-9a-fA-F:.]+\\]):([0-9]{1,5})");
    private static final Pattern TOPIC = Pattern.compile("[a-zA-Z0-9._-]{1,249}");

    public String connectionParams(String json) {
        var connection = connection(json);
        JSONObject params = JSON.parseObject(json);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("bootstrapServers", connection.bootstrapServers());
        result.put("securityProtocol", connection.protocol().name());
        String topic = optionalText(params, "topic", 249);
        if (topic != null) {
            validateTopic(topic);
        }
        String consumerGroup = optionalText(params, "consumerGroup", 249);
        if (consumerGroup != null && !TOPIC.matcher(consumerGroup).matches()) {
            throw new IllegalArgumentException("Kafka 消费组格式不正确");
        }
        result.put("topic", topic);
        result.put("consumerGroup", consumerGroup == null
                ? "seatunnel-web-consumer"
                : consumerGroup);
        result.put("startMode", startMode(params.getString("startMode"), false));
        result.put("format", format(params.getString("format")));
        result.put("commitOnCheckpoint", params.containsKey("commitOnCheckpoint")
                ? params.getBooleanValue("commitOnCheckpoint")
                : true);
        return JSON.toJSONString(result);
    }

    private String optionalText(JSONObject params, String key, int maxLength) {
        String value = params.getString(key);
        if (value == null || value.isBlank()) {
            return null;
        }
        value = value.trim();
        if (value.length() > maxLength) {
            throw new IllegalArgumentException("Kafka " + key + " is too long");
        }
        return value;
    }

    private String startMode(String value, boolean required) {
        if (value == null || value.isBlank()) {
            if (required) {
                throw new IllegalArgumentException("请选择 Kafka 起始位点");
            }
            return "group_offsets";
        }
        String normalized = value.toLowerCase();
        if (!List.of("earliest", "latest", "group_offsets").contains(normalized)) {
            throw new IllegalArgumentException("Kafka 起始位点请选择 earliest、latest 或 group_offsets");
        }
        return normalized;
    }

    private String format(String value) {
        if (value == null || value.isBlank()) {
            return "json";
        }
        String normalized = value.toLowerCase();
        if (!List.of("json", "text").contains(normalized)) {
            throw new IllegalArgumentException("Kafka 消息格式请选择 json 或 text");
        }
        return normalized;
    }

    private Connection connection(String json) {
        var params = JSON.parseObject(json);
        String input = params == null ? null : params.getString("bootstrapServers");
        if (input == null || input.isBlank() || input.length() > 1024) {
            throw new IllegalArgumentException("请输入 Kafka Broker 地址，例如 kafka:9092");
        }
        String protocol = params.getString("securityProtocol");
        return new Connection(normalizeBrokers(input), parseProtocol(protocol));
    }

    private String normalizeBrokers(String input) {
        List<String> brokers = new ArrayList<>();
        for (String entry : input.split(",", -1)) {
            String broker = entry.trim();
            var match = BROKER.matcher(broker);
            if (!match.matches() || Integer.parseInt(match.group(1)) < 1 || Integer.parseInt(match.group(1)) > 65535) {
                throw new IllegalArgumentException("Kafka Broker 地址须使用主机:端口，多个地址以逗号分隔");
            }
            brokers.add(broker);
        }
        return String.join(",", brokers);
    }

    private Protocol parseProtocol(String protocol) {
        if (protocol == null || protocol.isBlank()) {
            return Protocol.PLAINTEXT;
        }
        try {
            return Protocol.valueOf(protocol);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Kafka 连接协议请选择 PLAINTEXT 或 SSL");
        }
    }

    public boolean checkConnection(String json) {
        topics(json);
        return true;
    }

    public List<String> topics(String json) {
        var admin = Admin.create(properties(json));
        try {
            return admin.listTopics().names().get(METADATA_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS)
                    .stream().sorted().toList();
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Kafka 读取已中断");
        } catch (ExecutionException | TimeoutException | KafkaException error) {
            throw new IllegalStateException("无法读取 Kafka Topic，请检查 Broker 地址、网络和读取权限");
        } finally {
            admin.close(CLOSE_TIMEOUT);
        }
    }

    public List<Message> preview(String json, String topic) {
        validateTopic(topic);
        var properties = properties(json);
        properties.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
        properties.put(ConsumerConfig.ALLOW_AUTO_CREATE_TOPICS_CONFIG, false);
        properties.put(ConsumerConfig.ISOLATION_LEVEL_CONFIG, "read_committed");
        properties.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, MAX_RECORDS);
        properties.put(ConsumerConfig.FETCH_MAX_BYTES_CONFIG, 1048576);
        properties.put(ConsumerConfig.MAX_PARTITION_FETCH_BYTES_CONFIG, 262144);
        var consumer = new KafkaConsumer<>(properties, new ByteArrayDeserializer(), new ByteArrayDeserializer());
        try {
            var partitions = consumer.partitionsFor(topic, METADATA_TIMEOUT).stream()
                    .map(partition -> new TopicPartition(topic, partition.partition())).toList();
            if (partitions.isEmpty()) {
                return List.of();
            }
            var beginnings = consumer.beginningOffsets(partitions, METADATA_TIMEOUT);
            var ends = consumer.endOffsets(partitions, METADATA_TIMEOUT);
            var readable = partitions.stream().filter(partition -> ends.get(partition) > beginnings.get(partition)).toList();
            if (readable.isEmpty()) {
                return List.of();
            }
            consumer.assign(readable);
            readable.forEach(partition -> consumer.seek(partition,
                    Math.max(beginnings.get(partition), ends.get(partition) - MAX_RECORDS)));
            List<Message> messages = new ArrayList<>();
            long deadline = System.nanoTime() + Duration.ofSeconds(3).toNanos();
            while (messages.size() < MAX_RECORDS && System.nanoTime() < deadline) {
                var records = consumer.poll(Duration.ofMillis(350));
                for (var record : records) {
                    if (record.offset() < ends.get(new TopicPartition(topic, record.partition()))) {
                        messages.add(new Message(record.partition(), Long.toString(record.offset()),
                                record.timestamp() < 0 ? null : Instant.ofEpochMilli(record.timestamp()).toString(),
                                text(record.key()), text(record.value())));
                        if (messages.size() == MAX_RECORDS) break;
                    }
                }
                if (readable.stream().allMatch(partition -> consumer.position(partition) >= ends.get(partition))) break;
            }
            return messages.stream().sorted(Comparator.comparing((Message message) ->
                    message.timestamp() == null ? null : Instant.parse(message.timestamp()),
                    Comparator.nullsLast(Comparator.reverseOrder()))).toList();
        } catch (KafkaException error) {
            throw new IllegalStateException("无法读取 Kafka 消息，请检查 Topic 和读取权限");
        } finally {
            consumer.close(CLOSE_TIMEOUT);
        }
    }

    public String configuration(String json, String topic, String startMode) {
        validateTopic(topic);
        JSONObject params = JSON.parseObject(json);
        String effectiveStartMode = startMode == null || startMode.isBlank()
                ? startMode(params.getString("startMode"), false)
                : startMode(startMode, true);
        String consumerGroup = optionalText(params, "consumerGroup", 249);
        if (consumerGroup == null) {
            consumerGroup = "seatunnel-web-reader-" + UUID.randomUUID();
        }
        String format = format(params.getString("format"));
        boolean commitOnCheckpoint = !params.containsKey("commitOnCheckpoint")
                || Boolean.parseBoolean(String.valueOf(params.get("commitOnCheckpoint")));
        var connection = connection(json);
        return """
                env {
                  job.mode = "STREAMING"
                  parallelism = 1
                }
                source {
                  Kafka {
                    bootstrap.servers = %s
                    topic = %s
                    consumer.group = %s
                    start_mode = %s
                    format = %s
                    commit_on_checkpoint = %s
                    kafka.config {
                      "security.protocol" = %s
                      "allow.auto.create.topics" = "false"
                    }
                  }
                }
                sink {
                  Console {}
                }
                """.formatted(quote(connection.bootstrapServers()), quote(topic),
                quote(consumerGroup), quote(effectiveStartMode), quote(format),
                commitOnCheckpoint, quote(connection.protocol().name()));
    }

    private Map<String, Object> properties(String json) {
        var connection = connection(json);
        var properties = new HashMap<String, Object>();
        properties.put("bootstrap.servers", connection.bootstrapServers());
        properties.put("security.protocol", connection.protocol().name());
        properties.put("default.api.timeout.ms", (int) METADATA_TIMEOUT.toMillis());
        properties.put("request.timeout.ms", 3000);
        return properties;
    }

    private void validateTopic(String topic) {
        if (topic == null || !TOPIC.matcher(topic).matches() || ".".equals(topic) || "..".equals(topic)) {
            throw new IllegalArgumentException("请选择有效的 Kafka Topic");
        }
    }

    private String text(byte[] bytes) {
        if (bytes == null) return null;
        return new String(bytes, 0, Math.min(bytes.length, MAX_PREVIEW_BYTES), StandardCharsets.UTF_8)
                + (bytes.length > MAX_PREVIEW_BYTES ? "…" : "");
    }

    private String quote(String value) {
        return ConfigValueFactory.fromAnyRef(value).render(ConfigRenderOptions.concise());
    }

    public enum Protocol { PLAINTEXT, SSL }

    private record Connection(String bootstrapServers, Protocol protocol) {}

    public record Message(int partition, String offset, String timestamp, String key, String value) {}
}
