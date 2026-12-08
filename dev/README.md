# IDEA 本地开发

安装 Node.js 24 和 Docker Desktop，启用 Linux 容器。IDEA 的 Maven 运行配置需要 JDK 21 和 Maven 3.9。Windows 上建议将仓库克隆到较短的路径，并通过 `git -c core.longpaths=true clone <仓库地址>` 支持组件的长文件名。Doris 源码构建使用 Linux 或 WSL2。

在 IDEA 中打开仓库根目录，选择 `Portal Local` 并运行。启动器构建若依前后端镜像，再启动数据库、Keycloak、SeaTunnel、DolphinScheduler、OpenMetadata、Superset 和 Doris。`Portal Core` 只启动若依门户和所需的基础服务。两个入口都依赖镜像仓库与依赖仓库的网络连接。

从仓库根目录也可以执行以下命令。

```shell
node dev/local.mjs up
node dev/local.mjs up-core
node dev/local.mjs ps
node dev/local.mjs down
```

运行 `down` 会停止本地开发服务并保留数据卷。启动器使用独立的 `data-development-portal-dev` Compose 项目。MySQL、Nacos、Keycloak 和组件的开发数据由这个项目初始化，环境从空库开始。旧教务项目、任务、数据和看板由原环境单独管理。DolphinScheduler 单机模式的默认 H2 元数据库在内存中，服务重启后会清空。OpenMetadata 默认启动资产工作台，采集调度服务需要单独配置。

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

`Portal Local` 从 `components/seatunnel-web` 构建 SeaTunnel Web，通过内部 REST 地址连接 SeaTunnel，并使用本地 MySQL 中独立的 `seatunnel_web` 数据库。镜像构建从 Maven Central 取得默认的 MySQL Connector/J 8.0.29 驱动。若依管理员通过 Keycloak 登录后，从「数据集成」下的数据源管理、批量同步或流式同步进入对应页面。直接访问未登录的 SeaTunnel Web 会返回门户。初始账号绑定在 `dev/compose.components.yml` 中配置。

通过 Keycloak 登录门户后，从二级菜单直接打开对应的功能页，门户会自动建立组件会话。页签内收起组件原有的全局导航。通过组件原生地址直接访问时仍可使用完整布局。

默认菜单显示 10 个常用入口。使用页签中的「打开原生工作台」访问其他功能。需要在门户显示扩展菜单时，在 `dev/.env.local` 设置 `DEV_PORTAL_MENU_PROFILE=full` 后重新运行一键启动。

`node dev/local.mjs verify --files` 检查代理文件。安装开发验收依赖后，可以运行完整验证或只验证某个入口。

```shell
npm ci --prefix dev
node dev/local.mjs verify
node dev/local.mjs verify --target=scheduler-definitions
```

验收使用本地开发 Keycloak 账号，使用 curl 检查 HTTP 入口与认证配置，再通过无头浏览器验证组件页面、登录跳转和嵌入外壳。涉及项目的验收会创建并清理临时项目。Windows 默认使用 Edge，其他系统可在 `dev` 目录运行 `npx playwright-core install chromium` 安装浏览器，也可用 `DEV_VERIFY_BROWSER` 指定已安装的 `chrome` 或 `msedge`。

Windows PowerShell 禁止运行 `npm.ps1` 时，使用 `npm.cmd ci --prefix dev`。

工作流定义、工作流关系、运行及任务实例、定时管理、项目概览、参数和偏好使用当前浏览器页签记录的项目。缺少有效项目时，页面会显示原生项目列表，选中项目后回到当前功能。需要预设时，可以在 `dev/.env.local` 配置 `DEV_SCHEDULER_PROJECT_CODE`。

从「数据查询 → SQL 查询」「集群信息」或「查询分析」进入时，门户开发管理员的身份会绑定到独立的 Doris `portal_doris_admin` 账号。数据库操作继续由 Doris 授权。完整开发环境的 Doris 控制台代理使用 `http://127.0.0.1:18030`。已有 Doris 库若配置了 root 密码，可通过 `dev/.env.local` 的 `DEV_DORIS_ROOT_PASSWORD` 让初始化容器连接。

### 读取 Kafka

在 SeaTunnel Web 的「数据源管理」选择「新增」，然后在「数据源类型」下拉列表中选择 Kafka。使用已有 Kafka 服务。开发环境的一键启动包含 SeaTunnel 的 Kafka 连接器，Broker 需要单独提供。填入容器能访问的地址，例如同一 Docker 网络中的 `kafka:9092`。多个地址用逗号分隔。连接协议默认为 PLAINTEXT，也可以选择 SSL。启用 SSL 时，Broker 证书需要受到 SeaTunnel Web 后端和 SeaTunnel 引擎各自的 Java 信任库信任。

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

只填写已经构建或本地已有的镜像。Superset 的开发镜像还会添加本地 OIDC 和 Doris 驱动依赖。每次修改组件源码后重新构建对应镜像，再启动 `Portal Local` 应用新镜像。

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

门户「数据资产」按 OpenMetadata AI 模式提供二级菜单。独立打开 OpenMetadata 时，可使用组件自带的导航和模式切换。

| AI 模式导航 | 门户入口 | 页面数据 |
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
