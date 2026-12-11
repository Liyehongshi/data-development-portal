# Design

## Context

- Doris 源码锁定在 `3.0.8-rc01`（`09b0cc49`），开发环境默认部署 `apache/doris:fe-3.0.8` 和 `apache/doris:be-3.0.8`。[组件版本清单](../../../components/versions.json) · [开发环境 Compose](../../../dev/compose.components.yml)
- 门户将 `doris-console` 映射到 `/Playground`。若依通过现有工作台 iframe 和服务端一次性票据建立原生会话。[门户入口清单](../../../RuoYi-Cloud/deploy/portal/targets.json) · [票据控制器](../../../RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/portal/DorisPortalController.java)
- 下表记录原生查询和管理页面的源码对应关系。[原生路由](../../../components/doris/ui/src/router/index.ts) · [原生 API 封装](../../../components/doris/ui/src/api/api.ts)

| 原生能力 | 源码证据 | 计划 |
| --- | --- | --- |
| 库表、字段和预览 | Playground 通过 `/api/default_cluster/databases` 读取库表和结构，通过 SQL `LIMIT 10` 预览 | P0 通过逐用户 JDBC 获取 Catalog、库表结构及有界预览 |
| SQL 执行与结果 | `POST /api/query/internal/{db}`，提交 `stmt`。FE 支持同步执行，默认可返回流式响应 | P0 执行单条只读查询及 EXPLAIN，展示有限结果 |
| 导入、查询分析与运维 | `/Playground/import`、`/QueryProfile`、`/Session`、`/System`、`/Log`、`/Configuration` | 各操作继续由相应原生页面承载，具体门户入口及权限按目标清单核对 |

本地验证使用 `apache/doris:fe-3.0.8` 和 `apache/doris:be-3.0.8`。FE 报告的构建版本为 `doris-3.0.8-rc01-09b0cc49a6`。Connector/J 9.7.0 通过 FE 的 MySQL 协议端口 9030 验证了两个表级 SELECT 账号。环境只配置了 `internal`，外部 Catalog 待另行验证。

| JDBC 操作 | 输入及实测结果 |
| --- | --- |
| Catalog | `SHOW CATALOGS` 的第 2 列包含 `internal`，通过 `SWITCH internal` 选定上下文 |
| 库 | `SHOW DATABASES` 的第 1 列包含 `portal_workbench_fixture`，通过 `USE` 选定数据库 |
| 表 | `SHOW FULL TABLES` 的第 1 列包含 `orders`，仅 `portal_query_alpha` 看见 `alpha_only` |
| 字段 | `DESCRIBE orders` 返回 `amount` 字段，类型为 DECIMAL |
| SELECT | 在 `internal.portal_workbench_fixture` 聚合 `orders.amount` 返回 `9007199254741000.00`。另一账号直接读取 `alpha_only` 得到权限拒绝 |
| EXPLAIN | 同一上下文执行 `EXPLAIN SELECT id FROM orders` 返回包含 `PLAN FRAGMENT` 的计划 |

`node dev/doris-workbench-fixture.mjs` 连续两次重建隔离样本，确认共享表均为 3 行、聚合一致、独占表可见性符合授权。门户路径与错误契约见 [部署说明](../../../RuoYi-Cloud/deploy/portal/README.md#doris-sql-工作台)。

## Goals / Non-Goals

以逐用户只读查数为首期迁移边界。查询历史、草稿持久化、多标签、主动取消及 Profile 属于后续计划。导入、DDL/DML、用户权限及集群运维按独立变更评估。

## Decisions

1. **入口与交互。** 在 `RuoYi-Cloud-Vue3/src/views/data-query` 下实现工作台，沿用动态路由、页签、请求封装和 Element Plus。页面按左侧目录、上方 SQL 编辑区、下方预览和结果区组织。Monaco 按路由懒加载，补全使用已授权目录，保留键盘可操作性、加载、空白和错误状态。
2. **查询契约。** `ruoyi-system` 提供 `/portal/doris/workbench`，沿用网关 `/system` 转发。元数据使用 `GET /catalogs`、`GET /databases`、`GET /tables`、`GET /columns`，按层传入显式标识。`POST /preview` 接收对象标识和受限行数。`POST /query` 接收 Catalog、数据库、SQL 及 query/explain 模式，返回列元数据、有序行数组、耗时、截断标记和追踪 ID。
3. **连接与授权。** 复用服务端用户绑定的解析逻辑和系统模块已有的 MySQL Connector/J，以固定的 FE JDBC 地址和逐人只读账号访问 Doris。入口、读取和执行权限分别由后端校验。目录查询、预览和 SQL 使用相同的用户权限。当前原生开发绑定具有 admin 角色，自研工作台仅接收显式配置的只读绑定。连接按用户隔离，借用和归还连接时明确 Catalog、库及会话状态。
4. **执行与限制。** FE 原生 HTTP SQL 接口的源码包含可配置的库级 ADMIN 检查、同步执行和整句 SQL 日志。工作台采用 JDBC，以便统一控制门户请求及结果。服务端按支持的 SQL 语法校验单条 SELECT/只读 CTE 及其 EXPLAIN，结合 Doris 只读授权执行。预览由服务端根据授权元数据构造 SQL 并正确引用标识符。实施时为查询与预览确定可配置的时间、并发、行数和字节限制，通过真实长查询验证 Doris 侧超时和连接释放。
5. **结果与审计。** 精确数值使用保精度表示，列顺序按序号关联行数组，区分 NULL 和空串。结果表仅对已返回的有界数据本地分页，CSV 由同一结果生成。对 SQL 语法、Doris 授权、超时、资源耗尽和不可达分别映射错误，返回可追踪的标识并记录脱敏审计。

## Risks / Trade-offs

- 镜像标签和 FE 报告的构建版本使用不同命名。验收应同时记录镜像和实际构建版本，并以部署环境的 JDBC 行为和普通用户授权结果为依据。
- 原生查询历史和导入路径仍由原生控制台提供。后续持久化查询历史前需明确定义用户隔离、脱敏和保留期限。

## Migration Plan

先按授权启用自研入口，原生目标和已有链接继续可用。菜单调整以 `targets.json` 为生成源，校验生成结果并在测试系统库重复执行迁移。完成真实 JDBC、普通角色和浏览器验收后切换默认页。回滚恢复原生默认路由及关联配置，复测历史链接、入口唯一和角色授权。

## 验收记录

- `node dev/doris-workbench-fixture.mjs` 和 `node dev/doris-workbench.e2e.mjs` 验证固定样本的 3 行与精确汇总、目录和字段、空表及带连字符的表名、选区上下文、EXPLAIN、重复列名、复制和 CSV。工作台如实区分 NULL 与空串，CSV 公式文本以安全形式导出。
- 普通角色验收中，分析员可以执行 SQL，浏览员可以预览且看不到未授权表，未绑定用户收到 403。分析员角色停用后，原会话的下一次读取收到 403。匿名请求和已注销会话收到 401。原生控制台通过已有票据加载。
- 短超时和单并发模式验证 504、429，暂停 FE 验证 503，恢复后同一门户会话可以再次查询。结果达到 1000 行和大小预算时分别验证截断，保留有序列。审计通过同一追踪 ID 关联成功与失败，日志未写入测试 SQL 文本或凭据。
- 前端生产构建和若依镜像构建通过，`DorisReadOnlySqlTest` 的两项单测通过。普通角色及短超时模式的环境参数见 [部署说明](../../../RuoYi-Cloud/deploy/portal/README.md#doris-sql-工作台)。
- 本地已有门户库重复执行工作台菜单迁移两次，再回滚到原生默认页并重新切换。三种状态均用浏览器核对侧栏只有一个数据查询入口和原生票据加载，前后对比确认已有原生角色授权得到保留。当前默认页为 SQL 工作台。
