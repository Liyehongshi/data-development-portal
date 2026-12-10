package com.ruoyi.system.portal;

import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.alibaba.fastjson2.JSONObject;
import com.ruoyi.common.security.annotation.RequiresLogin;

@RestController
@RequestMapping("/portal/seatunnel/api")
@RequiresLogin
public class SeatunnelApiController
{
    private final SeatunnelApiService service;

    public SeatunnelApiController(SeatunnelApiService service)
    {
        this.service = service;
    }

    @GetMapping("/capabilities")
    public JSONObject capabilities()
    {
        JSONObject result = new JSONObject();
        result.put("code", 0);
        result.put("data", service.capabilities());
        return result;
    }

    @PostMapping("/datasource/page")
    public JSONObject dataSourcePage(@RequestBody JSONObject body)
    {
        return service.dataSourcePage(body);
    }

    @GetMapping("/datasource/all")
    public JSONObject dataSourceAll()
    {
        return service.dataSourceAll();
    }

    @GetMapping("/datasource/option")
    public JSONObject dataSourceOptions(@RequestParam(required = false) String dbType)
    {
        return service.dataSourceOptions(dbType);
    }

    @GetMapping("/datasource/{id}")
    public JSONObject dataSourceDetail(@PathVariable long id)
    {
        return service.dataSourceDetail(id);
    }

    @PostMapping("/datasource")
    public JSONObject dataSourceCreate(@RequestBody JSONObject body)
    {
        return service.dataSourceCreate(body);
    }

    @PutMapping("/datasource/{id}")
    public JSONObject dataSourceUpdate(@PathVariable long id, @RequestBody JSONObject body)
    {
        return service.dataSourceUpdate(id, body);
    }

    @DeleteMapping("/datasource/{id}")
    public JSONObject dataSourceDelete(@PathVariable long id)
    {
        return service.dataSourceDelete(id);
    }

    @DeleteMapping("/datasource/batch")
    public JSONObject dataSourceBatchDelete(@RequestBody java.util.List<Long> ids)
    {
        return service.dataSourceBatchDelete(ids);
    }

    @GetMapping("/datasource/{id}/test")
    public JSONObject dataSourceTest(@PathVariable long id)
    {
        return service.dataSourceTest(id);
    }

    @PostMapping("/datasource/test")
    public JSONObject dataSourceTestParams(@RequestBody JSONObject body)
    {
        return service.dataSourceTestParams(body);
    }

    @PostMapping("/datasource/batch-test")
    public JSONObject dataSourceBatchTest(@RequestBody java.util.List<Long> ids)
    {
        return service.dataSourceBatchTest(ids);
    }

    @GetMapping("/datasource/plugin/config")
    public JSONObject pluginConfig(@RequestParam String pluginType)
    {
        return service.pluginConfig(pluginType);
    }

    @PostMapping("/datasource/plugin/install")
    public JSONObject installPlugin(@RequestParam String pluginType)
    {
        return service.installPlugin(pluginType);
    }

    @GetMapping("/datasource/kafka/{id}/topics")
    public JSONObject kafkaTopics(@PathVariable long id)
    {
        return service.kafkaTopics(id);
    }

    @GetMapping("/datasource/kafka/{id}/messages")
    public JSONObject kafkaMessages(@PathVariable long id, @RequestParam String topic)
    {
        return service.kafkaMessages(id, topic);
    }

    @GetMapping("/datasource/kafka/{id}/configuration")
    public JSONObject kafkaConfiguration(@PathVariable long id, @RequestParam String topic,
            @RequestParam(defaultValue = "earliest") String startMode)
    {
        return service.kafkaConfiguration(id, topic, startMode);
    }

    @PostMapping("/batch/page")
    public JSONObject batchPage(@RequestBody JSONObject body)
    {
        return service.batchJobs(body);
    }

    @GetMapping("/batch/unique-id")
    public JSONObject batchUniqueId()
    {
        return service.batchUniqueId();
    }

    @GetMapping("/batch/{id}")
    public JSONObject batchDetail(@PathVariable long id)
    {
        return service.batchDetail(id);
    }

    @PostMapping("/batch")
    public JSONObject batchSave(@RequestBody JSONObject body)
    {
        return service.batchSave(body);
    }

    @DeleteMapping("/batch/{id}")
    public JSONObject batchDelete(@PathVariable long id)
    {
        return service.batchDelete(id);
    }

    @PostMapping("/batch/hocon")
    public JSONObject batchHocon(@RequestBody JSONObject body)
    {
        return service.batchHocon(body);
    }

    @GetMapping("/batch/{id}/execute")
    public JSONObject batchExecute(@PathVariable long id)
    {
        return service.batchExecute(id);
    }

    @PostMapping("/stream/page")
    public JSONObject streamPage(@RequestBody JSONObject body)
    {
        return service.streamJobs(body);
    }

    @GetMapping("/stream/{id}")
    public JSONObject streamDetail(@PathVariable long id)
    {
        return service.streamDetail(id);
    }

    @PostMapping("/stream")
    public JSONObject streamCreate(@RequestBody JSONObject body)
    {
        return service.streamCreate(body);
    }

    @PutMapping("/stream/{id}")
    public JSONObject streamUpdate(@PathVariable long id, @RequestBody JSONObject body)
    {
        return service.streamUpdate(id, body);
    }

    @DeleteMapping("/stream/{id}")
    public JSONObject streamDelete(@PathVariable long id)
    {
        return service.streamDelete(id);
    }

    @PostMapping("/stream/hocon")
    public JSONObject streamHocon(@RequestBody JSONObject body)
    {
        return service.streamHocon(body);
    }

    @PostMapping("/stream/{id}/execute")
    public JSONObject streamExecute(@PathVariable long id)
    {
        return service.streamExecute(id);
    }

    @GetMapping("/stream/{id}/runtime")
    public JSONObject streamRuntime(@PathVariable long id)
    {
        return service.streamRuntime(id);
    }

    @PostMapping("/stream/instances/{id}/stop")
    public JSONObject streamStop(@PathVariable long id,
            @RequestParam(defaultValue = "false") boolean savepoint)
    {
        return service.streamStop(id, savepoint);
    }

    @PostMapping("/stream/instances/page")
    public JSONObject streamInstances(@RequestBody JSONObject body)
    {
        return service.streamInstances(body);
    }

    @PostMapping("/instances/page")
    public JSONObject instances(@RequestBody JSONObject body)
    {
        return service.instances(body);
    }

    @GetMapping("/instances/{id}")
    public JSONObject instanceDetail(@PathVariable long id)
    {
        return service.instanceDetail(id);
    }

    @GetMapping("/instances/{id}/log")
    public JSONObject instanceLog(@PathVariable long id)
    {
        return service.instanceLog(id);
    }

    @GetMapping("/metrics/summary")
    public JSONObject metricsSummary(@RequestParam(defaultValue = "H24") String timeRange,
            @RequestParam(defaultValue = "ALL") String taskType)
    {
        return service.metricsSummary(timeRange, taskType);
    }

    @GetMapping("/metrics/charts")
    public JSONObject metricsCharts(@RequestParam(defaultValue = "D7") String timeRange,
            @RequestParam(defaultValue = "ALL") String taskType)
    {
        return service.metricsCharts(timeRange, taskType);
    }

    @GetMapping("/schedule/{id}/start")
    public JSONObject scheduleStart(@PathVariable long id)
    {
        return service.scheduleStart(id);
    }

    @GetMapping("/schedule/{id}/stop")
    public JSONObject scheduleStop(@PathVariable long id)
    {
        return service.scheduleStop(id);
    }

    @GetMapping("/schedule/times")
    public JSONObject scheduleTimes(@RequestParam String cron)
    {
        return service.scheduleTimes(cron);
    }

    @GetMapping("/catalog/{id}/tables")
    public JSONObject tables(@PathVariable long id,
            @RequestParam(required = false) String matchMode,
            @RequestParam(required = false) String keyword)
    {
        return service.tables(id, matchMode, keyword);
    }

    @PostMapping("/catalog/{id}/columns")
    public JSONObject columns(@PathVariable long id, @RequestBody JSONObject body)
    {
        return service.columns(id, body);
    }

    @PostMapping("/catalog/{id}/preview")
    public JSONObject preview(@PathVariable long id, @RequestBody JSONObject body)
    {
        return service.preview(id, body);
    }

    @PostMapping("/catalog/{id}/count")
    public JSONObject count(@PathVariable long id, @RequestBody JSONObject body)
    {
        return service.count(id, body);
    }

    @PostMapping("/catalog/{id}/sql-template")
    public JSONObject sqlTemplate(@PathVariable long id, @RequestBody JSONObject body)
    {
        return service.sqlTemplate(id, body);
    }

    @PostMapping("/catalog/{id}/resolve-sql")
    public JSONObject resolveSql(@PathVariable long id, @RequestBody JSONObject body)
    {
        return service.resolveSql(id, body);
    }
}
