# DolphinScheduler 自主前端架构

## 范围与结论

本文件是 `audit-dolphinscheduler-api-and-ui` 的架构交付物，不是已实现页面说明。当前仓库锁定 DolphinScheduler `3.4.3`，原生 API Server、Master、Worker、Alert、Registry、任务插件和元数据库继续作为工作流与任务的权威实现。若依只负责门户身份、菜单、审计和受控适配，不复制调度引擎和业务数据库。

本阶段已验证源码接口与运行 OpenAPI 的方法/路径覆盖，但没有把任何接口标记为真实业务成功。后续页面必须先通过专用测试项目和真实身份联调。

## 目标页面

| 若依路由 | 页面职责 | 主要原生来源 |
| --- | --- | --- |
| `/data-development/scheduler` | 运行概览、今日状态、最近失败、组件状态 | `home`、`monitor`、`WorkflowInstanceController`、`MonitorController` |
| `/data-development/scheduler/projects` | 项目列表、项目卡片、授权项目、项目快捷入口 | `views/projects/list`、`ProjectController` |
| `/data-development/scheduler/workflows` | 工作流列表、搜索、版本、发布、导入导出 | `views/projects/workflow/definition`、`WorkflowDefinitionController` |
| `/data-development/scheduler/workflow-editor` | 自研 DAG 编辑和任务配置 | `views/projects/workflow/components/dag`、任务插件表单 |
| `/data-development/scheduler/schedules` | 定时调度、Cron 预览、上下线 | `SchedulerController` |
| `/data-development/scheduler/instances` | 工作流实例、运行 DAG、甘特图、状态控制 | `WorkflowInstanceController`、`ExecutorController` |
| `/data-development/scheduler/task-instances` | 任务实例、日志、停止、强制成功 | `TaskInstanceController`、`LoggerController` |
| `/data-development/scheduler/resources` | 资源目录、上传、下载、在线编辑 | `ResourcesController` |
| `/data-development/scheduler/datasources` | 数据源 CRUD、连接测试、库表字段、授权 | `DataSourceController`、`UsersController` |
| `/data-development/scheduler/alerts` | 告警组和告警实例 | `AlertGroupController`、`AlertPluginInstanceController` |
| `/data-development/scheduler/security` | 用户、租户、Worker Group、Environment、Cluster、Queue、Token、Namespace | 对应原生 Controller 和 Service |
| `/data-development/scheduler/task-groups` | 任务组和队列资源 | `TaskGroupController` |
| `/data-development/scheduler/monitor` | Master、Worker、Alert、DB、统计和审计 | `MonitorController`、`AuditLogController` |

原生工作台保留在 `./dolphinscheduler/ui/`，只作为高级 DAG、特殊插件和故障回退入口。自研 DAG 不得通过 iframe 代替验收。

## BFF 适配层

建议使用现有 RuoYi `system` 模块承载 `/portal/dolphinscheduler/**`，不开放任意路径反向代理。客户端只提交明确的资源、动作和表单数据，服务端负责：

1. 从若依 SecurityContext 读取真实用户，映射到 DolphinScheduler 身份；不得让浏览器持有管理员 Token。
2. 对资源型接口重新校验 `projectCode`、资源路径、数据源 ID、Worker Group、Tenant 和 Namespace 归属。
3. 根据原生 OpenAPI 生成请求参数；Query、Form、JSON、Multipart、二进制下载和日志分段分别处理。
4. 识别 DolphinScheduler 业务结果：不能把 HTTP 200 直接当作成功，必须检查 Result 的 `code`、`msg` 和 `data`。
5. 将 `PageInfo` 的 `totalList`、`total`、`pageSize`、`currentPage` 转换成若依页面分页契约。
6. 对有副作用的请求设置明确动作权限、幂等键、审计上下文和禁止自动重试；GET 接口若会改变状态，必须按写操作授权。
7. 对 `Long` 编码在 JSON 序列化和反序列化两端都使用字符串，禁止使用 `parseInt`、`Number` 或数值比较。
8. 对文件、日志和二进制响应设置大小、行数、超时和脱敏限制；错误只返回受控摘要，不泄露内部地址或凭据。

### 请求与响应契约

- 原生成功码：以实际 `Result` 的 `code == 0` 为准；失败保留原生业务码和 `msg`，不把失败包装成若依成功。
- 分页：原生 `PageInfo` 是权威分页结果；若依分页只做外层表示转换。
- 认证：门户使用现有 Keycloak/OIDC 会话；DolphinScheduler 原生用户和资源权限仍是最终校验。原生 UI Service 目前通过 `sessionId` 请求头发起调用，BFF 不应把该头直接交给浏览器维护。
- 上传：使用 `multipart/form-data`，限制文件类型、大小和资源父目录；不允许客户端提交未经校验的任意绝对路径。
- 下载：使用二进制流和 `Content-Disposition`，响应不进入普通 JSON 包装。
- 日志：`/log/detail` 是分段文本接口，必须支持跳过行数、行数上限、错误高亮和轮询取消。

## Long 字符串策略

DolphinScheduler 的 `projectCode`、`workflowDefinitionCode`、`taskCode`、实例和资源编码可能超过 JavaScript 安全整数范围。后续实现必须：

- TypeScript 领域类型统一使用 `string`；
- BFF 在 Java 侧按精确整数读取原生响应并将编码序列化为字符串。浏览器不得先以普通 JSON 数值解析，再将受损的值转成字符串；
- 路由参数、Query、Pinia、表格 row-key、DAG 节点属性和表单提交保持字符串；
- 序列化 JSON 时使用原始字符串，不回写为 `number`；
- 契约测试覆盖超过 `Number.MAX_SAFE_INTEGER` 的编码。

## DAG 双向序列化

图编辑器只保存布局和交互状态，保存时由独立序列化层生成原生字段：

- `taskDefinitionJson`
- `taskRelationJson`
- `locations`
- `globalParams`
- `executionType`
- `timeout`

转换模块分为 `NativeWorkflowToGraph`、`GraphToNativeWorkflow`、`TaskDefinitionSerializer`、`TaskRelationSerializer`、`LocationSerializer` 和 `GlobalParamsSerializer`。未知任务类型、未知字段、原生任务编码和资源引用必须原样保留。保存前执行自连接、重复关系、环路、孤立节点、条件分支和参数引用校验，最终仍由 API Server 校验。

验收顺序固定为：自研创建 → 原生打开 → 原生修改 → 自研重读 → 自研保存 → 原生执行；没有真实实例和日志证据不能声明双向兼容完成。

## 任务插件注册表

每个插件注册项至少包含 `taskType`、显示名称、图标、默认参数、公共参数、专用参数表单、校验器、序列化器、反序列化器、Worker 运行要求和是否支持独立运行。注册表来源于实际插件模块和任务参数类，见 [任务插件清单](./TASK-PLUGIN-INVENTORY.md)。

优先顺序：

1. P0：Shell、SQL、Python、HTTP、SeaTunnel、子工作流、Conditions、Switch、Dependent。
2. P1：DataX、Flink、Flink Stream、Spark、Procedure、Kubernetes、Java、Remote Shell。
3. P2：其他已安装插件。未完成真实 Worker 验证的插件只能显示兼容状态，不能显示“已可用”。

SeaTunnel 任务必须区分配置文件、启动脚本、资源引用、执行引擎和外部 SeaTunnel Engine。SeaTunnel Web 的任务 ID 不是 DolphinScheduler SeaTunnel 插件的原生作业 ID，禁止直接复用。

`SeatunnelTask` 从 Worker 的 `SEATUNNEL_HOME/bin` 调用 `startupScript`，使用 `useCustom` 在原生配置文本与 `resourceList` 之间选择，取消由 `ShellCommandExecutor` 处理。`SeatunnelEngineTask` 进一步追加部署模式参数。当前流程能否返回远端 Engine 作业 ID、等待终态并在取消时终止远端作业，需要用锁定版本的 Engine 做联调。长期运行的流作业需要单独的启动和停止语义。

Doris SQL 复用 `SqlTaskChannel` 解析 `SqlParameters`，由 DolphinScheduler 数据源保存 JDBC 配置。跨组件验收要用实际 Worker 驱动和运行租户验证 SQL 执行、Doris 数据结果以及失败恢复。

## 分阶段依赖

后续各 Change 从待实现开始。每阶段记录构建、接口联调、权限测试和回滚证据，原生工作台保留为兼容入口。

| 阶段及 Change | 前置阶段 | 主要验收证据 |
| --- | --- | --- |
| 02 `add-dolphinscheduler-api-adapter` | 01 审计 | 独立用户身份和原生资源授权，表单、JSON、分页和错误映射契约，超大编码精确往返 |
| 03 `add-dolphinscheduler-project-ui` | 02 | 真实首页统计、项目创建及授权，普通用户与只读用户项目隔离 |
| 04 `add-dolphinscheduler-workflow-ui` | 02、03 | 工作流定义、发布、版本、导入导出和跨项目操作与原生一致 |
| 05 `add-dolphinscheduler-dag-editor` | 04 | 图与原生任务关系双向转换，环路校验、未知字段保留及原生往返 |
| 06 `add-dolphinscheduler-task-plugin-forms` | 05 | 按安装插件和原生字段配置，Shell、SQL、Python、HTTP 及分支任务真实执行 |
| 07 `add-dolphinscheduler-execution-and-schedule` | 04、06 | 手动提交、独立调度状态、Cron 和补数范围正确，记录命令及实例结果 |
| 08 `add-dolphinscheduler-instance-monitoring` | 07 | 实例状态机及操作权限、运行 DAG、甘特图和分段日志 |
| 09 `add-dolphinscheduler-resource-and-datasource` | 02、06 | 上传下载和资源归属、动态表单、数据库连接测试及密码遮盖 |
| 10 `add-dolphinscheduler-security-and-alert` | 02、03、09 | 用户及资源授权、身份回收、告警插件配置及实际测试发送 |
| 11 `add-dolphinscheduler-task-group-and-monitor` | 02、08、10 | 真实任务组队列控制及部署拓扑指标 |
| 12 `integrate-dolphinscheduler-seatunnel-doris` | 06 至 09 | SeaTunnel Engine 作业状态、取消和重试，Doris 加工与补数结果 |
| 13 `verify-dolphinscheduler-native-ui-parity` | 02 至 12 | 按功能矩阵验收，记录真实实例、结果、权限回收和回滚 |
