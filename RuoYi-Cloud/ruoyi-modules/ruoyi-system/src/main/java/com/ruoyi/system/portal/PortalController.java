package com.ruoyi.system.portal;

import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.security.annotation.RequiresLogin;

@RestController
@RequestMapping("/portal")
@RequiresLogin
public class PortalController
{
    private final PortalService portal;

    public PortalController(PortalService portal)
    {
        this.portal = portal;
    }

    @GetMapping("/entry/{target}")
    public AjaxResult entry(@PathVariable String target,
            @RequestParam(required = false) String project, @RequestParam(required = false) String instance)
    {
        return AjaxResult.success(portal.entry(target, project, instance));
    }

    @GetMapping("/workflow/recent")
    public AjaxResult recentRuns()
    {
        return AjaxResult.success(portal.recentRuns());
    }

    @GetMapping("/scheduler/projects")
    public AjaxResult schedulerProjects(@RequestParam(defaultValue = "1") int pageNo,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String searchVal)
    {
        return AjaxResult.success(portal.schedulerProjects(pageNo, pageSize, searchVal));
    }

    @GetMapping("/scheduler/projects/{projectCode}/workflow-instances")
    public AjaxResult schedulerWorkflowInstances(@PathVariable String projectCode,
            @RequestParam(defaultValue = "1") int pageNo, @RequestParam(defaultValue = "20") int pageSize)
    {
        return AjaxResult.success(portal.schedulerWorkflowInstances(projectCode, pageNo, pageSize));
    }

    @PostMapping("/report/{target}/guest-token")
    public ResponseEntity<AjaxResult> guestToken(@PathVariable String target)
    {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(AjaxResult.success(Map.of("token", portal.guestToken(target))));
    }
}
