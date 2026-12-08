package com.ruoyi.system.portal;

import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("data-portal")
public record PortalProperties(Map<String, Workspace> workspaces, Map<String, Target> targets,
        Scheduler scheduler, Superset superset)
{
    public PortalProperties
    {
        workspaces = workspaces == null ? Map.of() : Map.copyOf(workspaces);
        targets = targets == null ? Map.of() : Map.copyOf(targets);
    }

    public record Workspace(String origin, String loginPath) {}

    public record Target(String workspace, String path, String dashboardId, Long menuId) {}

    public record Scheduler(String apiUrl, String projectCode, String token) {}

    public record Superset(String apiUrl, String username, String password) {}
}
