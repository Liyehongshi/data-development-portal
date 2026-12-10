package org.apache.seatunnel.admin.service.impl;

import lombok.extern.slf4j.Slf4j;
import org.apache.seatunnel.admin.service.SeaTunnelJobExecutorService;
import org.apache.seatunnel.admin.service.SeaTunnelJobInstanceService;
import org.apache.seatunnel.admin.thirdparty.client.SeatunnelRestClient;
import org.apache.seatunnel.admin.thirdparty.metrics.JobSubmitter;
import org.apache.seatunnel.communal.bean.vo.SeatunnelJobInstanceVO;
import org.apache.seatunnel.communal.enums.JobMode;
import org.apache.seatunnel.communal.enums.JobStatus;
import org.apache.seatunnel.communal.enums.RunMode;

import org.springframework.stereotype.Service;


@Service
@Slf4j
public class SeaTunnelJobExecutorServiceImpl implements SeaTunnelJobExecutorService {

    private final SeaTunnelJobInstanceService instanceService;
    private final JobSubmitter jobSubmitter;
    private final SeatunnelRestClient restClient;

    public SeaTunnelJobExecutorServiceImpl(SeaTunnelJobInstanceService instanceService,
                                           JobSubmitter jobSubmitter,
                                           SeatunnelRestClient restClient) {
        this.instanceService = instanceService;
        this.jobSubmitter = jobSubmitter;
        this.restClient = restClient;
    }


    @Override
    public Long jobExecute(Long jobDefineId, RunMode runMode) {

        SeatunnelJobInstanceVO instance = instanceService.create(jobDefineId, runMode);

        Long instanceId = instance.getId();
        String jobConfig = instance.getJobConfig();

        log.info("Job execute requested: jobDefineId={}, runMode={}, instanceId={}",
                jobDefineId, runMode, instanceId);

        jobSubmitter.submit(instanceId, jobConfig);

        return instanceId;

    }

    @Override
    public Long jobExecuteStream(Long streamDefinitionId, RunMode runMode) {
        SeatunnelJobInstanceVO instance = instanceService.createStream(streamDefinitionId, runMode);
        jobSubmitter.submit(instance.getId(), instance.getJobConfig());
        return instance.getId();
    }

    @Override
    public Long jobStopStream(Long jobInstanceId, boolean stopWithSavepoint) {
        SeatunnelJobInstanceVO instance = instanceService.selectById(jobInstanceId);
        if (instance.getJobType() != JobMode.STREAMING) {
            throw new IllegalArgumentException("Only streaming instances can be stopped here");
        }
        if (instance.getJobEngineId() == null) {
            throw new IllegalStateException("Streaming instance has no Engine Job ID");
        }

        restClient.stopJob(instance.getJobEngineId(), stopWithSavepoint);
        instanceService.updateStatusIfActive(jobInstanceId, JobStatus.CANCELING);
        return jobInstanceId;
    }

    @Override
    public Long jobPause(Long jobInstanceId) {
        // TODO: 你后面要做 pause/stop，需要对接 restClient stopJob/savepoint 等
        SeatunnelJobInstanceVO jobInstance = instanceService.selectById(jobInstanceId);
        return jobInstanceId;
    }

    @Override
    public Long jobStore(Long jobInstanceId) {
        // TODO implement stop
        throw new UnsupportedOperationException("Stop not implemented");
    }
}
