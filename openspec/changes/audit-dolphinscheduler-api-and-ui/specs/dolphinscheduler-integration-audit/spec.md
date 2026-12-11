# Spec Delta

## Purpose

为 DolphinScheduler 自主前端和 BFF 适配提供可追溯、可验证、不会虚构能力的版本、接口、页面、插件、权限和运行契约基线。

## ADDED Requirements

### Requirement: 锁定并追溯 DolphinScheduler 版本
审计 MUST 记录 DolphinScheduler 版本、仓库、Commit、源码目录、运行环境版本和源码目录是否包含独立 Git 元数据，并明确各证据的来源。

#### Scenario: 版本信息与运行环境一致
- **WHEN** 审计生成器读取 `components/versions.json`、DolphinScheduler 根 `pom.xml` 和运行中 OpenAPI
- **THEN** 生成文档必须同时显示锁定版本、Commit、OpenAPI 标题及版本，并标记源码目录缺少嵌套 `.git` 的追溯限制

#### Scenario: 版本信息不一致
- **WHEN** 源码版本、版本清单或运行中 OpenAPI 版本不一致
- **THEN** 审计必须将该差异标记为阻断或待处理，不得继续把接口标记为 `RUNTIME_VERIFIED`

### Requirement: 完整提取 Controller 接口
审计 MUST 扫描 DolphinScheduler API Controller 源码，提取类级和方法级 Mapping、源码路径与行号、Java 方法、请求参数、请求体、Content-Type、响应、业务错误和被调用的 Service。

#### Scenario: 每个 HTTP Operation 都有源码证据
- **WHEN** 生成 API 清单
- **THEN** 每个实际 HTTP Operation 必须至少包含 Controller、Java 方法、源码位置、HTTP Method 和完整路径

#### Scenario: 参数契约区分源码名与 wire name
- **WHEN** Java 参数变量名与 `@RequestParam`、`@PathVariable`、`@RequestBody` 或运行 OpenAPI 中的请求字段名不同
- **THEN** 清单必须显示实际 wire name，并保留源码变量名与 OpenAPI 交叉验证信息

### Requirement: 分类接口真实性和调用状态
审计 MUST 将源码存在、原生 UI 调用、后端实现、运行文档匹配、真实业务调用和废弃状态分别记录，不得用单一“成功”状态合并。

#### Scenario: OpenAPI 只能证明接口文档匹配
- **WHEN** Controller Operation 与运行 OpenAPI 的方法和路径一致
- **THEN** 只能标记为文档交叉验证通过，不得标记为真实鉴权调用或业务成功

#### Scenario: 前端有调用而后端无实现
- **WHEN** 原生 UI Service 存在调用，但源码 Controller 中找不到匹配 Operation
- **THEN** 该调用必须标记为 `C` 类或 `BLOCKED`，并保留前端调用位置

#### Scenario: 历史或废弃接口
- **WHEN** Controller Operation 被标记为废弃、测试用途或不属于业务 API
- **THEN** 清单必须标记为 `DEPRECATED` 或排除项，并说明依据

### Requirement: 建立原生前端功能覆盖矩阵
审计 MUST 覆盖 DolphinScheduler 原生菜单、路由、页面、弹窗、抽屉、主要操作按钮、对应 UI Service、权限和自研目标页面。

#### Scenario: 原生工作流功能可追踪
- **WHEN** 审计工作流定义、DAG、任务、调度或实例页面
- **THEN** 功能矩阵必须列出原生路由、页面源码、操作、API、权限、优先级、当前状态和目标若依路由

#### Scenario: 未覆盖功能
- **WHEN** 某个原生页面或按钮没有自研实现计划
- **THEN** 功能矩阵必须明确标记未覆盖或保留原生工作台，不得省略

### Requirement: 审查任务插件和配置模型
审计 MUST 识别实际任务插件目录、`taskType`、参数类、公共参数、专用字段、原生表单入口和运行环境要求，并保留未知字段的兼容策略。

#### Scenario: 插件字段来自真实源码
- **WHEN** 审计 Shell、SQL、Python、SeaTunnel、HTTP、条件、Switch、子工作流或其他插件
- **THEN** 文档必须引用实际源码和字段类，不得用猜测字段生成表单

#### Scenario: 插件运行时可用性未验证
- **WHEN** 源码存在插件，但没有真实 Worker 或运行实例证据
- **THEN** 插件状态必须显示“源码存在、运行未验证”，不得标记为已可用

### Requirement: 审查认证、权限和资源边界
审计 MUST 区分会话认证、门户菜单权限、DolphinScheduler 原生资源权限和项目、数据源、资源、Worker Group、Tenant、Namespace 等资源归属校验。

#### Scenario: 跨项目越权防护
- **WHEN** 自研页面请求带项目编码或资源编码的接口
- **THEN** BFF 必须保留真实用户身份并依赖 DolphinScheduler 原生资源权限，不能仅凭前端隐藏按钮判定安全

#### Scenario: 管理员身份不进入浏览器
- **WHEN** 门户为用户建立 DolphinScheduler 会话或 Token
- **THEN** Token 和管理员凭据不得写入浏览器可读存储或前端日志

### Requirement: 保证长整数编码精度
审计和后续契约 MUST 将 `projectCode`、工作流定义编码、任务编码及其他 Java `Long` 编码作为字符串处理，禁止在 JavaScript 中发生精度丢失。

#### Scenario: 大编码读取和回写
- **WHEN** API 响应、路由、Pinia 状态、DAG 节点或表单提交包含超过 JavaScript 安全整数范围的编码
- **THEN** 该值必须保持原始字符串并在回写时逐字一致

### Requirement: 保持 DAG 原生模型无损
审计 MUST 明确 DAG 编辑器保存的真实原生字段，包括任务定义、任务关系、节点位置、全局参数、执行类型和超时，并保留未知任务类型配置。

#### Scenario: 自研编辑后由原生页面打开
- **WHEN** 自研编辑器保存工作流并由原生页面重新打开
- **THEN** 任务节点、关系、位置、已知参数和未知字段必须保持一致，不得只保存图形库私有 JSON

#### Scenario: 原生修改后由自研页面读取
- **WHEN** 原生页面修改并保存同一工作流
- **THEN** 自研序列化器必须能读取原生结果，并通过后端校验和真实执行验证后才标记兼容

### Requirement: 生成可复核的审计产物
审计 MUST 生成 API 清单、Controller 覆盖、UI Service 清单、功能矩阵、插件清单、架构设计和运行验证记录，并支持重复生成和差异检查。

#### Scenario: 审计生成器重复运行
- **WHEN** 开发者在相同源码和运行环境执行审计命令
- **THEN** 生成结果必须稳定，路径、统计、状态和源码行号可重复核对

#### Scenario: 审计失败
- **WHEN** 源码目录缺失、OpenAPI 不可访问或接口匹配失败
- **THEN** 命令必须返回非零或明确阻断状态，不得静默输出“全部通过”

### Requirement: 阶段交付不得越级声明完成
本 Change MUST 只完成接口和 UI 审查、架构设计及后续 Change 的任务拆分；没有真实鉴权、业务结果和前端构建证据的能力不得标记为完成。

#### Scenario: 仅有源码证据
- **WHEN** 某接口只有 Controller 或 Swagger 证据
- **THEN** 状态必须停在 `SOURCE_VERIFIED` 或文档交叉验证，不得进入实现或验收完成状态

#### Scenario: 后续阶段启动条件
- **WHEN** 审计产物、OpenSpec 校验和基础检查尚未完成
- **THEN** 不得启动 API Adapter、DAG 编辑器或业务页面开发
