# Proposal

## Why

工作流开发页只能读取项目和运行实例。开发人员需要在项目内查看工作流定义，并能创建项目和基本工作流。

## What Changes

- 在门户提供项目创建、工作流定义分页与搜索、单节点 Shell 工作流创建。
- 项目内提供工作流定义与运行实例视图，以及进入原生项目工作台的链接。

## Capabilities

### New Capabilities

- `scheduler-management` 提供逐用户授权的项目与工作流管理。

### Modified Capabilities

## Impact

影响工作流开发页、DolphinScheduler 适配器与若依菜单权限。复用锁定版本的原生项目、任务编码和工作流定义接口。
