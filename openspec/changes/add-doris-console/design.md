# Design

## Context

固定版本的 Doris 3.0.8 FE 自带 Web 控制台，完整开发环境发布其 HTTP 端口。门户已有按目标标识授权、返回源地址并在页签中加载原生工作台的功能。

## Goals / Non-Goals

- 在若依中发现并打开 Doris FE 控制台。
- 通过 Doris 原生账号登录，在 Doris 账号权限范围内使用控制台。

## Decisions

- 为 Doris 注册 `doris-console` 工作台目标。菜单使用现有 `portal/workspace/index` 和独立权限字符 `portal:entry:doris-console`。
- 完整开发环境的入口默认指向 `http://127.0.0.1:18030`。独立部署通过 `PORTAL_DORIS_ORIGIN` 设置浏览器可访问的源地址。
- 沿用幂等的门户菜单脚本兼容现有数据库。新增项首次由管理员访问，可通过角色管理分配。
- 门户只提供控制台地址。Doris 接收自己的登录凭据和管理会话，门户的 Keycloak 身份用于门户入口鉴权。

## Risks / Trade-offs

- 控制台需要 FE 服务运行。部署使用不同域名时，浏览器的嵌入策略和会话 Cookie 需要允许从门户使用控制台。
