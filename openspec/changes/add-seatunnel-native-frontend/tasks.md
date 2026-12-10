# Tasks

## 1. 源码审查与契约

- [x] 1.1 核对 SeaTunnel Engine 3.1.0、SeaTunnel Web 锁定提交、原生页面、Controller、Service、数据模型和现有门户 SSO 机制。
- [x] 1.2 记录真实 API、功能覆盖、后端缺失项、原生回退项和 MySQL 到 Doris 运行链路，形成组件文档及 API 清单。
- [x] 1.3 明确旧 `/task-definition`、`/task-execution` 和 `/datax` 调用不作为新前端能力来源。

## 2. RuoYi BFF 与权限

- [x] 2.1 实现 `SeatunnelApiController` 和 `SeatunnelApiService` 的显式 API 白名单、组件会话、超时、401 重试和错误处理。
- [x] 2.2 实现查看、数据源写、任务写和任务执行四类权限校验，并在 capabilities 中返回实际授权状态。
- [x] 2.3 将三个操作权限加入 `targets.json`，由 `portal-catalog.mjs` 生成隐藏按钮菜单、授权矩阵和 SQL，默认仅管理员拥有。
- [x] 2.4 实现递归 Snowflake 编号字符串化和标量编号字符串化，并验证分页数值保持不变。

## 3. 自主数据集成前端

- [x] 3.1 实现类型化 `seatunnel.ts` API 客户端和 RuoYi 风格五页签数据集成中心，不把 iframe 作为主要实现。
- [x] 3.2 实现数据源分页、筛选、动态表单、新增、编辑、删除、批量测试、连接测试、Catalog 和 Kafka 读取。
- [x] 3.3 实现离线任务列表、整表模板、高级 DAG JSON、编辑、删除、HOCON 预览、执行和调度启停。
- [x] 3.4 实现实时任务定义列表、编辑、删除和 HOCON；流执行在本变更任务组 8 补齐。
- [x] 3.5 实现运行实例轮询、详情、日志、HOCON 和指标摘要/趋势页面。
- [x] 3.6 保留原生工作台入口，作为图形 DAG、AI Copilot、驱动上传等高级操作的回退。

## 4. MySQL 到 Doris 与运行时修复

- [x] 4.1 在开发镜像安装 JDBC、Kafka Connector 和 MySQL Connector/J，并配置 SeaTunnel Web、Zeta Engine、MySQL、Doris 与门户服务。
- [x] 4.2 登记 MySQL 和 Doris 数据源，创建单表任务，生成 HOCON，提交 Engine，并等待实例完成。
- [x] 4.3 核对 MySQL 与 Doris 均为 5 行且金额合计为 `3969.50`，确认实例状态为 `FINISHED`。
- [x] 4.4 修复调度记录空指针、非结束状态轮询和高位 Engine 编号可空持久化三个运行时问题。

## 5. 验证与文档

- [x] 5.1 通过后端 Maven 构建、`SeatunnelApiServiceTest`、Node API 契约测试、目录生成检查和 Vue 生产构建。
- [x] 5.2 通过桌面和移动端浏览器验收，确认五个页签加载真实接口、页面无 iframe 主体、动态插件表单可用且编号为字符串。
- [x] 5.3 通过 `dev/seatunnel-mysql-doris.e2e.mjs` 真实执行 MySQL 到 Doris 数据采集并核对两侧数据。
- [x] 5.4 记录 `vue-tsc --noEmit` 的既有错误、流执行缺失、完整 DAG 编辑未覆盖和生产 Doris 写入限制。

## 6. 常用连接器预装

- [x] 6.1 建立 `dev/images/seatunnel-connectors.txt` 清单并让 SeaTunnel 镜像构建按清单预装常用 Connector。
- [x] 6.2 提供容器内连接器检查脚本，验证默认清单全部加载。
- [x] 6.3 更新数据源页面文案、README 和组件文档，明确表单配置安装与 Engine Connector 预装的区别。
- [x] 6.4 重建本地 SeaTunnel 镜像并完成连接器、MySQL 到 Doris 和前端构建回归。
- [x] 6.5 修复自主页“原生工作台”缺少组件票据交换而回跳门户的问题，并在浏览器验收中校验原生域名和 `/data-source/` 路径。
## 7. 常用同步编辑器增强

- [x] 7.1 修正离线和实时模板的默认保存策略，避免默认 `DROP_DATA`、关闭 Upsert 或实时 `latest` 停止策略造成误操作。
- [x] 7.2 接入来源数据源表目录，支持自定义多表、正则匹配、精准匹配和整库模式，并保留手动 JSON 兼容入口。
- [x] 7.3 增加 Fetch/Split、Data Save、Schema Save、Batch、Upsert、FieldIde、启动/停止策略、Exactly Once 和扩展参数表单。
- [x] 7.4 增加字段、前 20 行和行数预览，并支持来源/目标字段对照。
- [x] 7.5 增加批次任务勾选执行、任务级运行历史、实例详情和日志入口。
- [x] 7.6 更新 API/功能矩阵文档，并通过前端生产构建、SeaTunnel Web 编译和相关回归测试。
- [x] 7.7 修复数据源“表结构与预览”选择表后缺少 `taskExecuteType` 导致字段、样例和行数接口空指针的问题，并加入浏览器回归。
- [x] 7.8 将新建离线/实时同步任务的目标类型默认值调整为 Doris，并保留手动切换。
- [x] 7.9 补齐实时任务 `jobType`、Checkpoint 和 `clientId` 默认值，修复正则/精准表匹配请求竞态，并通过前端创建两个实时任务定义验证 HOCON；执行能力在本变更任务组 8 完成。
- [x] 7.10 在实时 MySQL 来源中增加 `MySQL-CDC`/JDBC 连接器选择，默认 MySQL CDC，补齐 `startupMode` 和正则关键字映射，并将两个实验任务改为 CDC 定义。
- [x] 7.11 为 Kafka JSON Source 增加消息字段 Schema 表单、恢复逻辑、HOCON `schema.fields` 映射和单元测试。

## 8. 实时任务执行闭环

- [x] 8.1 为流任务定义增加 `STREAMING` 实例创建、重复运行保护和最新实例查询。
- [x] 8.2 增加流任务执行、停止、状态和日志接口，复用现有 REST Client 和 JobSubmitter 提交 Zeta Engine。
- [x] 8.3 在 RuoYi BFF 增加显式流执行接口和 `portal:seatunnel:job:execute` 权限校验，并将真实能力同步到前端。
- [x] 8.4 在自研实时同步列表增加提交运行、停止、状态刷新和实例日志入口。
- [x] 8.5 使用 MySQL CDC 任务真实提交 Zeta，验证实例 `RUNNING`、Engine Job ID、停止和状态回写。
- [x] 8.6 更新 README、API 清单、功能矩阵和 OpenSpec 验证记录。
- [x] 8.7 使用临时 Kafka 3.7.0 Broker 通过自研页面提交 Kafka JSON→Doris 实时任务，验证 Schema 转换、两行落库、实例日志、Engine Job ID 和 `CANCELED` 状态。

## 9. Kafka 实时编辑器修正

- [x] 9.1 Kafka 来源改用专用 Topic 列表接口，隐藏 JDBC 表匹配、表穿梭框和字段预览入口。
- [x] 9.2 增加独立 Doris 目标表字段，并修复任务定义、HOCON、任务列表和编辑回显，不再把 Topic 名强制作为目标表名。
- [x] 9.3 增加 Kafka 实时任务新建、保存、编辑回显的浏览器回归，并更新 README、功能矩阵和 API 清单。
