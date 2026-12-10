# Spec Delta

## Purpose

让门户以受控、可审计和可观察的方式同步 SeaTunnel Engine Connector，同时保持数据源类型仍由已发布的 SeaTunnel Web 后端声明。

## ADDED Requirements

### Requirement: 固定 Connector Catalog

系统 MUST 使用受版本控制的 Connector Catalog。每个可下载条目 MUST 固定仓库、groupId、artifact、SeaTunnel 版本、摘要算法和摘要值。Catalog SHALL 区分可在线下载 Connector 与只能随镜像提供的内置 Connector。

#### Scenario: 加载有效 Catalog
- **WHEN** RuoYi 系统服务启动
- **THEN** 服务 SHALL 校验仓库使用 HTTPS、artifact 与版本格式以及摘要长度，并拒绝启动无效 Catalog

#### Scenario: 请求任意 URL
- **WHEN** 前端构造任意下载地址或未知 Connector 标识
- **THEN** 系统 MUST 拒绝请求，不得按外部 URL 下载 JAR

### Requirement: 受控下载与原子安装

下载 MUST 使用 Catalog 生成的 HTTPS 地址并禁止重定向。系统 MUST 限制文件大小、检查 JAR 魔数并验证 Catalog 固定摘要。验证通过后 SHALL 使用临时文件和原子移动写入运行时目录。

#### Scenario: 下载和校验成功
- **WHEN** 用户同步一个缺失且可下载的 Connector
- **THEN** 系统 SHALL 依次经历排队、下载、校验和安装状态，并在目标文件完整可读后标记 `INSTALLED`

#### Scenario: 下载或校验失败
- **WHEN** 下载返回非 200、文件超限、不是 JAR 或摘要不匹配
- **THEN** 系统 MUST 标记任务 `FAILED`，删除临时文件且不得替换现有 Connector

### Requirement: 持久化插件目录

SeaTunnel Engine MUST 从可持久化运行时目录加载 Connector。镜像内置 Connector SHALL 只作为启动种子，启动时只能补齐缺失文件，MUST NOT 覆盖已同步版本。

#### Scenario: 首次挂载空卷
- **WHEN** Engine 启动且运行时 Connector 卷为空
- **THEN** 入口脚本 SHALL 复制镜像内置 Connector 到运行时目录后启动 Engine

#### Scenario: Engine 重启
- **WHEN** 用户同步额外 Connector 后重建 Engine 容器
- **THEN** 已同步 Connector SHALL 继续存在并保持摘要一致

### Requirement: 安装权限

查看 Connector 目录 SHALL 要求 `portal:entry:seatunnel-home`。同步、ensure、批量同步和任务查询 MUST 要求 `portal:seatunnel:connector:install`。该权限 SHALL 由 `targets.json` 生成隐藏按钮菜单，默认只授予管理员。

#### Scenario: 只读用户查看状态
- **WHEN** 用户有数据集成入口权限但没有 Connector 安装权限
- **THEN** 用户可以查看 Catalog 和状态，但安装按钮不可用，直接请求安装接口 MUST 被拒绝

#### Scenario: 管理员同步 Connector
- **WHEN** 管理员已获得 `portal:seatunnel:connector:install`
- **THEN** 管理员 SHALL 能同步单个 Connector 或全部可下载缺失项

### Requirement: 前端状态与自动补齐

数据集成页 SHALL 提供 Connector 状态窗口，显示安装状态、摘要状态、可下载状态和任务进度。用户选择 MySQL、Oracle 或 PostgreSQL 时页面 MUST 确保 `connector-jdbc` 可用；选择 Kafka MUST 确保 `connector-kafka` 可用。

#### Scenario: Connector 已安装
- **WHEN** 用户选择 MySQL 并打开新增数据源
- **THEN** ensure SHALL 幂等返回 `INSTALLED`，不得重复下载

#### Scenario: Connector 缺失
- **WHEN** 有安装权限的用户选择缺少 Connector 的数据源类型
- **THEN** 页面 SHALL 启动或复用同步任务并等待完成后再加载插件配置

#### Scenario: MongoDB 与 Redis
- **WHEN** 用户选择 MongoDB 或 Redis 数据源类型
- **THEN** 页面 SHALL 确保 `connector-mongodb` 或 `connector-redis` 可用，并渲染对应内置表单

### Requirement: 数据源表单与任务模板

数据源表单 SHALL 使用后端真实支持的参数、默认值和占位提示。JDBC 表单 SHALL 支持 MySQL、Oracle、PostgreSQL 的主机、端口、数据库、用户名、密码、驱动和连接参数；Kafka 表单 SHALL 保存 `bootstrapServers`、`securityProtocol`、默认 Topic、consumer group、start mode、format 和 commit-on-checkpoint；MongoDB SHALL 使用 URI 与数据库；Redis SHALL 支持 SINGLE/CLUSTER、ACL、密码、数据库编号和 Cluster 节点。

任务编辑器 SHALL 按来源/目标类型显示 Connector 对象提示，并通过 `extraParams` 生成 Kafka、MongoDB 和 Redis 的真实 Source/Sink HOCON。未实现的安全参数 MUST NOT 以可编辑字段出现。

#### Scenario: 选择 Kafka 任务来源
- **WHEN** 用户选择 Kafka 来源并填写 Topic
- **THEN** 页面 SHALL 生成包含 `bootstrap.servers`、`topic`、`consumer.group`、`start_mode` 和 `format` 的 Kafka Source 配置

#### Scenario: 选择 Kafka 任务目标
- **WHEN** 用户选择 Kafka 目标并填写 Topic
- **THEN** 后端 SHALL 生成 Kafka Sink 配置，而不是调用不存在的 JDBC Processor

### Requirement: 扩展 JDBC 数据源

SeaTunnel Web SHALL 支持 Doris、StarRocks、ClickHouse 和 SQL Server 数据源类型。Doris 数据源层 MUST 使用 MySQL 兼容协议进行连接测试和 Catalog，任务层 MUST 使用原生 `connector-doris` Source/Stream Load；StarRocks 使用 MySQL 兼容 JDBC Processor，ClickHouse/SQL Server 使用带对应驱动和 Catalog 的扩展 JDBC Processor。

扩展类型 SHALL 提供动态表单、默认端口、连接测试、表/字段浏览和任务 Source/Sink 映射。内置驱动和 MySQL 默认连接参数 SHALL 作为隐藏默认值提交，普通表单 MUST NOT 要求用户填写 `driverLocation` 或 `other`。Web API 镜像 SHALL 以只读种子补齐 MySQL、ClickHouse 和 SQL Server JDBC 驱动，已存在的持久化驱动 MUST NOT 被覆盖。

#### Scenario: Doris 类型采集
- **WHEN** 用户使用 `DORIS` 类型连接 Doris FE `9030` 并生成 MySQL→Doris 任务
- **THEN** 连接测试 SHALL 成功，任务 SHALL 复用 JDBC Source/Sink 完成采集

#### Scenario: ClickHouse 和 SQL Server 任务
- **WHEN** 用户选择 ClickHouse 或 SQL Server 作为任务目标
- **THEN** 后端 SHALL 选择对应扩展 JDBC Builder，并在 HOCON 中写入正确 URL、驱动和表配置

### Requirement: 数据源类型边界

运行时可安装 Connector MUST NOT 自动等同于 SeaTunnel Web 数据源类型。数据源类型仍 SHALL 由已发布 Web API 的 `DbType` 声明。当前允许集合 SHALL 包含 MySQL、Oracle、PostgreSQL、Doris、StarRocks、ClickHouse、SQL Server、Kafka、MongoDB 和 Redis。

十类数据源 SHALL 共用同一份前端元数据，并出现在数据源类型、任务来源类型和任务目标类型下拉中。来源和目标对象标签 SHALL 按 Connector 语义显示为表、Topic、集合或 Key。

#### Scenario: 新 Connector 已安装
- **WHEN** Catalog 安装了 Redis、MongoDB 或 StarRocks Connector
- **THEN** 只有 Web API 已发布对应 `DbType` 的 MongoDB/Redis 可以出现在下拉中；StarRocks 等未发布类型 MUST NOT 自动出现

### Requirement: MongoDB 与 Redis 数据源

SeaTunnel Web MUST 支持 MongoDB 和 Redis 数据源。MongoDB SHALL 接受 `mongodb://` 或 `mongodb+srv://` URI 和数据库名称，并通过官方驱动发送 `ping`。Redis SHALL 支持 SINGLE/CLUSTER、ACL 用户、密码和数据库编号，并通过 Jedis 验证连接。

任务 Builder SHALL 使用已保存连接参数生成 MongoDB/Redis Source 和 Sink HOCON。连接测试 MUST NOT 读取或写入业务 key，也不得创建 Collection。

#### Scenario: MongoDB 连接成功
- **WHEN** 用户保存有效 MongoDB URI 和数据库并执行连接测试
- **THEN** 后端 SHALL 向该数据库发送 `ping` 并返回成功

#### Scenario: Redis 连接成功
- **WHEN** 用户保存有效 Redis 连接并执行连接测试
- **THEN** 后端 SHALL 完成可选 AUTH、SELECT 和 PING，不读取或写入业务 key

#### Scenario: MongoDB/Redis 任务配置
- **WHEN** 用户选择 MongoDB 或 Redis 数据源生成批次任务 HOCON
- **THEN** 后端 SHALL 生成对应 Source/Sink 插件配置，而不是调用 JDBC Processor

### Requirement: 可重复验收

本变更 SHALL 提供 Catalog、权限、下载任务、持久化、浏览器和同步回归验证。

#### Scenario: 完整运行时验收
- **WHEN** 开发人员运行 Connector E2E
- **THEN** 脚本 SHALL 下载一个未预装 Connector、校验文件、强制重建 Engine 并确认 Connector 仍可用

#### Scenario: 现有同步链路回归
- **WHEN** Connector Catalog 启用后运行 MySQL 到 Doris E2E
- **THEN** 任务 SHALL 完成，实例状态 SHALL 为 `FINISHED`，两侧目标数据 SHALL 保持一致
