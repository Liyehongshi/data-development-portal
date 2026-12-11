# DolphinScheduler 安全与权限边界

## 已确认事实

- DolphinScheduler 3.4.3 的 Controller 主要通过 `@RequestAttribute(Constants.SESSION_USER)` 获取当前用户；原生 UI Service 在 Axios 请求中设置 `sessionId`。
- 运行环境已启用 OIDC，配置文件为 `RuoYi-Cloud/deploy/portal/dolphinscheduler-oidc.yml`。
- 原生登录、会话和资源权限仍在 DolphinScheduler API Server 内实现；若依菜单权限不能替代原生权限。
- 当前门户 `PortalService` 的 DolphinScheduler 查询使用服务端配置的 `token` 请求头，见 `RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/portal/PortalService.java` 的 `recentRuns`、`schedulerData` 方法。
- 当前若依页面只暴露项目分页和工作流实例读取，见 `RuoYi-Cloud-Vue3/src/api/portal/scheduler.ts`；自研工作流、DAG、调度、实例控制和资源页面尚未实现。
- `RuoYi-Cloud/deploy/portal/targets.json` 中 DolphinScheduler 入口权限为 `portal:entry:scheduler-projects`，历史运行实例链接为 `portal:entry:scheduler-runs`。

## 当前阻断与风险

### BFF 共用服务 Token

当前 `PortalService` 使用配置的 DolphinScheduler Token，而不是由真实门户用户映射出的组件会话。它适合只读演示，但不能作为完整自主前端的权限基础：

- 普通用户可能借助同一服务 Token 获得超出其 DolphinScheduler 角色的读取能力；
- 非管理员项目列表只按固定 `projectCode` 过滤，不能表达多项目动态授权；
- 后续写操作、工作流运行、资源访问和强制成功绝不能复用该模式；
- 真实用户身份必须在服务端完成映射，且浏览器不得持有管理员 Token。

后续 API Adapter Change 必须把此项作为 P0 前置条件，先实现用户映射、会话交换或受控票据，再开放写操作。

### 前端 Long 精度

`projectCode`、`workflowDefinitionCode` 和 `taskCode` 是 Java `Long`/`long`。当前已有类型示例中 `code` 使用字符串，但实例 `id` 仍使用 `number`；完整迁移时需逐项审计所有 `id`、代码和关联字段，不能仅修复项目编码。

### 原生长整数与 OpenAPI

运行 OpenAPI 把部分编码描述为 `integer/int64`，这是 Java 类型信息，不是 JavaScript 安全数值保证。后续序列化必须显式转字符串。

## 原生资源权限

- `ProjectServiceImpl.queryProjectListPaging` 根据当前用户可读项目集合分页。`WorkflowDefinitionServiceImpl` 的创建和更新入口校验项目写权限，并检查任务的数据源和子工作流引用。
- `ExecutorServiceImpl.controlWorkflowInstance` 根据数据库中实例的 `projectCode` 检查写权限。`SchedulerServiceImpl` 的写入和上下线操作检查项目写权限。
- `LoggerServiceImpl` 从任务实例判断所属项目，分别检查 `VIEW_LOG` 和 `DOWNLOAD_LOG`。`TaskInstanceServiceImpl.forceTaskSuccess` 检查项目写权限和任务归属，工作流必须处于终态，任务必须失败或被终止。门户还需单独配置强制成功权限和原因字段。
- `AccessTokenServiceImpl` 校验 Token 所有者，管理员分支允许管理其他用户的 Token。门户不向普通用户返回其他用户 Token，也不把配置的服务 Token 作为用户凭据。
- `LoginHandlerInterceptor.preHandle` 优先验证 `token` 请求头，否则调用当前 `Authenticator` 读取原生会话。两条分支都检查用户状态，并把通过校验的用户放入 `SESSION_USER`。无效 Token 不会回退到浏览器会话。
- `DataSourceServiceImpl` 用 `AuthorizationType.DATASOURCE` 校验连接测试与元数据查询所用的数据源 ID，列表按用户可访问 ID 过滤。`TenantServiceImpl` 和 `WorkerGroupServiceImpl` 分别通过 `TENANT`、`WORKER_GROUP` 授权和过滤。`K8SNamespaceServiceImpl` 根据管理员身份与 Namespace 授权区分访问范围。
- `AlertGroupServiceImpl` 和 `AlertPluginInstanceServiceImpl` 使用独立资源类型及操作权限。监控读权限、资源存储访问以及委托调用中的限制见各接口的 Service 源码证据，尚无非管理员运行证据。

后续 BFF 和页面至少保留以下权限校验：

| 资源 | 典型接口 | 必须校验 |
| --- | --- | --- |
| 项目 | `/projects/**` | 用户对项目编码的创建、读取、修改、删除和运行权限 |
| 工作流 | `/projects/{projectCode}/workflow-definition/**` | 项目归属、定义状态、发布/下线权限 |
| 工作流实例 | `/projects/{projectCode}/workflow-instances/**` | 实例所属项目、状态机允许的操作、运行权限 |
| 任务实例 | `/projects/{projectCode}/task-instances/**`、`/log/detail` | 任务所属实例、日志读取、停止、强制成功专项权限 |
| 数据源 | `/datasources/**` | 用户授权数据源；密码不返回浏览器 |
| 资源文件 | `/resources/**` | 资源归属、目录穿越防护、上传大小和类型限制 |
| Worker Group | `/worker-groups/**`、项目 Worker Group | 用户可用 Worker Group；运行前再次校验 |
| Tenant/Environment | 用户和项目偏好、执行参数 | 用户可用租户和环境；禁止任意指定高权限资源 |
| Namespace | `/k8s-namespace/**` | Namespace 授权和集群范围 |
| 告警组/实例 | `/alert-groups/**`、`/alert-plugin-instances/**` | 告警配置授权、测试发送权限 |
| Access Token | `/access-tokens/**` | 仅当前用户可管理的 Token；不得读取或回显其他用户凭据 |
| 任务组/队列 | `/task-group/**`、`/queues/**` | 并发配额、强制启动、队列控制权限 |

上述是门户侧建议权限，实际原生权限名称和资源归属必须以后续源码/Service 验证为准。

## 门户权限建议

建议把入口权限和操作权限分开：

- `portal:entry:scheduler-projects`：查看项目和工作流只读数据。
- `scheduler:project:*`：项目创建、修改、删除。
- `scheduler:workflow:list`、`scheduler:workflow:create`、`scheduler:workflow:update`、`scheduler:workflow:delete`、`scheduler:workflow:release`、`scheduler:workflow:execute`。
- `scheduler:workflow:import`、`scheduler:workflow:export`、`scheduler:workflow:version`。
- `scheduler:schedule:list`、`scheduler:schedule:manage`。
- `scheduler:instance:list`、`scheduler:instance:control`。
- `scheduler:task:list`、`scheduler:task:control`、`scheduler:task:force-success`、`scheduler:task:log`。
- `scheduler:resource:list`、`scheduler:resource:manage`。
- `scheduler:datasource:list`、`scheduler:datasource:manage`。
- `scheduler:alert:manage`、`scheduler:security:manage`、`scheduler:monitor:list`。

菜单授权不能替代资源授权。页面隐藏按钮只是交互控制；服务端必须再次检查资源归属和动作权限。

## 执行与操作安全

- Shell、Python、Java、SeaTunnel 等任务可执行代码，必须运行在受控 Worker/容器、最小权限 OS 用户和受限网络策略下。
- 工作流运行、停止、暂停、恢复、重跑、补数、强制成功和删除必须记录操作者、项目、工作流实例、任务实例、理由和结果。
- 补数是高风险操作，必须显示日期范围、并发、影响实例数并要求二次确认。
- 资源上传不得信任扩展名；下载路径必须由服务端解析并限制在资源根目录。
- 日志和 SQL 不得明文返回密码、Token、连接串凭据或内部认证头。
- 对 `POST` 和具有副作用的 `GET` 禁用无条件自动重试；运行提交必须处理重复提交和超时后的状态补偿。

## 本阶段验证边界

本地开发管理员已用原生 OIDC 会话读取项目列表。若依项目读取仍因上游拒绝现有服务 Token 而阻断。工作流写入、资源授权、任务操作和多角色权限隔离仍需联调，证据见 [运行验证记录](./RUNTIME-VERIFICATION.md)。
