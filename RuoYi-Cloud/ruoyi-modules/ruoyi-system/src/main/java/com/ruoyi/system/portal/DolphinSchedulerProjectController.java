package com.ruoyi.system.portal;

import tools.jackson.databind.JsonNode;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.log.annotation.Log;
import com.ruoyi.common.log.enums.BusinessType;
import com.ruoyi.common.security.annotation.RequiresPermissions;
import com.ruoyi.common.security.utils.SecurityUtils;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/portal/dolphinscheduler/projects/{project}")
public class DolphinSchedulerProjectController
{
    private final DolphinSchedulerReadService scheduler;
    private final DolphinSchedulerSessionController sessions;

    public DolphinSchedulerProjectController(DolphinSchedulerReadService scheduler, DolphinSchedulerSessionController sessions)
    {
        this.scheduler = scheduler;
        this.sessions = sessions;
    }

    @GetMapping("/overview")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult overview(@PathVariable String project, @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate)
    {
        return AjaxResult.success(scheduler.projectOverview(access(project, false), startDate, endDate));
    }

    @GetMapping("/parameters")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult parameters(@PathVariable String project, @RequestParam(defaultValue = "1") int pageNo,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String searchVal,
            @RequestParam(required = false) String dataType)
    {
        return AjaxResult.success(scheduler.projectParameters(access(project, false), pageNo, pageSize, searchVal, dataType));
    }

    @PostMapping("/parameters")
    @RequiresPermissions("scheduler:project:parameters")
    @Log(title = "DolphinScheduler 项目参数", businessType = BusinessType.INSERT, isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult createParameter(@PathVariable String project, @RequestBody DolphinSchedulerReadService.ParameterInput input)
    {
        scheduler.saveProjectParameter(access(project, true), null, input);
        return AjaxResult.success();
    }

    @PutMapping("/parameters/{code}")
    @RequiresPermissions("scheduler:project:parameters")
    @Log(title = "DolphinScheduler 项目参数", businessType = BusinessType.UPDATE, isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult updateParameter(@PathVariable String project, @PathVariable String code,
            @RequestBody DolphinSchedulerReadService.ParameterInput input)
    {
        scheduler.saveProjectParameter(access(project, true), code, input);
        return AjaxResult.success();
    }

    @DeleteMapping("/parameters/{code}")
    @RequiresPermissions("scheduler:project:parameters")
    @Log(title = "DolphinScheduler 项目参数", businessType = BusinessType.DELETE, isSaveRequestData = false)
    public AjaxResult deleteParameter(@PathVariable String project, @PathVariable String code)
    {
        scheduler.deleteProjectParameter(access(project, true), code);
        return AjaxResult.success();
    }

    @GetMapping("/preferences")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult preferences(@PathVariable String project)
    {
        return AjaxResult.success(scheduler.projectPreferences(access(project, false)));
    }

    @PutMapping("/preferences")
    @RequiresPermissions("scheduler:project:preferences")
    @Log(title = "DolphinScheduler 项目偏好", businessType = BusinessType.UPDATE, isSaveRequestData = false)
    public AjaxResult savePreferences(@PathVariable String project, @RequestBody JsonNode preferences)
    {
        scheduler.saveProjectPreferences(access(project, true), preferences);
        return AjaxResult.success();
    }

    @PostMapping("/preferences/state")
    @RequiresPermissions("scheduler:project:preferences")
    @Log(title = "DolphinScheduler 项目偏好状态", businessType = BusinessType.UPDATE)
    public AjaxResult preferenceState(@PathVariable String project, @RequestBody PreferenceState request)
    {
        if (request.enabled() == null)
        {
            return AjaxResult.error("缺少项目偏好启用状态");
        }
        scheduler.setProjectPreferenceState(access(project, true), request.enabled());
        return AjaxResult.success();
    }

    public record PreferenceState(Boolean enabled)
    {
    }

    @GetMapping("/workflows/{workflow}/tasks")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult tasks(@PathVariable String project, @PathVariable String workflow)
    {
        return AjaxResult.success(scheduler.workflowTasks(access(project, false), workflow));
    }

    @GetMapping("/task-instances")
    @RequiresPermissions("portal:entry:scheduler-runs")
    public AjaxResult taskInstances(@PathVariable String project, @RequestParam(defaultValue = "1") int pageNo,
            @RequestParam(defaultValue = "20") int pageSize, DolphinSchedulerReadService.TaskFilters filters)
    {
        return AjaxResult.success(scheduler.projectTaskInstances(access(project, false), pageNo, pageSize, filters));
    }

    @PostMapping("/task-instances/{id}/force-success")
    @RequiresPermissions("scheduler:task:control")
    @Log(title = "DolphinScheduler 任务置成功", businessType = BusinessType.UPDATE)
    public AjaxResult forceSuccess(@PathVariable String project, @PathVariable int id)
    {
        scheduler.forceTaskSuccess(access(project, true), id);
        return AjaxResult.success();
    }

    private DolphinSchedulerReadService.ProjectAccess access(String project, boolean write)
    {
        return scheduler.projectAccess(SecurityUtils.getUserId(), SecurityUtils.isAdmin(), sessions.currentSession(), project, write);
    }
}
