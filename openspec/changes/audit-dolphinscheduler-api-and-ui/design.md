# Design

## Context

当前仓库锁定 DolphinScheduler `3.4.3`，源码位于 `components/dolphinscheduler`，但该目录没有独立 `.git`，版本追溯依赖 `components/versions.json`。运行环境已经存在若依门户、Keycloak、OIDC、Nginx 组件代理和 DolphinScheduler 原生工作台。现有若依页面只覆盖项目列表和部分工作流实例读取，不能据此判断完整原生功能已经迁移。

本次设计服务于 `proposal.md` 的审计目标。审计必须同时利用 Java Controller 源码、原生 Vue/TSX 页面、Service 调用、任务插件源码、运行 OpenAPI 和现有门户代理配置，但不能把静态扫描或 Swagger 文档当作真实业务验收。

## Goals / Non-Goals

**Goals:**

- 生成可重复的 Controller、参数、响应、权限、原生 UI 调用和功能矩阵。
- 为后续 API Adapter、DAG 编辑器、任务插件表单、调度、实例、资源、安全、告警、监控拆出有依赖关系的 Change。
- 定义 Long 字符串、DAG 无损序列化、原生资源权限和 BFF 代理的安全边界。
- 记录运行环境已验证和未验证项，支持后续联调时逐项升级状态。

**Non-Goals:**

- 本阶段不实现新的 Vue3 业务页面、不修改 DolphinScheduler 元数据库、不重写调度引擎。
- 本阶段不把原生工作台移除，也不把 iframe 作为最终 DAG 实现。
- 本阶段不通过猜测生成任务插件字段，不对未鉴权的业务接口做写操作。

## Decisions

### 1. 审计以源码为主，OpenAPI 为运行文档交叉证据

Controller 源码提供 Controller 类、Java 方法、源码行号、权限注解、业务错误和 Service 调用；运行 OpenAPI 提供实际编译后的 wire parameter、required、default、enum、requestBody 和 response schema。两者按 HTTP Method 与规范化路径匹配。源码变量名和 OpenAPI 字段名不同时保留二者，避免把 `fileName` 这类 Java 参数误写成真实 wire name。

替代方案是只解析 OpenAPI，但这样会丢失源码位置、废弃注解、权限和 UI 调用关系；只解析源码则会漏掉编译后参数命名和运行版本差异。

### 2. 审计状态分层，不使用单一成功标记

接口分别记录 `SOURCE_VERIFIED`、`UI_VERIFIED`、`RUNTIME_VERIFIED`、`UNSUPPORTED`、`DEPRECATED` 和 `BLOCKED`，并额外记录 OpenAPI matched、原生 UI function、后端 Service、真实业务调用和错误响应。只有具备真实身份、真实请求和业务结果证据时才升级为 `RUNTIME_VERIFIED`。

替代方案是用一次 HTTP 200 或 Swagger 可达作为成功，但 HTTP 200 可能包含 DolphinScheduler 业务错误，且 OpenAPI 只能证明文档暴露。

### 3. API 适配层使用受控 BFF 路由

后续新增 `/portal/dolphinscheduler/**` 适配层，按资源和动作显式映射，由 Spring 客户端或现有门户服务转发。禁止任意路径和任意 Header 的无约束反向代理。普通查询和具有副作用的 GET 必须分别建模；POST 不自动重试。文件上传、下载、分段日志和二进制响应使用专用处理，不把所有响应包装成 JSON。

替代方案是让浏览器直接访问 DolphinScheduler 内部 API，但会暴露管理员会话、破坏身份映射并扩大 CSRF 和越权面。

### 4. Long 编码从响应到 DAG 全程使用字符串

BFF 序列化时将 Java `Long` 编码转为字符串；TypeScript 类型使用 `string`；路由参数、Pinia、表格、表单和序列化器不得使用 `Number`。审计生成器增加大整数样例与静态检查，防止后续页面误用 `parseInt`、`Number` 或数值比较。

替代方案是依赖 JavaScript `Number`，但 DolphinScheduler 的任务编码和工作流编码可能超过 `Number.MAX_SAFE_INTEGER`。

### 5. DAG 编辑器以原生模型为唯一保存格式

图编辑器只负责交互和布局。独立序列化层负责 `NativeWorkflowToGraph`、`GraphToNativeWorkflow`、TaskDefinitionSerializer、TaskRelationSerializer、LocationSerializer 和 GlobalParamsSerializer。未知任务类型和未知字段原样保存；保存前检测重复节点、自连接、环路、无效引用和必填参数，最终以后端校验为准。

替代方案是保存图库私有 JSON，但原生 API 无法识别，且会破坏原生工作台兼容。

### 6. 任务插件注册表由源码驱动

每个插件记录实际 `taskType`、参数类、公共参数、专用表单字段、默认值、权限/运行环境和原生 UI 入口。未验证 Worker 运行能力的插件只能显示“源码存在、运行未验证”。SeaTunnel Web 任务 ID 不得直接当作 DolphinScheduler SeaTunnel 插件参数，跨组件必须明确提交、引擎作业 ID、终止和重试语义。

### 7. 权限必须在门户和组件两层落地

门户菜单和按钮权限用于控制用户可见操作；DolphinScheduler 仍然执行会话用户、项目、数据源、资源、Worker Group、Tenant、Namespace、告警组和 Token 的原生权限校验。BFF 保留真实用户映射，禁止将管理员 Token 写入浏览器，禁止只靠项目编码参数判断授权。

### 8. 运行验证分为环境证据和业务证据

环境证据包括健康接口、OpenAPI、原生页面可达和认证重定向；业务证据必须包括真实登录身份、真实项目/资源、真实请求、DolphinScheduler 业务码、实例 ID、日志或数据结果。审计文档对没有业务证据的项目保持待验证，后续 Change 再升级。

## Risks / Trade-offs

- **源码目录无嵌套 `.git`** → 以版本清单 Commit 和根 `pom.xml` 交叉记录，后续同步时重新核对版本清单；无法用当前目录直接证明工作树无本地修改。
- **OpenAPI 与源码参数名差异** → 同时保存源码名和 wire name，并在契约测试中覆盖代表性接口。
- **原生 UI Service 使用统一 axios 包装、动态 URL 和别名** → 用 Service URL 模板、View 引用和路由组件三层匹配；未确认时保留“待人工复核”，不强行标记真实调用。
- **DolphinScheduler 插件数量多、字段复杂** → 先按插件模块和参数类生成完整清单，再为 P0 插件逐项建立表单契约；未知字段保留而不是丢弃。
- **运行环境可能只有 Standalone 或部分服务** → 文档标记真实拓扑和不可用指标，不虚构 Master/Worker/Alert 独立节点。
- **代理和 OIDC 配置可能随部署变化** → 审计只记录当前 Compose/Nginx/配置文件的锁定事实，后续 Adapter Change 必须做配置契约测试。
- **真实业务写操作有副作用** → 本阶段只做读取、健康、OpenAPI和页面检查；创建、运行、停止、删除等操作在专用测试项目和后续联调 Change 中执行。

## Migration Plan

1. 修正审计生成器路径、参数和 Service 映射，重新生成 `docs/components/dolphinscheduler/`。
2. 人工复核项目、工作流、执行、调度、实例、任务、资源、数据源、用户和监控代表性接口。
3. 生成插件、功能、架构、安全和运行验证文档。
4. 运行 OpenSpec 校验、脚本测试、文档检查和现有前端/后端构建中与审计相关的检查。
5. 将审计产物作为后续 12 个 Change 的输入，按 API Adapter → 项目/工作流 → DAG/插件 → 执行/调度 → 实例/日志 → 资源/安全/告警/监控 → 跨组件验收的顺序推进。

回滚仅涉及删除本 Change 新增的审计脚本、文档和 OpenSpec 文件；不触碰 DolphinScheduler 元数据库、组件版本、原生工作台或现有门户业务代码。
