# Proposal

## Why

SeaTunnel Web 原生工作台使用独立前端和独立登录流程，用户需要离开若依才能完成数据源、同步任务、实例和指标操作。直接嵌入原生页面只能缓解导航问题，不能形成统一权限、统一错误处理和可控 API 契约。

本变更把已经完成并经过真实联调的自主数据集成中心、RuoYi BFF、权限菜单、Snowflake ID 兼容、MySQL 到 Doris 单表采集及必要运行时修复合并记录为一个 OpenSpec 变更。SeaTunnel Web 元数据库和 SeaTunnel Zeta Engine 继续作为权威数据与执行引擎，不重复建设同步引擎或业务数据库。

## What Changes

- 在 RuoYi-Cloud-Vue3 增加自主数据集成工作台，提供数据源、离线同步、实时同步、运行实例和运行监控五个页签。
- 增加类型化 SeaTunnel Web API 客户端和 RuoYi BFF 显式接口白名单，复用现有短期票据、组件会话和用户映射。
- 将入口查看、数据源写、任务写和任务执行拆分为独立权限，并通过 `targets.json` 生成隐藏按钮菜单、授权矩阵和菜单 SQL。
- 在 BFF 边界递归保留 Snowflake 编号为字符串，避免浏览器数值精度丢失。
- 支持动态数据源表单、连接测试、Catalog 表/字段/预览、Kafka Topic 与有限消息预览、批次任务、Kafka JSON 与 MySQL CDC 流任务定义、HOCON、执行、停止、实例、日志和指标。
- Kafka JSON Source 在实时写入结构化 Sink 时支持消息字段 Schema，避免把整条消息降级为单列 `content`。
- Kafka 实时编辑器使用专用 Topic 下拉和独立 Doris 目标表，不复用 JDBC 表匹配控件，新建与编辑页面保持一致回显。
- 通过独立连接器清单在开发镜像中预装 JDBC、Kafka、CDC、Doris、文件和常用系统 Connector，并安装 MySQL Connector/J，完成 MySQL 单表到 Doris 的真实数据采集验收。
- 修复 SeaTunnel Web 的定时记录空值、未结束状态轮询和可空 Engine 编号问题。
- 保留 SeaTunnel Web 原生工作台作为 DAG 图形编辑、AI Copilot、驱动上传等高级操作和兼容性回退入口。

## Capabilities

### New Capabilities

- `seatunnel-portal-workbench`：记录自主数据集成工作台、BFF 权限边界、Snowflake ID、MySQL 到 Doris 联调和运行时正确性要求。

### Modified Capabilities

无。

## Impact

影响 RuoYi 系统服务的 Portal API 适配、RuoYi-Cloud-Vue3 数据集成页面、门户菜单与权限生成链、SeaTunnel Web 三个运行时类、SeaTunnel 开发镜像与连接器清单、Compose 配置、自动化测试及 SeaTunnel 组件文档。

本变更不修改 SeaTunnel Web 业务模型的所有权，不新增第二套任务、实例或指标数据库，不升级 SeaTunnel 3.1.0 和 SeaTunnel Web 锁定提交。Kafka Broker 仅用于真实开发验收，不成为平台业务元数据权威来源。
- 增强常用同步编辑器：修正安全默认值，接入真实表目录、字段预览、多表/正则/精准/整库模式、完整同步参数、批次勾选执行和任务级运行历史。
- 本次增强不实现图形 DAG 或 Transform 字段映射 UI；实时 MySQL CDC 已接入 Zeta 提交、停止、状态回写和日志，其他高级流拓扑继续保留在原生工作台或后续独立变更中。
