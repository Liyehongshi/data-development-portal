# SeaTunnel Web 功能矩阵

## 覆盖说明

| 状态 | 含义 |
| --- | --- |
| 已覆盖 | RuoYi 自主页面复用真实后端 API 并完成主要交互 |
| 部分覆盖 | 主流程可用，但高级参数、批处理或异常分支尚未覆盖 |
| 未覆盖 | 原生页面存在，自研页面暂未实现 |
| 后端缺失 | 当前锁定版本没有可复用实现，不能标记为已完成 |
| 原生回退 | 保留 SeaTunnel Web 原生页面作为高级操作入口 |

## 页面与操作

| 模块 | 原生能力 | 自研实现 | 状态 | 说明 |
| --- | --- | --- | --- | --- |
| 统一入口 | 原生登录、会话 | 门户短期票据换取组件会话 | 已覆盖 | 复用既有 SSO，不在浏览器保存组件密码 |
| 导航 | 数据源、任务、监控、原生左栏 | RuoYi 五页签 | 已覆盖 | 数据源、离线同步、实时同步、运行实例、运行监控 |
| 原生工作台 | 完整 React 工作台 | 顶栏“原生工作台”按钮 | 原生回退 | 不把 iframe 作为主实现 |
| 数据源列表 | 分页、筛选、选择 | RuoYi 表格、分页、搜索、批量选择 | 已覆盖 | 支持名称、类型、环境筛选 |
| 数据源新增/编辑 | 动态插件表单 | 动态字段渲染、默认值、必填、正则、键值参数和 Connector 提示 | 已覆盖 | 表单字段来自后端 `plugin/config`；JDBC/Kafka/MongoDB/Redis 使用真实参数 |
| 数据源删除 | 单个、批量 | 单个和批量删除 | 已覆盖 | 高风险操作二次确认 |
| 连接测试 | 已保存、未保存参数 | 两种方式均支持 | 已覆盖 | 未保存参数通过 `connJson` 传入 |
| 插件安装 | 安装后端插件表单配置 | 页面内安装并重新加载 | 已覆盖 | 后端仅支持当前 `DbType` 枚举 |
| Connector Catalog | 无统一运行时安装入口 | 顶栏连接器窗口、状态和异步同步 | 已覆盖 | 固定 Maven 仓库、版本和摘要；持久化到命名卷 |
| Connector 自动补齐 | 无 | 选择数据源时自动确保对应 Connector | 已覆盖 | JDBC 系列、Kafka、MongoDB、Redis 分别映射对应 Connector |
| MongoDB 数据源 | URI、数据库、连接测试 | 内置表单 + Mongo ping + HOCON | 已覆盖 | Source 默认整文档 JSON 字符串模式 |
| Redis 数据源 | SINGLE/CLUSTER、认证、连接测试 | 内置表单 + Jedis ping + HOCON | 已覆盖 | 不读取或写入业务 key |
| Doris 数据源 | MySQL 兼容 FE 连接 + 原生 Connector | 专用类型、MySQL Catalog、原生 Doris Source/Stream Load | 已覆盖 | 数据源端口 9030，任务使用 FE HTTP 8030 |
| StarRocks 数据源 | MySQL 兼容 FE 连接 | 专用类型 + MySQL JDBC Processor + Catalog | 部分覆盖 | 表单和 HOCON 已回归，等待真实 StarRocks 实例 |
| ClickHouse 数据源 | JDBC 连接、表和字段 | 扩展 JDBC 表单、驱动、Catalog 和 HOCON | 部分覆盖 | 表单和 HOCON 已回归，等待真实 ClickHouse 实例 |
| SQL Server 数据源 | JDBC 连接、表和字段 | 扩展 JDBC 表单、驱动、Catalog 和 HOCON | 部分覆盖 | 表单和 HOCON 已回归，等待真实 SQL Server 实例 |
| JDBC 驱动上传 | 原生 `multipart` 上传 | 未接入 | 未覆盖 | 当前自研页面可通过高级表单填写驱动位置，但不提供上传 |
| 表列表 | 后端元数据浏览 | 表结构抽屉 | 已覆盖 | JDBC 数据源 |
| 字段结构 | 字段名、类型、主键、可空、备注 | 表格展示 | 已覆盖 | 复用 `catalog/column` |
| 数据预览 | 前 20 行 | 动态表格 | 已覆盖 | 复用 `catalog/getTop20Data` |
| 行数统计 | 表行数 | 按需统计 | 已覆盖 | 复用 `catalog/count` |
| SQL 模板 | 自动生成 SELECT | API 已接入，页面暂未暴露 | 部分覆盖 | 可在后续数据查询或高级同步配置中使用 |
| SQL 变量解析 | 解析 `${var:...}` | API 已接入，页面暂未暴露 | 部分覆盖 | 后端真实存在 |
| Kafka 数据源 | Broker、协议、Topic、消费组、位点、格式 | 动态表单 + 默认值持久化 + 连接测试 | 已覆盖 | 任务选择数据源时可复用默认参数 |
| Kafka Topic | Topic 列表 | 下拉选择 | 已覆盖 | 只读 |
| Kafka 消息预览 | 最多 20 条文本消息 | 表格预览 | 已覆盖 | 不提交消费位点 |
| Kafka 示例配置 | 生成 Source + Console Sink | 文本框展示 | 已覆盖 | 可继续交给任务定义使用 |
| Kafka 任务模板 | Source/Sink Connector 参数 | Kafka 实时来源使用 Topic 专用下拉，Doris 目标表独立配置 | 已覆盖 | 新建和编辑页面不再调用 JDBC Catalog，也不强制 Topic 名等于目标表名 |
| Kafka 实时 Source | Kafka JSON/TEXT 消息消费 | Schema 表单、HOCON 字段映射、Zeta 提交和 Doris 写入 | 已覆盖 | JSON 结构化 Sink 必须填写消息字段 Schema |
| 离线任务列表 | 分页、过滤、状态、调度 | RuoYi 表格、分页和状态标签 | 已覆盖 | 复用批次定义分页 |
| 离线任务新增 | DAG/整表同步 | 整表模板 + 高级 JSON | 部分覆盖 | 不提供完整 React Flow 图形编辑 |
| 离线任务编辑 | 读取定义并修改 | 表单 + JSON | 已覆盖 | 保存前检查 JSON 合法性 |
| 离线任务删除 | 单任务删除 | 二次确认删除 | 已覆盖 | 运行中或调度生效时由后端拒绝 |
| 离线 HOCON | 生成引擎配置 | 弹窗预览 | 已覆盖 | 复用后端 HOCON Builder |
| 离线执行 | 创建实例并提交 Engine | 手动执行 | 已覆盖 | API 返回实例编号字符串 |
| 离线日志 | 按实例读取 | 实例详情 drawer | 已覆盖 | 运行日志和 HOCON 分页签 |
| 离线调度启停 | start/stop schedule | 行内按钮 | 已覆盖 | 需要 `scheduleId` |
| Cron 预览 | 后 5 次执行时间 | API 已接入 | 部分覆盖 | 页面暂未单独展示 Cron 解析结果 |
| DAG 节点 | Source、Transform、Sink | JSON 高级配置 | 部分覆盖 | 不重绘原生图形 DAG |
| 整表同步 | 表匹配、批量表 | 多表、正则、精准、整库模板 | 已覆盖 | 真实 Catalog 选择并写入 `tableMatch` |
| Schema 推导 | 原生动态推导 | 表格元数据接口 | 部分覆盖 | 不复制前端推理算法 |
| AI 配置助手 | 原生 Copilot | 未接入 | 未覆盖 | 后端接口真实存在 |
| 实时任务列表 | 分页、状态 | RuoYi 表格 | 已覆盖 | 实时查询最新实例状态、Engine Job ID、开始时和错误信息 |
| 实时任务新增/编辑 | 结构化流任务 | 表单 + JSON + HOCON | 已覆盖 | 支持来源、目标和表模板 |
| 实时任务删除 | 单任务删除 | 二次确认 | 已覆盖 | 后端无运行态保护细节 |
| 实时任务执行 | 原生按钮存在 | 提交运行 | 已覆盖 | 创建 `STREAMING` 实例并提交 Zeta；活动实例存在时拒绝重复提交 |
| 实时任务历史 | 原生旧组件调用 `task-execution` | 最新实例与流实例分页 | 已覆盖 | 使用真实 `stream-instance` API，不引用旧 `task-execution` |
| 实时任务日志 | 原生旧组件显示占位 | 实例日志弹窗 | 已覆盖 | 复用实例日志文件读取 |
| 运行实例列表 | 分页、状态、时间 | 表格、筛选、5 秒自动刷新 | 已覆盖 | 页面自动刷新但不虚报取消能力 |
| 实例详情 | 任务、引擎 ID、指标 | 详情抽屉 | 已覆盖 | 读取 `batch-instance/{id}` |
| 实例日志 | 后端读取日志文件 | 文本查看器 | 已覆盖 | 日志路径由后端控制 |
| HOCON 查看 | 实例实际配置 | 文本查看器 | 已覆盖 | 门户代理遮蔽敏感字段由后端负责 |
| 任务停止/取消 | 原生期望能力 | 实时任务停止 | 已覆盖 | 调用 Engine `/stop-job`，最终状态保存为 `CANCELED`；批次 Pause/Savepoint 仍未提供 |
| 指标摘要 | 任务数、记录数、字节数 | 四张指标卡 | 已覆盖 | `metrics/summary` |
| 记录/字节趋势 | 原生 ECharts | RuoYi ECharts | 已覆盖 | 支持 1/6/12/24 小时、7/30 天 |
| QPS/延迟趋势 | 原生图表 | 摘要 API 未提供完整趋势 | 部分覆盖 | 实例行展示 QPS/延迟，总览仅使用真实趋势 |
| 资源文件 | 原生资源管理 | 未接入 | 后端缺失 | 当前版本无资源 Controller |
| 脚本历史 | 原生脚本能力 | 未接入 | 后端缺失 | 当前版本无脚本 Controller |
| 虚拟表 | 原生虚拟表能力 | 未接入 | 后端缺失 | 当前版本无虚拟表 Controller |
| 服务客户端 | 原生客户端监控 | 未接入 | 部分/后端不明 | 页面中存在旧 `/datax` 调用，后端未找到 |

## 自研页面文件

| 文件 | 作用 |
| --- | --- |
| `RuoYi-Cloud-Vue3/src/api/portal/seatunnel.ts` | 类型化 API 客户端、成功码校验、ID 字符串契约 |
| `RuoYi-Cloud-Vue3/src/views/data-integration/index.vue` | 数据集成中心外壳和页签 |
| `.../components/DataSourceManager.vue` | 数据源 CRUD、动态表单、连接测试、批量操作 |
| `.../components/CatalogDrawer.vue` | 表、字段、预览、计数 |
| `.../components/KafkaReaderDialog.vue` | Kafka Topic、消息预览和示例配置 |
| `.../components/JobManager.vue` | 批次/流任务列表、编辑、HOCON、执行和调度 |
| `.../components/InstanceManager.vue` | 实例列表、轮询、详情、日志 |
| `.../components/MetricsPanel.vue` | 指标摘要和趋势图 |
| `.../components/ConnectorManagerDialog.vue` | Connector 状态、单个同步和缺失项批量同步 |

## 后端适配文件

| 文件 | 作用 |
| --- | --- |
| `RuoYi-Cloud/.../portal/SeatunnelApiController.java` | RuoYi 到 SeaTunnel Web 的显式接口白名单 |
| `RuoYi-Cloud/.../portal/SeatunnelApiService.java` | 组件会话、权限分级、请求转发、雪花 ID 字符串化 |
| `RuoYi-Cloud/.../portal/SeatunnelPortalController.java` | SeaTunnel Web 票据兑换 |
| `RuoYi-Cloud/.../portal/PortalBinding.java` | Redis 一次性绑定值编解码 |
| `RuoYi-Cloud/.../portal/SeatunnelConnectorController.java` | Connector Catalog、同步和任务状态接口 |
| `RuoYi-Cloud/.../portal/SeatunnelConnectorService.java` | 白名单下载、摘要校验、异步任务和原子写入 |
| `RuoYi-Cloud/.../resources/portal/seatunnel-connectors.json` | 固定版本、下载来源和摘要的 Connector Catalog |

## 验收结论

- 自研页面不再依赖 iframe 才能完成数据源、批次任务、实例和指标的主要操作。
- 原生工作台仍作为 DAG 图形编辑、AI Copilot、驱动上传和其它高级功能回退。
- 实时 Kafka JSON Source 和 MySQL CDC 已实现创建、提交、状态回写、日志、重复提交保护和停止；脚本、虚拟表、保存点恢复和复杂流编排仍未实现。
- Portal Local 统一登录、五个页签、真实列表请求和动态数据源表单已在浏览器中通过。
- 临时 Kafka 数据源的真实新增和删除已通过，浏览器端编号保持字符串。
- MySQL → Doris 单表采集已真实通过：JDBC Source、原生 Doris Sink、HOCON 构建、Engine 提交、实例状态、日志和两侧数据核对均完成。
- RabbitMQ Connector 在线同步、下载任务、摘要校验、持久化卷和 Engine 强制重启后保留均已通过。
- MongoDB/Redis 数据源真实连接测试及 Source/Sink HOCON 生成通过。
- Kafka Source/Sink HOCON、十类下拉一致性和表单提示已加入回归。
- Doris 类型已通过真实 FE 连接测试、MySQL→Doris 采集和任务执行回归。
- StarRocks、ClickHouse、SQL Server 的表单、默认端口、驱动默认值和 HOCON 生成已加入结构化回归。
- 真实 Kafka 读取、实时写入 Doris、调度执行和实例停止已通过；保存点恢复和复杂多源流拓扑仍需独立编排实现。
## 常用同步编辑器增强

| 功能 | 当前实现 | 状态 | 说明 |
|---|---|---|---|
| 安全默认值 | 批次 `APPEND_DATA`、`10000`、Upsert、`ORIGINAL`；实时 `never` 停止策略 | 已覆盖 | 修正原先默认清空目标数据的风险 |
| 表目录 | 从真实 Catalog 加载来源表 | 已覆盖 | 支持自定义多表、正则、精准和整库 |
| 字段预览 | 字段、前 20 行、行数、来源/目标字段对照 | 已覆盖 | 单表预览，复用 Catalog API |
| 同步参数 | Fetch、Split、Data Save、Schema Save、Batch、Upsert、FieldIde、Exactly Once、扩展参数 | 已覆盖 | 无需直接编辑 JSON |
| 批量执行 | 勾选多个批次任务后逐个调用真实单任务执行接口 | 已覆盖 | 不伪造后端批量取消接口 |
| 任务历史 | 按 `jobDefinitionId` 查询真实批次实例、详情、日志和 HOCON | 已覆盖 | 任务列表内打开 |
| MySQL CDC 定义 | 实时 MySQL 来源可选择 `MySQL-CDC`，默认生成 CDC HOCON | 已覆盖 | 每个任务自动生成独立 `server-id`，支持启动和停止模式 |
| Kafka JSON Source | 实时 Kafka 来源可填写消息字段 Schema 并映射到 Doris 列 | 已覆盖 | 无 Schema 时 Engine 会把整条消息视为单列 `content` |
| 字段映射 | Source/Transform/Sink 字段级改名、转换和过滤 | 未覆盖 | 依赖图形 DAG/Transform，继续使用原生工作台 |
| 图形 DAG | Source/Transform/Sink 节点与 Transform 字段映射 | 未覆盖 | 继续保留原生工作台 |
| 实时执行 | 流任务提交、停止、最新状态和流实例历史 | 已覆盖 | 两个 MySQL CDC 任务真实运行、增量写入 Doris、日志和停止均通过；恢复和 Savepoint 未覆盖 |

## 实时同步验收证据

- `stream-mysql-customers-to-doris`：definition `23991966426240`，instance `23991966892032`，Engine Job ID `1183225076946829313`，`server-id=430090420`。
- `stream-mysql-products-to-doris`：definition `23991966721920`，instance `23991967255680`，Engine Job ID `1183225076947025921`，`server-id=1569308315`。
- 两个任务均由自研前端创建并点击“提交运行”，在 `RUNNING` 状态拒绝同定义重复提交。
- MySQL 新增 `portal_sync_customers.id=900001` 和 `portal_sync_products.id=900002` 后，Doris 两表对应行查询均返回 1。
- 页面日志弹窗可打开；两个任务通过页面停止后状态均为 `CANCELED`，错误信息为 `Stopped by user`。
- 验收结束 Engine `running-jobs` 为 0，避免遗留后台流作业。
- `portal-kafka-realtime-to-doris`：Topic `portal_realtime_orders`，definition `23993746346848`，instance `23993746737504`，Engine Job ID `1183283402288136193`。
- Kafka 实时 Schema 为 `order_id=bigint`、`customer_name=string`、`amount=decimal(10,2)`、`event_time=timestamp`；发送两条 JSON 后 Doris `portal_seatunnel_demo.portal_realtime_orders` 查询到 2 行，停止后状态为 `CANCELED`。
- `seatunnel-kafka-stream-editor.e2e.mjs` 从页面新建并重新打开任务，Topic 和独立目标表均正确回显；来源 Topic 请求 2 次，JDBC Catalog 请求 0 次。
