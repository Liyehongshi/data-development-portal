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
| Doris FE | `127.0.0.1:19030` 使用 MySQL 协议，`http://127.0.0.1:18030` 使用 HTTP |

在门户使用 Keycloak 登录。本地账号为 `admin`，首次启动生成的密码保存在 `dev/.state/runtime.env` 的 `DEV_INITIAL_PASSWORD`，该目录由 Git 忽略。工作台的运行记录可通过 `dev/.env.local` 配置 `DEV_SCHEDULER_PROJECT_CODE` 和 `DEV_SCHEDULER_TOKEN`，使用本地 DolphinScheduler 新建的项目和访问令牌。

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

在 `components/seatunnel` 下使用 JDK 11。 [上游构建说明](../components/seatunnel/docs/en/getting-started/docker/docker.md)

```bash
./mvnw clean package -DskipTests -Dskip.spotless=true
cd seatunnel-dist
docker build -f src/main/docker/Dockerfile --build-arg VERSION=3.1.0 -t portal-source/seatunnel:local .
```

### DolphinScheduler

在 `components/dolphinscheduler` 下使用 JDK 8 和上游 Maven Wrapper。 [上游构建流程](../components/dolphinscheduler/.github/workflows/backend.yml)

```bash
./mvnw -B clean install -Pstaging -Dmaven.test.skip=true -Dspotless.skip=true -Danalyze.skip=true
cd dolphinscheduler-dist
docker build -f src/main/docker/standalone-server.dockerfile -t portal-source/dolphinscheduler:local .
```

### OpenMetadata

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
