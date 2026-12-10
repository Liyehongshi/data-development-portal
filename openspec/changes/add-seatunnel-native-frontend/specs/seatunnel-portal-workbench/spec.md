# Spec Delta

## Purpose

定义若依门户中的自主 SeaTunnel 数据集成工作台，使用户无需进入原生页面即可完成常用数据源、同步定义、批次执行、实例和指标操作，同时保持 SeaTunnel Web 业务数据、组件权限和 Zeta Engine 为权威实现。

## ADDED Requirements

### Requirement: RuoYi 自主数据集成工作台

门户 MUST 在 RuoYi-Cloud-Vue3 中提供统一风格的数据集成中心，并 SHALL 包含数据源、离线同步、实时同步、运行实例和运行监控五个页签。自主页面 MUST NOT 以 iframe 作为主要实现，原生 SeaTunnel Web 工作台 SHALL 作为高级操作和兼容性回退入口保留。

#### Scenario: 打开数据集成中心
- **WHEN** 用户具有 SeaTunnel 入口权限并打开数据集成菜单
- **THEN** 门户 SHALL 加载 RuoYi 自主页面和五个页签，并显示当前账号的真实能力状态

#### Scenario: 需要原生高级能力
- **WHEN** 用户需要使用完整图形 DAG、AI Copilot 或未自主化的高级功能
- **THEN** 用户 SHALL 能从自主页面打开原生工作台；系统 MUST 先交换一次性组件票据，再在新窗口进入组件原生的 `/data-source/` 页面，不得重定向回门户自主页

### Requirement: 显式 BFF API 白名单

门户 BFF MUST 只暴露经审查和声明的 SeaTunnel Web API，MUST NOT 提供任意 URL、任意路径或任意 HTTP 方法代理。BFF SHALL 复用现有短期票据、组件会话和用户映射，并在上游未授权时清除失效会话、最多重试一次。

#### Scenario: 调用已登记接口
- **WHEN** 自主页面请求数据源、Catalog、任务、实例或指标接口
- **THEN** BFF SHALL 校验入口或操作权限，以组件会话调用对应 SeaTunnel Web API，并返回明确业务结果

#### Scenario: 上游服务不可用
- **WHEN** SeaTunnel Web 超时、断开或返回无法解析的响应
- **THEN** BFF MUST 返回可识别的失败信息，MUST NOT 将失败包装为成功

### Requirement: 分级权限和隐藏按钮菜单

系统 MUST 将入口查看、数据源写、任务写和任务执行权限分离。数据源写权限 SHALL 控制数据源修改、删除、连接测试和插件安装；任务写权限 SHALL 控制任务保存和删除；任务执行权限 SHALL 控制批次执行及调度启停。

隐藏按钮权限 MUST 由 `targets.json` 生成链同步到菜单 SQL，默认仅授予管理员。非管理员 SHALL 能通过若依角色管理授予这些按钮权限，前端和 BFF MUST 同时执行权限判断。

#### Scenario: 只读用户访问
- **WHEN** 用户具有 `portal:entry:seatunnel-home` 但没有写或执行权限
- **THEN** 用户可以查看数据源、任务、实例和指标，但写操作和执行按钮 SHALL 不可用，直接请求写接口 MUST 被拒绝

#### Scenario: 角色管理授予操作权限
- **WHEN** 管理员在角色管理中授予数据源写、任务写或任务执行隐藏按钮权限
- **THEN** 对应用户和 BFF 请求 SHALL 获得相应操作能力，无需修改菜单表以外的业务代码

### Requirement: Snowflake 编号字符串契约

门户 BFF MUST 将在 JavaScript 中可能丢失精度的 SeaTunnel Snowflake 编号以字符串返回。至少 `id`、`jobDefinitionId`、`jobInstanceId`、`jobEngineId`、`scheduleId` 和 `clientId` MUST 保持字符串，保存、唯一编号生成和执行等标量编号响应 SHALL 同样字符串化。

#### Scenario: 分页返回高位编号
- **WHEN** SeaTunnel Web 返回超过 JavaScript 安全整数范围的实例或任务编号
- **THEN** BFF SHALL 返回精确字符串，前端 MUST 使用该字符串继续查询、更新或执行

#### Scenario: 分页元数据
- **WHEN** BFF 转换业务行编号类型
- **THEN** 总数、页码和每页数量 SHALL 保持原有数值契约

### Requirement: 数据源、Catalog 与 Kafka

自主页面 SHALL 支持数据源分页、筛选、新增、编辑、删除、批量测试和连接测试。新增和编辑表单 MUST 由后端插件配置驱动，并支持必填、正则、默认值和选择项。

对于 JDBC 数据源，页面 SHALL 能读取表、字段、前 20 行样本和行数。对于 Kafka 数据源，页面 SHALL 能列出 Topic、预览最多 20 条消息并生成 SeaTunnel 配置，消息预览 MUST NOT 提交消费位点。

#### Scenario: 动态表单新增数据源
- **WHEN** 用户选择数据源类型并打开新增表单
- **THEN** 页面 SHALL 请求插件配置并渲染对应字段，保存时 SHALL 将输入序列化为 SeaTunnel Web 接受的连接参数

#### Scenario: 浏览 JDBC 表
- **WHEN** 用户对已保存的 JDBC 数据源打开表结构抽屉
- **THEN** 页面 SHALL 通过真实 Catalog 接口显示表、字段、样本和计数结果

#### Scenario: 预览 Kafka 消息
- **WHEN** 用户选择 Kafka 数据源和 Topic
- **THEN** 页面 SHALL 显示有限只读消息，不得因预览修改消费组位点

### Requirement: 批次任务和 HOCON 执行

自主页面 SHALL 支持批次任务分页、详情、新增、编辑、删除、整表同步模板和高级 DAG JSON。保存前 MUST 校验 JSON，页面 SHALL 能调用后端生成 HOCON。执行批次任务后 MUST 返回可查询的实例编号，并保留任务定义编号和 Engine 作业编号的区别。

#### Scenario: 保存并执行批次任务
- **WHEN** 具有任务写和执行权限的用户保存有效批次任务并点击执行
- **THEN** BFF SHALL 调用 SeaTunnel Web 保存和提交接口，返回字符串实例编号，实例可被后续查询

#### Scenario: 非法任务定义
- **WHEN** 任务定义 JSON 无效或后端 DAG 校验失败
- **THEN** 页面 SHALL 显示失败原因，MUST NOT 显示保存或执行成功

### Requirement: MySQL 到 Doris 真实采集

开发环境 MUST 保留 SeaTunnel 3.1.0 和锁定 SeaTunnel Web 提交，并通过 JDBC Connector 与 MySQL Connector/J 支持 MySQL 单表到 Doris 的真实采集。Doris 目标 SHALL 使用独立最小权限账号，MUST NOT 依赖开放的 root 远程登录。

验收任务 MUST 将源表 `portal_seatunnel_demo.orders` 的 5 行采集到 Doris 同名表，两侧行数 MUST 一致，金额合计 MUST 为 `3969.50`，最终实例状态 MUST 为 `FINISHED`。

#### Scenario: 执行 MySQL 到 Doris 验收
- **WHEN** 用户运行可重复的 MySQL 到 Doris E2E
- **THEN** 脚本 SHALL 准备演示表、登记数据源、生成 HOCON、提交 Engine、等待结束并核对两侧行数

#### Scenario: 生产写入边界
- **WHEN** 用户把当前 `DROP_DATA` 单表演示用于大批量生产同步
- **THEN** 文档和页面 SHALL 明确其为小规模演示，生产方案必须另行评估专用导入、分区、批次、幂等和重试

### Requirement: 常用连接器预装与缓存

SeaTunnel 开发镜像 MUST 使用受版本控制的连接器清单在构建阶段预装常用 Connector。默认下载清单 SHALL 至少覆盖 JDBC、Kafka、MySQL CDC、Doris、ClickHouse、Elasticsearch、Redis、Pulsar、Local/SFTP/S3 文件和 HTTP；Console、Fake 和 CDC base SHALL 由二进制包或 Connector 依赖提供。PostgreSQL/SQL Server CDC MAY 由使用方追加，不作为默认构建阻塞项。

连接器 MUST 在镜像构建阶段安装，MUST NOT 依赖每次容器启动重新下载。清单和基础镜像不变时，后续部署 SHALL 复用 Docker Layer；清单变化、首次构建或强制无缓存构建 MAY 重新访问下载源。

#### Scenario: 重复部署
- **WHEN** 用户使用未变化的连接器清单再次启动本地环境
- **THEN** Docker SHALL 复用已有镜像层，SeaTunnel 容器启动时 MUST NOT 重新下载相同 Connector

#### Scenario: 增减连接器
- **WHEN** 用户修改连接器清单并重建 SeaTunnel Engine 镜像
- **THEN** 新镜像 SHALL 包含清单中的 Connector，并可通过容器检查脚本验证缺失项

#### Scenario: 前端插件配置
- **WHEN** 用户点击“安装插件配置”
- **THEN** 系统 SHALL 只初始化 SeaTunnel Web 数据源表单定义，MUST NOT 将按钮表述为在线安装 Engine Connector

### Requirement: 实例、日志和指标

自主页面 SHALL 展示批次实例分页、状态、起止时间和读写指标，并支持实例详情、日志和实际 HOCON 查看。列表 SHALL 以固定间隔轮询并在页面卸载时停止。运行监控 SHALL 使用真实摘要和趋势接口，MUST NOT 用静态数据填充图表。

#### Scenario: 追踪运行实例
- **WHEN** 批次任务提交后产生实例
- **THEN** 用户 SHALL 能在运行实例页看到状态更新，并打开该实例的日志和 HOCON

#### Scenario: 指标接口失败
- **WHEN** 监控接口不可用或返回失败
- **THEN** 页面 SHALL 显示错误或空状态，MUST NOT 展示伪造的成功指标

### Requirement: 运行状态和编号正确性

SeaTunnel Web MUST 在任务详情缺少调度记录时正常返回任务定义；结果监听器 MUST 持续轮询所有非结束状态；实例记录 MUST 允许 Engine 作业编号尚未生成时为空。实例编号和 Engine 作业编号 SHALL 使用可安全跨 API 和前端传输的字符串表示。

#### Scenario: 调度记录不存在
- **WHEN** 用户读取没有调度记录的批次任务
- **THEN** 后端 SHALL 返回任务定义，不得因空调度记录抛错

#### Scenario: 作业处于中间状态
- **WHEN** Engine 返回 `SCHEDULED`、`PENDING` 或其它非结束状态
- **THEN** 结果监听器 SHALL 继续轮询，直到到达明确结束状态或轮询自身失败

#### Scenario: Engine 尚未返回编号
- **WHEN** 实例已创建但 Engine 作业编号尚不可用
- **THEN** 数据库 SHALL 允许空 Engine 编号，后续轮询和页面展示不得发生数值溢出或空指针

### Requirement: 可重复验证

本变更 SHALL 提供 API 契约、权限、编号、生产构建、浏览器和真实数据链路验证。验证结果 MUST 区分已通过、未支持和既有遗留问题。

#### Scenario: 自动验证
- **WHEN** 开发人员运行门户目录检查、Node 契约测试、后端测试和前端生产构建
- **THEN** 所有与 SeaTunnel 自主页面相关的检查 SHALL 通过

#### Scenario: 浏览器验收
- **WHEN** 管理员通过统一身份登录打开数据集成中心
- **THEN** 页面 SHALL 无需 iframe 加载五个页签，能请求真实检查清单对应的 API，并完成数据源临时创建删除和插件表单加载
### Requirement: 常用同步编辑器

自主数据集成中心 MUST 在批次和实时任务编辑器中使用安全默认值。批次默认 SHALL 为 `APPEND_DATA`、`batchSize=10000`、`enableUpsert=true`、`fieldIde=ORIGINAL`；实时默认 `stopMode` MUST 为 `never`，并 SHALL 提供显式的启动、停止、Schema 变更和 Exactly Once 配置。

编辑器 SHALL 从真实 Catalog 加载来源表，支持自定义多表、正则、精准和整库模式。选择表后 SHALL 支持字段、前 20 行和行数预览。手动 JSON MUST 作为兼容入口保留，但 MUST NOT 被描述为已完成的图形 DAG。

批次任务列表 SHALL 支持勾选后依次调用真实单任务执行接口，并 MUST NOT 伪造批量取消接口。批次任务 SHALL 提供任务级运行历史、实例详情、日志和 HOCON 查看入口。

#### Scenario: 选择多张来源表
- **WHEN** 用户选择数据源和自定义多表模式
- **THEN** 页面 SHALL 加载真实表清单并允许选择多张表，生成的任务定义 MUST 使用 `tableMatch.tables`

#### Scenario: 正则或精准匹配
- **WHEN** 用户输入正则或逗号分隔的完整表名
- **THEN** 页面 SHALL 调用真实表匹配接口展示结果，并生成能被 HOCON Builder 读取的 `mode/keyword` 或表列表

#### Scenario: 批量执行批次任务
- **WHEN** 用户勾选多个批次任务并确认批量执行
- **THEN** 页面 SHALL 逐个调用真实单任务执行接口，并显示成功和失败数量

#### Scenario: 查看任务运行历史
- **WHEN** 用户点击某个批次任务的历史
- **THEN** 页面 SHALL 使用 `jobDefinitionId` 查询真实批次实例，并支持实例详情、日志和 HOCON

#### Scenario: 实时任务
- **WHEN** 用户编辑实时任务
- **THEN** 页面 SHALL 保存启动/停止、Schema 变更、保存模式和 Exactly Once 参数，并在具有执行权限时允许提交和停止真实流实例

### Requirement: 实时任务执行闭环

系统 SHALL 使用 SeaTunnel Web 后端和既有 Zeta Engine REST 客户端提交 `STREAMING` 任务。实时执行 MUST 查询流任务定义、生成流 HOCON、创建 `jobType=STREAMING` 实例，并复用 JobSubmitter 提交 Engine。系统 MUST 持久化实例 ID、Engine Job ID、状态、日志和错误信息。

#### Scenario: 提交实时任务
- **WHEN** 有执行权限的用户在自研实时任务列表点击提交运行
- **THEN** 系统 SHALL 创建 STREAMING 实例、提交 Zeta、保存 Engine Job ID，并在列表显示 RUNNING 或明确失败原因

### Requirement: 实时状态、重复保护与停止

同一流定义存在活动实例时 MUST 拒绝重复提交。实时列表 SHALL 返回最新流实例状态和实例编号。停止操作 SHALL 调用 Engine 停止接口并更新实例状态。RuoYi BFF MUST 使用 `portal:seatunnel:job:execute` 控制提交和停止。

#### Scenario: 重复提交
- **WHEN** 同一流任务已有 RUNNING/CANCELING/FAILING 等活动实例
- **THEN** 系统 MUST 拒绝再次提交，并返回现有实例信息

#### Scenario: 停止实时任务
- **WHEN** 用户停止 RUNNING 的实时实例
- **THEN** 系统 SHALL 调用 Zeta 停止接口、更新实例状态，并允许用户查看日志

#### Scenario: 实时实例历史
- **WHEN** 用户查询某个流任务实例
- **THEN** 返回结果 MUST 包含实例 ID、Engine Job ID、jobType、状态、开始/结束时间和错误信息

### Requirement: Kafka JSON 实时 Source

Kafka JSON Source 在写入结构化 Sink 时 MUST 支持消息字段 Schema。Schema SHALL 将 JSON 字段名和 SeaTunnel 类型映射为 HOCON `schema.fields`，使消息能够按列写入 Doris；页面 MUST 对结构化 Kafka JSON 实时任务校验 Schema 合法性。

Kafka Source 的 Topic MUST 从 Kafka 专用 Topic 接口加载，MUST NOT 调用 JDBC Catalog。Kafka 实时任务 SHALL 使用独立目标表字段，MUST NOT 强制把来源 Topic 名作为 Doris 表名。新建和编辑表单 MUST 以相同字段展示并回显 Topic、目标表、消费组、位点、格式和 Schema。

#### Scenario: Kafka JSON 实时写入 Doris
- **WHEN** 有执行权限的用户选择 Kafka Source、填写消息字段 Schema 和目标 Doris 表并提交运行
- **THEN** 系统 SHALL 生成包含 `schema.fields` 的 Kafka Source HOCON，通过 Zeta 消费 JSON 消息并按字段类型写入 Doris

#### Scenario: 新建 Kafka 实时任务
- **WHEN** 用户选择 Kafka 来源和 Kafka 数据源
- **THEN** 页面 SHALL 加载 Topic 下拉，隐藏 JDBC 表匹配控件，并允许单独填写或选择 Doris 目标表

#### Scenario: 编辑 Kafka 实时任务
- **WHEN** 用户打开已有 Kafka 实时任务
- **THEN** 页面 SHALL 回显 Topic、目标表、消费组、位点、格式和 Schema，不得因 JDBC Catalog 不支持 Kafka 而显示空表选择器
