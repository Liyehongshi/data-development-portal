package com.ruoyi.system.portal;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.alibaba.fastjson2.JSONObject;
import com.ruoyi.common.security.annotation.RequiresLogin;
import com.ruoyi.common.security.auth.AuthUtil;

@RestController
@RequestMapping("/portal/seatunnel/api/connectors")
@RequiresLogin
public class SeatunnelConnectorController
{
    private final SeatunnelConnectorService service;

    public SeatunnelConnectorController(SeatunnelConnectorService service)
    {
        this.service = service;
    }

    @GetMapping
    public JSONObject connectors()
    {
        AuthUtil.checkPermi(SeatunnelConnectorService.VIEW_PERMISSION);
        return success(service.connectors());
    }

    @PostMapping("/{id}/ensure")
    public JSONObject ensure(@PathVariable String id)
    {
        AuthUtil.checkPermi(SeatunnelConnectorService.INSTALL_PERMISSION);
        return success(service.ensure(id));
    }

    @PostMapping("/{id}/sync")
    public JSONObject sync(@PathVariable String id)
    {
        AuthUtil.checkPermi(SeatunnelConnectorService.INSTALL_PERMISSION);
        return success(service.sync(id));
    }

    @PostMapping("/sync-missing")
    public JSONObject syncMissing()
    {
        AuthUtil.checkPermi(SeatunnelConnectorService.INSTALL_PERMISSION);
        return success(service.syncMissing());
    }

    @GetMapping("/tasks/{taskId}")
    public JSONObject task(@PathVariable String taskId)
    {
        AuthUtil.checkPermi(SeatunnelConnectorService.INSTALL_PERMISSION);
        return success(service.task(taskId));
    }

    private static JSONObject success(Object data)
    {
        JSONObject result = new JSONObject();
        result.put("code", 0);
        result.put("data", data);
        return result;
    }
}
