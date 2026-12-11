# Tasks

## 1. 审计生成基线

- [x] 1.1 修正 Controller 路径规范化，确保生成结果不存在双斜杠，并用脚本断言和抽样命令验证 `/projects`、`/access-tokens` 等路径
- [x] 1.2 增强参数解析，区分源码参数名和 OpenAPI wire name，补齐 required、default、enum、请求体、Content-Type 及不一致记录，并用 Project、WorkflowDefinition、Scheduler、Resources 代表性接口验证
- [x] 1.3 建立 Service URL 模板到 Controller Operation 的映射，输出原生 UI 调用位置、未匹配调用和待人工复核项，并用工作流、执行、调度、实例代表的 Service 文件验证
- [x] 1.4 生成中文 API 清单、Controller 覆盖矩阵、UI Service 清单、契约差异和运行证据文档，并用生成器统计与原始文件数量交叉核对
- [x] 1.5 为审计生成器增加契约测试，覆盖路径唯一性、HTTP Operation 数量、Long 编码字符串、参数字段和 OpenAPI 缺失失败行为，并运行测试

## 2. 原生 UI 与功能矩阵

- [x] 2.1 补齐原生路由、菜单标题、页面组件、主要按钮、弹窗抽屉和 Service 调用映射，生成 `FEATURE-MATRIX.md`
- [x] 2.2 审计工作流列表、版本、发布、运行弹窗、调度、补数、实例控制、任务日志和 DAG 节点/关系操作，并在功能矩阵记录覆盖状态和验收缺口
- [x] 2.3 生成任务插件清单，提取实际 `taskType`、参数类、公共参数、专用字段、原生表单入口和运行验证状态
- [x] 2.4 审计项目、工作流、任务、数据源、资源、用户、Token、告警、Worker Group、Tenant、Namespace 和监控权限边界，并记录原生资源校验与门户权限映射
- [x] 2.5 核对版本清单、源码根 POM、运行 OpenAPI、原生页面和现有门户代理/SSO，生成 `VERSION.md` 与 `RUNTIME-VERIFICATION.md`

## 3. 架构与安全设计

- [x] 3.1 编写 DolphinScheduler 自主前端与 BFF 架构文档，覆盖页面路由、API Adapter、分页、响应、错误、文件、日志、审计和超时
- [x] 3.2 编写 DAG 序列化、Long 字符串、任务插件注册、权限和跨组件集成设计，并引用实际源码和审计产物
- [x] 3.3 更新 README 的 DolphinScheduler 文档索引、审计命令、运行前置条件和阶段边界
- [x] 3.4 为后续 12 个 Change 建立依赖顺序、阶段验收门槛和未实现能力清单，不将审计产物标记为业务功能完成

## 4. 审计集成验证

- [x] 4.1 运行 `node dev/dolphinscheduler-audit.mjs`、审计契约测试、`openspec validate --all` 和 `git diff --check`，修复发现的问题
- [x] 4.2 运行相关前端/后端构建或项目既有检查，记录 DolphinScheduler API、原生 UI、代理和 SSO 的可达性证据及未验证项
- [x] 4.3 运行可用的 CodeGraph、QAT、CodeRabbit 和 Diffblue 检查；对缺少索引、许可证或配置的工具记录明确阻断原因和替代验证
- [x] 4.4 复核所有生成文档没有虚构接口、Mock 成功或把 OpenAPI matched 当作 `RUNTIME_VERIFIED`，并完成最终审计摘要

## Workflow follow-up

- 源码与运行文档审计已形成基线。页面动态分支、插件运行、普通用户授权和大编码原生往返仍按覆盖矩阵中的状态验收。
- `add-dolphinscheduler-api-adapter` 首先处理逐用户身份、原生授权和无损编码。原有读取链路上游 401，见运行验证记录。
