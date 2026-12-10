# Design

## Context

当前 SeaTunnel Engine 固定为 `3.1.0`，SeaTunnel Web 固定提交 `4471237977caeb2c5fd7709ffbd9f747fdb7c9cc`。数据源类型由 Web API 内 `DbType` 和 DataSourceProcessor 决定，Engine Connector JAR 只决定任务能否提交执行，两者不能混为一谈。

现有开发镜像已预装常用 Connector，但运行时目录直接来自镜像。为支持不重建 Engine 镜像的普通补充和升级，需要把内置文件与可写运行时文件分开。

## Goals / Non-Goals

### Goals

- 由门户展示 Connector 状态并发起受控同步。
- 普通 Connector 同步不要求重建 Engine 镜像。
- Engine 重启后保留已同步 Connector。
- 只允许官方 Maven 白名单 artifact，固定版本和摘要。
- 将安装能力限制给独立权限。
- 选择已有数据源类型时自动补齐对应 Connector。

### Non-Goals

- 根据 Connector 文件自动增加 SeaTunnel Web 数据源类型。
- 支持任意 URL、任意 JAR、任意版本或未校验产物。
- 多节点 Engine 的分布式插件分发。
- 下载 Kafka Broker、数据库 JDBC 驱动或 Connector 所需的全部外部服务。
- 替代发布流程中的版本兼容性验证。

## Decisions

### Catalog

- `RuoYi-Cloud/.../resources/portal/seatunnel-connectors.json` 是运行时安装清单的权威来源。
- Catalog 固定 `repository=https://repo.maven.apache.org/maven2`、groupId、artifact、version、摘要算法和摘要值。
- 默认包含 JDBC、Kafka、MySQL CDC、Doris、ClickHouse、Elasticsearch、Redis、Pulsar、文件、HTTP、PostgreSQL/SQL Server CDC、RabbitMQ、MongoDB、StarRocks、Console、Fake 和 CDC base。
- Console、Fake 和 CDC base 标记为镜像内置，不能在线下载。

### 持久化目录

- Engine 镜像将原 `connectors` 移动到 `connectors-default`。
- 启动入口脚本把 `connectors-default` 中缺失的文件复制到 `/opt/seatunnel/connectors`。
- Compose 将同一命名卷 `seatunnel-connectors` 挂载到 Engine 和 RuoYi 系统服务。
- 种子复制只补齐缺失文件，不覆盖 Portal 已同步的新版本。

### 下载与安装

- Catalog 计算 URL 时必须保留仓库根路径，只接受 HTTPS 和同一 host/port。
- HttpClient 禁止重定向，避免白名单地址被重定向到任意站点。
- 文件上限为 256 MB，并同时检查 `Content-Length` 和实际写入字节数。
- 下载完成后检查 JAR `PK` 魔数，并验证 Catalog 中固定摘要。
- 临时文件与目标文件位于同一目录，校验通过后优先使用原子移动替换。
- 同一 Connector 同时只能存在一个活动任务。

### API 与权限

- `GET /system/portal/seatunnel/api/connectors` 返回 Catalog 和状态。
- `POST /connectors/{id}/ensure` 幂等确保 Connector 可用。
- `POST /connectors/{id}/sync` 强制同步指定 Connector。
- `POST /connectors/sync-missing` 同步全部可下载缺失项。
- `GET /connectors/tasks/{taskId}` 查询异步任务。
- 查看权限复用 `portal:entry:seatunnel-home`。
- 安装和任务查询要求 `portal:seatunnel:connector:install`，由 `targets.json` 生成隐藏按钮菜单，默认只授予管理员。

### 前端

- 数据集成页顶栏增加“连接器”窗口，显示已安装、可同步、摘要不匹配、镜像缺失和失败状态。
- 窗口支持单条同步、全部缺失同步、状态刷新和进度展示。
- 数据源类型选择 MySQL、Oracle 或 PostgreSQL 时自动确保 `connector-jdbc`；选择 Kafka、MongoDB 或 Redis 时分别确保 `connector-kafka`、`connector-mongodb` 或 `connector-redis`。
- 无安装权限的用户只读状态，无法触发安装。
- MongoDB 使用内置 URI/数据库表单和官方驱动 ping；Redis 使用 SINGLE/CLUSTER、ACL、密码和数据库编号表单及 Jedis ping。
- MongoDB/Redis 已在 Web API `DbType` 中发布，任务 Builder 能生成对应 Source/Sink HOCON。
- 数据源类型下拉仍只包含当前后端声明的 MySQL、Oracle、PostgreSQL、Doris、StarRocks、ClickHouse、SQL Server、Kafka、MongoDB 和 Redis。
- 任务来源和目标下拉复用同一份十类数据源元数据；Kafka、MongoDB、Redis 的来源/目标对象标签分别为 Topic、集合和 Key。
- Kafka 表单只开放真实已实现的 `PLAINTEXT`/`SSL`，不显示 SASL 等当前连接测试不能兑现的参数。
- JDBC 表单在读取既有插件 Schema 时统一补充主机、端口、数据库、用户名、密码和驱动提示；MySQL 保留 `useSSL=false`、`allowPublicKeyRetrieval=true` 连接参数。
- 任务模板通过 `extraParams` 传递 Kafka consumer group/format、MongoDB query/projection 和 Redis data type/format，由 `NonJdbcNodeConfigBuilder` 转成真实 HOCON。
- 新增 `seatunnel-datasource-extended-jdbc` 模块：Doris/StarRocks 分别发布 DataSourceProcessor 并复用 MySQL JDBC 连接与 Catalog；Doris 任务通过 `DorisNodeConfigBuilder` 生成原生 Source/Stream Load，ClickHouse/SQL Server 使用独立连接参数、驱动、Catalog、SourceOptionRule 和 HOCON Builder。
- 数据源、任务来源和任务目标下拉扩展为十类；新类型只有在 Processor、表单、连接测试、元数据和任务映射同时存在时才发布。
- Web API 镜像把 MySQL、ClickHouse 和 SQL Server JDBC 驱动放入只读种子，入口脚本只补持久化目录缺失文件。
- 有内置驱动默认值的 `driverLocation` 和 MySQL 默认 `other` 连接参数标记为隐藏字段，前端不展示但仍参与后端提交。
- Kafka 连接参数保留 Broker、安全协议，并增加可选默认 Topic、consumer group、start mode、format 和 commit-on-checkpoint；任务选择 Kafka 数据源时读取这些默认值，任务级字段仍可覆盖。

## Risks / Trade-offs

- 运行中新增 JAR 是否被已加载 ClassLoader 立即识别取决于 Engine 插件发现实现；任务失败时应重启 Engine 后复验。当前验收覆盖文件同步和 Engine 重启持久化。
- Catalog 摘要需要随 Connector 发布维护，录入错误会被服务启动校验或下载校验拒绝。
- 默认卷首次启动需要复制约 369 MB 内置 Connector，可能延长首次启动时间。
- 当前方案面向单 Engine 或共享卷环境。多节点部署需要把卷替换为共享文件系统，或在每个节点执行相同同步。
- 数据源类型仍需要 Java Processor，新增类型不能只靠下载 JAR 完成。
- Kafka Source/Sink 的高级安全参数仍受当前 Connector 和驱动限制；本次只开放可由后端验证的 PLAINTEXT/SSL，不把 SASL/Kerberos 误标为已完成。
