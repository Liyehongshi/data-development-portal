## Why

门户目前只能保存一个 Shell 任务，编排任务依赖需要离开项目页。需要在门户直接创建和查看实际的 DolphinScheduler DAG。

## What Changes

- 提供项目内的 DAG 编辑器，支持多个 Shell 节点、布局、依赖和下线保存。
- 读取已保存的工作流图。可编辑的下线 Shell 工作流支持版本检查及更新。

## Capabilities

### New Capabilities

- `scheduler-dag-editor` 提供可视化工作流编排与真实定义回读。

### Modified Capabilities

## Impact

扩展门户项目页、菜单授权和 BFF。复用 DolphinScheduler 工作流定义、任务编码和原生项目授权。
