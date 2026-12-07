package org.apache.seatunnel.admin.controller;

import org.apache.seatunnel.admin.service.DataSourceService;
import org.apache.seatunnel.admin.service.KafkaReader;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.communal.bean.entity.Result;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/data-source/kafka")
public class KafkaReadController {
    private final DataSourceService dataSources;
    private final KafkaReader reader;

    public KafkaReadController(DataSourceService dataSources, KafkaReader reader) {
        this.dataSources = dataSources;
        this.reader = reader;
    }

    @GetMapping("/{id}/topics")
    public Result<List<String>> topics(@PathVariable Long id) {
        return Result.buildSuc(reader.topics(connectionParams(id)));
    }

    @GetMapping("/{id}/messages")
    public Result<List<KafkaReader.Message>> messages(@PathVariable Long id, @RequestParam String topic) {
        return Result.buildSuc(reader.preview(connectionParams(id), topic));
    }

    @GetMapping("/{id}/configuration")
    public Result<String> configuration(@PathVariable Long id, @RequestParam String topic,
                                        @RequestParam(defaultValue = "earliest") String startMode) {
        return Result.buildSuc(reader.configuration(connectionParams(id), topic, startMode));
    }

    private String connectionParams(Long id) {
        var source = dataSources.selectById(id);
        if (source == null || source.getDbType() != DbType.KAFKA) {
            throw new IllegalArgumentException("Kafka 数据源不存在");
        }
        return source.getConnectionParams();
    }
}
