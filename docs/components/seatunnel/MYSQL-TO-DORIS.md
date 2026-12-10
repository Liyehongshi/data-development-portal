# MySQL 到 Doris 单表采集

## 当前演示

| 项目 | 值 |
| --- | --- |
| MySQL 数据源 | `portal-demo-mysql` |
| MySQL 源表 | `portal_seatunnel_demo.orders` |
| Doris 目标 | `portal_seatunnel_demo.orders` |
| Doris 数据源 | `portal-demo-doris` |
| 门户任务 | `portal-demo-mysql-to-doris` |
| 最近成功实例 | `23981483201344` |
| Engine 作业 ID | `1182881546755899393` |
| 数据行数 | 5 |
| 金额合计 | `3969.50` |

MySQL 数据源和 Doris 数据源都已登记到 SeaTunnel Web；Doris 使用独立的 `DORIS` 数据源类型，连接层仍走 FE `9030` 的 MySQL 兼容协议。门户左侧「数据集成」可以查看数据源、批次任务和运行实例。

## 实现方式

SeaTunnel Engine 安装：

- `connector-jdbc-3.1.0.jar`
- `connector-doris-3.1.0.jar`
- `connector-cdc-mysql-3.1.0.jar`
- `connector-kafka-3.1.0.jar`
- `connector-file-local-3.1.0.jar`
- `connector-http-base-3.1.0.jar`
- `mysql-connector-java-8.0.29.jar`

完整默认清单见 `dev/images/seatunnel-connectors.txt`。连接器在镜像构建阶段下载，重复部署时由 Docker Layer 缓存；清单变化或强制无缓存构建会重新下载。

Doris FE 暴露 MySQL 协议端口 `9030` 用于数据源登记和元数据，SeaTunnel 任务写入使用原生 Doris Connector，并将 FE HTTP 端口 `8030` 作为 `fenodes`：

```text
MySQL mysql:3306
  -> SeaTunnel JDBC Source
  -> SeaTunnel Doris Connector Sink
  -> Doris FE HTTP doris-fe:8030
```

目标账号使用独立 Doris 用户 `portal_mysql_sink`，只授权 `portal_seatunnel_demo.*`，没有开放 Doris root 远程登录。

## 页面入口

- 数据集成中心：`http://127.0.0.1:15173/integration/seatunnel?target=seatunnel-home&tab=batch`
- 运行实例：`http://127.0.0.1:15173/integration/seatunnel?target=seatunnel-home&tab=instances`
- 数据源：`http://127.0.0.1:15173/integration/seatunnel?target=seatunnel-home&tab=datasource`

## 重复验收

在仓库根目录执行：

```powershell
node dev/seatunnel-mysql-doris.e2e.mjs
```

脚本会：

1. 重建 MySQL 演示表和 5 条测试记录。
2. 重建同名 Doris 演示表。
3. 重置独立 Doris 目标用户。
4. 创建或更新两个门户数据源。
5. 执行连接测试。
6. 创建或更新同表同步任务。
7. 生成 HOCON 并提交 SeaTunnel Engine。
8. 等待实例进入 `FINISHED`。
9. 核对 MySQL 和 Doris 行数一致。

脚本不会在仓库中写入密码。MySQL 密码从 `dev/.state/runtime.env` 读取，Doris 目标密码由同一运行时密钥派生使用。

## 限制

- 当前使用 JDBC Sink，适合小规模单表验证。
- 大批量生产同步应评估 Doris 专用 Stream Load Connector、分区、批次大小和错误重试。
- 当前任务每次执行会使用 `DROP_DATA` 写入策略重建目标数据。
- 本次只证明 MySQL 单表到 Doris 的采集，不代表 Kafka、CDC 或整库同步已经验收。
