# Tasks

## 1. Catalog 与安全边界

- [x] 1.1 建立固定 SeaTunnel 3.1.0 Connector Catalog，记录 artifact、版本、摘要和内置状态。
- [x] 1.2 限制下载仓库、groupId、artifact 和版本，禁止任意 URL、重定向和超限文件。
- [x] 1.3 实现 SHA-512/SHA-1 校验、JAR 魔数检查和原子替换。

## 2. 持久化与任务

- [x] 2.1 将 Engine 内置 Connector 改为 `connectors-default` 种子，并增加启动补齐脚本。
- [x] 2.2 为 Engine 和 RuoYi 系统服务增加 `seatunnel-connectors` 共享命名卷。
- [x] 2.3 实现异步下载任务、并发去重、进度状态和失败信息。

## 3. API 与权限

- [x] 3.1 增加 Catalog、ensure、sync、sync-missing 和 task API。
- [x] 3.2 增加 `portal:seatunnel:connector:install` 隐藏按钮权限并同步菜单 SQL。
- [x] 3.3 在 capabilities 中返回实际 Connector 安装权限。

## 4. 前端

- [x] 4.1 增加 Connector 状态窗口、单个同步和全部缺失同步。
- [x] 4.2 选择数据源类型时自动确保 JDBC、Kafka、MongoDB 或 Redis Connector。
- [x] 4.3 保持数据源类型由后端声明，不根据 Connector 文件自动扩展。

## 5. 验证与文档

- [x] 5.1 系统服务编译及 `SeatunnelConnectorServiceTest` 通过。
- [x] 5.2 API 契约测试、Portal Catalog 生成检查、Vue 生产构建和连接器清单检查通过。
- [x] 5.3 浏览器验收通过 Connector 窗口和 JDBC 自动 ensure。
- [x] 5.4 真实下载 RabbitMQ Connector，任务进入 `INSTALLED`，摘要与持久化文件一致。
- [x] 5.5 强制重建 Engine 后 RabbitMQ Connector 仍存在且校验通过。
- [x] 5.6 MySQL → Doris 真实采集回归通过。
- [x] 5.7 更新 API 清单、架构、功能矩阵和本地开发说明。

## 6. MongoDB 与 Redis 数据源

- [x] 6.1 扩展 `DbType`、前端类型选项和 Connector 映射，加入 MongoDB、Redis。
- [x] 6.2 增加 MongoDB URI/数据库和 Redis SINGLE/CLUSTER 内置动态表单。
- [x] 6.3 使用 Mongo Sync Driver 和 Jedis 实现真实连接测试。
- [x] 6.4 在 Source/Sink Builder 中生成 MongoDB、Redis HOCON。
- [x] 6.5 通过真实 Redis、临时 MongoDB 和 HOCON E2E 验收。

## 7. 基础数据源表单与任务模板

- [x] 7.1 统一基础数据源在数据源类型、任务来源类型和任务目标类型下拉中的元数据。
- [x] 7.2 优化 JDBC 表单默认值、占位词和连接参数提示；为自定义连接参数提供可编辑键值文本。
- [x] 7.3 优化 Kafka、MongoDB、Redis 内置表单、默认值和动态显示规则。
- [x] 7.4 增加 Kafka Source/Sink、MongoDB query/projection、Redis data type/format 任务模板参数和真实 HOCON 生成。
- [x] 7.5 更新 API/功能矩阵、README、开发说明和 OpenSpec 验收记录。
- [x] 7.6 通过前端构建、SeaTunnel Web 编译、API 契约、浏览器 E2E 和结构化数据源 E2E。

## 8. Doris、StarRocks、ClickHouse 与 SQL Server

- [x] 8.1 扩展 `DbType`、DTO、前端十类数据源元数据和三个下拉。
- [x] 8.2 新增扩展 JDBC 模块、Processor、Catalog、表单和任务 HOCON 映射。
- [x] 8.3 预置 MySQL、ClickHouse 和 SQL Server JDBC 驱动到 Web API 持久化目录。
- [x] 8.4 使用真实 Doris 类型完成连接测试和 MySQL → Doris 采集。
- [x] 8.5 验证 StarRocks、ClickHouse、SQL Server 的表单默认值和 HOCON 生成。
- [x] 8.6 更新 README、架构、API/功能矩阵及回归结果。

## 9. 表单精简与 Doris 原生 Connector

- [x] 9.1 为动态表单增加隐藏字段能力，仍有默认值但不在普通页面展示。
- [x] 9.2 隐藏内置 JDBC 驱动和 MySQL 默认 `other` 连接参数。
- [x] 9.3 将 Doris 任务层切换为原生 `connector-doris`，自动使用 FE HTTP 8030 和查询端口 9030。
- [x] 9.4 通过 MySQL → Doris 原生 Connector 真实采集回归。
- [x] 9.5 更新 README、架构、API/功能矩阵和 OpenSpec。

## 10. Kafka 数据源表单补全

- [x] 10.1 增加默认 Topic、消费组、起始位点、消息格式和 Checkpoint 位点策略字段。
- [x] 10.2 在 Kafka 连接参数中规范化并持久化上述默认值。
- [x] 10.3 任务选择 Kafka 数据源时自动带出数据源默认参数。
- [x] 10.4 更新浏览器截图、结构化 E2E、API 契约和文档。
