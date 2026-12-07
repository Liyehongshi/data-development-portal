# Proposal

## Why

门户组件的登录需要手动建立会话，Doris 目前在页签内显示自己的登录表单。

## What Changes

- 将「数据查询」移到「数据资产」前。
- 用户通过 Keycloak 登录门户后，打开工作台时自动建立组件会话。
- 为 Doris 配置由门户身份触发的原生会话签发，保留 Doris 账号和授权。

## Capabilities

### New Capabilities

- `unified-component-sessions` 记录组件自动登录、Doris 会话和门户导航顺序。

### Modified Capabilities

无。

## Impact

涉及门户菜单脚本、组件工作台页签、原生 OIDC 回调、Doris 代理和本地开发配置。
