# Superset 原生工作台统一登录

## Why

门户现有成绩看板可查看报表。制图、编辑和数据集管理需要在 Superset 原生工作台操作，并沿用统一身份。

## What Changes

- 在分析报表下新增角色授权的 Superset 工作台入口。
- 将原生会话接入同一个 Keycloak，通过明确的身份组映射 Superset 角色。
- 继续支持已有看板的嵌入与短期访客令牌。

## Capabilities

### New Capabilities

- `superset-workspace-sso`：原生工作台导航、OIDC 身份和角色联调。

### Modified Capabilities

## Impact

若依菜单、原生页签回调、Superset 运行镜像和 Keycloak 客户端配置。
