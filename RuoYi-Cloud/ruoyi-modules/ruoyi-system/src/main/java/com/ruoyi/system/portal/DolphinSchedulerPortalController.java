package com.ruoyi.system.portal;

import java.io.IOException;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import com.ruoyi.common.core.exception.ServiceException;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.log.annotation.Log;
import com.ruoyi.common.log.enums.BusinessType;
import com.ruoyi.common.security.annotation.RequiresLogin;
import com.ruoyi.common.security.annotation.RequiresPermissions;
import com.ruoyi.common.security.utils.SecurityUtils;

@RestController
@RequestMapping("/portal/dolphinscheduler")
@RequiresLogin
public class DolphinSchedulerPortalController
{
    private final DolphinSchedulerReadService scheduler;
    private final DolphinSchedulerSessionController sessions;

    public DolphinSchedulerPortalController(DolphinSchedulerReadService scheduler,
            DolphinSchedulerSessionController sessions)
    {
        this.scheduler = scheduler;
        this.sessions = sessions;
    }

    @GetMapping("/projects")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult projects(@RequestParam(defaultValue = "1") int pageNo,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String searchVal)
    {
        return AjaxResult.success(scheduler.projects(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), pageNo, pageSize, searchVal));
    }

    @PostMapping("/projects")
    @RequiresPermissions("scheduler:project:create")
    @Log(title = "DolphinScheduler 项目创建", businessType = BusinessType.INSERT,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult createProject(@RequestBody ProjectInput project)
    {
        return AjaxResult.success(scheduler.createProject(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), project.name(), project.description()));
    }

    public record ProjectInput(String name, String description) {}

    @DeleteMapping("/projects/{projectCode}")
    @RequiresPermissions("scheduler:project:delete")
    @Log(title = "DolphinScheduler 项目删除", businessType = BusinessType.DELETE)
    public AjaxResult deleteProject(@PathVariable String projectCode, @RequestBody ProjectDeletion input)
    {
        scheduler.deleteProject(scheduler.projectAccess(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, true), input.name());
        return AjaxResult.success();
    }

    public record ProjectDeletion(String name) {}

    @GetMapping("/projects/{projectCode}/workflows")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult workflows(@PathVariable String projectCode, @RequestParam(defaultValue = "1") int pageNo,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String searchVal)
    {
        return AjaxResult.success(scheduler.workflows(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, pageNo, pageSize, searchVal));
    }

    @PostMapping("/projects/{projectCode}/workflows")
    @RequiresPermissions("scheduler:workflow:create")
    @Log(title = "DolphinScheduler 工作流创建", businessType = BusinessType.INSERT,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult createWorkflow(@PathVariable String projectCode, @RequestBody WorkflowInput input)
    {
        return AjaxResult.success(scheduler.createShellWorkflow(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, input));
    }

    public record WorkflowInput(String name, String description, String taskName, String script) {}

    @GetMapping("/projects/{projectCode}/workflows/{workflowCode}/dag")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult dag(@PathVariable String projectCode, @PathVariable String workflowCode)
    {
        return AjaxResult.success(scheduler.dag(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, workflowCode));
    }

    @GetMapping("/dag/datasources")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult dagDatasources(@RequestParam String type)
    {
        return AjaxResult.success(scheduler.dagDatasources(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), type));
    }

    @GetMapping("/dag/task-types")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult dagTaskTypes()
    {
        return AjaxResult.success(DolphinSchedulerTaskTypes.catalog());
    }

    @PostMapping("/projects/{projectCode}/workflows/dag")
    @RequiresPermissions("scheduler:workflow:create")
    @Log(title = "DolphinScheduler DAG 创建", businessType = BusinessType.INSERT,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult createDag(@PathVariable String projectCode, @RequestBody DolphinSchedulerDag.Input input)
    {
        return AjaxResult.success(scheduler.saveDag(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, null, input));
    }

    @PutMapping("/projects/{projectCode}/workflows/{workflowCode}/dag")
    @RequiresPermissions("scheduler:workflow:edit")
    @Log(title = "DolphinScheduler DAG 编辑", businessType = BusinessType.UPDATE,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult updateDag(@PathVariable String projectCode, @PathVariable String workflowCode,
            @RequestBody DolphinSchedulerDag.Input input)
    {
        return AjaxResult.success(scheduler.saveDag(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, workflowCode, input));
    }

    @PostMapping(value = "/resources", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @RequiresPermissions("scheduler:resource:manage")
    @Log(title = "DolphinScheduler 资源上传", businessType = BusinessType.INSERT,
            isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult uploadResource(@RequestParam MultipartFile file)
    {
        if (file.isEmpty() || file.getSize() > DolphinSchedulerReadService.MAX_RESOURCE_BYTES)
        {
            throw new ServiceException("文件大小必须介于 1 字节和 1 MiB 之间", 400);
        }
        try
        {
            scheduler.uploadResource(SecurityUtils.getUserId(), SecurityUtils.isAdmin(), sessions.currentSession(),
                    file.getOriginalFilename(), file.getBytes());
        }
        catch (IOException ex)
        {
            throw new ServiceException("无法读取上传文件", 400);
        }
        return AjaxResult.success();
    }

    @GetMapping("/resources/download")
    @RequiresPermissions("scheduler:resource:list")
    public ResponseEntity<byte[]> downloadResource(@RequestParam String name)
    {
        byte[] bytes = scheduler.downloadResource(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), name);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
                .header("X-Content-Type-Options", "nosniff").body(bytes);
    }

    @GetMapping("/task-instances/{taskInstanceId}/log")
    @RequiresPermissions("scheduler:task:log")
    public AjaxResult taskLog(@PathVariable int taskInstanceId,
            @RequestParam(defaultValue = "0") int skipLineNum, @RequestParam(defaultValue = "200") int limit)
    {
        return AjaxResult.success(scheduler.taskLog(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), taskInstanceId, skipLineNum, limit));
    }

    @GetMapping("/projects/{projectCode}/workflow-instances")
    @RequiresPermissions("portal:entry:scheduler-runs")
    public AjaxResult workflowInstances(@PathVariable String projectCode, @RequestParam(defaultValue = "1") int pageNo,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String workflowCode,
            @RequestParam(required = false) String searchVal, @RequestParam(required = false) String state)
    {
        return AjaxResult.success(scheduler.workflowInstances(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, pageNo, pageSize, workflowCode, searchVal, state));
    }

    @GetMapping("/projects/{projectCode}/workflow-schedules")
    @RequiresPermissions("portal:entry:scheduler-projects")
    public AjaxResult workflowSchedules(@PathVariable String projectCode, @RequestParam(defaultValue = "1") int pageNo,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String searchVal)
    {
        return AjaxResult.success(scheduler.projectSchedules(SecurityUtils.getUserId(), SecurityUtils.isAdmin(),
                sessions.currentSession(), projectCode, pageNo, pageSize, searchVal));
    }
}
