# SeaTunnel Web 架构与业务链路

## 版本与边界

- SeaTunnel Engine：`3.1.0`
- SeaTunnel Web：提交 `4471237977caeb2c5fd7709ffbd9f747fdb7c9cc`
- SeaTunnel Web 后端：Java 21、Spring Boot 3.3、MyBatis-Plus、Quartz、WebSocket
- SeaTunnel Web 原生前端：Umi Max、React 18、Ant Design Pro、React Flow、Zustand
- 门户前端：Vue 3.5、TypeScript、Element Plus、ECharts
- 门户 BFF：RuoYi `ruoyi-system` 的 `portal` 包

本项目不复制 SeaTunnel 的业务数据库和 Engine。SQL、任务定义、实例、调度和指标仍以 `seatunnel_web` MySQL 库为准，提交执行仍由 SeaTunnel Web 调用 Zeta Engine。

## 原生前端结构

当前锁定版本与常见的 `src/service/`、`src/views/` 目录布局不同：

| 目录 | 作用 |
| --- | --- |
| `seatunnel-ui/src/pages/data-source` | 数据源列表、动态表单、Catalog、Kafka 预览 |
| `seatunnel-ui/src/pages/batch-link-up` | 批次任务列表、整表同步、React Flow DAG、执行与历史 |
| `seatunnel-ui/src/pages/stream-link-up` | 流任务定义、表匹配、运行历史和旧执行接口 |
| `seatunnel-ui/src/pages/metrics` | 指标摘要和趋势图 |
| `seatunnel-ui/src/pages/client` | Engine 客户端与运行状态，其中仍有失效的 `/datax` 调用 |
| `seatunnel-ui/src/services` | Umi 模板遗留服务和 Swagger mock，不是主要 SeaTunnel API 层 |
| `seatunnel-ui/config/routes.ts` | Umi 路由 |

真实 SeaTunnel 请求主要定义在业务页面旁的 `api.ts`、`type.ts`、hooks 和表单组件内。

## 后端结构

| 后端区域 | 职责 |
| --- | --- |
| `org.apache.seatunnel.admin.controller` | `/api/v1/**` REST Controller |
| `DataSourceService` | 数据源 CRUD、连接测试、驱动上传 |
| `DataSourceCatalogService` | 表、字段、采样、计数、SQL 模板 |
| `DatasourcePluginService` | 动态插件表单和安装状态 |
| `SeatunnelBatchJobDefinitionApplicationService` | 批次定义保存、分页、删除和 HOCON 入口 |
| `DagJobDefinitionHandler` | DAG JSON 解析、类型分析、HOCON 构建 |
| `WholeSyncJobDefinitionHandler` | 整表同步 JSON 转 DAG |
| `SeaTunnelStreamJobDefinitionService` | 流任务定义 CRUD 和流 HOCON |
| `SeaTunnelJobExecutorService` | 批次实例创建、提交 Engine |
| `SeaTunnelJobInstanceService` | 实例、日志、状态刷新、HOCON 构建 |
| `SeatunnelRestClient` | Zeta Engine REST 客户端 |
| `SeatunnelJobInstanceStatusScheduler` | 每 30 秒刷新未结束实例 |
| `security.portal` | 门户票据交换和组件 Cookie 会话 |

## 数据模型

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `t_seatunnel_datasource` | `db_name/db_type/original_json/connection_params/environment` | 数据源权威数据 |
| `t_seatunnel_datasource_plugin_config` | `plugin_type/config_schema` | 动态表单 Schema |
| `t_seatunnel_job_definition` | `job_definition_info/whole_sync/source_type/sink_type` | 批次任务定义 |
| `t_seatunnel_stream_job_definition` | `job_definition_info/plugin_name/schedule_status` | 流任务定义 |
| `t_seatunnel_job_instance` | `job_definition_id/job_config/job_engine_id/job_status/log_path` | 批次实例 |
| `t_seatunnel_job_metrics` | `job_instance_id/pipeline_id/read/write/...` | 运行指标 |
| `t_seatunnel_job_schedule` | `job_definition_id/cron_expression/schedule_status` | Quartz 调度关联 |
| `t_seatunnel_user/session` | 用户与组件会话 | 门户映射账号的本地权限来源 |

`t_seatunnel_job_definition.client_id` 和 `t_seatunnel_job_instance.id` 等雪花编号可能超过 JavaScript 安全整数范围。门户 BFF 会把 `id/jobDefinitionId/jobInstanceId/jobEngineId/scheduleId/clientId` 统一转为字符串。

## 数据源链路

1. 页面请求 `plugin/config?pluginType=`。
2. 后端从 `t_seatunnel_datasource_plugin_config` 读取 JSON Schema，Kafka 由代码内置表单。
3. 页面按字段类型渲染 INPUT、PASSWORD、SELECT、NUMBER、SWITCH、TEXTAREA 和 CUSTOM_SELECT；JDBC 默认值、端口和连接参数提示按数据库类型统一补齐。
4. 保存时前端把字段对象序列化到 `connectionParams`。
5. 后端 JDBC 数据源通过 `DataSourceUtils.buildConnectionParams` 生成内部连接参数，`originalJson` 保留原始表单。
6. Kafka 使用独立规范化逻辑，连接测试、Topic 和消息预览使用 Kafka Admin/Consumer。
7. MongoDB 使用官方 Mongo Sync Driver 执行数据库 `ping`，表单保存 URI 和数据库名称。
8. Redis 使用 Jedis 验证 SINGLE/CLUSTER 节点、ACL、密码和数据库编号，不读取或写入业务 key。
9. 当前数据源类型为 MySQL、Oracle、PostgreSQL、Doris、StarRocks、ClickHouse、SQL Server、Kafka、MongoDB 和 Redis，统一用于数据源和任务来源/目标选择。Doris 数据源层使用 FE 9030 的 MySQL 兼容协议，任务层使用原生 `connector-doris`；StarRocks 使用 MySQL 兼容 JDBC，ClickHouse/SQL Server 使用扩展 JDBC Processor。
10. Kafka Source/Sink、MongoDB query/projection 和 Redis data type/format 通过任务模板 `extraParams` 进入 `NonJdbcNodeConfigBuilder`，不调用不存在的 JDBC Processor。
11. 连接测试只证明目标可连接，不代表同步任务可执行。

## 批次任务链路

1. 新建时调用 `batch-definition/get-unique-id` 获取雪花编号。
2. 页面保存 `jobDefinitionInfo`：
   - 普通 DAG：`{nodes, edges}`
   - 整表同步：`{source, target, tableMatch}`
3. `saveOrUpdate` 根据 `wholeSync` 选择 Handler。
4. DAG Handler 调用 `DagUtil.parseAndCheck`，校验孤立节点、环路和连线合法性，再提取 Source/Sink 类型和表。
5. HOCON 构建把 DAG 和全局参数转成 SeaTunnel 配置。
6. 执行时创建实例，写入 `job_config/log_path`，调用 Engine REST 上传配置。
7. Engine 返回 `jobId` 后写入 `job_engine_id`。
8. Metrics Monitor、Result Watcher 和定时状态刷新维护实例状态和指标。
9. 日志从实例 `log_path` 指向的本地文件读取。

默认开发镜像根据 `dev/images/seatunnel-connectors.txt` 预装 JDBC、Kafka、MySQL CDC、Doris、ClickHouse、Elasticsearch、Redis、Pulsar、Local/SFTP/S3 文件和 HTTP Connector；Console 和 Fake 随二进制包内置。PostgreSQL/SQL Server CDC 体积较大，可按需追加，不进入默认构建。镜像同时把 MySQL Connector/J 放入引擎 `lib`。这些依赖在镜像构建阶段下载，后续部署复用 Docker Layer；首次构建、清单变化或无缓存构建仍需访问下载源。

Doris 数据源使用 MySQL 协议连接 FE `9030` 完成连接测试和元数据浏览；任务层默认使用原生 `connector-doris`，通过 FE HTTP `8030` 执行 Source 和 Stream Load Sink。当前已经验收的 MySQL 到 Doris 演示使用 JDBC Source + Doris Connector Sink。Web API 镜像将 MySQL、ClickHouse 和 SQL Server JDBC 驱动作为只读种子，入口脚本只补齐持久化驱动目录中的缺失文件；普通表单隐藏这些内置驱动和 MySQL 默认连接参数。

## Connector Catalog 与运行时同步

连接的运行时文件位于独立命名卷 `seatunnel-connectors`。Engine 镜像中的 `connectors-default` 只作为首次启动种子，入口脚本只补齐缺失文件，不覆盖已经同步的新版本；Portal BFF 将同一卷挂载到 `/portal/seatunnel-connectors`。

Catalog 由 `SeatunnelConnectorService` 读取受版本控制的 `portal/seatunnel-connectors.json`。每个条目固定 artifact、版本、摘要算法和摘要值，下载地址只能由固定 Maven 仓库、groupId、artifact 和版本生成，不能由前端提交 URL。普通升级只需要更新 Catalog 并部署 RuoYi 系统服务，不要求重建 Engine 镜像。

安装接口仅允许拥有 `portal:seatunnel:connector:install` 的用户调用。下载使用 HTTPS、禁止重定向、限制文件大小、校验 JAR 魔数，并通过 SHA-512 或 SHA-1 验证后原子替换目标文件。任务状态包括 `QUEUED`、`DOWNLOADING`、`VERIFYING`、`INSTALLED` 和 `FAILED`。

前端“连接器”窗口展示全部 Catalog 条目及状态，支持同步单个或全部缺失项。选择 JDBC 系列类型时自动确保 `connector-jdbc`，选择 Kafka、MongoDB 或 Redis 时分别确保 `connector-kafka`、`connector-mongodb` 或 `connector-redis`。数据源类型仍由已发布的 SeaTunnel Web `DbType`、DataSourceProcessor 和动态表单决定，不会因为新增任意 Connector 文件而自动增加表单类型。

## 流任务链路

1. 页面把结构化草稿保存为 `jobDefinitionInfo`。
2. `StreamDagAssembler` 将 `source/target/tableMatch` 转为 DAG。
3. `buildHoconConfigWithStream` 生成引擎配置。
4. 当前锁定后端的执行服务仍从 `t_seatunnel_job_definition` 读取定义，没有从 `t_seatunnel_stream_job_definition` 创建实例的真实链路。
5. 原生前端仍存在 `/task-definition`、`/task-execution` 调用，但本地后端没有这些 Controller。

结论：流任务的 CRUD 和 HOCON 可复用，流任务启动、停止、Savepoint、历史与日志不能标记为已实现。

## 门户自主化链路

```text
Vue data-integration
  -> RuoYi /system/portal/seatunnel/api/**
  -> SeatunnelApiService 权限检查 + 组件会话
  -> SeaTunnel Web /api/v1/**
  -> seatunnel_web MySQL / Zeta Engine
```

门户通过显式 Controller 白名单转发接口，不使用任意路径代理。写操作使用隐藏按钮权限：

- `portal:seatunnel:datasource:write`
- `portal:seatunnel:job:write`
- `portal:seatunnel:job:execute`

门户与组件账号的映射仍使用现有 `data-portal.seatunnel.users`。组件业务权限、数据库权限和门户权限分别校验，不把入口权限等同于组件管理员权限。

## 当前限制

- 自研页面使用 JSON 编辑器代替完整 React Flow DAG 可视化。
- 实时 Kafka JSON Source 和 MySQL CDC 已支持定义、提交 Zeta、最新状态、日志和停止；Kafka JSON 结构化写入必须通过消息字段 Schema 建立行字段；保存点恢复和复杂多源流拓扑仍保留原生工作台。
- 驱动上传、AI Copilot、资源、脚本和虚拟表保留原生或尚未实现。
- `SeaTunnelJobExecutorService.jobPause/jobStore` 仍为未完成实现。
- 未结束状态必须继续由 `JobResultWatcher` 轮询，不能把 `SCHEDULED/PENDING` 等中间状态或一次请求超时误判为失败。
- MySQL→Doris 和 Kafka→Doris 已使用真实数据源、Broker 和 Engine 作业验证；PostgreSQL 等其它数据库仍需各自实例完成独立验收。
