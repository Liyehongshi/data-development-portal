# Data Development Portal 前端自主化与 API 驱动集成开发规格说明书

版本：V1.0 | 2026-12-08 | Codex 实施总纲

项目：https://github.com/Liyehongshi/data-development-portal

本文为目标功能规格，不是已验证的源码审查报告。所有组件版本、接口、权限及运行能力须以仓库锁定版本和真实联调为准。

## 1. 建设目标与架构
采用自主前端 + 轻量 BFF/API 适配层 + 原生组件后端 + 统一数据仓库。保留 RuoYi-Cloud、Vue3、Keycloak、Nacos、Docker Compose、OpenSpec 及现有部署体系（以实际仓库为准）。SeaTunnel 负责同步，DolphinScheduler 负责调度，Doris 负责存储计算，OpenMetadata 负责治理，Superset 负责分析。各组件为其业务数据的权威来源，不直接修改第三方元数据库，不重复实现核心引擎。仅在 SQL 草稿、身份映射、资源关联、审计等必要场景新增平台表。原生工作台保留至自主功能验收通过。

## 2. 源码审查与 API 能力矩阵
- 阅读 README、THIRD_PARTY、LICENSE、AGENTS.md、RuoYi-Cloud、RuoYi-Cloud-Vue3、components、dev、openspec、CI/CD、版本锁定、Compose、网关、Nginx、Keycloak、数据库迁移及已有补丁。
- 逐一追踪原生前端页面、请求封装、Controller/Resource、Service、DTO、Swagger/OpenAPI、对应版本文档及实际请求结果。
- API 清单字段：组件、版本、功能、前端路径、后端路径、HTTP 方法、真实 endpoint、请求参数、响应结构、认证、权限、公开稳定性、依赖、验证状态、风险。
- 功能矩阵须覆盖原生全部菜单、子页面和操作，标记 P0 核心、P1 进阶、P2 低频复杂、Native 保留原生、Unsupported 不支持、Blocked 阻断；另记录当前实现、目标方式和验收证据。
- 区分源码确认、文档确认、运行验证和待验证。禁止虚构接口、以 Mock 冒充真实集成。

## 3. 技术架构与公共能力
- 前端采用现有 Vue3、TypeScript、Element Plus、Pinia、Vue Router、Axios/request；SQL 使用 Monaco Editor，图表使用 ECharts，图编辑器选择兼容 Vue3 的库。检查许可证、版本、包体积，避免重复依赖。
- 建议 src/api/portal/{seatunnel,scheduler,doris,metadata,superset}；src/views/{data-integration,data-development,data-warehouse,operation-center,data-governance,data-analysis}；公共组件、types、composables 按现有规范组织。
- 公共组件：数据源、库表、字段选择器，SQL/JSON/配置编辑器，动态表单，Cron 编辑器，DAG/血缘图，日志、状态、预览表格、字段映射、文件上传、连接测试及运行指标。
- 后端优先复用现有门户模块，划分 controller、service、client、adapter、dto、config、security、exception、audit、capability。建立 SeaTunnel Web/Engine、Scheduler、Doris、Metadata、Superset Client。
- 建议门户命名空间 /portal/{seatunnel,scheduler,doris,metadata,superset}/**，不是现有接口。安全透传使用网关，身份映射、凭据保护及转换使用 BFF；禁止任意路径代理。
- 统一分页、超时、错误、Token 过期、重复提交、追踪 ID、日志脱敏；保留上游错误及原始状态，禁止失败包装为成功。
- 菜单按工作空间、数据集成、数据开发、数据仓库、运维中心、数据治理、数据分析、系统管理组织。

## 4. SeaTunnel 数据集成
### 4.1 数据源与 Connector（P0/P1）
- 数据源列表、分页、搜索、类型筛选、新增、编辑、删除、复制、详情、连接测试、可用性、库/Schema/表查询、表结构、数据预览、使用关系、凭据脱敏。
- 优先 MySQL、PostgreSQL、Doris、Kafka、InfluxDB；扩展 Oracle、SQL Server、ClickHouse、Elasticsearch、Redis、MongoDB、HTTP、文件、S3。逐项验证注册、连接、表结构、读、写、实时、增量、实际提交；连接成功不等于同步成功。
- Connector 管理：Source/Sink/Transform 列表、版本、安装状态、批流能力、参数、默认值、枚举、依赖及文档。无安装 API 则只读展示。
- 动态表单：MySQL 主机端口、库、账号、JDBC、SSL、超时、编码；Kafka Bootstrap Servers、Topic、Group、起始位点、序列化、SSL/SASL；InfluxDB 地址、Database/Bucket、Org、Token、Measurement、时间范围、Tag/Field、查询及精度。区分 InfluxDB 1.x/2.x/3.x。
### 4.2 离线同步（P0）
- 新建、编辑、删除、复制、搜索、源目标选择、配置详情及校验、手动执行、取消、历史、重试、日志、配置导入导出（支持时）。
- 单表全量/增量、多表、整库、自定义 SQL、定时抽取、文件同步。配置 Source、Transform、Sink、环境、并行度、批量、过滤、写入策略、错误处理、类型转换、资源。
### 4.3 实时同步（P0）
- 优先 Kafka→Doris、MySQL CDC→Doris（支持时）。创建、配置、启动、停止、取消、Checkpoint、Savepoint、恢复、消费组及位点、吞吐、读写量、时长、延迟、异常、日志。
- 实时常驻任务与离线任务分开管理，不得周期性重复启动。区分 Web 任务 ID 与 Engine 作业 ID。
### 4.4 字段映射与转换（P0）
- 读取源目标字段、同名自动匹配、手动匹配、删除、重命名、排序、类型转换、默认值、常量、空值、时间格式、过滤、校验、配置预览。
- SQL Transform、条件过滤、字符串、JSON、计算、时间处理、拆分合并，以实际插件能力为准。
### 4.5 可视化设计器（P1/P2）
- Source/Transform/Sink 节点、拖拽、连线、配置、规则校验、环路检测、复制删除、自动布局、缩放平移、撤销重做、原生配置生成/查看/导入、保存校验、执行与状态。
- 优先单源单目标及简单转换，再扩展多源多目标。画布必须无损转换为真实任务配置，未验收前保留原生设计器。
### 4.6 运行监控（P0）
- 实例列表、任务及作业 ID、批流类型、起止时间、时长、状态、读写记录、吞吐、错误、拓扑、日志、Checkpoint/Savepoint、运行节点。指标须有真实来源，不支持则显示不可用。

## 5. DolphinScheduler 数据开发与调度

本地开发环境以持久化 MySQL 存储项目、工作流和运行记录。调度器重建验收需要重新登录并读取重建前创建的工作流。
### 5.1 项目与工作流（P0）
- 项目列表、新增、修改、删除、搜索、负责人、授权、成员、详情、工作流数量、运行统计、资源导航。
- 工作流列表、搜索、新建、编辑、删除、复制、导入导出、版本历史及回滚、上下线、手动运行、定时调度、全局参数、描述、依赖、运行历史。复用原生版本模型。
### 5.2 任务定义与 DAG（P1/P2）
- 任务列表、类型、参数、所属工作流、版本、描述、复制、详情、引用关系。优先 Shell、SQL、Python、HTTP、SeaTunnel、子工作流、条件、Switch、依赖；扩展数据质量、Spark、Flink 等已安装插件。
- DAG 节点面板、拖拽、名称类型、配置、连线、前后置依赖、复制删除、多选、布局、缩放、小地图、撤销重做、环路/孤立节点检查、校验、保存、发布、运行。
- 节点公共属性：优先级、Worker Group、Environment、超时、重试次数及间隔、启用状态、本地参数、输入输出参数、资源、依赖。各任务类型独立面板；自研与原生工作流双向兼容。
### 5.3 SQL 与调度（P0）
- Doris SQL 任务：数据源、编辑器、SQL 类型、参数、前后置 SQL、校验、超时、重试、结果处理、日志、实例。覆盖 ODS→DWD、DIM 更新、DWD→DWS→ADS、质量检查及补数。
- 调度列表、创建修改删除、Cron 编辑校验、下次运行预览、起止时间、时区、上下线、失败及通知策略、告警组、优先级、Worker Group、历史。不得自建第二套 Cron 调度器。
### 5.4 实例、日志与补数（P0/P1）
- 工作流实例搜索、状态/时间/项目筛选、详情、运行 DAG、节点状态、起止及调度时间、时长、参数、主机、失败原因、重跑、失败恢复、停止、暂停（支持时）。
- 任务实例列表、所属工作流、类型、状态、节点、重试、时间、日志分页、搜索、刷新、下载、错误高亮、脱敏。禁止一次加载大日志。
- 补数：日期范围、指定日期、串并行、实例、失败处理、统计；区分业务日期与执行时间。
### 5.5 资源、数据源与安全中心（P1/P2）
- 资源目录、上传下载、删除重命名、预览编辑、权限、任务引用、UDF（支持时）；防止路径越权。
- 原生数据源 CRUD、连接测试、详情、权限、类型、JDBC 参数，优先 Doris/MySQL/PostgreSQL，不强制统一注册中心。
- Worker Group、Environment、Tenant、告警实例/组/插件、用户项目授权、API Token、队列、服务节点。身份优先映射 Keycloak/若依。

## 6. Doris 数据仓库与 SQL 工作台

### 当前重构任务

「数据查询」默认打开若依 SQL 工作台。开发环境使用 FE/BE 3.0.8，工作台通过逐用户只读 JDBC 账号查数。获得原生权限的用户仍可通过一次性票据访问 Doris FE 原生 Playground。[Doris 自研工作台任务](openspec/changes/add-doris-native-workbench/tasks.md) · [设计和验收记录](openspec/changes/add-doris-native-workbench/design.md)

| 阶段 | 交付与验收 |
|---|---|
| P0 只读工作台 | 若依 Vue3 实现 Catalog/库表树、字段、限量预览、Monaco 单条查询和 EXPLAIN、结果分页、复制及 CSV。若依系统服务以用户绑定的 Doris 只读账号执行，验证双层授权、超时、并发、行数和字节上限及脱敏审计。真实普通角色联调通过后切换默认入口，验证原生入口、历史链接及回滚。 |
| P1 查询效率 | 多标签、草稿、历史、收藏、取消及 Profile 单独排期。持久化方案验证用户隔离和保留期限，取消验证查询归属及 Doris 侧任务实际终止。 |
| 后续管理能力 | Catalog/库表写操作、视图管理、导入、集群和权限管理继续由原生能力承载，按场景独立立项。 |

以下 6.1–6.4 描述 Doris 长期能力范围。当前 OpenSpec 交付以 P0 为准。

### 6.1 Catalog、库表（P0/P1）
- Catalog 列表、类型、详情、创建修改删除、刷新、参数、外部表导航查询；凭据脱敏。
- 数据库列表、搜索、创建删除、详情、表数量、权限、容量（真实来源）。ODS/DIM/DWD/DWS/ADS 为建模规范，不修改 Doris 内核。
- 表列表、搜索、创建删除重命名、结构、建表 SQL、类型精度、默认值、Nullable、注释、Key 模型、分区分桶、属性、预览、容量、索引、字段增删改。
- 建表设计支持实际版本的 Duplicate/Unique/Aggregate Key、RANGE/LIST、分桶、副本、动态分区、压缩、索引。生成 SQL 必须实测。
### 6.2 SQL 工作台与预览（P0）
- 多标签 Monaco 编辑器、语法高亮、关键字/库表/字段提示、格式化、草稿、文件、历史、收藏、参数、执行当前/选中/全部、取消、EXPLAIN、耗时、结果分页复制、CSV 导出、行数限制、错误提示。
- 数据预览：前 N 行、字段选择、条件、排序、空值、日期格式、大字段截断、JSON、复制分页。避免无条件全表扫描，服务端限制超时及数据量。
- JDBC 由后端执行；草稿可由平台保存，禁止浏览器持有数据库凭据。
### 6.3 视图、导入与性能（P1）
- 普通/物化视图列表、创建、详情、SQL、删除；物化视图刷新配置、手动刷新、状态、历史，区分同步异步。
- CSV/JSON、Stream Load、Broker Load、Routine Load、INSERT INTO SELECT；导入列表、状态、进度、成功失败行数、错误日志、取消。HTTP 成功不等于导入成功。
- 查询列表、ID、用户、状态、SQL、耗时、资源消耗、取消、EXPLAIN、Profile、慢查询、历史及错误分析。取消须验证归属。
### 6.4 集群与权限（P1/P2）
- FE/BE 节点、存活、角色、版本、磁盘、副本、健康、负载、导入状态、Workload Group；扩缩容等高风险操作默认保留原生管理。
- 用户、角色、Catalog/库/表、查询、写入、DDL、行列权限（支持时）。禁止所有用户共用管理员执行身份，不能仅依赖关键字过滤。

## 7. OpenMetadata 数据治理
### 7.1 资产总览、目录与搜索（P0）
- 资产总量、服务/库/表/Topic/管道/看板数量、质量、最近更新、热门资产、缺描述/责任人、按域及来源统计；使用真实指标。
- 目录覆盖 Database Service、Database、Schema、Table、View、Messaging、Topic、Pipeline、Dashboard、Chart、Storage Container、API Service、Search Index、ML Model、Metric（版本支持时）。树形导航、分类、分页筛选。
- 搜索名称、描述、字段；按类型、服务、库、Schema、标签、责任人、域、术语过滤，排序、分页、高亮、跳转。复用原生搜索 API。
### 7.2 资产详情（P0）
- FQN、库、Schema、类型、描述、责任人、域、标签、术语、更新时间、字段类型/约束/描述/标签、样例、查询记录、画像、质量、血缘、自定义属性、版本及活动。
- 编辑资产/字段描述、责任人、标签、术语，使用原生 API 和授权；不重复建完整资产表。
### 7.3 血缘（P0/P1）
- 表级/字段级、上下游、多级展开、节点边详情、任务关联、SQL 逻辑、影响分析、路径高亮、缩放平移、布局、小地图、类型过滤。
- 高级：新增删除血缘、字段映射、关联管道、保存。优先 Lineage API；区分自动采集、人工维护、配置推导、实际运行验证。
### 7.4 元数据采集（P0/P1）
- 数据库/消息/管道/看板服务列表、增删改、连接测试、采集任务创建配置、范围、Include/Exclude、调度、启动停止、状态、日志、重试。
- 验证 MySQL、Doris、Kafka、Superset、DolphinScheduler、InfluxDB Connector；缺失则明确标注，必要时 API 补充。
### 7.5 质量、标准、分类及画像（P1/P2）
- 质量：规则、测试定义、用例、套件、表级字段级、执行调度、结果趋势、失败详情、告警、责任人、统计。非空、唯一、范围、长度、枚举、正则、行数、字段数、自定义 SQL、及时性。无法原生执行时可用 Doris SQL + 调度，标明来源。
- 术语：Glossary/Term、层级、定义、负责人、同义词、关系、审核、资产字段关联、搜索及导入导出。术语不等于指标计算。
- 分类：Classification/Tag、层级描述、增删改、资产字段绑定、敏感等级、搜索。标签不等于实际访问控制。
- 数据域/产品：域、子域、Data Product、负责人、资产关联、描述、入口、契约、自定义属性。可建立能耗、成本、告警、碳排域。
- 画像：行数、字段统计、空值比例、唯一值、最值、均值、分布、历史、配置、日志。样例和敏感字段须授权脱敏。

## 8. Superset 数据分析
### 8.1 数据库与数据集（P0）
- 数据库连接列表、增删改、测试、类型、Catalog/Schema、表、权限、参数，优先 Doris；URI 密码不得返回浏览器。
- 数据集列表搜索、详情、增删改复制、物理/虚拟数据集、库/Schema/表、SQL、字段、计算字段、指标、聚合、时间字段、格式、负责人、描述、预览、关联图表看板。使用原生 API 保存。
### 8.2 图表（P0/P1/P2）
- 图表列表搜索、详情、名称类型、数据集、看板、创建修改时间、负责人、复制删除、刷新预览、导入导出。删除前检查引用。
- 自主设计器优先折线、柱状、堆叠、饼/环、指标卡、表格、面积、散点、仪表盘；配置维度、指标、聚合、时间范围粒度、筛选排序、条数、分组、图例、标题颜色、格式单位、坐标轴、Tooltip、标签。
- 路线 A：原生配置与查询 API，验证兼容；路线 B：ECharts 固定业务图表与受控查询。不得宣称未经验证的 ECharts 图表可保存为 Superset 原生图表。
### 8.3 看板与设计器（P0/P2）
- 看板列表搜索、详情、增删改复制、发布、负责人、说明、标签、收藏、关联图表、权限、预览、全屏。优先 Embedded SDK，Guest Token 由可信后端按权限签发。
- 自研设计器：网格、拖拽、尺寸位置、删除、标签页、文本标题分隔、全局过滤、时间范围、联动、布局保存、预览发布。必须兼容原生布局及过滤模型，否则保留原生设计器。
### 8.4 SQL Lab、权限与订阅（P0/P1/P2）
- 优先 Doris SQL 工作台，按需扩展多库 SQL、历史、Saved Query、虚拟数据集、异步查询、取消、导出，不重复建设。
- 数据库/数据集/图表/看板权限、嵌入授权、行级安全、Guest Token 范围及有效期、身份角色映射；验证项目间隔离。
- 报表计划 CRUD、调度、接收人、告警条件、执行/发送历史、失败原因、预览；检查 Celery、截图服务、邮件等依赖，未就绪须标注。

## 9. 跨组件业务闭环
- SeaTunnel 与 DolphinScheduler：验证原生插件、Engine REST 或 Shell；从已保存任务创建/关联工作流，获取真实实例 ID，等待批任务结束，失败传播，重试防重复，明确停止及恢复语义，禁止重复启动实时作业。
- Doris SQL 草稿发布为调度 SQL 任务，选择真实数据源、依赖、周期，查看日志结果；正式定义由 DolphinScheduler 管理。
- 数据源注册后按需创建采集服务；建表后触发元数据更新；同步及 SQL 配置补充血缘；关联 Superset 数据集、Doris 表及看板资产。自动采集优先。
- 端到端验证 MySQL→SeaTunnel→Doris ODS→DolphinScheduler→DWD/DWS/ADS→Superset，OpenMetadata 横向采集资产及血缘。另验证 Kafka 实时入仓、InfluxDB 历史及增量入仓。
- 以能耗场景验证五层数仓：ODS 原始读数，DIM 表计/项目/时间/指标，DWD 清洗事实，DWS 能耗/成本/告警/碳排汇总，ADS 应用报表。

## 10. 认证、权限及安全
- 保留 Keycloak OIDC、若依认证及现有组件会话；按实际能力采用用户 Token、身份映射、受控服务凭据、会话交换、刷新、失效及退出清理。不得假设 Token 通用。
- 四层权限：菜单、门户 API、组件业务权限、数据库资源权限。每次请求校验资源归属，防止修改 ID/项目编码越权。
- 禁止浏览器持有管理员 Token/数据库密码、明文入 Git、URL 携带凭据、日志打印认证头、任意 URL 代理。连接测试防 SSRF，限制目标主机端口。
- `dev/.state/runtime.env` 和 `dev/.env.local` 用于本地开发，分别保存启动器生成值和开发者覆盖值。生产环境使用密钥管理服务注入并轮换凭据，给各组件分配独立的最小权限服务账号，启用 HTTPS 并为会话 Cookie 设置合适的安全属性。生产的门户身份认证由统一身份提供方负责，组件数据源可逆凭据由受控密钥存储管理。
- SQL 使用实际账号权限，区分查询、DDL/DML，限制超时、行数、结果大小、并发及资源消耗；查询取消授权及审计，不能仅依赖正则。
- 删除库表、TRUNCATE、批量删除、停止生产任务、删除工作流/资产/数据集/看板、批量补数、修改权限须二次确认、明确授权及影响提示。
- 审计记录平台用户、实际组件身份、组件、操作、资源、追踪 ID、时间、结果、失败原因，敏感信息脱敏。

## 11. 前端体验与性能
统一布局、表单、表格、分页、状态色、详情抽屉、弹窗、通知、确认、空状态、加载及异常、权限按钮、主题兼容。区分定义、发布、调度、运行、健康状态，保留原始状态，未知不得默认为成功。统一日志组件支持分段、刷新暂停、搜索、高亮、下载复制、脱敏。服务端分页、防抖、懒加载、虚拟滚动、请求取消、缓存及轮询清理，禁止无条件加载大量日志、资产、查询结果或血缘节点。

## 12. OpenSpec 实施路线图
| 阶段 | Change 建议名称 | 主要交付 |
|---|---|---|
| 01 | audit-component-api-capabilities | 源码审查、功能矩阵、API 契约、架构及风险 |
| 02 | add-portal-api-adapter | Client、认证权限、响应异常、审计、公共组件 |
| 03 | add-doris-native-workbench | 逐用户只读 SQL 工作台、Catalog/库表、预览、EXPLAIN、有界结果导出及入口切换 |
| 04 | add-seatunnel-datasource-ui | 数据源、动态表单、测试、Kafka/InfluxDB 验证 |
| 05 | add-seatunnel-integration-ui | 离线实时同步、映射、实例、日志 |
| 06 | add-scheduler-management-ui | 项目、工作流、任务、调度、资源 |
| 06 | persist-dolphinscheduler-metadata | 独立 MySQL 库和服务账号、初始化检查、容器重建后回读项目与 DAG |
| 07 | add-operation-center | 实例、监控、日志、补数、重试、告警 |
| 08 | add-metadata-asset-ui | 资产总览、目录、搜索、详情、采集 |
| 09 | add-metadata-governance-ui | 血缘、质量、画像、术语、分类、数据域 |
| 10 | add-superset-analytics-ui | 连接、数据集、图表、看板、嵌入及权限 |
| 11 | add-native-visual-designers | 同步设计器、DAG、血缘编辑、图表及看板设计器；拆分独立 Change |
| 12 | verify-cross-component-integration | 真实数据闭环、Kafka、InfluxDB、五层数仓 |
| 13 | harden-platform-integration | 安全、性能、恢复、部署、升级回滚 |

每个 Change 独立设计、实施、测试、提交及回滚。核心数据链路应尽早验证，不必等全部页面完成。优先 Doris、SeaTunnel、DolphinScheduler，再推进 OpenMetadata、Superset；复杂设计器独立开发。

## 13. 测试与验收
- 单元测试：参数、转换、状态、权限、异常、脱敏、动态表单、字段映射、工作流配置。
- API 契约：路径、方法、参数、返回、分页、认证、权限、错误、ID 类型、版本。Mock 仅用于单元测试。
- 集成测试：真实数据源创建测试、同步执行、工作流调度、SQL、资产采集、数据集看板；验证自研与原生共享同一业务数据。
- 浏览器 E2E：登录、导航、权限、数据源、任务创建运行、SQL、资产、血缘、看板及失败处理。
- 业务 E2E：独立测试库及可重复电表数据；验证源目标行数、字段映射、类型、增量、重复运行、失败重试、实时恢复、汇总结果、资产血缘、BI 结果、多用户隔离。
- 异常：组件不可用、超时、Token 过期无效、越权、资源不存在或被原生删除、重复提交、任务/连接/SQL 失败、大日志、响应变化、版本不匹配。
- 验收必须有页面、真实 API、权限、正常异常场景、数据一致性、自动化测试及实际证据。缺环境标记待联调；禁止生产破坏性测试。

## 14. 部署、版本及许可证
保留 Compose、启动脚本、端口、网关/Nginx、Nacos、Keycloak、健康检查、持久化、迁移、日志、环境变量。锁定版本，不擅自升级；升级独立 Change 记录原因、API/认证变化、迁移、兼容、测试及回滚。独立 Git 提交，不覆盖用户修改，不擅自强推、重写历史、删分支源码、发布或提交凭据。检查第三方许可证，保留版权声明；上游修改限于必要认证、API、Connector、兼容修复，记录文件、版本、补丁、升级影响及测试。

## 15. Codex 执行与报告规范
每阶段执行源码阅读→现状分析→边界确认→API 验证→OpenSpec Change→设计→后端→前端→测试→编译构建→真实联调→修复→更新 tasks→总结。禁止空实现标完成、异常无条件成功、假数据、降低权限、绕过认证、重复后端、擅自重构或删除已有功能。自研页面验收后才设为默认入口，是否移除原生前端另行评估。

每次报告：实现功能、修改路径、新增门户 API、复用原生 API、新增表和依赖、权限及环境变化、编译、单元/集成/前端测试结果、未完成及未验证事项、风险、回滚、下一步。不得编造通过记录。

## 16. 持久化文档与本轮任务
建议与已有目录合并：AGENTS.md（全局规范）；docs/architecture/{overview,development-roadmap,component-integration,security-design}.md；docs/components/{seatunnel,dolphinscheduler,doris,openmetadata,superset}.md；docs/api-contracts/；docs/feature-matrix.md；docs/acceptance-criteria.md；openspec/changes/、openspec/specs/。

阶段一交付五个组件的原生功能矩阵、锁定版本 API 清单、前后端依赖、适配方案、风险及验收标准。Doris 数据查询当前按第 6 节的首期范围规划，任务顺序和完成条件以对应 OpenSpec 变更为准。

最终目标：用户在自主若依前端完成大部分常用业务，第三方组件继续承担原生后端、元数据和执行引擎，所有自主页面具备真实 API 支撑。
