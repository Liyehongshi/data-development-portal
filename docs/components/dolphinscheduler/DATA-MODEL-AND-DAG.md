# DolphinScheduler 数据模型与 DAG 审计

## 原生工作流操作链

路径相对于 `dolphinscheduler-ui/src/views/projects`。HTTP 参数和 Controller 行号见 [API 清单](./API-INVENTORY.md)。

| 操作 | 原生调用证据 | 自研验收项 |
| --- | --- | --- |
| 工作流创建与编辑 | `workflow/definition/create/index.tsx:66` 调用 `createWorkflowDefinition`，`workflow/definition/detail/index.tsx:92` 调用 `updateWorkflowDefinition` | 原生与若依交替打开和保存，核对位置、关系与插件参数 |
| 版本切换 | `workflow/definition/components/use-table.ts:182` 调用 `switchVersion` | 原生 GET 会更新当前版本。门户须授权该操作，执行后重新读取定义和发布状态 |
| 运行与补数 | `workflow/definition/components/use-modal.ts:67` 校验表单，传工作流编码、版本、序列化的 `startParams` 和 `scheduleTime`。日期范围写成 `complementStartDate` / `complementEndDate`，指定日期使用 `complementScheduleDateList` | 校验提交回执，按补数范围追踪真实实例，区分受理、运行和终态 |
| 定时调度 | 同文件的 `handleCreateTiming` 调用 `createSchedule`，Cron 预览调用 `previewSchedule` | 分别验证工作流发布与调度上线，核对时区、生效时间和 Cron 预览 |
| 实例控制 | `workflow/instance/use-table.ts:312` 和 `:347` 调用 `execute`。`ExecutorServiceImpl.controlWorkflowInstance` 根据 `ExecuteType` 选择重跑、失败恢复、暂停恢复、暂停或停止 | 根据实例归属、服务端授权和实例状态执行，刷新列表读取过渡态和终态 |
| 任务日志 | `task/instance/batch-task.tsx:116`、`task/instance/stream-task.tsx:98` 和 `workflow/components/dag/index.tsx:249` 调用 `queryLog` | 根据任务实例 ID 和日志区间验证分段读取，下载单独校验权限 |

## 1. 原生工作流读取模型

`queryWorkflowDefinitionByCode` 返回 `DagData`，前端实际使用：

- `workflowDefinition`：名称、编码、版本、发布状态、项目编码、描述、全局参数、节点位置、超时、执行类型、租户和告警设置。
- `taskDefinitionList`：任务定义数组，包含任务编码、版本、名称、类型、参数、Worker Group、Environment、优先级、重试、超时、资源等字段。
- `workflowTaskRelationList`：原生 `TaskRelation` 数组，由前置任务和后置任务编码连接。

对应类型见：

- `dolphinscheduler-ui/src/views/projects/workflow/components/dag/types.ts` 的 `WorkflowDefinition`、`Connect`、`TaskDefinition`、`Location`。
- `dolphinscheduler-ui/src/views/projects/task/components/node/types.ts` 的 `INodeData`、`ITaskData`、`ITaskParams` 和 `IDependentParameters`。

## 2. 节点生成与编辑

拖拽节点时，前端调用：

```text
GET /projects/{projectCode}/task-definition/gen-task-codes?genNum=1
```

该接口返回 `Result<List<Long>>`。Jackson 默认会把 Java `Long` 写成 JSON 数字；如果响应直接经过会丢失精度的 `JSON.parse`，编码可能在进入编辑器前就被四舍五入。后续 BFF 必须先把这些编码无损读取为字符串，或由服务端显式输出字符串；客户端不得依赖数值解析结果。

服务端返回真实任务编码；前端将编码转成图节点 ID：

```text
code number -> String(code) -> X6 node.id
```

核心源码是 `use-dag-drag-drop.ts` 和 `use-task-edit.ts`。当前原生实现大量使用 `Number(cell.id)`、`+node.id` 和 `code: number`，自研实现必须改为字符串，避免大整数精度丢失。

任务节点编辑完成后，`useTaskEdit` 调用 `formatParams(data).taskDefinitionJsonObj` 生成原生任务定义，并保留已有任务编码、版本和 ID。新增节点在取消配置时会从节点列表和任务定义列表中同时删除。

## 3. 任务定义序列化

`views/projects/task/components/node/format-data.ts` 是实际的原生序列化器。公共字段包括：

- `code`
- `delayTime`
- `description`
- `environmentCode`
- `failRetryInterval`
- `failRetryTimes`
- `flag`
- `name`
- `taskGroupId`
- `taskGroupPriority`
- `taskParams.localParams`
- `taskParams.initScript`
- `taskParams.rawScript`
- `taskParams.resourceList`
- `taskPriority`
- `taskType`
- `timeout`
- `timeoutFlag`
- `timeoutNotifyStrategy`
- `workerGroup`
- `cpuQuota`
- `memoryMax`
- `taskExecuteType`

不同任务类型把专用配置写入 `taskParams`，例如 SQL 的 `type`、`datasource`、`sql`、`sqlType`、`preStatements`、`postStatements`，SeaTunnel 的 `startupScript`、`useCustom`、`rawScript`、资源信息，HTTP 的 `httpMethod`、`httpParams`、`httpBody`、`httpCheckCondition`、`condition`、`connectTimeout`，以及 Conditions/Switch/Dependent 的分支和依赖对象。

自研序列化器必须复用这些真实字段，不得只保存图编辑器的节点 JSON。未知任务类型和未知 `taskParams` 字段必须保留。

## 4. 关系序列化

`use-business-mapper.ts` 从 X6 节点和边生成关系：

- 每个入度为 0 的根节点生成一条 `preTaskCode: 0` 的关系；
- 每条边生成一条 `preTaskCode`/`postTaskCode` 关系；
- 同时保存 `preTaskVersion`、`postTaskVersion`；
- 当前原生实现固定 `conditionType: 'NONE'`、`conditionParams: {}`，Condition/Switch 的业务分支主要保存在任务参数中；
- 关系版本和任务编码是字符串安全边界，后续若依实现不得把编码改成数值。

保存前必须执行：

- 重复节点编码检查；
- 不存在节点引用检查；
- 自连接检查；
- 重复关系检查；
- DAG 环路检查；
- 根节点和孤立节点策略检查；
- 条件/Switch 目标节点检查。

## 5. 节点位置

`getLocations(nodes)` 将每个 X6 节点的 `id` 转成 `taskCode`，并读取 `x`、`y`：

```json
[
  { "taskCode": 123456789012345678, "x": 100, "y": 120 }
]
```

当前源码存在 `taskCode: number` 和 `+node.id`，只适合安全整数范围。自研位置模型必须使用字符串编码，JSON 示例中的大整数应序列化为：

```json
[
  { "taskCode": "123456789012345678", "x": 100, "y": 120 }
]
```

## 6. 全局参数

保存弹窗的全局参数字段为：

```json
{
  "prop": "dt",
  "direct": "IN",
  "type": "VARCHAR",
  "value": "${system.biz.date}"
}
```

页面表单内部使用 `key`，保存时转换为原生 `prop`。全局参数必须检查空 key、重复 key、参数方向、类型和值；后端仍执行最终校验。

## 7. 保存和发布顺序

创建流程：

1. 打开保存弹窗并校验名称、超时和全局参数。
2. 检查名称变更/唯一性。
3. 收集 `taskDefinitionList`、`workflowTaskRelationList`、`locations`。
4. 将集合序列化为 JSON 字符串。
5. 调用 `POST /projects/{projectCode}/workflow-definition`。
6. 成功后返回工作流列表。
7. 发布是独立操作，由列表或保存后的发布入口执行 `releaseState` 更新，不能把创建成功当作上线成功。

更新流程：

1. 读取工作流详情和版本。
2. 编辑 DAG 与任务。
3. 生成任务定义、关系、位置和全局参数。
4. 调用 `PUT /projects/{projectCode}/workflow-definition/{code}`。
5. 发布状态通过 `releaseState` 参数传递；仍以服务端校验结果为准。

工作流实例编辑还要调用 `PUT /projects/{projectCode}/workflow-instances/{id}`，保存 `syncDefine`、`scheduleTime`、节点位置、全局参数和超时。

## 8. 自研编辑器验收

后续 DAG 编辑器必须完成：

- 服务端分配真实任务编码；
- 节点拖拽、双击编辑、复制、删除；
- 边连接、边删除、关系和版本回写；
- Conditions/Switch/Dependent 分支；
- 节点位置、全局参数和超时；
- 原生 JSON 查看、导入和导出；
- 保存前后未知字段不丢失；
- 自动布局、缩放、全屏、撤销和重做；
- 后端校验失败的错误定位；
- 自研保存 → 原生打开 → 原生修改 → 自研重读 → 自研再保存 → 真实运行。

### 原生页面精度阻断

锁定版本的原生详情页在查询前直接将路由参数转为 Number：

- `views/projects/workflow/definition/detail/index.tsx` 使用 `Number(route.params.projectCode)` 和 `Number(route.params.code)`；创建页也存在同类转换。
- 当项目编码或工作流编码超过 JavaScript 安全整数范围时，原生页面会先改变编码，再请求后端，因此即使自研编辑器保持字符串，也无法完成“自研保存后由原生页面打开”的验收。

在该原生页面改成字符串参数传递之前，大编码工作流的双向兼容验收必须标记为 `BLOCKED`。小编码可以继续完成功能开发，但不能把该流程标记为全量兼容通过。

以上只有真实浏览器、真实 API 和真实运行实例证据齐全时，才能标记完成。
