# Design

## Context

DolphinScheduler、OpenMetadata 和 Superset 共享 Keycloak，SeaTunnel Web 已支持门户短期票据。Doris 3.0 的 Web 控制台使用 Doris 自己的会话。

## Goals / Non-Goals

- 已登录门户的用户从菜单进入五个组件时自动建立会话，过期或配置错误时由门户处理。
- 使用现有 Keycloak 登录和权限映射，并保持组件各自的业务授权。

## Decisions

- 调整一级菜单的默认排序，更新已有开发环境中的原默认排序值。
- 原生 OIDC 在当前浏览器页签发起及返回，复用顶层 Keycloak 会话。门户保存这次跳转的来源和返回页签，组件完成后回到原页签。组件内的登录入口通知门户重连。
- Doris 通过门户后端签发的一次性短期票据启动会话。凭据由后端按门户用户 ID 从显式绑定读取。代理只为具有有效门户会话的浏览器转发 Doris 请求。
- 本地环境为开发管理员创建独立 Doris 账号。组件保留原有账号权限，首次身份验证由 Keycloak 管理。

## Risks / Trade-offs

- 组件与门户需要可访问、允许嵌入的 URL。连接失败时工作台显示可重试的状态。
- Doris 绑定需要预建具备合适数据库权限的账号。组件配置和服务密钥由运行环境提供。
