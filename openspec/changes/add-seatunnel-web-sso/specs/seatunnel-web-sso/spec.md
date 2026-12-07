# Spec Delta

## Purpose

让用户在若依完成统一身份认证后进入 SeaTunnel Web 管理数据集成任务，并由 SeaTunnel Web 根据已绑定的本地账号控制组件会话和业务访问。

## ADDED Requirements

### Requirement: 从门户进入工作台

具有 SeaTunnel Web 入口权限和有效组件账号绑定的用户 SHALL 在 Keycloak 登录若依后进入 SeaTunnel Web，无需在组件再次输入密码。

#### Scenario: 在若依打开工作台
- **WHEN** 已通过统一身份登录的获授权用户在若依点击 SeaTunnel Web
- **THEN** 门户内的工作台 SHALL 建立对应组件账号的会话并加载已登录页面

#### Scenario: 直接访问未登录的工作台
- **WHEN** 没有有效组件会话的用户直接访问 SeaTunnel Web
- **THEN** 工作台 SHALL 转到若依当前的统一认证入口

### Requirement: 维护身份和会话边界

系统 MUST 只为通过统一身份登录且已授权并绑定了启用组件账号的用户建立组件会话。会话交接凭证 MUST 有效期短且只能使用一次。启用统一认证后，组件业务接口 MUST 要求有效组件会话，密码登录 SHALL 关闭。

#### Scenario: 权限或账号绑定不足
- **WHEN** 用户缺少入口权限或绑定的组件账号未启用
- **THEN** 系统 MUST 拒绝建立组件会话

#### Scenario: 交接凭证不可重放
- **WHEN** 已使用或过期的交接凭证再次提交
- **THEN** 组件 MUST 拒绝请求且不创建会话

#### Scenario: 独立密码登录已关闭
- **WHEN** 用户在启用统一认证的环境调用组件密码登录接口或在无有效会话时调用业务接口
- **THEN** 组件 MUST 拒绝请求
