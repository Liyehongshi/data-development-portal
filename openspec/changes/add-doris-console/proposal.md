# Proposal

## Why

开发环境已经提供 Doris FE 控制台，用户需要从统一门户进入控制台查看集群和执行查询。

## What Changes

- 在统一门户增加「数据查询 → Doris 控制台」，由若依角色管理入口权限。
- 在门户页签内加载 Doris FE 的原生控制台，由 Doris 验证登录并授权数据库操作。
- 在完整本地开发环境配置默认控制台地址，并记录独立部署时的配置项。

## Capabilities

### New Capabilities

- `doris-console` 规定 Doris 控制台的门户入口、鉴权和部署行为。

### Modified Capabilities

无。

## Impact

涉及门户工作台配置、若依菜单初始化脚本、完整开发环境的 Compose 配置及部署文档。
