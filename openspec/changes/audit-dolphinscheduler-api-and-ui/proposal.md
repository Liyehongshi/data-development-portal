# Proposal

## Why

DolphinScheduler 3.4.3 的原生前端、API Controller、任务插件和权限模型体量较大。若在没有完成源码与运行契约审查前直接开发 DAG 编辑器或任务表单，容易遗漏真实接口、误用废弃字段、破坏 Long 编码精度，或将原生不支持的能力标记为已实现。

本变更先建立可追溯的 API、页面、权限和数据模型基线，为后续 12 个 DolphinScheduler 自主前端 Change 提供唯一事实来源。

## What Changes

- 锁定 DolphinScheduler `3.4.3`、版本清单 Commit 和源码读取边界，记录源码目录未包含独立 `.git` 时的验证限制。
- 递归提取 `dolphinscheduler-api` 全部 Controller、类级/方法级 Mapping、参数注解、返回类型、权限注解和源码行号。
- 递归扫描 `dolphinscheduler-ui/src/service/modules`、`views`、`router`、`store`、`components`、`hooks`、`utils` 和 `locales`，建立原生页面、服务调用和真实使用位置关系。
- 生成 DolphinScheduler API 契约清单、Controller 覆盖矩阵、原生 UI 功能矩阵和审计统计。
- 梳理项目、工作流、任务、DAG、调度、实例、日志、资源、数据源、告警、任务组、监控和安全的真实接口及权限边界。
- 设计若依 Vue3 自主前端、BFF 适配层、Long 字符串契约、DAG 双向序列化、任务插件注册和分阶段 OpenSpec 路线。
- 交叉验证运行中的 DolphinScheduler 3.4.3 API、Swagger/OpenAPI、代理路径和现有若依门户认证机制。
- 明确 `SOURCE_VERIFIED`、`UI_VERIFIED`、`RUNTIME_VERIFIED`、`UNSUPPORTED`、`DEPRECATED` 和 `BLOCKED` 状态，不把静态扫描结果冒充真实运行验证。

## Capabilities

### New Capabilities

- `dolphinscheduler-integration-audit`: 定义 DolphinScheduler 版本追溯、完整 API 契约、原生 UI 覆盖、运行验证状态和审计证据维护要求。

### Modified Capabilities

无。

## Impact

- 影响 `docs/components/dolphinscheduler/`、OpenSpec 审计 Change、审计生成脚本和 README 文档索引。
- 不修改 DolphinScheduler 元数据库、Master、Worker、API Server、告警服务或任务插件。
- 不新增若依业务表，不实现工作流业务 Service，不替代调度引擎。
- 后续自主前端和 BFF 必须复用本变更生成的 API、数据类型、权限和页面矩阵。
