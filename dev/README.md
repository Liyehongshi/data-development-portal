# IDEA 本地开发

安装 Node.js 24 和 Docker Desktop，启用 Linux 容器。IDEA 的 Maven 运行配置需要 JDK 21 和 Maven 3.9。Windows 上建议将仓库克隆到较短的路径，并通过 `git -c core.longpaths=true clone <仓库地址>` 支持组件的长文件名。Doris 源码构建使用 Linux 或 WSL2。

在 IDEA 中打开仓库根目录，选择 `Portal Local` 并运行。启动器构建若依前后端镜像，再启动数据库、Keycloak、SeaTunnel、DolphinScheduler、OpenMetadata、Superset 和 Doris。`Portal Core` 只启动若依门户和所需的基础服务。两个入口都依赖镜像仓库与依赖仓库的网络连接。

从仓库根目录也可以执行以下命令。

```shell
node dev/local.mjs up
node dev/local.mjs up-core
node dev/local.mjs up-data
node dev/local.mjs ps
node dev/local.mjs down
```

`up` 启动全部组件。`up-core` 只启动若依门户和基础服务。`up-data` 启动若依、DolphinScheduler、SeaTunnel 和 Doris，不启动 OpenMetadata 与 Superset，适合在内存有限时先开发数据集成和数据开发。对应验收命令为 `node dev/local.mjs verify-data`。

本地启动器会同时读取 `dev/.state/runtime.env` 和已存在的 `dev/.env.local`。手动重建 System 时也要传入这两个环境文件，以加载 `DEV_SCHEDULER_USER_BINDINGS` 等本地连接配置。

运行 `down` 会停止本地开发服务并保留数据卷。启动器使用独立的 `data-development-portal-dev` Compose 项目。MySQL、Nacos、Keycloak 和组件的开发数据由这个项目初始化。旧教务项目、任务、数据和看板由原环境单独管理。OpenMetadata 默认启动资产工作台，采集调度服务需要单独配置。

### DolphinScheduler 元数据库

这套 Compose 将 DolphinScheduler 3.4.3 的元数据存入现有 MySQL 的独立 `dolphinscheduler` 库。MySQL 数据卷保存项目、工作流、任务定义和运行记录，`scheduler-local` 卷继续保存调度器文件。启动器生成 `DEV_SCHEDULER_DB_PASSWORD`，初始化服务使用上游 schema 初始化空库，并在已初始化时校验版本和完整性。已有的 3.4.3 元数据库会直接复用。

从项目根目录运行 `node dev/dolphinscheduler-persistence.e2e.mjs` 可验证本地持久化。脚本通过门户创建独立验收项目和工作流，重复运行初始化，再重建调度器并用新的单点登录会话读取原 DAG。脚本完成后清理验收项目。曾随内存 H2 退出而消失的定义需要从备份或导出文件恢复。

正常重启或重建调度器会保留 MySQL 卷中的工作流。删除 MySQL 数据卷、宿主机磁盘故障或误删数据库时，需要单独的数据库备份才能恢复。

## 访问服务

| 服务 | 本地入口 |
| --- | --- |
| 若依门户 | `http://127.0.0.1:15173` |
| Keycloak | `http://portal-dev-idp.localhost:19081/realms/portal-dev` |
| DolphinScheduler | `http://127.0.0.1:11246/dolphinscheduler/ui/` |
| OpenMetadata | `http://127.0.0.1:18586` |
| Superset | `http://127.0.0.1:18089` |
| SeaTunnel 工作台及 REST | `http://127.0.0.1:15801` |
| SeaTunnel Web 可视化工作台 | `http://127.0.0.1:15802` |
| Doris FE | `127.0.0.1:19030` 使用 MySQL 协议，Web 控制台通过门户和 `http://127.0.0.1:18030` 的代理访问 |

在门户使用 Keycloak 登录。本地账号为 `admin`，首次启动生成的密码保存在 `dev/.state/runtime.env` 的 `DEV_INITIAL_PASSWORD`，该目录由 Git 忽略。工作台的运行记录可通过 `dev/.env.local` 配置 `DEV_SCHEDULER_PROJECT_CODE` 和 `DEV_SCHEDULER_TOKEN`，使用本地 DolphinScheduler 新建的项目和访问令牌。

`Portal Local` 从 `components/seatunnel-web` 构建 SeaTunnel Web，通过内部 REST 地址连接 SeaTunnel，并使用本地 MySQL 中独立的 `seatunnel_web` 数据库。镜像构建从 Maven Central 取得默认的 MySQL Connector/J 8.0.29 驱动。SeaTunnel Engine 镜像根据 `dev/images/seatunnel-connectors.txt` 在构建阶段预装常用连接器，并把 MySQL Connector/J 放入引擎 `lib`。Docker 会缓存这些下载层；只有首次构建、清单变更或强制无缓存构建时才重新下载。验证容器内清单可运行 `node dev/seatunnel-connectors.mjs`。若依管理员通过 Keycloak 登录后，「数据集成」打开 RuoYi 风格的数据源、离线同步、实时同步、运行实例和运行监控页面。这些页面通过系统服务代理调用 SeaTunnel Web 真实业务 API，组件会话、元数据库和 Zeta Engine 保持不变。需要图形 DAG、AI Copilot、JDBC 驱动上传或其它高级操作时，使用页面右上角「原生工作台」。直接访问未登录的 SeaTunnel Web 会返回门户。初始账号绑定在 `dev/compose.components.yml` 中配置。

默认清单预装 JDBC、Kafka、MySQL CDC、Doris、ClickHouse、Elasticsearch、Redis、Pulsar、Local/SFTP/S3 文件和 HTTP 连接器；Console 和 Fake 随 SeaTunnel 二进制包内置。PostgreSQL/SQL Server CDC 可按需追加到清单，避免默认镜像首次构建下载过大的依赖。数据源编辑页的“安装插件配置”只初始化 SeaTunnel Web 的表单定义；Engine Connector 的在线补齐由顶部“连接器”窗口执行，普通同步写入持久化卷，不需要为了每个 Connector 重建 Engine 镜像。需要修改默认种子清单时再重建 `data-development-portal/seatunnel-dev:3.1.0` 镜像。

数据源类型当前包括 MySQL、Oracle、PostgreSQL、Doris、StarRocks、ClickHouse、SQL Server、Kafka、MongoDB 和 Redis，并统一出现在数据源、离线/实时任务来源和目标下拉。Doris 数据源使用 FE `9030` 做连接测试和元数据登记，任务 Source/Sink 默认使用原生 `connector-doris`，自动从 FE `8030` 执行 Source/Stream Load；StarRocks 通过 MySQL 兼容协议复用 JDBC。ClickHouse 和 SQL Server 使用扩展 JDBC Processor，默认驱动分别为 `clickhouse-jdbc-0.3.2-patch11.jar` 和 `mssql-jdbc-9.2.1.jre8.jar`。内置驱动和 MySQL 常用连接参数不再在普通数据源表单中展示，但会由后端默认值继续提交。MongoDB 使用标准 `mongodb://` 或 `mongodb+srv://` URI 和默认数据库；Redis 支持 SINGLE、CLUSTER、ACL 用户、密码和数据库编号；Kafka 任务对象是 Topic，表单使用 `bootstrap.servers` 与 `securityProtocol`。

连接器运行时目录使用 `seatunnel-connectors` 命名卷。数据集成页顶栏的“连接器”窗口可以从受控 Maven Catalog 同步缺失或升级 Connector，普通同步不要求重建 Engine 镜像。Catalog 固定 SeaTunnel `3.1.0`、artifact 和摘要；系统服务只允许 HTTPS 官方 Maven 路径，并执行 SHA-512/SHA-1 校验和原子替换。

数据集成操作使用独立权限：`portal:seatunnel:datasource:write`、`portal:seatunnel:job:write`、`portal:seatunnel:job:execute` 和 `portal:seatunnel:connector:install`。只有 `portal:entry:seatunnel-home` 的账号可以查看真实数据，但不能修改、执行或安装 Connector。`admin` 拥有 `*:*:*`，本地默认可用。

通过 Keycloak 登录门户后，从一级菜单打开对应站点，门户会自动建立组件会话。页签内使用站点左栏切换页面。通过组件原生地址直接访问时仍可使用完整布局。

门户左侧当前只显示数据集成、工作流开发、数据查询三个一级入口。数据资产与分析报表的菜单配置保留但默认隐藏，待 OpenMetadata 和 Superset 启用后再恢复。旧链接仍按已有权限访问。

`node dev/local.mjs verify --files` 检查代理文件。安装开发验收依赖后，可以运行完整验证或只验证某个入口。

```shell
npm ci --prefix dev
node dev/local.mjs verify
node dev/local.mjs verify --target=scheduler-definitions
node dev/seatunnel-center.e2e.mjs
node dev/seatunnel-sync-editor.e2e.mjs
node dev/seatunnel-stream-two-tasks.e2e.mjs
node dev/seatunnel-kafka-stream-doris.e2e.mjs
node dev/seatunnel-kafka-stream-editor.e2e.mjs
node dev/seatunnel-two-table-mysql-doris.mjs
node dev/seatunnel-connector.e2e.mjs
node dev/seatunnel-structured-datasource.e2e.mjs
node dev/seatunnel-mysql-doris.e2e.mjs
```

验收使用本地开发 Keycloak 账号，使用 curl 检查 HTTP 入口与认证配置，再通过无头浏览器验证组件页面、登录跳转和嵌入外壳。涉及项目的验收会创建并清理临时项目。Windows 默认使用 Edge，其他系统可在 `dev` 目录运行 `npx playwright-core install chromium` 安装浏览器，也可用 `DEV_VERIFY_BROWSER` 指定已安装的 `chrome` 或 `msedge`。

`seatunnel-center.e2e.mjs` 额外验收自研数据集成中心的五个页签、真实 SeaTunnel API 响应、十类数据源下拉、动态数据源表单，以及桌面和移动端截图。`seatunnel-sync-editor.e2e.mjs` 验收表目录、整库选择、字段/样例/行数预览、安全默认值、正则/精准 HOCON、任务历史和移动端编辑器。`seatunnel-two-table-mysql-doris.mjs` 创建 `portal_sync_customers`、`portal_sync_products` 两张 MySQL/Doris 演示表，并分别建立两个真实离线任务完成同步。截图和数据表保存在本地开发环境，重复执行会重置演示数据。

`seatunnel-stream-two-tasks.e2e.mjs` 通过前端创建 `stream-mysql-customers-to-doris` 和 `stream-mysql-products-to-doris` 两个实时 MySQL CDC → Doris 任务，依次验证独立 `server-id`、定义与 HOCON、Zeta 提交、Engine Job ID、`RUNNING` 状态、重复提交拒绝、增量数据落 Doris、实例日志和停止后的 `CANCELED` 状态。MySQL 开发容器必须保持 `log_bin=ON` 和 `binlog_format=ROW`。

`seatunnel-kafka-stream-doris.e2e.mjs` 启动临时单节点 Kafka 3.7.0，创建 `portal_realtime_orders` Topic、Kafka/Doris 数据源和实时任务，通过页面提交 Zeta；随后发送两条 JSON 消息，验证 `order_id`、字符串、Decimal 和 Timestamp Schema 转换、Doris 两行落库、实例日志和停止后的 `CANCELED` 状态。任务、数据源和 Kafka 临时容器会保留到手动清理，便于在门户中复查。

`seatunnel-kafka-stream-editor.e2e.mjs` 从自研页面新建 Kafka 实时任务，验证来源只调用 Kafka Topic 接口、不调用 JDBC Catalog，独立填写 Doris 目标表，生成包含 `schema.fields` 和 `targetTable` 的 HOCON，保存后重新打开编辑页核对 Topic、目标表、消费组和 Schema 回显。

`seatunnel-connector.e2e.mjs` 通过受控 Catalog 安装未预装的 RabbitMQ Connector，验证下载任务、摘要、持久化文件，并强制重建 Engine 容器确认 Connector 不会丢失。

`seatunnel-structured-datasource.e2e.mjs` 使用平台 Redis、临时 MongoDB 容器、Kafka 和扩展 JDBC 测试数据源验证 MongoDB/Redis/Kafka 表单与 HOCON，并验证 Doris、StarRocks、ClickHouse、SQL Server 的动态表单、端口和驱动默认值。MongoDB 临时容器和测试数据源会在脚本结束后清理。

`seatunnel-mysql-doris.e2e.mjs` 创建独立的 `portal_seatunnel_demo.orders` MySQL 演示表和同名 Doris 表，登记 `portal-demo-mysql`、`portal-demo-doris` 数据源，使用门户的同表同步任务执行一次真实采集，并核对两侧行数、ID 范围和金额合计。Doris 目标使用独立 `portal_mysql_sink` 用户，不启用 root 远程访问。源表、目标表、数据源和任务会保留，便于在门户中查看；再次运行脚本会重建演示表并复用同名定义。

Windows PowerShell 禁止运行 `npm.ps1` 时，使用 `npm.cmd ci --prefix dev`。

工作流定义、工作流关系、运行及任务实例、定时管理、项目概览、参数和偏好使用当前浏览器页签记录的项目。缺少有效项目时，页面会显示原生项目列表，选中项目后回到当前功能。需要预设时，可以在 `dev/.env.local` 配置 `DEV_SCHEDULER_PROJECT_CODE`。

SQL 工作台使用 `portal_doris_query` 读取 `portal_workbench_fixture`。使用 `node dev/doris-workbench-fixture.mjs` 初始化验收表，再运行 `node dev/doris-workbench.e2e.mjs` 检查目录、预览、执行和导出。原生控制台通过独立的 `portal_doris_admin` 账号和短期票据登录，开发代理使用 `http://127.0.0.1:18030`。已有 Doris 库若配置了 root 密码，可通过 `dev/.env.local` 的 `DEV_DORIS_ROOT_PASSWORD` 让初始化容器连接，并将同一变量导出到运行验收样本脚本的终端。[普通角色与故障模式验收](../RuoYi-Cloud/deploy/portal/README.md#doris-sql-工作台)

### 读取 Kafka

在 SeaTunnel Web 的「数据源管理」选择「新增」，然后在「数据源类型」下拉列表中选择 Kafka。使用已有 Kafka 服务。开发环境的一键启动包含 SeaTunnel 的 Kafka 连接器，Broker 需要单独提供。填入容器能访问的地址，例如同一 Docker 网络中的 `kafka:9092`。多个地址用逗号分隔。连接协议当前提供 PLAINTEXT 和 SSL；启用 SSL 时，Broker 证书需要受到 SeaTunnel Web 后端和 SeaTunnel 引擎各自的 Java 信任库信任。数据源表单同时保存默认 Topic、消费组、起始位点、消息格式和 Checkpoint 位点策略；任务选择该 Kafka 数据源时会自动带出，任务页仍可覆盖。Kafka JSON Source 写入结构化 Sink 时必须在实时任务表单填写消息字段 Schema，字段类型使用 SeaTunnel schema 类型。Kafka Sink 使用任务中的目标 Topic 和消息格式。

打开 Kafka 数据源的「读取消息」，或从「流式同步」的来源下拉列表选择 Kafka，再点击「读取 Kafka」。选定 Topic 后，可以预览最多 20 条 UTF-8 消息。预览不提交消费位点。生成的 SeaTunnel 配置使用独立消费组，可从最早或最新可用位点读取，并输出到 SeaTunnel 控制台。工作台已内置 Kafka 客户端，默认开发镜像在构建时自动安装与引擎同版本的 Kafka 连接器。

## 从组件源码构建

首次启动使用固定版本的组件镜像和 SeaTunnel 官方构建产物。若依前后端直接使用本仓库源码构建。每个组件的 Maven、前端或 Python 工程独立维护，组件版本及出处见 [上游版本和提交](../components/versions.json)。

源码目录保留上游许可证和版权声明。上游仅用于 GitHub Actions 的子模块在本仓库中省略，Doris 编译所需的两个子模块已导入实际源码。

在对应源码目录执行下列构建命令。构建完成后，把镜像写入 `dev/.env.local`，再运行 IDEA 的 `Portal Local`。

```dotenv
DEV_SEATUNNEL_IMAGE=portal-source/seatunnel:local
DEV_DOLPHINSCHEDULER_IMAGE=portal-source/dolphinscheduler:local
DEV_OPENMETADATA_IMAGE=portal-source/openmetadata:local
DEV_SUPERSET_BASE_IMAGE=portal-source/superset:local
DEV_DORIS_FE_IMAGE=portal-source/doris-fe:local
DEV_DORIS_BE_IMAGE=portal-source/doris-be:local
```

只填写已经构建或本地已有的镜像。Superset 的开发镜像还会添加本地 OIDC 和 Doris 驱动依赖。DolphinScheduler 开发镜像以 `DEV_DOLPHINSCHEDULER_IMAGE` 为基础镜像并安装 `psmisc`，供 Worker 停止 Shell 子进程。每次修改组件源码后重新构建对应镜像，再启动 `Portal Local` 应用新镜像。

### SeaTunnel

在 `components/seatunnel` 下使用 JDK 11。Maven 构建 Engine UI 时使用 Node.js 24.18.1、npm 11.16.0 和 `npm ci`，根据 `package-lock.json` 安装依赖。 [Engine UI 开发说明](../components/seatunnel/seatunnel-engine/seatunnel-engine-ui/README.md) · [上游构建说明](../components/seatunnel/docs/en/getting-started/docker/docker.md)

```bash
./mvnw clean package -DskipTests -Dskip.spotless=true
cd seatunnel-dist
docker build -f src/main/docker/Dockerfile --build-arg VERSION=3.1.0 -t portal-source/seatunnel:local .
```

### DolphinScheduler

在 `components/dolphinscheduler` 下使用 JDK 8 和上游 Maven Wrapper。Maven 构建 UI 时使用 Node.js 24.18.1、pnpm 10.34.0 和 `pnpm install --frozen-lockfile`。 [UI 开发说明](../components/dolphinscheduler/dolphinscheduler-ui/README.md) · [上游构建流程](../components/dolphinscheduler/.github/workflows/backend.yml)

```bash
./mvnw -B clean install -Pstaging -Dmaven.test.skip=true -Dspotless.skip=true -Danalyze.skip=true
cd dolphinscheduler-dist
docker build -f src/main/docker/standalone-server.dockerfile -t portal-source/dolphinscheduler:local .
```

### OpenMetadata

门户「数据资产」打开 OpenMetadata 的 AI 工作台。下表功能在工作台左栏中访问。独立打开 OpenMetadata 时，可使用组件自带的模式切换。

| AI 模式导航 | 站点功能 | 页面数据 |
| --- | --- | --- |
| 主页、探索 | 资产主页、资产搜索 | 搜索、推荐和最近访问依赖已有资产和用户活动 |
| 连接 | 连接与采集 | 数据服务在此登记。执行采集需要调度服务与数据源权限 |
| 观测 | 数据质量、事件管理、观测告警、测试规则库 | 规则、执行结果、事件与告警由组件单独配置或生成 |
| 数据治理 | 术语表、本体模型、标签分类、数据指标、治理工作流 | 内容取决于已有治理配置和当前用户权限 |
| 市场 | 数据市场、数据域、数据产品 | 内容由用户创建和发布 |
| 上下文中心 | 上下文中心、AI 上下文、上下文文章、上下文文档、上下文记忆、上下文归档 | 文档、记忆及归档由用户维护 |
| 血缘关系 | 全局血缘 | 图谱依赖已采集或录入的血缘关系 |

在 `components/openmetadata` 下使用 JDK 21 和 Maven，准备上游仓库要求的前端工具链。 [上游构建脚本](../components/openmetadata/docker/run_local_docker_common.sh)

```bash
mvn -DskipTests clean package
docker build -f docker/development/Dockerfile -t portal-source/openmetadata:local .
```

### Superset

在 `components/superset` 下构建 `lean` 镜像。 [上游 Dockerfile](../components/superset/Dockerfile)

```bash
docker build --target lean -t portal-source/superset:local .
```

### Doris

在 x86-64 Linux 或 WSL2 中进入 `components/doris`。使用 Doris 3.0 的构建镜像和 JDK 17 编译 FE、BE。仓库附带该版本使用的 ORC 和 CLucene 源码。 [Doris Docker 编译指南](https://doris.apache.org/zh-CN/community/source-install/compilation-with-docker/)

```bash
docker run --rm -v "$PWD:/work" -w /work apache/doris:build-env-for-3.0 \
  bash -ec 'export JAVA_HOME=/usr/lib/jvm/jdk-17.0.2; export PATH="$JAVA_HOME/bin:$PATH"; ./build.sh --fe --be'

for service in fe be; do
  stage="docker/runtime/$service/resource/amd64/apache-doris-3.0.8-bin-x64"
  mkdir -p "$stage"
  cp -a "output/$service" "$stage/"
  docker build --build-arg DORIS_VERSION=3.0.8 \
    -t "portal-source/doris-$service:local" "docker/runtime/$service"
done
```
数据集成同步编辑器现已支持真实表目录、字段/样例/行数预览、多表/正则/精准/整库匹配、完整 Source/Sink 参数、批次勾选执行、任务级运行历史，以及 Kafka JSON 和 MySQL CDC 实时提交、状态、日志和停止。图形 DAG、复杂 Transform 和高级流恢复仍使用原生工作台。
