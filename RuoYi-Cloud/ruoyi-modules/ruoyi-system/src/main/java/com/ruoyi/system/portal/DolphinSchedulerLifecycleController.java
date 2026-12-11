package com.ruoyi.system.portal;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.log.annotation.Log;
import com.ruoyi.common.log.enums.BusinessType;
import com.ruoyi.common.security.annotation.RequiresLogin;
import com.ruoyi.common.security.annotation.RequiresPermissions;
import com.ruoyi.common.security.utils.SecurityUtils;

@RestController
@RequestMapping("/portal/dolphinscheduler/projects/{projectCode}/workflows/{workflowCode}")
@RequiresLogin
public class DolphinSchedulerLifecycleController
{
    private final DolphinSchedulerReadService scheduler;
    private final DolphinSchedulerSessionController sessions;

    public DolphinSchedulerLifecycleController(DolphinSchedulerReadService scheduler, DolphinSchedulerSessionController sessions)
    {
        this.scheduler = scheduler;
        this.sessions = sessions;
    }

    @PostMapping("/release")
    @RequiresPermissions("scheduler:workflow:publish")
    @Log(title = "DolphinScheduler 工作流发布状态", businessType = BusinessType.UPDATE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult release(@PathVariable String projectCode, @PathVariable String workflowCode, @RequestBody Release input)
    {
        scheduler.releaseWorkflow(access(projectCode, workflowCode, true), input.state());
        return AjaxResult.success();
    }

    @PostMapping("/run")
    @RequiresPermissions("scheduler:workflow:run")
    @Log(title = "DolphinScheduler 手动运行", businessType = BusinessType.OTHER,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult run(@PathVariable String projectCode, @PathVariable String workflowCode, @RequestBody Run input)
    {
        return AjaxResult.success(scheduler.runWorkflow(access(projectCode, workflowCode, true), input.failureStrategy()));
    }

    @PostMapping("/copy")
    @RequiresPermissions("scheduler:workflow:copy")
    @Log(title = "DolphinScheduler 工作流复制", businessType = BusinessType.INSERT,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult copy(@PathVariable String projectCode, @PathVariable String workflowCode)
    {
        scheduler.copyWorkflow(access(projectCode, workflowCode, true));
        return AjaxResult.success();
    }

    @DeleteMapping
    @RequiresPermissions("scheduler:workflow:delete")
    @Log(title = "DolphinScheduler 工作流删除", businessType = BusinessType.DELETE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult delete(@PathVariable String projectCode, @PathVariable String workflowCode, @RequestBody Delete input)
    {
        scheduler.deleteWorkflow(access(projectCode, workflowCode, true), input.name());
        return AjaxResult.success();
    }

    @GetMapping("/schedule")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult schedule(@PathVariable String projectCode, @PathVariable String workflowCode)
    {
        return AjaxResult.success(scheduler.workflowSchedule(access(projectCode, workflowCode, false)));
    }

    @PostMapping("/schedule/preview")
    @RequiresPermissions("scheduler:workflow:schedule")
    public AjaxResult preview(@PathVariable String projectCode, @PathVariable String workflowCode,
            @RequestBody DolphinSchedulerReadService.ScheduleInput input)
    {
        return AjaxResult.success(scheduler.previewSchedule(access(projectCode, workflowCode, true), input));
    }

    @PutMapping("/schedule")
    @RequiresPermissions("scheduler:workflow:schedule")
    @Log(title = "DolphinScheduler 定时保存", businessType = BusinessType.UPDATE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult saveSchedule(@PathVariable String projectCode, @PathVariable String workflowCode,
            @RequestBody DolphinSchedulerReadService.ScheduleInput input)
    {
        return AjaxResult.success(scheduler.saveSchedule(access(projectCode, workflowCode, true), input));
    }

    @PostMapping("/schedule/{id}/release")
    @RequiresPermissions("scheduler:workflow:schedule")
    @Log(title = "DolphinScheduler 定时发布状态", businessType = BusinessType.UPDATE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult releaseSchedule(@PathVariable String projectCode, @PathVariable String workflowCode,
            @PathVariable int id, @RequestBody Release input)
    {
        scheduler.releaseSchedule(access(projectCode, workflowCode, true), id, input.state());
        return AjaxResult.success();
    }

    @DeleteMapping("/schedule/{id}")
    @RequiresPermissions("scheduler:workflow:schedule")
    @Log(title = "DolphinScheduler 定时删除", businessType = BusinessType.DELETE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult deleteSchedule(@PathVariable String projectCode, @PathVariable String workflowCode, @PathVariable int id)
    {
        scheduler.deleteSchedule(access(projectCode, workflowCode, true), id);
        return AjaxResult.success();
    }

    private DolphinSchedulerReadService.WorkflowAccess access(String projectCode, String workflowCode, boolean requiresSession)
    {
        return scheduler.workflowAccess(SecurityUtils.getUserId(), SecurityUtils.isAdmin(), sessions.currentSession(),
                projectCode, workflowCode, requiresSession);
    }

    public record Release(String state) {}

    public record Run(String failureStrategy) {}

    public record Delete(String name) {}
}
