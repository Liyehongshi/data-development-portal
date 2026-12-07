# 数据开发平台门户

**个人学习项目 · 实验阶段 · 仅供本地学习和验证。**

这个仓库把若依和多个开源数据组件拼接到同一个本地开发环境，用来学习数据集成、工作流、元数据、查询分析和单点登录。仓库自己的工作集中在门户菜单、统一认证、组件代理、少量适配和本地启动脚本。各组件的核心功能和版权来自各自的上游项目。

目前集成仍不稳定。统一登录、组件版本和镜像构建都可能随环境变化，请使用测试数据和独立的本地环境。生产部署、高可用和运营支持超出当前项目范围。

## 门户功能

| 入口 | 功能 |
| --- | --- |
| 工作台首页 | 在配置项目和令牌后，从 DolphinScheduler 读取近期运行记录 |
| 数据集成 | 通过 SeaTunnel Web 配置数据源和同步任务，也可连接已有 Kafka Broker、浏览 Topic、预览消息和生成读取配置 |
| 工作流开发 | 在 DolphinScheduler 中管理项目、DAG、运行实例和日志 |
| 数据查询 | 在 Doris FE 控制台查看集群和执行账号权限允许的查询 |
| 数据资产 | 在 OpenMetadata 中搜索资产、查看详情和已采集的血缘 |
| 分析报表 | 在 Superset 原生工作台编辑报表，也可按需配置嵌入看板 |

先在门户完成一次 Keycloak 登录，再打开五个组件工作台。DolphinScheduler、OpenMetadata 和 Superset 复用现有 OIDC 会话，SeaTunnel Web 和 Doris 通过门户短期票据建立组件会话。若依控制入口权限，各组件按自身角色和绑定账号授权业务操作。

## 本地快速启动

准备 Git、Node.js 24、Docker Engine 或 Docker Desktop，以及 Docker Compose v2。Windows 下使用 Linux 容器，并尽量把仓库克隆到较短的路径。通过 IDEA 启动还需要 JDK 21 和 Maven 3.9。

用 IntelliJ IDEA 打开仓库根目录，运行 `Portal Local`。也可以从仓库根目录执行以下命令。

```shell
node dev/local.mjs up
```

访问 [本地门户](http://127.0.0.1:15173)，点击「统一身份登录」。本地用户名为 `admin`，首次启动生成的密码保存在 `dev/.state/runtime.env` 的 `DEV_INITIAL_PASSWORD`。本地配置与凭据由 Git 忽略。

- `Portal Core` 或 `node dev/local.mjs up-core` 只启动门户和所需的基础服务。
- `node dev/local.mjs ps` 查看 Compose 服务。`node dev/local.mjs down` 停止开发环境并保留数据卷。
- 完整启动需要拉取多个镜像并构建本地应用，请预留磁盘和内存。首次启动时间受网络和机器配置影响。

默认从本仓库源码构建若依前后端和 SeaTunnel Web。SeaTunnel 引擎使用官方二进制包并在构建时安装 Kafka 连接器，DolphinScheduler、OpenMetadata 和 Doris 使用指定版本的镜像，Superset 在上游镜像上增加 OIDC 和 Doris 连接依赖。各组件的源码目录可用于阅读和单独开发，镜像切换方法见 [本地开发说明](dev/README.md)。

Kafka 读取使用外部 Broker。连接测试需要填写工作台容器能访问的 Broker 地址和协议。表单和读取步骤见 [本地开发说明](dev/README.md#读取-kafka)。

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

在独立环境中复用配置时，请参阅 [门户部署与认证说明](RuoYi-Cloud/deploy/portal/README.md)。

## 许可证

独立编写的门户集成代码按根目录的 [MIT 许可证](LICENSE) 发布。导入的上游目录保留各自的许可证、版权和 NOTICE，本仓库对这些代码的适配随对应目录提供。运行时镜像和外部工具按各发布方条款使用。
