package org.apache.seatunnel.admin.service;

import com.baomidou.mybatisplus.extension.service.IService;
import org.apache.seatunnel.communal.bean.dto.BaseSeatunnelJobDefinitionDTO;
import org.apache.seatunnel.communal.bean.dto.SeatunnelJobInstanceDTO;
import org.apache.seatunnel.communal.bean.entity.PaginationResult;
import org.apache.seatunnel.communal.bean.po.SeatunnelJobInstancePO;
import org.apache.seatunnel.communal.bean.vo.SeatunnelJobInstanceVO;
import org.apache.seatunnel.communal.enums.JobStatus;
import org.apache.seatunnel.communal.enums.RunMode;

public interface SeaTunnelJobInstanceService extends IService<SeatunnelJobInstancePO> {

    SeatunnelJobInstanceVO create(Long jobDefineId, RunMode runMode);

    SeatunnelJobInstanceVO createStream(Long streamDefinitionId, RunMode runMode);

    SeatunnelJobInstanceVO createAndSubmit(Long jobDefineId, RunMode runMode);

    PaginationResult<SeatunnelJobInstanceVO> paging(SeatunnelJobInstanceDTO dto);

    String buildHoconConfig(BaseSeatunnelJobDefinitionDTO dto);

    String buildHoconConfigByWholeSync(BaseSeatunnelJobDefinitionDTO dto);

    String buildHoconConfigWithStream(BaseSeatunnelJobDefinitionDTO dto);

    SeatunnelJobInstanceVO selectById(Long id);

    SeatunnelJobInstanceVO latestInstance(Long definitionId,
            org.apache.seatunnel.communal.enums.JobMode jobType);

    String getLogContent(Long instanceId);

    boolean existsRunningInstance(Long definitionId);

    boolean existsRunningInstance(Long definitionId,
            org.apache.seatunnel.communal.enums.JobMode jobType);

    void deleteInstancesByDefinitionId(Long definitionId);

    void deleteMetricsByDefinitionId(Long definitionId);

    void removeAllByDefinitionId(Long definitionId);

    void updateStatus(Long instanceId, JobStatus status);

    void updateStatus(Long instanceId, JobStatus status, String errorMessage);

    boolean updateStatusIfActive(Long instanceId, JobStatus status);

    void updateStatusAndEngineId(Long instanceId, JobStatus status, String engineJobId);

    void reconcileInstanceStatus(Long instanceId);

    void reconcileUnfinishedInstanceStatuses();
}
