# Proposal

## Why

SeaTunnel Engine 原先只在镜像构建阶段安装 Connector。每次补充 Connector 都要求重建 Engine 镜像，且用户在门户中无法看到运行时 Connector 是否已安装、摘要是否一致或下载是否失败。

本变更在不开放任意 JAR 下载的前提下，增加受控 Connector Catalog、运行时同步、持久化目录、安装权限、下载任务和前端状态窗口。普通 Connector 补齐与升级只需更新 Catalog 并部署 RuoYi 系统服务，不再要求重建 Engine 镜像。

## What Changes

- 增加版本固定的 SeaTunnel Connector Catalog，记录 artifact、版本、摘要算法和摘要值。
- 只允许从固定 Maven 仓库下载，禁止前端提交 URL。
- 增加 `portal:seatunnel:connector:install` 隐藏按钮权限。
- Engine 默认 Connector 改为只读种子，运行时 Connector 写入 `seatunnel-connectors` 持久化卷。
- 增加异步同步任务，状态覆盖排队、下载、校验、安装和失败。
- 下载文件限制大小、校验 JAR 魔数、验证 SHA-512 或 SHA-1，并通过原子替换落盘。
- 在数据集成页增加 Connector 状态窗口，支持单个同步和同步全部缺失项。
- 选择 MySQL、Oracle、PostgreSQL 或 Kafka 数据源类型时，自动确保 `connector-jdbc` 或 `connector-kafka` 可用。
- 扩展数据源类型，增加 MongoDB 和 Redis，提供真实连接测试和对应任务 HOCON 生成。
- 保留数据源类型边界：新类型仍由已发布的 SeaTunnel Web `DbType` 和对应数据源适配器声明，不因为存在 JAR 就自动出现在下拉列表。
- 已发布数据源统一出现在数据源类型、任务来源类型和任务目标类型下拉中；Kafka 同时支持 Source/Sink HOCON。
- 数据源表单按 Connector 参数补齐默认值、占位提示和动态字段；Kafka、MongoDB、Redis 的提示不使用当前后端未实现的参数。
- 任务编辑器按来源/目标类型显示 Topic、集合或 Redis Key 提示，并提供 Kafka 消费组、起始位点、消息格式和 MongoDB/Redis 高级参数。
- 在现有六类之外发布 Doris、StarRocks、ClickHouse 和 SQL Server 数据源类型。Doris 数据源层使用 FE 9030 的 MySQL 兼容协议，任务层使用原生 `connector-doris`；StarRocks 使用 MySQL 兼容 JDBC，ClickHouse/SQL Server 通过扩展 JDBC Processor 接入。
- 扩展 JDBC 驱动随 Web API 镜像作为只读种子同步到持久化 `jdbc-drivers` 目录，升级不改 Engine 镜像。
- Kafka 数据源表单补齐默认 Topic、消费组、起始位点、消息格式和 Checkpoint 位点策略，并作为任务默认值持久化。

## Capabilities

### New Capabilities

- `seatunnel-connector-catalog`：定义受控 Catalog、运行时安装、持久化、权限、前端状态和自动补齐。

### Modified Capabilities

无。

## Impact

影响 RuoYi 系统服务 Portal API、门户权限菜单、数据集成前端、SeaTunnel Web 数据源类型/表单/连接测试/HOCON Builder、SeaTunnel Engine 镜像入口、Compose 持久化卷、组件文档和 E2E 验收。不改变 SeaTunnel Web 元数据库和 Zeta Engine。
