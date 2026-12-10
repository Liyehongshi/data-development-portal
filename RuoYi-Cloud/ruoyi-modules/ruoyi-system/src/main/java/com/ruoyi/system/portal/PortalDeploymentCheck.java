package com.ruoyi.system.portal;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONException;
import com.ruoyi.system.mapper.SysMenuMapper;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import org.apache.commons.lang3.StringUtils;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
class PortalDeploymentCheck implements ApplicationRunner
{
    private final PortalProperties configuration;
    private final SysMenuMapper menus;

    PortalDeploymentCheck(PortalProperties configuration, SysMenuMapper menus)
    {
        this.configuration = configuration;
        this.menus = menus;
    }

    @Override
    public void run(ApplicationArguments arguments)
    {
        if (configuration.workspaces().values().stream().allMatch(
                entry -> StringUtils.isAllBlank(entry.origin(), entry.loginPath())))
        {
            return;
        }
        List<String> errors = new ArrayList<>();
        configuration.workspaces().forEach((name, entry) -> {
            if (!validOrigin(entry.origin()) || !localPath(entry.loginPath()))
            {
                errors.add(name + ": 需要有效的 origin 和 login-path");
            }
        });
        configuration.targets().forEach((name, entry) -> {
            if (!configuration.workspaces().containsKey(entry.workspace()))
            {
                errors.add(name + ": workspace 未注册");
            }
            if (entry.path() != null && entry.path().contains("{project}") && !"scheduler".equals(entry.workspace()))
            {
                errors.add(name + ": {project} 只支持 DolphinScheduler");
            }
            if (!validMenu(name, entry.menuId()))
            {
                errors.add(name + ": 缺少对应菜单或权限 portal:entry:" + name);
            }
        });
        if (!errors.isEmpty())
        {
            throw new IllegalStateException("门户部署配置校验失败\n" + String.join("\n", errors));
        }
    }

    private boolean validMenu(String target, Long menuId)
    {
        var menu = menuId == null ? null : menus.selectMenuById(menuId);
        if (menu == null || !("portal:entry:" + target).equals(menu.getPerms()))
        {
            return false;
        }
        if ("F".equals(menu.getMenuType()) && StringUtils.isBlank(menu.getComponent()))
        {
            return true;
        }
        if (!supportedComponent(target, menu.getComponent()))
        {
            return false;
        }
        try
        {
            var query = JSON.parseObject(menu.getQuery());
            return query != null && target.equals(query.getString("target"));
        }
        catch (JSONException ex)
        {
            return false;
        }
    }

    private static boolean supportedComponent(String target, String component)
    {
        return "portal/workspace/index".equals(component)
                || ("scheduler-projects".equals(target) && "data-development/index".equals(component))
                || ("seatunnel-home".equals(target) && "data-integration/index".equals(component));
    }

    private static boolean validOrigin(String origin)
    {
        if (StringUtils.isBlank(origin)) return false;
        try
        {
            URI url = URI.create(origin);
            return ("http".equals(url.getScheme()) || "https".equals(url.getScheme()))
                    && url.getHost() != null && url.getUserInfo() == null && url.getRawQuery() == null
                    && url.getRawFragment() == null && ("".equals(url.getRawPath()) || "/".equals(url.getRawPath()));
        }
        catch (IllegalArgumentException ex)
        {
            return false;
        }
    }

    private static boolean localPath(String path)
    {
        if (path == null || !path.startsWith("/") || path.startsWith("//")) return false;
        try
        {
            return URI.create(path).getRawAuthority() == null;
        }
        catch (IllegalArgumentException ex)
        {
            return false;
        }
    }
}
