# Superset 工作台接入

## Context

若依门户已有原生组件页签和 Superset 嵌入 SDK。Keycloak 服务于若依、DolphinScheduler 和 OpenMetadata。Superset 通过专用服务账户签发访客令牌。

## Goals / Non-Goals

- 使用已登录的 Keycloak 身份进入可操作的 Superset 原生工作台。
- 复用已有看板和访客令牌，保留门户及组件的授权检查。

## Decisions

- 若依新增 `report-workspace` 目标，复用原生页签与顶层认证回调。Superset 独立使用 OIDC 客户端，按已配置的组映射角色。
- Superset 原生服务账户使用 Keycloak 的稳定主体标识，避免按用户名接管现有本地账户。原嵌入服务账户继续通过受限接口申请令牌。
- 反向代理使用现有 Superset 公开源，在完成认证后的固定路径通知原页签。角色不匹配时由 Superset 拒绝入口。

## Risks / Trade-offs

- 首次认证涉及浏览器顶层跳转，部署时需核对实际回调和会话 cookie。
- 本机验收在已有 Keycloak 和 Superset 数据上执行。升级后回归原生登录、角色和已发布看板。
