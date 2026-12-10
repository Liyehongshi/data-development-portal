# SeaTunnel Web API 清单

## 核对基线

- 仓库：`https://github.com/2351103450/seatunnel-web.git`
- 本地提交：`4471237977caeb2c5fd7709ffbd9f747fdb7c9cc`
- SeaTunnel Engine：`3.1.0`，提交 `2d3983aad94a2df4505fffa48e54909abcc49a1a`
- 后端：Spring Boot `3.3.13`，Java `21`
- 原生前端：Umi Max、React、Ant Design Pro，不是 Vue
- 原生接口前缀：`/api/v1`
- 门户适配前缀：`/system/portal/seatunnel/api`
- 成功码：SeaTunnel `Result.code = 0`
- 通用错误：`1` 普通失败、`2xxx` 参数错误、`7xxx` 不存在或冲突、`8xxx` 外部操作失败

本清单以本地源码为准。任务说明中列出的 `/datasource/list`、`/job/definition`、`/task/job` 等旧路径在当前锁定版本中不存在，未作为已实现能力登记。

当前数据源类型扩展为 MySQL、Oracle、PostgreSQL、Doris、StarRocks、ClickHouse、SQL Server、Kafka、MongoDB 和 Redis，并统一用于数据源、任务来源和任务目标选择。Doris 数据源层使用 MySQL 兼容协议登记和浏览元数据，任务层使用原生 `connector-doris` Source/Stream Load；StarRocks 复用 MySQL JDBC；ClickHouse/SQL Server 通过扩展 JDBC Processor 接入。Kafka plugin config 保存 Broker、安全协议、默认 Topic、consumer group、start mode、format 和 commit-on-checkpoint，任务选择 Kafka 数据源时可复用。MongoDB/Redis/Kafka 复用数据源 CRUD、连接测试和 plugin config 接口，但由内置非 JDBC 表单及专用连接测试实现。

## A 类：后端真实存在且原生前端正在使用

| 功能 | Controller / 方法 | HTTP 与原生 URL | 参数与请求体 | 返回结构 | 权限与会话 | 原生前端调用 | 自研页面 | 验证状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 数据源分页 | `DataSourceController#paging` | `POST /api/v1/data-source/page` | JSON `DataSourceDTO`，含 `pageNo/pageSize/dbName/dbType/environment` | `PaginationResult<DataSourceVO>` | 原生会话 | `pages/data-source/type.ts` | 数据源 | 静态契约通过，运行待联调 |
| 数据源新增 | `DataSourceController#create` | `POST /api/v1/data-source` | `DataSourceDTO`，连接配置写入 `connectionParams` | `Result<DataSourceVO>` | 原生会话 | `dataSourceApi.create` | 数据源弹窗 | 静态契约通过 |
| 数据源更新 | `DataSourceController#update` | `PUT /api/v1/data-source/{id}` | Path `id`，Body `DataSourceDTO` | `Result<Long>` | 原生会话 | `dataSourceApi.update` | 数据源弹窗 | 静态契约通过 |
| 数据源删除 | `DataSourceController#delete` | `DELETE /api/v1/data-source/{id}` | Path `id` | `Result<Boolean>` | 原生会话 | `dataSourceApi.delete` | 数据源 | 静态契约通过 |
| 数据源批量删除 | `DataSourceController#batchDelete` | `DELETE /api/v1/data-source/batch` | JSON `List<Long>` | `Result<Boolean>` | 原生会话 | `dataSourceApi.batchDelete` | 数据源批量操作 | 静态契约通过 |
| 数据源全量列表 | `DataSourceController#all` | `GET /api/v1/data-source/all` | 无 | `Result<List<DataSourceVO>>` | 原生会话 | 多处选择器 | 任务编辑器、Kafka 读取 | 静态契约通过 |
| 数据源下拉选项 | `DataSourceController#option` | `GET /api/v1/data-source/option?dbType=` | Query `dbType` | `Result<List<DBOptionVO>>` | 原生会话 | `dataSourceApi.option` | 任务编辑器 | 静态契约通过 |
| 已保存数据源连接测试 | `DataSourceController#connectionTest` | `GET /api/v1/data-source/{id}/connect-test` | Path `id` | `Result<Boolean>` | 原生会话 | `dataSourceApi.connectTest` | 数据源 | 静态契约通过 |
| 未保存参数连接测试 | `DataSourceController#connectionTestWithParam` | `POST /api/v1/data-source/connect-test-with-param` | `{ "connJson": "{...}" }` | `Result<Boolean>` | 原生会话 | 数据源新增弹窗 | 数据源弹窗 | 静态契约通过 |
| 批量连接测试 | `DataSourceController#batchConnectionTest` | `POST /api/v1/data-source/batch-connect-test` | JSON `List<Long>` | `Result<Boolean>` | 原生会话 | `dataSourceApi.batchConnectTest` | 数据源批量操作 | 静态契约通过 |
| JDBC 驱动上传 | `DataSourceController#uploadJdbcDriver` | `POST /api/v1/data-source/plugin/driver/upload` | `multipart/form-data`，`file`、`pluginType`、`overwrite` | `Result<Map<String,Object>>` | 原生会话 | DriverLocationField | 暂未覆盖 | 后端存在，自研未接入 |
| 插件表单配置 | `DataSourcePluginConfigController#getPluginConfig` | `GET /api/v1/data-source/plugin/config?pluginType=` | Query `pluginType` | `Result<PluginConfigResponse>` | 原生会话 | DynamicDataSourceForm | 数据源动态表单 | 静态契约通过 |
| 安装插件配置 | `DataSourcePluginConfigController#installPlugin` | `POST /api/v1/data-source/plugin/config/install?pluginType=` | Query `pluginType` | `Result<Boolean>` | 原生会话 | DynamicDataSourceForm | 数据源动态表单 | 静态契约通过 |
| Kafka Topic | `KafkaReadController#topics` | `GET /api/v1/data-source/kafka/{id}/topics` | Path `id` | `Result<List<String>>` | 原生会话 | KafkaReadDialog | Kafka 读取 | 静态契约与构建通过 |
| Kafka 消息预览 | `KafkaReadController#messages` | `GET /api/v1/data-source/kafka/{id}/messages?topic=` | Path `id`，Query `topic` | `Result<List<Message>>` | 原生会话 | KafkaReadDialog | Kafka 读取 | 静态契约通过 |
| Kafka 示例配置 | `KafkaReadController#configuration` | `GET /api/v1/data-source/kafka/{id}/configuration?topic=&startMode=` | Path `id`，Query `topic/startMode` | `Result<String>` | 原生会话 | KafkaReadDialog | Kafka 读取 | 静态契约通过 |
| 表列表 | `DataSourceCatalogController#listTable` | `GET /api/v1/data-source/catalog/list/{id}` | Path `id` | `Result<List<OptionVO>>` | 原生会话 | `dataSourceCatalogApi.listTable` | 表结构抽屉 | 静态契约通过 |
| 按模式筛选表 | `DataSourceCatalogController#listTableReference` | `GET /api/v1/data-source/catalog/listByMatchMode/{id}?matchMode=&keyword=` | Path `id`，Query `matchMode/keyword` | `Result<List<OptionVO>>` | 原生会话 | 多表同步选择器 | API 已适配，页面暂用普通列表 | 静态契约通过 |
| 字段元数据 | `DataSourceCatalogController#listColumn` | `POST /api/v1/data-source/catalog/column/{id}` | `{table_path}` 等 | `Result<List<ColumnOptionVO>>` | 原生会话 | `dataSourceCatalogApi.listColumn` | 表结构抽屉 | 静态契约通过 |
| 前 20 行预览 | `DataSourceCatalogController#getTop20Data` | `POST /api/v1/data-source/catalog/getTop20Data/{id}` | `{table_path}` 等 | `Result<QueryResult>` | 原生会话 | SourceBasicConfig | 表结构抽屉 | 静态契约通过 |
| 行数统计 | `DataSourceCatalogController#count` | `POST /api/v1/data-source/catalog/count/{id}` | `{table_path}` 等 | `Result<Integer>` | 原生会话 | Source/SinkBasicConfig | 表结构抽屉 | 静态契约通过 |
| SQL 模板 | `DataSourceCatalogController#buildSqlTemplate` | `POST /api/v1/data-source/catalog/sql-template/{id}` | `{table_path}` | `Result<String>` | 原生会话 | CustomQuerySource | API 已接入，页面暂未暴露 | 静态契约通过 |
| SQL 变量解析 | `DataSourceCatalogController#resolveSql` | `POST /api/v1/data-source/catalog/resolve-sql/{id}` | `{query}` | `Result<String>` | 原生会话 | CustomQuerySource | API 已接入，页面暂未暴露 | 静态契约通过 |
| 批次任务分页 | `SeaTunnelBatchJobDefinitionController#paging` | `POST /api/v1/job/batch-definition/page` | `SeatunnelBatchJobDefinitionQueryDTO` | `PaginationResult<SeatunnelBatchJobDefinitionVO>` | 原生会话 | `seatunnelJobDefinitionApi.page` | 离线同步 | 静态契约通过 |
| 批次任务详情 | `SeaTunnelBatchJobDefinitionController#selectById` | `GET /api/v1/job/batch-definition/{id}` | Path `id` | `Result<SeatunnelBatchJobDefinitionVO>` | 原生会话 | 编辑页、运行页 | 离线同步编辑 | 静态契约通过 |
| 批次任务唯一编号 | `SeaTunnelBatchJobDefinitionController#getUniqueId` | `GET /api/v1/job/batch-definition/get-unique-id` | 无 | `Result<Long>` | 原生会话 | 新建批次任务 | 离线同步编辑 | 门户会转字符串 |
| 批次任务保存 | `SeaTunnelBatchJobDefinitionController#saveOrUpdate` | `POST /api/v1/job/batch-definition/saveOrUpdate` | `SeatunnelBatchJobDefinitionDTO` | `Result<Long>` | 原生会话 | useFlowPublish | 离线同步编辑 | 静态契约通过 |
| 批次任务删除 | `SeaTunnelBatchJobDefinitionController#delete` | `DELETE /api/v1/job/batch-definition/{id}` | Path `id` | `Result<Boolean>` | 原生会话 | ActionColumn | 离线同步 | 静态契约通过 |
| 批次 HOCON | `SeaTunnelBatchJobDefinitionController#buildHoconConfig` | `POST /api/v1/job/batch-definition/buildHoconConfig` | `SeatunnelBatchJobDefinitionDTO` | `Result<String>` | 原生会话 | useFlowPublish | 离线同步编辑 | 静态契约通过 |
| 批次执行 | `SeaTunnelJobExecutorController#jobExecutor` | `GET /api/v1/executor/execute?jobDefineId=` | Query `jobDefineId` | `Result<Long>` | 原生会话 | `seatunnelJobExecuteApi.execute` | 离线同步 | 静态契约通过 |
| 批次实例分页 | `SeaTunnelBatchJobInstanceController#paging` | `POST /api/v1/job/batch-instance/page` | `SeatunnelJobInstanceDTO` | `PaginationResult<SeatunnelJobInstanceVO>` | 原生会话 | TaskHistoryPanel | 运行实例 | 静态契约通过 |
| 批次实例详情 | `SeaTunnelBatchJobInstanceController#selectById` | `GET /api/v1/job/batch-instance/{id}` | Path `id` | `Result<SeatunnelJobInstanceVO>` | 原生会话 | 详情页 | 运行实例详情 | 静态契约通过 |
| 批次实例日志 | `SeaTunnelBatchJobInstanceController#getLog` | `GET /api/v1/job/batch-instance/{id}/log` | Path `id` | `Result<String>` | 原生会话 | TaskDetailPanel | 运行实例详情 | 静态契约通过 |
| 流任务分页 | `SeaTunnelStreamJobDefinitionController#paging` | `POST /api/v1/job/stream-definition/page` | `SeatunnelStreamJobDefinitionDTO`，含 `pageNo/pageSize/jobName` | `PaginationResult<SeatunnelStreamJobDefinitionVO>` | 原生会话 | `seatunnelStreamJobDefinitionApi.page` | 实时同步 | 静态契约通过 |
| 流任务详情 | `SeaTunnelStreamJobDefinitionController#selectById` | `GET /api/v1/job/stream-definition/{id}` | Path `id` | `Result<SeatunnelStreamJobDefinitionVO>` | 原生会话 | 编辑页 | 实时同步编辑 | 静态契约通过 |
| 流任务新增 | `SeaTunnelStreamJobDefinitionController#create` | `POST /api/v1/job/stream-definition` | `SeatunnelStreamJobDefinitionDTO` | `Result<Long>` | 原生会话 | 流任务详情页 | 实时同步编辑 | 静态契约通过 |
| 流任务更新 | `SeaTunnelStreamJobDefinitionController#update` | `PUT /api/v1/job/stream-definition/{id}` | Path `id`，Body DTO | `Result<Long>` | 原生会话 | 流任务详情页 | 实时同步编辑 | 静态契约通过 |
| 流任务删除 | `SeaTunnelStreamJobDefinitionController#delete` | `DELETE /api/v1/job/stream-definition/{id}` | Path `id` | `Result<Boolean>` | 原生会话 | ActionColumn | 实时同步 | 静态契约通过 |
| 流任务 HOCON | `SeaTunnelStreamJobDefinitionController#buildHoconConfig` | `POST /api/v1/job/stream-definition/hocon` | `SeatunnelStreamJobDefinitionDTO` | `Result<String>` | 原生会话 | 流任务详情页 | 实时同步编辑 | 静态契约通过 |
| 指标摘要 | `SeaTunnelJobMetricsController#summary` | `GET /api/v1/job/metrics/summary?timeRange=&taskType=` | Query `timeRange/taskType` | `Result<OverviewSummaryVO>` | 原生会话 | metrics/api.ts | 运行监控 | 静态契约通过 |
| 指标趋势 | `SeaTunnelJobMetricsController#charts` | `GET /api/v1/job/metrics/charts?timeRange=&taskType=` | Query `timeRange/taskType` | `Result<OverviewChartsVO>` | 原生会话 | metrics/api.ts | 运行监控 | 静态契约通过 |
| Cron 后 5 次执行时间 | `SeaTunnelJobScheduleController#getLast5ExecutionTimes` | `GET /api/v1/job/schedule/last5-execution-times?cron=` | Query `cron` | `Result<List<String>>` | 原生会话 | ScheduleConfig | API 已接入 | 静态契约通过 |
| 启动调度 | `SeaTunnelJobScheduleController#startSchedule` | `GET /api/v1/job/schedule/start-schedule?scheduleId=` | Query `scheduleId` | `Result<Boolean>` | 原生会话 | ActionColumn | 离线同步 | 静态契约通过 |
| 停止调度 | `SeaTunnelJobScheduleController#stopSchedule` | `GET /api/v1/job/schedule/stop-schedule?scheduleId=` | Query `scheduleId` | `Result<Boolean>` | 原生会话 | ActionColumn | 离线同步 | 静态契约通过 |
| 当前用户 | `UsersController#currentUser` | `GET /api/v1/users/currentUser` | 无 | `Result<UserDTO>` | 原生会话 | 全局状态 | 未使用 | 后端存在 |
| AI 配置助手 | `SeaTunnelAIController#generate` | `POST /api/v1/copilot/ai/agent` | `AiGenerateRequest` | `Result<ChatResponse>` | 原生会话 | Agent.tsx | 未覆盖 | 后端存在 |
| 门户会话交换 | `PortalSessionController#exchange` | `POST /portal/session` | Form `ticket`，Header `Origin` | `303` + Cookie | 服务密钥与一次性票据 | 门户工作台 | 数据源 API 代理使用 | 既有 SSO 机制 |
| 门户会话检查 | `PortalSessionController#check` | `GET /portal/session/check` | Cookie | `204/401` | 组件会话 | 代理验证 | API 代理使用 | 既有 SSO 机制 |

## 门户 Connector Catalog 扩展

以下接口由 RuoYi 系统服务提供，不对应 SeaTunnel Web 上游 Controller：

| 功能 | Controller / 方法 | HTTP 与方法 | 参数 | 返回 | 权限 | 自研页面 | 验证状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Connector 目录与状态 | `SeatunnelConnectorController#connectors` | `GET /system/portal/seatunnel/api/connectors` | 无 | `ConnectorView[]` | `portal:entry:seatunnel-home` | 连接器窗口 | 真实运行通过 |
| 确保 Connector 可用 | `SeatunnelConnectorController#ensure` | `POST /system/portal/seatunnel/api/connectors/{id}/ensure` | Path `id` | `ConnectorAction` | `portal:seatunnel:connector:install` | 数据源类型选择 | JDBC 幂等与下载通过 |
| 同步 Connector | `SeatunnelConnectorController#sync` | `POST /system/portal/seatunnel/api/connectors/{id}/sync` | Path `id` | `ConnectorAction` | `portal:seatunnel:connector:install` | 连接器窗口 | RabbitMQ 真实下载通过 |
| 同步全部缺失项 | `SeatunnelConnectorController#syncMissing` | `POST /system/portal/seatunnel/api/connectors/sync-missing` | 无 | `ConnectorAction[]` | `portal:seatunnel:connector:install` | 连接器窗口 | 静态契约通过 |
| 下载任务状态 | `SeatunnelConnectorController#task` | `GET /system/portal/seatunnel/api/connectors/tasks/{taskId}` | Path `taskId` | `TaskView` | `portal:seatunnel:connector:install` | 连接器窗口 | 真实轮询通过 |

Catalog 只接受固定 Maven 仓库、固定 artifact/版本和摘要。运行时文件保存在 `seatunnel-connectors` 命名卷，Engine 重启后仍保留。

## B 类：后端真实存在，但原生前端没有直接调用

| 功能 | Controller / 方法 | URL | 说明 |
| --- | --- | --- | --- |
| 门户原生登录禁用 | `SeaTunnelLoginController#login` | `POST /api/v1/login` | 启用 `seatunnel.portal.enabled` 后固定返回 403，原生前端不调用 |
| 门户退出 | `SeaTunnelLoginController#signOut` | `POST /api/v1/signOut` | 由组件会话和原生导航使用 |
| 用户信息 | `UsersController#getUserInfo` | `GET /api/v1/users/get-user-info` | 依赖请求属性中的会话用户 |
| 流实例提交 | `SeaTunnelStreamJobInstanceController#execute` | `POST /api/v1/job/stream-instance/execute/{definitionId}` | 查询流定义、生成 HOCON、创建 `STREAMING` 实例并复用 `JobSubmitter` 提交 Zeta |
| 最新流实例 | `SeaTunnelStreamJobInstanceController#latest` | `GET /api/v1/job/stream-instance/definition/{definitionId}/latest` | 返回最新实例编号、Engine Job ID、状态、时间、日志路径和脱敏 HOCON |
| 停止流实例 | `SeaTunnelStreamJobInstanceController#stop` | `POST /api/v1/job/stream-instance/{instanceId}/stop?savepoint=false` | 调用 Engine `/stop-job`，状态先进入 `CANCELING`，终态保存为 `CANCELED` |
| 流实例分页 | `SeaTunnelStreamJobInstanceController#page` | `POST /api/v1/job/stream-instance/page` | 查询 `jobType=STREAMING` 的实例历史 |
| 批次执行服务暂停/保存点 | `SeaTunnelJobExecutorService#jobPause/jobStore` | 无 Controller 路由 | 当前方法存在但未暴露；`jobStore` 仍抛 `UnsupportedOperationException` |

## C 类：前端存在调用，但后端未找到实现

| 前端路径/调用 | 出现位置 | 结论 |
| --- | --- | --- |
| `/api/v1/task-definition/**` | batch/stream `type.ts` 及旧列表组件 | 当前后端没有对应 Controller，属于旧模型残留 |
| `/api/v1/task-execution/**` | stream `type.ts`、历史与日志组件 | 当前后端没有对应 Controller；流历史页不可作为真实能力 |
| `/api/v1/task-schedule/**` | batch/stream `type.ts` | 当前后端只有 `/job/schedule/**` |
| `/api/v1/job/executor/execute/ad-hoc` | batch/stream `api.ts` | 当前只有 `/api/v1/executor/execute`，未找到 ad-hoc 实现 |
| `/api/v1/executor/execute/ad-hoc` | batch/stream `api.ts` | 同上 |
| `/api/workflow/execute/{id}` | `workflow/runPanel` | 当前后端没有 workflow 执行 Controller |
| `/api/v1/devops/container/logs` | `client/List.tsx` | 当前后端没有 devops 容器日志 Controller |
| `/api/v1/datax/datasource/**` | `data-source/api/index.ts` | 当前后端没有 datax 数据源 Controller |
| `/api/v1/datax/executor/**` | `client/api/index.ts` | 当前后端没有 datax 执行器 Controller |

## D 类：历史遗留或任务说明中的旧版接口

| 旧接口 | 当前状态 |
| --- | --- |
| `/datasource/list`、`/datasource/create`、`/datasource/dynamic-form` | 当前版本改为 `/api/v1/data-source/**` |
| `/connector/sources`、`/connector/sinks`、`/engine/list`、`/engine/type` | 未找到对应 Controller |
| `/job/definition`、`/job/definition/{jobCode}`、`/job/create` | 当前版本拆分为 batch/stream definition |
| `/job/executor/pause`、`/restore`、`/delete`、`/resource` | 未找到对应 Controller |
| `/task/job`、`/task/instance` | 未找到对应 Controller |
| `/virtual_table/**`、`/script/**` | 未找到对应 Controller |
| `/api/logs/{jobId}`、`/api/logs/content/{fileName}` | 当前版本无对应 Controller，日志从批次实例接口读取 |

## E 类：当前后端不支持，需要后续补充

| 能力 | 缺失点 | 自研前端处理 |
| --- | --- | --- |
| 批次任务 Pause、Savepoint 和恢复 | 没有公开 Controller 路由，服务实现未完成 | 批次页面不展示伪造入口 |
| 流任务恢复和 Savepoint | Engine 停止接口支持保存点参数，门户尚未提供恢复编排 | 当前只开放无保存点停止，恢复保留原生工作台 |
| 资源、脚本、虚拟表、虚拟表动态配置 | 当前锁定版本无 Controller | 不登记为已实现 |
| 通用指标详情、DAG 指标、历史指标 Controller | 只有 summary/charts | 只实现真实汇总和趋势 |
| 完整 DAG 可视化编辑器 | 自研页面提供模板和高级 JSON，不绘制 React Flow DAG | 保留 JSON 编辑和原生工作台 |
| 驱动上传 | 原生后端有接口，自研页面暂未接入 multipart 代理 | 后续可按需要补充 |

## 门户权限映射

| 门户权限 | 允许操作 |
| --- | --- |
| `portal:entry:seatunnel-home` | 查看数据源、任务、实例、日志、指标和元数据 |
| `portal:seatunnel:datasource:write` | 新增、编辑、删除、测试连接、安装插件配置 |
| `portal:seatunnel:job:write` | 新增、编辑、删除批次或流任务定义 |
| `portal:seatunnel:job:execute` | 执行批次任务、启停调度、提交和停止实时流任务 |
| `portal:seatunnel:connector:install` | 同步缺失或更新受控 SeaTunnel Connector |

`*:*:*` 拥有全部权限。仅有入口权限的账号在新页面中为只读。

## 运行验证说明

本次已完成：

- 本地 SeaTunnel Web Controller、DTO、VO、Service 和前端调用位置静态核对。
- RuoYi 后端在 JDK 21/Maven 容器中完成编译；`SeatunnelApiServiceTest` 和 `SeatunnelConnectorServiceTest` 共 4 项测试通过。
- RuoYi 生产前端构建通过。
- 新增 Vue 文件类型检查，未引入新的 TypeScript 错误。
- API 契约静态测试。
- Portal Local 真实浏览器登录通过。
- 自研数据集成中心五个页签加载通过，真实请求覆盖 capabilities、数据源分页、批次任务分页、流任务分页、实例分页和指标摘要。
- 动态数据源插件表单真实加载通过。
- 通过真实门户会话创建并删除一个临时 Kafka 数据源，确认雪花 ID 和普通数据源 ID 在浏览器侧保持字符串。
- 通过真实门户会话登记 MySQL 和独立 `DORIS` 类型数据源并完成连接测试；Doris 内部使用 FE 9030 的 MySQL 兼容协议。
- Connector Catalog、下载状态窗口和数据源类型选择自动 `ensure` 已通过浏览器验收。
- RabbitMQ Connector 已通过受控 Maven 下载、SHA-1 校验、原子写入和 Engine 重启持久化验证。
- `portal_seatunnel_demo.orders` 通过 SeaTunnel JDBC Source/Sink 从 MySQL 采集到 Doris，Engine 作业状态 `FINISHED`，两侧均为 5 行、金额合计 `3969.50`。
- 两个 MySQL CDC 实时任务通过自研前端创建，分别使用独立 `server-id=430090420` 和 `server-id=1569308315`；Zeta Engine Job ID 分别回写为 `1183225076946829313` 和 `1183225076947025921`。
- 两个实时实例在 `RUNNING` 时拒绝同定义重复提交；分别插入 `portal_sync_customers.id=900001` 与 `portal_sync_products.id=900002` 后，增量数据均进入 Doris。
- 两个实时实例通过页面停止后均保存为 `CANCELED`，停止原因为 `Stopped by user`；验收结束时 Engine `running-jobs` 为 0。
- Kafka JSON Source 实时任务通过自研页面提交 Zeta，使用 Kafka 3.7.0 Topic `portal_realtime_orders` 和字段 Schema，两条消息成功写入 Doris；实例 `23993746737504`、Engine Job ID `1183283402288136193`，停止后为 `CANCELED`。
- Kafka 实时编辑器通过 `GET /datasource/kafka/{id}/topics` 加载 Topic，不再调用 JDBC Catalog；独立 Doris 目标表通过任务定义 `target.tableName` 持久化，HOCON 生成 Sink `targetTable`。
- 修复了 SeaTunnel Web 手动执行时的两个缺陷：无调度记录时空指针，以及 `SCHEDULED` 中间状态被误判为失败。
- 修复了实时流 Engine Job ID 的 `Long` 到 `String` 转换丢失、正则模式重复起始锚点、Checkpoint 默认值未持久化，以及单次 `/job-info` 超时误判任务失败。
- 桌面 1440x1000 和移动端 390x844 截图验收通过，页面无控制台错误。

未验证：调度启停、保存点恢复和复杂多源实时 DAG。Kafka Broker 读取、Kafka JSON Source→Doris 和停止状态回写已完成真实运行验证。
## 同步编辑器增强调用链

| 功能 | BFF 路径 | 上游接口 | 前端调用位置 | 验证状态 |
|---|---|---|---|---|
| 表清单 | `GET /catalog/{id}/tables` | `GET /api/v1/data-source/catalog/list/{id}` | `JobManager.vue` 自定义多表/整库 | 构建通过 |
| 正则/精准表匹配 | `GET /catalog/{id}/tables?matchMode=&keyword=` | `GET /api/v1/data-source/catalog/listByMatchMode/{id}` | `JobManager.vue` 表匹配 | 构建通过 |
| 字段元数据 | `POST /catalog/{id}/columns` | `POST /api/v1/data-source/catalog/column/{id}` | 字段预览 | 构建通过 |
| 前 20 行预览 | `POST /catalog/{id}/preview` | `POST /api/v1/data-source/catalog/getTop20Data/{id}` | 字段预览 | 构建通过 |
| 行数统计 | `POST /catalog/{id}/count` | `POST /api/v1/data-source/catalog/count/{id}` | 字段预览 | 构建通过 |
| 批次实例历史 | `POST /instances/page` | `POST /api/v1/job/batch-instance/page` | `TaskHistoryDrawer.vue` | 构建通过 |
| 批量执行 | 多次 `GET /batch/{id}/execute` | `GET /api/v1/executor/execute?jobDefineId=` | 任务列表勾选执行 | 构建通过 |
| 正则/精准 HOCON | `POST /batch/hocon` | `POST /api/v1/job/batch-definition/buildHoconConfig` | 任务定义生成 | JDK 17 编译通过 |
| 实时提交 | `POST /stream/{id}/execute` | `POST /api/v1/job/stream-instance/execute/{definitionId}` | 实时同步列表“提交运行” | MySQL CDC 与 Kafka 任务均真实运行通过 |
| 实时最新状态 | `GET /stream/{id}/runtime` | `GET /api/v1/job/stream-instance/definition/{definitionId}/latest` | 实时同步列表状态回写 | `RUNNING` 和 Engine Job ID 验证通过 |
| 实时停止 | `POST /stream/instances/{id}/stop` | `POST /api/v1/job/stream-instance/{instanceId}/stop` | 实时同步列表“停止” | 两任务 `CANCELED` 验证通过 |
