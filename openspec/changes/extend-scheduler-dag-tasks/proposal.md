## Why

工作流页额外要求点击连接，门户编排只能创建 Shell 任务。

## What Changes

- 页面在调度会话缺失或过期时自动尝试建立会话，并在失败时提供重试。
- DAG 编辑器加入 Python、HTTP、SQL 和 SeaTunnel 引擎节点。

## Capabilities

### New Capabilities

- `scheduler-auto-session` 自动建立逐用户调度会话。
- `scheduler-typed-tasks` 编排更多原生任务类型。

### Modified Capabilities

## Impact

变更工作流页、DAG 参数表单和门户适配层，复用原生会话、任务定义和数据源 API。
