# DolphinScheduler 运行验证记录

## 环境

- 审计日期：2026-12-10
- 源码版本：DolphinScheduler 3.4.3
- 版本清单 Commit：`a190201acffa03d199d4ca216288734a6513de3d`
- 运行 OpenAPI：`http://127.0.0.1:11246/dolphinscheduler/v3/api-docs`
- API 标题/版本：`Apache DolphinScheduler Api Docs` / `3.4.3`
- 原生 UI：`http://127.0.0.1:11246/dolphinscheduler/ui/`
- 门户地址：`http://127.0.0.1:15173`

## 已观察到的证据

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| 审计生成器 | 成功 | 35 个 Controller、238 个源码 Operation、238 个 OpenAPI Operation |
| Method/Path 交叉验证 | 238/238 | 只证明运行 API 文档暴露相同方法/路径 |
| OpenAPI 文档 | HTTP 200 | 标题和版本为 DolphinScheduler 3.4.3 |
| API 健康检查 | HTTP 200 / `UP` | `/dolphinscheduler/actuator/health` 返回 alert、api、db、master、worker 等组件 `UP` |
| 源码/OpenAPI 契约差异 | 41 项参数差异，另有 2 项 multipart 与 1 项请求体形状差异 | 见 `CONTRACT-MISMATCHES.md` |
| 原生 UI 首页 | HTTP 200 | 未在此阶段进行登录后 DAG 编辑和业务操作 |
| 门户首页 | HTTP 200 | 只验证 Web 入口可达，不等于若依 API 授权通过 |
| 原生 UI Service | 222 个函数 | 219 个按 URL 模板匹配。其余 3 个包括 1 个动态资源请求和 2 个无调用方的遗留声明 |
| 原生路由 | 53 条记录 | 包含数据源与界面设置的空路径子路由，详见功能矩阵 |
| 任务插件/逻辑任务 | 37 个 | SQL 参数类已归并到同一个 SQL 插件条目 |
| Long/int64 Schema 字段 | 50 个 | 后续必须按字符串处理 |

## 真实身份只读验证

| 请求或检查 | 结果 | 证据范围 |
| --- | --- | --- |
| Portal Keycloak 登录 | 通过 | 本地开发管理员在浏览器登录，门户取得自己的会话 |
| `GET /dolphinscheduler/oidc-providers` | HTTP 200，业务码 `0` | 公共登录提供方发现 |
| `GET /dolphinscheduler/projects?pageNo=1&pageSize=10` | 匿名 HTTP 401。有 Keycloak OIDC 签发的原生 `sessionId` 时，HTTP 200、业务码 `0`、总数 0 | `RUNTIME_VERIFIED`，覆盖登录拦截与空分页，不覆盖非空分页和角色差异 |
| `GET /prod-api/system/portal/scheduler/projects?pageNo=1&pageSize=10` | HTTP 200，若依业务码 `500` | `BLOCKED`。System 日志记录上游 `Unauthorized`，Scheduler 的 `LoginHandlerInterceptor` 记录 `user token has expired`。实例接口缺少可读取项目，仍待验证 |
| `node dev/local.mjs verify --target=scheduler-projects` | 代理静态文件检查与门户登录通过。完整验收被侧栏 `数据集成` 的同名元素阻断 | 通过独立只读探测完成上表接口验证 |

## 构建与工具检查

- 若依 Vue3 生产构建通过。若依 `auth`、`gateway`、`system` 镜像构建通过，镜像打包跳过 Maven 单元测试。
- 完整 `up-data` 重建遇到 SeaTunnel Connector 清单的 CRLF 问题。本次运行验证使用已经启动的服务，DolphinScheduler 为 Standalone，运行元数据使用 H2。
- CodeGraph 复核了有索引的若依 Vue3 项目与实例调用链。DolphinScheduler 源码无索引，遵照仓库规则使用源码扫描。
- QAT 模型连通，`qat run -t unit` 缺少 `tests/unit`。Diffblue Agents 能报告版本，Cover 回归测试未执行。本阶段以 Node 审计断言验证生成产物。
- CodeRabbit 第二轮对审计生成器和测试给出 15 项意见。已处理版本校验、无效文档保护、URL 脱敏、离线保护、参数继承、示例来源、定时路由、SQL 重复条目和文件暂存等问题。所有报告先生成到临时目录，最终逐文件替换。

## 尚未执行的验证

以下项目没有真实业务证据，不能标记为 `RUNTIME_VERIFIED`：

- 使用普通开发用户完成工作流创建、保存、版本切换、发布和下线；
- DAG 节点拖拽、连线、条件分支、自动布局和原生页面双向打开；
- 工作流手动运行、补数、暂停、停止、恢复和删除；
- 工作流实例 DAG、甘特图、任务实例日志和强制成功；
- 资源上传、下载、在线编辑、路径穿越和权限边界；
- 数据源创建、连接测试、库表字段读取和用户授权；
- 告警实例测试发送、任务组队列控制、Tenant/Worker Group/Namespace 权限；
- 真实 SeaTunnel 任务、Doris SQL 工作流和跨组件数据加工链路；
- 普通开发人员和只读角色之间的权限隔离，浏览器完整 E2E 以及无障碍/移动端检查。

## 只读适配器

- 使用本地 Keycloak 管理员登录门户及原生工作台。未配置用户绑定时，新路由返回若依业务码 `403`。
- 使用原生 API 创建临时 Token 和独立测试项目。新适配器返回与原生一致的十进制项目编码，随后用该编码读取工作流实例分页。
- 通过原生 API 撤销 Token 后，下一次门户读取返回业务码 `403`。已清理临时项目并恢复 System 的部署配置。DolphinScheduler 无需重启。
- `DolphinSchedulerReadServiceTest` 的 4 项测试通过，覆盖长整数、请求参数编码、响应字段筛选、缺少绑定、错误身份、普通用户绑定原生管理员、原生凭据过期及业务失败。
- System 镜像和若依前端生产构建通过。CodeRabbit 在 System 模块已完成本轮审查。QAT 缺少 `tests/unit`。Diffblue Agents 的回归测试规划未通过 Agent 验证，当前 OpenCode CLI 不接受其传入的 `--dir` 参数。
- 若依「工作流开发」菜单已切换到自主页面。本地管理员通过页面发起原生 OIDC 并返回项目列表。浏览器测试验证同一票据重放返回 HTTP `401`、撤销会话后项目读取返回业务码 `403`、原生工作台在新页签正常加载。
- 本地默认 Realm 只有管理员映射。普通开发人员和只读人员的真实隔离仍待完成。管理员联调不计入这两类角色的验收。
- 已添加 `--scheduler-roles` 验收入口。当前环境没有两组真实测试身份，创建临时 Keycloak 管理账号的操作被执行环境拒绝。未执行两组非管理员浏览器验收。
- 本轮重新运行管理员浏览器验收，逐用户 OIDC 会话交换、票据重放拒绝、未使用票据撤销及原生工作台回退均通过。角色验收入口现会在启动浏览器前校验 `DEV_SCHEDULER_ROLE_FIXTURE`，并检查两个原生普通用户身份不同及撤销开发者会话后只读会话仍可用。本地未设置该配置，非管理员端到端验证仍待执行。

## 门户混合 DAG 的 Worker 执行

通过浏览器创建两项 Shell 任务，以及 Python、HTTP、MySQL SQL 和 SeaTunnel 引擎任务各一项。门户和原生 API 保存、更新与回读通过。随后用原生接口上线并手动执行一次，启用失败后继续，以便独立观察其他节点。连续两次执行结果一致。

| 节点 | 真实 Worker 结果 |
| --- | --- |
| Shell | 两项带依赖的任务均成功 |
| HTTP | 向本地门户发出 GET，请求成功 |
| Python | 容器有 `/usr/bin/python3`，任务环境缺少有效的 `PYTHON_LAUNCHER`，生成的命令直接执行脚本并收到 `Permission denied` |
| MySQL SQL | 缺少 `com.mysql.cj.jdbc.Driver`，建立 JDBC 连接失败 |
| SeaTunnel | Worker 未配置 `SEATUNNEL_HOME`，启动命令找不到 `/bin/seatunnel.sh` |

验收实例、工作流、项目、数据源、MySQL 测试库和只读账户均已清理。配置缺失的 Worker 项需要在具备相应运行环境后重新验收。
- CodeRabbit 复核后，角色验收去除了对管理员登录的依赖，并在项目创建响应异常时按唯一名称查找验收项目。会话回归在提交撤销前校验待撤销票据的路径和格式。管理员日志或文件验收遇到上游超时时，测试资源的清理仍可能需要人工确认。

## 项目创建适配

- 门户 `POST /portal/dolphinscheduler/projects` 接收 `name` 和 `description`，转换为原生 `POST /projects` 的 URL 编码表单。门户要求逐用户会话及 `scheduler:project:create`，原生接口另行检查项目创建权限。若依操作审计关闭请求和响应正文采集。
- 本地管理员浏览器建立 OIDC 会话后，通过网关创建临时项目。项目编码 `191965861248352` 和含表单特殊字符的描述完整回读，重复提交返回若依业务码 `409`。验证脚本通过原生 API 清理了该项目。
- 若依菜单生成一致性检查通过，本地菜单库已验证隐藏按钮 `360804` 对应 `scheduler:project:create`。普通用户授权与拒绝场景仍需真实联调。
- CodeRabbit 报告了撤销与交换并发时可能恢复旧会话的问题。改为在 Redis 中原子校验会话版本。浏览器验证了已用票据重放和撤销前尚未使用的票据均返回 HTTP `401`，旧票据不会恢复会话。

## 分段日志适配

- 门户 `GET /portal/dolphinscheduler/task-instances/{taskInstanceId}/log` 使用原生 `GET /log/detail`。门户校验 `scheduler:task:log`，原生按任务所属项目校验 `VIEW_LOG`。单批最多 500 行，返回常见凭据字段脱敏后的日志。
- 管理员 OIDC 浏览器联调建立了独立测试项目，实际运行单节点 Shell 工作流，工作流实例和任务实例 ID 均为 `1`。门户返回真实输出，测试密码字段已脱敏，`limit=501` 返回业务码 `400`。验收项目、定义及实例已清理。
- 适配器契约测试 10 项通过，若依前端生产构建通过。CodeRabbit 复核发现的票据版本过期和转义引号脱敏问题均已修复，后端已重新构建联调。

## 文件传输适配

- 门户 `POST /portal/dolphinscheduler/resources` 转发 multipart 文件至原生 `POST /resources`，使用 `scheduler:resource:manage` 并记录操作审计。门户 `GET /portal/dolphinscheduler/resources/download` 以 `scheduler:resource:list` 调用原生 `GET /resources/download`，按附件返回二进制内容。
- 资源目录来自原生 `GET /resources/base-dir?type=FILE`。本阶段限制为当前租户根目录下的单个文件名，上传和下载上限均为 1 MiB。
- 本地管理员通过网关上传临时文件，下载内容与上传字节完全相同，无效文件名返回业务码 `400`。原生 API 清理了验收文件。最终回归中的 Shell 工作流实例和任务实例 ID 均为 `3`，项目及会话验证同时通过。
- 本轮管理员全量回归再次通过项目创建和重名拒绝、Shell 日志分段和脱敏、文件上传下载、会话交换及原生入口回退。此次 Shell 工作流实例和任务实例 ID 均为 `4`。

## 验证命令

```powershell
node dev/dolphinscheduler-audit.mjs
node --test dev/dolphinscheduler-audit.test.mjs
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-readonly
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-readonly --scheduler-adapter --scheduler-expect-forbidden
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-session --scheduler-ui
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-roles
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-session --scheduler-ui --scheduler-write
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-session --scheduler-ui --scheduler-log
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-session --scheduler-ui --scheduler-log --scheduler-resource
openspec validate --all
git diff --check
```

运行环境不可用时，生成器会明确标记 OpenAPI 缺失；不能将离线源码扫描结果写入 `RUNTIME_VERIFIED`。
