# Design

## Context

仓库锁定 SeaTunnel Engine `3.1.0`，提交为 `2d3983aad94a2df4505fffa48e54909abcc49a1a`；SeaTunnel Web 提交为 `4471237977caeb2c5fd7709ffbd9f747fdb7c9cc`。现有 SeaTunnel Web 继续提供 `/api/v1/**` 业务接口、`seatunnel_web` 元数据库和 Zeta Engine 提交能力。

门户已经具备 Keycloak 登录、若依用户权限、SeaTunnel Web 短期票据交换和组件会话。本变更新增的自主页面只消费门户 BFF，不直接保存组件密码，也不使用 iframe 作为主要实现。

## Goals / Non-Goals

### Goals

- 让用户在若依内完成常用数据源、离线同步、Kafka JSON/MySQL CDC 实时任务、实例和指标操作。
- 通过显式白名单和分级权限控制 SeaTunnel Web API，不暴露任意路径代理。
- 保持 SeaTunnel Web 业务数据和 Zeta Engine 为唯一权威来源。
- 证明 MySQL 单表数据可以通过 SeaTunnel 真实采集到 Doris，并可追踪实例和引擎状态。
- 保留原生工作台作为尚未自主化的高级能力和兼容性回退。

### Non-Goals

- 开发完整 React Flow DAG 图形编辑器、AI Copilot、驱动上传、脚本、虚拟表或资源管理。
- 实现完整图形 DAG、Transform 字段映射编辑器和任意多源流拓扑可视化。
- 建设第二套调度器、任务数据库、实例数据库或同步引擎。
- 把当前使用 `DROP_DATA` 的小规模 Doris 演示方案定义为生产级批量写入方案。
- 修改或验收本变更之外的其它门户组件。

## Decisions

### 工作台结构

- `RuoYi-Cloud-Vue3/src/views/data-integration/index.vue` 作为统一页面外壳，提供“数据源、离线同步、实时同步、运行实例、运行监控”五个页签。
- 页面通过 `src/api/portal/seatunnel.ts` 消费 `/system/portal/seatunnel/api/**`。API 客户端定义请求、响应、分页、任务、实例、指标和表单类型，并统一检查业务成功码。
- 原生工作台通过现有入口接口获取组件登录地址，先申请一次性组件票据，再以表单 POST 交换 `SeatunnelPortalSession` Cookie，最后在新窗口进入组件原生的 `/data-source/` 页面。该流程不得直接把需要会话的原生 URL 当作可直接打开的链接。
- 页面能力由 `/capabilities` 返回，前端只展示已具备查看、数据源写、任务写和任务执行权限的操作。

### BFF 与身份边界

- `SeatunnelApiController` 暴露显式功能接口，`SeatunnelApiService` 将接口映射到已审查的 SeaTunnel Web `/api/v1/**` 路径。
- BFF 复用现有 `data-portal.seatunnel.users` 映射，通过短期票据换取 `SeatunnelPortalSession` Cookie，并只在 Redis 和服务端保存组件会话。
- 查看操作要求 `portal:entry:seatunnel-home`；数据源创建、修改、删除、连接测试和插件安装要求 `portal:seatunnel:datasource:write`；任务保存和删除要求 `portal:seatunnel:job:write`；执行和调度启停要求 `portal:seatunnel:job:execute`。
- 上游返回 401 时清除失效组件会话并只重试一次；配置缺失、会话失败和组件错误以明确业务错误返回，不包装为成功。

### 菜单与角色授权

- `RuoYi-Cloud/deploy/portal/targets.json` 的 Seatunnel 工作空间声明三个操作权限。
- `dev/portal-catalog.mjs` 从入口清单生成隐藏 `F` 类型按钮菜单、授权矩阵和 `RuoYi-Cloud/sql/data-portal-menu.sql`。
- 生成的菜单编号固定为 `360818` 数据源写、`360819` 任务写、`360820` 任务执行，默认只授予管理员角色，非管理员由角色管理显式授权。

### Snowflake 编号契约

- BFF 递归识别 `id`、`jobDefinitionId`、`jobInstanceId`、`jobEngineId`、`scheduleId`、`clientId`，将数值转换为字符串。
- 保存、唯一编号生成和执行等直接返回标量编号的接口同样转换为字符串。
- 分页总数、页码和每页数量保持数值，避免改变既有分页契约。

### 数据源与任务体验

- 数据源表单根据 `plugin/config` 返回字段动态渲染 INPUT、PASSWORD、SELECT、NUMBER、SWITCH、TEXTAREA 和 CUSTOM_SELECT，并把用户输入序列化为 `connectionParams`。
- Catalog 抽屉复用真实表、字段、前 20 行和计数接口；Kafka 对话框复用 Topic、有限消息和配置生成接口，预览不提交消费位点。
- 离线任务编辑器提供整表同步模板和高级 DAG JSON，保存前校验 JSON，并可预览后端生成的 HOCON。
- 实时任务支持 Kafka JSON 与 MySQL CDC 定义、HOCON、`STREAMING` 实例创建、Zeta 提交、最新状态、日志和停止。同一流定义存在活动实例时拒绝重复提交；停止后保留 `CANCELED`，不将其误写为失败。
- Kafka JSON Source 使用表单中的消息字段 Schema 映射行字段，并将对象写入 `source.extraParams.schema`；`NonJdbcNodeConfigBuilder` 解析为 HOCON `schema.fields`。没有 Schema 时保留 SeaTunnel 原生单列 `content` 行为，但页面对结构化实时任务要求显式 Schema。
- Kafka 实时来源使用组件现有 Kafka Topic 接口，不使用 JDBC Catalog；编辑回显从 `tableMatch.tables[0]` 读取 Topic。Doris 目标表写入任务定义 `target.tableName`，`StreamDagAssembler` 转换为 Sink `targetTable`，任务列表的 `sinkTable` 同步使用目标表名。
- 实例页每五秒刷新列表，详情展示组件实例编号、Engine 作业编号、指标、日志和实际 HOCON。

### MySQL 到 Doris

- `dev/images/seatunnel-connectors.txt` 是开发镜像预装连接器的单一下载清单，默认包含 JDBC、Kafka、MySQL CDC、Doris、ClickHouse、Elasticsearch、Redis、Pulsar、Local/SFTP/S3 文件和 HTTP；Console、Fake 及 CDC base 由二进制包或 Connector 依赖提供。PostgreSQL/SQL Server CDC 可按需追加，避免明显拖慢默认首次构建。
- 开发镜像按清单执行 SeaTunnel 自带 `install-plugin.sh`，并安装 `mysql-connector-java-8.0.29.jar`，不升级 SeaTunnel 版本。
- 连接器在镜像构建阶段下载。Docker Layer 会缓存已完成的下载，后续部署在清单和基础镜像不变时无需重新下载；首次构建、清单变化或强制无缓存构建仍需联网。
- Doris 通过 FE MySQL 协议端口 `9030` 使用 JDBC Sink，目标账号为只授权演示库的独立用户 `portal_mysql_sink`，不开放 root 远程访问。
- 验收任务 `portal-demo-mysql-to-doris` 从 `portal_seatunnel_demo.orders` 读取 5 行并写入 Doris 同名表，金额合计为 `3969.50`。
- 最新成功实例状态为 `FINISHED`，实例编号、Engine 作业编号和页面展示均保持字符串。
- `DROP_DATA` 写入策略仅用于小规模可重复演示；生产大批量同步必须另行评估 Doris 专用导入方式、分区、批次、重试和幂等。
- 数据源页面的“安装插件配置”仅生成 SeaTunnel Web 表单定义，不承担 Engine Connector JAR 的在线安装。新增 Connector 需要修改镜像清单并重建 Engine 镜像，避免把任意远程下载能力暴露给业务页面。

### 上游运行时修复

- 批次任务详情在调度记录不存在时继续返回任务定义，避免空指针。
- `JobResultWatcher` 对所有非结束状态继续轮询，而不是只处理 `RUNNING`，防止 `SCHEDULED`、`PENDING` 等中间状态被误判失败。
- `SeatunnelJobInstancePO.jobEngineId` 使用可空 `Long`，允许实例在 Engine 尚未返回作业编号时持久化。

## Risks / Trade-offs

- 当前自主任务编辑器用 JSON 代替完整图形 DAG，复杂拓扑仍需要原生工作台。
- 实时任务当前覆盖 Kafka JSON 与 MySQL CDC/JDBC 到 Doris 的常用单表与匹配表链路；恢复、Savepoint 和复杂多源 DAG 仍保留原生工作台。
- `DROP_DATA` 演示会重建目标表，不适用于要求增量或无中断写入的生产场景。
- `vue-tsc --noEmit` 仍报告仓库既有类型错误；本变更以 Vite 生产构建、契约测试和浏览器 E2E 为主要验证，并未把既有错误标记为已修复。
- Kafka JSON Source→Doris 已使用临时 Kafka 3.7.0 Broker 完成真实提交、两行写入和停止验证；调度运行、保存点恢复和生产规模 Doris 导入仍需独立环境与后续验收。
### 常用同步编辑器增强

- `JobManager.vue` 作为整表同步和实时定义编辑器，使用真实 Catalog API 加载表、字段、样例和行数；多表、正则、精准和整库模式统一写入 `tableMatch`。
- 模板默认值以安全为先：批次使用 `APPEND_DATA`、`10000`、`Upsert=true`、`ORIGINAL`；实时使用 `stopMode=never`、`APPEND_DATA`、`10000`、`Upsert=true`。
- 批次列表的批量执行在前端逐个调用真实单任务执行接口，不新增批量取消或伪造后端批量语义。
- 任务历史复用 `/api/v1/job/batch-instance/page`，按 `jobDefinitionId` 过滤，并复用实例详情和日志接口。
- 高级 JSON 仅作为兼容入口保留；图形 DAG 和 Transform 字段映射仍不在本变更范围内。
- 正则和精准模式由 `WholeSyncDagAssembler` 传递关键字，JDBC HOCON Builder 转换为带 `use_regex` 的 `table_list`。
- 实时 MySQL CDC 使用每个任务独立的 `clientId` 作为 `server-id`；Engine 状态轮询对瞬时超时重试，只有明确终态才结束监听。
- Kafka JSON 实时任务使用 `source.extraParams.schema` 传递字段类型；Schema 字段名必须是 SeaTunnel/HOCON 可安全表示的行字段名。
- Kafka 实时任务不展示 JDBC 的多表、正则和整库匹配方式，也不复用来源 Topic 作为目标表名。
