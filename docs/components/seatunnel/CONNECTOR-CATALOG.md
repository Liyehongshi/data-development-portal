# SeaTunnel Connector Catalog

## 使用方式

1. 使用管理员或具有 `portal:seatunnel:connector:install` 的账号登录门户。
2. 打开“数据集成”页面。
3. 点击顶栏“连接器”查看 Catalog。
4. 单个缺失项点击“同步”，或点击“同步全部缺失”。
5. 选择 MySQL、Oracle、PostgreSQL 或 Kafka 数据源类型时，页面会自动确保对应 Connector 可用。

Connector 文件保存在命名卷 `data-development-portal-dev_seatunnel-connectors`。同步后不需要重建 Engine 镜像，重建 Engine 容器也不会丢失文件。

## Catalog 来源

权威清单：

`RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/resources/portal/seatunnel-connectors.json`

条目包含：

- `artifact`：SeaTunnel Maven artifact。
- `version`：固定组件版本。
- `digestAlgorithm`：`SHA-512` 或 `SHA-1`。
- `digest`：固定摘要。
- `downloadable`：是否允许在线安装。
- `dataSourceTypes`：对应的 SeaTunnel Web 数据源类型；空数组表示任务级 Connector。

下载 URL 只由固定 Maven 仓库、groupId、artifact 和版本生成。前端不能提交 URL。

## 权限

| 权限 | 能力 |
| --- | --- |
| `portal:entry:seatunnel-home` | 查看 Catalog、状态和失败原因 |
| `portal:seatunnel:connector:install` | ensure、单个同步、批量同步和查询安装任务 |

隐藏按钮菜单 ID 为 `360821`，默认只授予管理员。

## API

门户 BFF：

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/system/portal/seatunnel/api/connectors` | 获取 Catalog 和本地状态 |
| `POST` | `/system/portal/seatunnel/api/connectors/{id}/ensure` | 幂等确保 Connector 可用 |
| `POST` | `/system/portal/seatunnel/api/connectors/{id}/sync` | 同步指定 Connector |
| `POST` | `/system/portal/seatunnel/api/connectors/sync-missing` | 同步全部可下载缺失项 |
| `GET` | `/system/portal/seatunnel/api/connectors/tasks/{taskId}` | 查询安装任务 |

## 安全约束

- 只允许 HTTPS 官方 Maven 仓库。
- 禁止 HTTP 重定向。
- 单文件最大 256 MB。
- 检查 JAR 魔数。
- 校验固定 SHA-512 或 SHA-1。
- 临时文件校验成功后原子替换。
- 同一 Connector 不允许并发重复安装。

## 数据源类型边界

Connector 安装不等于数据源类型自动发布。当前数据源下拉由 SeaTunnel Web 已发布类型决定，包含 MySQL、Oracle、PostgreSQL、Doris、StarRocks、ClickHouse、SQL Server、Kafka、MongoDB 和 Redis。安装 RabbitMQ 等 Connector 只说明 Engine 具备执行能力；没有对应 Web 类型时不会自动出现表单。Doris 使用原生 `connector-doris` 执行任务，StarRocks/ClickHouse/SQL Server 的 Web 类型和对应 JDBC Processor 已发布，Elasticsearch、Hive、HDFS、S3 等仍需单独发布协议适配后才可作为数据源类型。
