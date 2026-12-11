# 数据开发平台门户

**个人学习项目 · 实验阶段 · 仅供本地学习和验证。**

这个仓库把若依和多个开源数据组件拼接到同一个本地开发环境，用来学习数据集成、工作流、元数据、查询分析和单点登录。仓库自己的工作集中在门户菜单、统一认证、组件代理、少量适配和本地启动脚本。各组件的核心功能和版权来自各自的上游项目。

目前集成仍不稳定。统一登录、组件版本和镜像构建都可能随环境变化，请使用测试数据和独立的本地环境。生产部署、高可用和运营支持超出当前项目范围。

## 门户功能

| 入口 | 功能 |
| --- | --- |
| 工作台首页 | 在配置项目和令牌后，从 DolphinScheduler 读取近期运行记录 |
| 数据集成 | 自研数据源（MySQL、Oracle、PostgreSQL、Doris、StarRocks、ClickHouse、SQL Server、Kafka、MongoDB、Redis）、Connector 参数表单、表目录与字段预览、多表/正则/精准/整库匹配、离线同步、Kafka 与 MySQL CDC 实时提交/停止/日志/状态回写、任务历史、运行实例、指标和 Connector Catalog 页面；原生工作台保留为图形 DAG 和高级操作回退 |
| 工作流开发 | 项目管理、工作流定义、运行实例 |
| 数据查询 | Doris 库表浏览、数据预览、只读 SQL、EXPLAIN 和结果导出 |
| 数据资产 | 资产搜索、全局血缘。门户内使用 OpenMetadata AI 模式 |
| 分析报表 | 看板管理。单个看板可按需配置嵌入 |

先在门户完成一次 Keycloak 登录，再从左侧一级菜单打开组件工作台。DolphinScheduler、OpenMetadata 和 Superset 复用现有 OIDC 会话，SeaTunnel Web 和 Doris 通过门户短期票据建立组件会话。数据集成中心复用 SeaTunnel Web 业务 API、元数据库和 Zeta Engine，不另建同步引擎或业务库；需要图形 DAG、驱动上传或其它高级操作时仍可打开原生工作台。若依控制入口权限，各组件按自身角色和绑定账号授权业务操作。

当前门户左侧只显示数据集成、工作流开发、数据查询三个一级入口。数据集成对应 SeaTunnel Web，工作流开发对应 DolphinScheduler，数据查询对应 Doris。数据资产与分析报表的配置仍然保留，但在 OpenMetadata 和 Superset 启用前默认隐藏。 [授权矩阵](RuoYi-Cloud/deploy/portal/authorization-matrix.md)

工作流开发打开若依项目列表。首次进入或调度会话过期时通过统一身份登录建立逐用户会话，登录中转隐藏原生页面。选择项目后可查看工作流和运行实例，完整的 DolphinScheduler 界面从「原生工作台」进入。

本地 DolphinScheduler 使用现有 MySQL 中的独立 `dolphinscheduler` 库保存项目、工作流和运行记录。重建调度器容器时会复用该库。[本地持久化与验收](dev/README.md#dolphinscheduler-元数据库)

「数据查询」默认打开若依 SQL 工作台 `/query/workbench?target=doris-workbench`。查询使用各用户独立绑定的 Doris 只读账号。获得原生权限的用户点击「原生控制台」，可在新标签页通过单点登录打开带完整导航的 Doris FE 页面。[Doris 部署和验收](RuoYi-Cloud/deploy/portal/README.md#doris-sql-工作台) · [实施任务](openspec/changes/add-doris-native-workbench/tasks.md)

工作台的 `internal` 是 Doris 内置 Catalog，业务库也会出现在这里。普通账号可读取 Doris 已授权的业务表，工作台会在目录、元数据接口和 SQL 执行中屏蔽 `mysql`、`information_schema` 与 `__internal_schema`。若依控制菜单与接口入口，Doris 的 `GRANT` 控制实际的库表访问范围。SeaTunnel 同步结果请在任务配置指定的目标库表中查询，DolphinScheduler 的项目和工作流定义请在「工作流开发」中查找。

| 本地验收 | 从仓库根目录运行 |
| --- | --- |
| Doris 工作台、真实网关与原生控制台入口 | `node dev/doris-workbench.e2e.mjs` |
| SeaTunnel 数据集成中心 | `node dev/seatunnel-center.e2e.mjs` |
| DolphinScheduler 重建后回读项目、工作流和 DAG | `node dev/dolphinscheduler-persistence.e2e.mjs` |

资产和血缘来自实际采集，质量页需要已有规则和执行结果，上下文内容由用户维护。通过 OpenMetadata 左侧导航的「连接」登记数据服务。 [OpenMetadata 页面对应关系](dev/README.md#openmetadata)

## 组件如何配合

```mermaid
flowchart LR
    Browser["浏览器"] --> Portal["若依门户与网关"]
    Portal -->|统一身份认证| Keycloak["Keycloak"]
    Portal -->|工作流| Scheduler["DolphinScheduler"]
    Portal -->|数据集成| Web["SeaTunnel Web"]
    Web -->|提交任务与查询状态| Engine["SeaTunnel 引擎"]
    Portal -->|数据查询| Doris["Doris FE / BE"]
    Portal -->|数据资产| Metadata["OpenMetadata"]
    Portal -->|分析报表| Superset["Superset"]
    Superset -. 按需配置数据连接 .-> Doris
```

门户将菜单、身份和工作台入口放在一起。各组件仍独立执行任务、保存数据和检查权限。可以把数据同步、调度、查询分析和元数据采集串成学习练习，其中的任务、数据库连接、看板和采集配置需要按练习创建。

## 用智能体部署（推荐）

推荐在本机已克隆的仓库中使用能读取文件、执行终端命令的开发智能体，例如 [Codex CLI](https://developers.openai.com/codex/cli)。让智能体检查 Docker、等待服务就绪、查看失败日志，再用浏览器验收统一登录。首次体验可以先选「核心模式」，需要练习五个组件时再启用「完整模式」。

在仓库根目录打开智能体，把下面这段指令交给它。将第一行的「完整模式」改成「核心模式」即可缩小启动范围。

```text
请在当前机器部署这个仓库的本地学习环境，使用完整模式，并陪同验证启动结果。

1. 阅读 README.md、dev/README.md、dev/local.mjs 和 dev 下的两个 Compose 文件。
2. 检查 Node.js 24、Docker 服务、Docker Compose 插件、Linux 容器模式，以及计划使用的端口是否被占用。
3. 先运行 node dev/local.mjs check。完整模式运行 node dev/local.mjs up，核心模式运行 node dev/local.mjs up-core。
4. 等待启动命令完成，再运行 node dev/local.mjs ps。若出错，指出第一个失败的服务和相关日志，在当前开发环境范围内修复并复验。
5. 完整模式安装验收依赖（npm ci --prefix dev），运行 node dev/local.mjs verify。核心模式打开 http://127.0.0.1:15173 检查统一登录。遇到需要本人完成的身份验证时，在 Keycloak 页面停下。
6. 汇报实际执行的命令、已通过的检查、待验证事项和遇到的限制。把访问地址、启动模式和凭据所在文件告诉我。

只操作本项目的开发环境，保留已有数据卷和其他项目的容器。凭据留在本机，汇报时只说明所在文件。需要清理数据、改动系统设置或对外发布时，先说明影响并等我确认。
```

智能体只能操作它所在机器上可访问的 Docker 和浏览器。如果服务在另一台机器，先在目标机器打开工作区，让智能体在同一环境中执行和验证。

## 手动部署

准备 Git、Node.js 24、Docker Engine 或 Docker Desktop，以及能运行 `docker compose` 的 Compose 插件。Windows 下使用 Linux 容器，并尽量把仓库克隆到较短的路径。通过 IDEA 启动还需要 JDK 21 和 Maven 3.9。

### 1. 克隆并检查环境

```shell
git -c core.longpaths=true clone https://github.com/Liyehongshi/data-development-portal.git
cd data-development-portal
node --version
docker version
docker compose version
docker info --format '{{.OSType}}'
node dev/local.mjs check
```

确认能看到 Docker 的 Server 版本，并且容器操作系统为 `linux`。完整启动需要下载多个镜像并构建本地应用，请预留内存和磁盘。首次启动时间取决于网络和机器配置。

### 2. 选择启动范围

| 模式 | 命令 | IDEA 配置 | 适合的练习 |
| --- | --- | --- | --- |
| 核心 | `node dev/local.mjs up-core` | `Portal Core` | 若依前后端、菜单、权限和 Keycloak 登录 |
| 完整 | `node dev/local.mjs up` | `Portal Local` | 验证五个组件、组件代理和不同的单点登录方式 |

通过 IDEA 启动时，打开仓库根目录后选择对应运行配置。使用终端启动完整环境时执行以下命令。

```shell
node dev/local.mjs up
node dev/local.mjs ps
```

### 3. 登录并验收

访问 [本地门户](http://127.0.0.1:15173)，点击「统一身份登录」。本地用户名为 `admin`，首次启动生成的密码保存在 `dev/.state/runtime.env` 的 `DEV_INITIAL_PASSWORD`。本地配置与凭据由 Git 忽略。

| 检查 | 预期结果 |
| --- | --- |
| 容器状态 | 常驻服务为 `running`，有健康检查的服务就绪后为 `healthy`。一次性初始化服务执行成功后会以状态码 0 退出，可在 Docker 容器列表中查看 |
| 核心门户 | 页面打开，Keycloak 登录后能看到若依菜单。尚未连接的组件入口会提示尚未配置 |
| 完整门户入口 | 在同一浏览器会话中打开数据集成、工作流开发、数据查询三个默认入口。首次登录在 Keycloak 完成，随后从门户进入工作台时会自动建立组件会话 |
| 可选组件 | OpenMetadata 和 Superset 默认隐藏；启用后分别验证资产搜索和看板嵌入 |
| 组件功能 | 用测试数据单独验证任务、查询、搜索或看板。看板嵌入、资产采集和首页最近运行记录需要各自的配置 |

默认从本仓库源码构建若依前后端和 SeaTunnel Web。SeaTunnel 引擎使用官方二进制包，并按 [连接器清单](dev/images/seatunnel-connectors.txt) 在镜像构建时预装 JDBC、Kafka、CDC、Doris、文件、HTTP、Elasticsearch、Redis、MongoDB 等常用 Connector。Docker 会复用已构建的下载层，只有清单变化、首次构建或强制无缓存构建时才重新下载。DolphinScheduler、OpenMetadata 和 Doris 使用指定版本的镜像，Superset 在上游镜像上增加 OIDC 和 Doris 连接依赖。各组件的源码目录可用于阅读和单独开发，镜像切换方法见 [本地开发说明](dev/README.md)。

Kafka 读取使用外部 Broker。数据源表单保存 `bootstrap.servers` 和 `securityProtocol`，任务编辑器提供 Topic、消费组、起始位点和消息格式；连接测试需要填写工作台容器能访问的 Broker 地址和协议。表单和读取步骤见 [本地开发说明](dev/README.md#读取-kafka)。

### 4. 排查与停止

- 页面打不开时，从 `node dev/local.mjs ps` 找出还未就绪的服务。使用 `docker logs --tail 100 <容器名称>` 查看该服务的日志，先排查 Docker、端口冲突、镜像下载和初始化失败。
- 若依能登录但组件打不开时，先确认已启动完整模式，再检查是否建立了统一身份会话、该账号是否有门户菜单权限和对应组件权限。
- Kafka 提示连接失败时，检查 Broker 是否已经运行、SeaTunnel Web 容器能否解析 Broker 地址，以及 Broker 对客户端公布的地址在容器里是否可达。
- 停止学习环境时运行 `node dev/local.mjs down`。数据卷会保留，下次仍可使用。各端口和独立配置项见 [本地开发说明](dev/README.md)。

## 实时同步

数据集成中心的“实时同步”支持 Kafka JSON Source 或 MySQL CDC 到 Doris，并在若依页面提交 Zeta、查看最新实例状态和 Engine 作业编号、打开实例日志以及停止运行。读取同一 MySQL 的并发 CDC 任务会自动使用不同 `server-id`；同一流定义已有活动实例时会拒绝重复提交。

Kafka 实时任务从专用 Topic 列表选择来源，不再使用 JDBC 表匹配控件；Doris 目标表单独填写，不能默认复用 Topic 名。Kafka 实时任务还需要填写消息字段 Schema，例如 `{"order_id":"bigint","customer_name":"string","amount":"decimal(10,2)","event_time":"timestamp"}`。缺少 Schema 时 Kafka Source 会把整条消息作为 `content` 字符串，无法按列写入 Doris。真实 Kafka→Doris 验收命令：

```powershell
node dev/seatunnel-kafka-stream-doris.e2e.mjs
node dev/seatunnel-kafka-stream-editor.e2e.mjs
```

MySQL CDC 实时任务要求 MySQL 开启 `log_bin`、使用 `ROW` binlog，并授予 CDC 账号复制权限。当前页面覆盖常用单表、正则、精准和整库匹配；复杂多源 DAG、Savepoint 与恢复仍从原生工作台操作。

## 如何用它学习开源项目

可以按「先体验一个组件，再跟一遍源码入口，再到上游复现」的顺序学习。每次只做一个小练习，用配置、运行日志、查询结果或页面行为判断是否成功。

| 学习主题 | 建议做的小练习 | 从哪里读起 |
| --- | --- | --- |
| 若依的动态菜单与权限 | 选一个组件入口，追踪菜单树、权限字符串、工作台路由参数和获取入口的接口 | [门户菜单 SQL](RuoYi-Cloud/sql/data-portal-menu.sql) · [前端工作台页面](RuoYi-Cloud-Vue3/src/views/portal/workspace/index.vue) |
| Keycloak 和 OIDC | 对比若依登录、组件原生 OIDC 和门户短期票据。记录退出门户前后的页面行为 | [Keycloak 文档](https://www.keycloak.org/documentation) · [门户认证说明](RuoYi-Cloud/deploy/portal/README.md) · [OpenSpec 设计](openspec/changes/unify-component-sessions/design.md) |
| SeaTunnel 与 SeaTunnel Web | 先读懂一份 Source、Transform、Sink 配置。准备测试 Kafka 后，再对比工作台的消息预览和提交给引擎的读取任务 | [SeaTunnel 第一个任务](components/seatunnel/docs/zh/getting-started/locally/run-your-first-job.md) · [Kafka Source](https://seatunnel.apache.org/docs/3.1.0/connectors/source/Kafka/) · [SeaTunnel Web 上游](https://github.com/2351103450/seatunnel-web) |
| DolphinScheduler | 创建一个最小的 Shell 任务，手动运行，记录任务依赖、运行实例和日志在哪里查看 | [上游文档源码](components/dolphinscheduler/docs/) |
| Doris | 先在控制台执行 `SELECT 1`，再用一张测试表练习数据分布、聚合和执行计划 | [Doris 数据库连接与控制台](https://doris.apache.org/docs/3.x/db-connect/database-connect/) · [Doris 源码](components/doris/) |
| Superset | 连一套测试数据库，从数据集创建一张图和一个看板，再查看角色和数据集权限 | [Superset 上游文档](components/superset/docs/) |
| OpenMetadata | 确认测试数据服务配置后，运行一次采集并搜索表资产，再查看它的详情和已有血缘 | [OpenMetadata 文档](https://docs.open-metadata.org/) · [OpenMetadata 源码](components/openmetadata/) |

想做一个贯通练习时，可以准备少量虚拟订单，用 SeaTunnel 同步到测试库，在 Doris 里练习查询，再用 Superset 制作统计图。最后独立练习 DolphinScheduler 的运行计划和 OpenMetadata 的资产采集。遇到组件行为与预期不同，先比对 [固定的上游版本](components/versions.json) 和上游文档，再查看本仓库的门户适配。

## 上游项目与第三方工具

| 上游 | 本仓库中的用途 |
| --- | --- |
| [RuoYi-Cloud](https://gitee.com/y_project/RuoYi-Cloud) 与 [RuoYi-Cloud-Vue3 TypeScript](https://gitcode.com/yangzongzhuan/RuoYi-Cloud-Vue3/tree/typescript) | 门户、网关、菜单、用户和角色 |
| [Apache SeaTunnel](https://github.com/apache/seatunnel) 与 [2351103450/seatunnel-web](https://github.com/2351103450/seatunnel-web) | 数据同步引擎和可视化工作台。SeaTunnel Web 来自独立的社区仓库 |
| [Apache DolphinScheduler](https://github.com/apache/dolphinscheduler) | 工作流开发和任务调度 |
| [OpenMetadata](https://github.com/open-metadata/OpenMetadata) | 数据资产、元数据和血缘 |
| [Apache Doris](https://github.com/apache/doris) | 分析型数据库、FE 控制台和 SQL 查询 |
| [Apache Superset](https://github.com/apache/superset) | 数据分析、可视化和看板 |
| [Keycloak](https://github.com/keycloak/keycloak) | 门户与组件共用的身份服务 |

感谢上述项目以及 MySQL、Redis、Nacos、PostgreSQL、Elasticsearch、NGINX 和开发工具的维护者。各项依赖的版本、用途、来源和许可证见 [第三方组件与工具清单](THIRD_PARTY.md)。导入源码的精确版本和提交见 [组件版本清单](components/versions.json)。

## 源码与文档

| 目录 | 内容 |
| --- | --- |
| [RuoYi-Cloud-Vue3](RuoYi-Cloud-Vue3/) | 门户前端、动态菜单和工作台页签 |
| [RuoYi-Cloud](RuoYi-Cloud/) | 网关、认证、系统服务、菜单 SQL 和代理配置 |
| [components](components/) | 六个数据组件的上游源码及本地适配 |
| [dev](dev/) 与 [.run](.run/) | Docker Compose、镜像构建和 IDEA 启动配置 |
| [openspec](openspec/) | 需求、设计和任务记录 |
| [开发辅助工具](docs/development-tools.md) | OpenSpec、CodeGraph、CodeRabbit、OpenCode、Diffblue Agents 和 QAT CLI 的安装与使用 |
| [DolphinScheduler API 契约](docs/components/dolphinscheduler/API-INVENTORY.md) | 3.4.3 Controller、参数、响应、权限和运行状态 |
| [DolphinScheduler 功能矩阵](docs/components/dolphinscheduler/FEATURE-MATRIX.md) | 原生路由、页面操作、UI Service 和后续若依覆盖计划 |
| [DolphinScheduler 插件清单](docs/components/dolphinscheduler/TASK-PLUGIN-INVENTORY.md) | 实际任务类型、参数类、字段和原生表单入口 |
| [DolphinScheduler DAG 模型](docs/components/dolphinscheduler/DATA-MODEL-AND-DAG.md) | 节点、关系、位置、全局参数和保存顺序 |
| [DolphinScheduler 架构设计](docs/components/dolphinscheduler/ARCHITECTURE.md) | 自主前端、BFF、Long 字符串和 DAG 序列化边界 |
| [DolphinScheduler 安全边界](docs/components/dolphinscheduler/SECURITY-AND-PERMISSIONS.md) | 当前门户 Token 风险、原生资源权限和后续控制要求 |
| [DolphinScheduler 运行证据](docs/components/dolphinscheduler/RUNTIME-VERIFICATION.md) | 已验证的环境证据和尚未执行的业务验收 |

在独立环境中复用配置时，请参阅 [门户部署与认证说明](RuoYi-Cloud/deploy/portal/README.md)。

### DolphinScheduler 3.4.3 审计

当前若依页面提供项目和工作流实例的只读查询，并保留原生工作台入口。审计以锁定的 3.4.3 源码为准，238 个 HTTP 操作已与运行 OpenAPI 匹配。

项目创建、分段日志及租户资源根目录文件上传下载已接入门户 API，并用本地管理员的 OIDC 会话验证。已有部署需同步 `RuoYi-Cloud/sql/data-portal-menu.sql`，才能在角色管理中分配对应按钮权限。创建表单、日志和资源页面及普通用户和只读角色联调仍待完成。

- [API 契约与源码位置](docs/components/dolphinscheduler/API-INVENTORY.md)
- [原生功能覆盖矩阵](docs/components/dolphinscheduler/FEATURE-MATRIX.md)
- [运行证据与联调阻断](docs/components/dolphinscheduler/RUNTIME-VERIFICATION.md)
- [架构及后续 OpenSpec 阶段](docs/components/dolphinscheduler/ARCHITECTURE.md)

运行环境在线时可重新生成审计结果。

```powershell
node dev/dolphinscheduler-audit.mjs
node --test dev/dolphinscheduler-audit.test.mjs
openspec validate --all
```

默认从本地调度器代理读取 `/dolphinscheduler/v3/api-docs`。运行环境离线时可用 `node dev/dolphinscheduler-audit.mjs --offline --check` 复核源码。原生 OIDC 项目分页、工作流写入和门户支持的 DAG 参数往返已验证。调度执行及普通角色隔离仍待验收。

`add-dolphinscheduler-api-adapter` 的项目和工作流实例分页已通过真实环境联调，验证了长整数项目编码。管理员浏览器回归通过 OIDC 会话交换、票据重放拒绝、撤销及原生工作台回退。普通开发者和只读用户的隔离验收需要配置 `DEV_SCHEDULER_ROLE_FIXTURE`，配置方法及命令见 [门户部署说明](RuoYi-Cloud/deploy/portal/README.md#dolphinscheduler-api-适配器)。

使用统一身份登录后，首次进入工作流开发页会在需要时自动连接 DolphinScheduler，并返回原页面加载项目。连接失败时，可从页面手动重试。

进入项目后，可查看项目概览、管理项目级别参数和项目偏好设置，也可在工作流定义、工作流实例和工作流定时页签管理调度。定义页支持查看实例、编辑、发布、运行、配置定时、定时上下线、复制和删除。已上线的定义需先下线再编辑。删除定义需输入完整名称，原生服务会清理其定时和历史运行记录。

「任务」按工作流列出节点定义，可打开门户 DAG 查看或编辑。「任务实例」支持按运行方式、名称、状态、执行用户、主机和时间筛选，可从工作流实例定位到对应任务并分页查看、下载脱敏日志。具备控制权限时，可对原生允许的任务使用「强制成功」。

项目、工作流定义、工作流实例、工作流定时和项目参数支持勾选当前页记录后批量删除。确认框列出条目和删除影响，输入「删除」后才提交。若部分条目无法删除，结果会显示相应条目和原因。删除项目须具备项目删除权限，且项目内的工作流定义须先清理。

实例页展示运行类型、调度时间、起止时间、时长、次数、容错与空跑标识、执行用户和主机。按实例状态提供编辑、重跑、重跑失败任务、暂停、恢复、停止及删除。实例编辑保存到该实例的定义版本。定时页按项目分页列出定时配置和 Worker、租户、环境，支持编辑、上下线、删除及原生 Quartz 触发预览。原生项目入口在页面右上角。

「节点类型」下拉框可搜索 DolphinScheduler 3.4.3 的 37 种原生类型。Shell、Python、HTTP、SQL 和 SeaTunnel 使用专用表单；其他标准批任务可填写原生 `taskParams` JSON。子工作流、跨工作流依赖、条件、Switch 和 Flink 流任务由原生项目工作台配置。点击连线上的圆点后可用「删除连线」或 Delete 键删除。功能差异与接口来源见 [工作流开发对照](docs/components/dolphinscheduler/AUDIT-SUMMARY.md#工作流开发对照)。

浏览器验收命令会创建并清理临时项目和下线工作流，覆盖拖动、连线、环路拒绝、创建、更新及原生定义回读。

```bash
node dev/local.mjs verify-data --target=scheduler-projects --scheduler-session --scheduler-ui --scheduler-write
```

将末尾参数替换为 `--scheduler-run` 可在本地 Worker 上手动运行一次混合 DAG。该验收会创建并清理专用 MySQL 测试库和只读用户。Worker 配置及最近一次运行结果见 [DolphinScheduler 运行验证](docs/components/dolphinscheduler/RUNTIME-VERIFICATION.md#门户混合-dag-的-worker-执行)。

将末尾参数替换为 `--scheduler-lifecycle` 可用临时项目验收定义复制与上下线、Cron 预览和定时管理、手动运行、实例编辑、重跑、重跑失败任务、暂停请求、停止、恢复和删除。运行中的 Shell 任务收到原生暂停请求后仍可能执行到完成。开发镜像包含 Worker 停止 Shell 子进程所需的 `pstree`。

同一回归命令也覆盖项目概览、项目参数增改删、偏好保存和连续启停、新任务默认重试配置的原生回读、任务列表定位 DAG，以及批任务实例的工作流联动、日志查看与下载和强制成功。已使用本地管理员会话验证这些操作。普通角色和流任务运行需要独立的验收环境。

## 许可证

独立编写的门户集成代码按根目录的 [MIT 许可证](LICENSE) 发布。导入的上游目录保留各自的许可证、版权和 NOTICE，本仓库对这些代码的适配随对应目录提供。运行时镜像和外部工具按各发布方条款使用。
