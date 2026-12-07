# Proposal

## Why

若依已通过 Keycloak 完成统一登录，用户打开 SeaTunnel Web 时仍需输入组件账号，打断了工作台流程。

## What Changes

- 从若依「数据集成 → SeaTunnel Web」进入时，复用已认证的门户会话建立组件会话。
- 仅为有门户入口权限且已绑定有效组件账号的用户建立会话。
- 在启用统一认证的本地部署中，SeaTunnel Web 的登录入口转到若依，密码登录接口关闭。
- 继续保留 SeaTunnel Web 源码、现有元数据库和 Portal Local 启动入口。

## Capabilities

### New Capabilities

- `seatunnel-web-sso` 记录 SeaTunnel Web 的统一身份和组件会话要求。

### Modified Capabilities

无。

## Impact

涉及若依系统服务、门户工作台前端、SeaTunnel Web 登录与会话校验、本地 Compose 配置和开发说明。
