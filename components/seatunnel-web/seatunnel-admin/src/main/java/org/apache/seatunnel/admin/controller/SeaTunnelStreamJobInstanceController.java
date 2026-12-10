package org.apache.seatunnel.admin.controller;

import jakarta.annotation.Resource;
import org.apache.seatunnel.admin.service.SeaTunnelJobExecutorService;
import org.apache.seatunnel.admin.service.SeaTunnelJobInstanceService;
import org.apache.seatunnel.communal.bean.dto.SeatunnelJobInstanceDTO;
import org.apache.seatunnel.communal.bean.entity.PaginationResult;
import org.apache.seatunnel.communal.bean.entity.Result;
import org.apache.seatunnel.communal.bean.vo.SeatunnelJobInstanceVO;
import org.apache.seatunnel.communal.enums.JobMode;
import org.apache.seatunnel.communal.enums.RunMode;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/job/stream-instance")
public class SeaTunnelStreamJobInstanceController {

    @Resource
    private SeaTunnelJobExecutorService executorService;

    @Resource
    private SeaTunnelJobInstanceService instanceService;

    @PostMapping("/execute/{definitionId}")
    public Result<Long> execute(@PathVariable Long definitionId) {
        return Result.buildSuc(executorService.jobExecuteStream(definitionId, RunMode.MANUAL));
    }

    @PostMapping("/{instanceId}/stop")
    public Result<Long> stop(@PathVariable Long instanceId,
            @RequestParam(defaultValue = "false") boolean savepoint) {
        return Result.buildSuc(executorService.jobStopStream(instanceId, savepoint));
    }

    @GetMapping("/definition/{definitionId}/latest")
    public Result<SeatunnelJobInstanceVO> latest(@PathVariable Long definitionId) {
        return Result.buildSuc(instanceService.latestInstance(definitionId, JobMode.STREAMING));
    }

    @PostMapping("/page")
    public PaginationResult<SeatunnelJobInstanceVO> page(@RequestBody SeatunnelJobInstanceDTO dto) {
        dto.setJobType(JobMode.STREAMING);
        return instanceService.paging(dto);
    }
}
