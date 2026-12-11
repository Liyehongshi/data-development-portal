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
@RequestMapping("/portal/dolphinscheduler/projects/{projectCode}/workflow-instances/{id}")
@RequiresLogin
public class DolphinSchedulerInstanceController
{
    private final DolphinSchedulerReadService scheduler;
    private final DolphinSchedulerSessionController sessions;

    public DolphinSchedulerInstanceController(DolphinSchedulerReadService scheduler, DolphinSchedulerSessionController sessions)
    {
        this.scheduler = scheduler;
        this.sessions = sessions;
    }

    @GetMapping("/dag")
    @RequiresPermissions("portal:entry:scheduler-runs")
    public AjaxResult dag(@PathVariable String projectCode, @PathVariable int id)
    {
        return AjaxResult.success(scheduler.instanceDag(access(projectCode, id, false)));
    }

    @PutMapping("/dag")
    @RequiresPermissions("scheduler:instance:edit")
    @Log(title = "DolphinScheduler 运行实例编辑", businessType = BusinessType.UPDATE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult edit(@PathVariable String projectCode, @PathVariable int id, @RequestBody DolphinSchedulerDag.Input input)
    {
        return AjaxResult.success(scheduler.saveInstanceDag(access(projectCode, id, true), input));
    }

    @PostMapping("/control")
    @RequiresPermissions("scheduler:instance:control")
    @Log(title = "DolphinScheduler 运行实例控制", businessType = BusinessType.OTHER,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult control(@PathVariable String projectCode, @PathVariable int id, @RequestBody Action input)
    {
        scheduler.controlInstance(access(projectCode, id, true), input.action());
        return AjaxResult.success();
    }

    @DeleteMapping
    @RequiresPermissions("scheduler:instance:delete")
    @Log(title = "DolphinScheduler 运行实例删除", businessType = BusinessType.DELETE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult delete(@PathVariable String projectCode, @PathVariable int id, @RequestBody Delete input)
    {
        scheduler.deleteInstance(access(projectCode, id, true), input.name());
        return AjaxResult.success();
    }

    private DolphinSchedulerReadService.InstanceAccess access(String projectCode, int id, boolean write)
    {
        return scheduler.instanceAccess(SecurityUtils.getUserId(), SecurityUtils.isAdmin(), sessions.currentSession(),
                projectCode, id, write);
    }

    public record Action(String action) {}
    public record Delete(String name) {}
}
