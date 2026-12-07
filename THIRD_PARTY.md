# 第三方组件与工具清单

这是一个用来学习集成的仓库。下表说明本仓库导入的上游源码、默认启动时使用的服务，以及开发和验证所需的主要工具。源码提交见 [组件版本清单](components/versions.json)，运行版本以 [基础服务配置](dev/compose.yml)、[组件配置](dev/compose.components.yml) 和 [镜像构建文件](dev/images/) 为准。

## 导入的上游源码

| 项目 | 导入版本或提交 | 用途和来源 | 仓库中保留的许可文件 |
| --- | --- | --- | --- |
| RuoYi-Cloud | `873131269b0d6bb774928f712ce81b506c0602de` | 系统服务、网关、用户、角色和菜单基础。[上游](https://gitee.com/y_project/RuoYi-Cloud) | [MIT](RuoYi-Cloud/LICENSE) |
| RuoYi-Cloud-Vue3 TypeScript | `189b8663267a629bb2dd133f5487da6e1dd1520e` | 若依门户页面和动态路由基础。[上游 TypeScript 分支](https://gitcode.com/yangzongzhuan/RuoYi-Cloud-Vue3/tree/typescript) | [MIT](RuoYi-Cloud-Vue3/LICENSE) |
| Apache SeaTunnel | `3.1.0` | 执行数据同步任务和 Kafka 读取配置。默认镜像使用 Apache 发布的二进制包。[上游](https://github.com/apache/seatunnel) | [Apache-2.0](components/seatunnel/LICENSE) · [NOTICE](components/seatunnel/NOTICE) |
| SeaTunnel Web | `4471237977caeb2c5fd7709ffbd9f747fdb7c9cc` | 独立社区工作台，用于配置数据源、编辑任务和调用 SeaTunnel。此仓库增加了门户票据和 Kafka 只读入口。[原作者仓库](https://github.com/2351103450/seatunnel-web) | [Apache-2.0](components/seatunnel-web/LICENSE) · [NOTICE](components/seatunnel-web/NOTICE) |
| Apache DolphinScheduler | `3.4.3` | 工作流编排、调度和运行日志。[上游](https://github.com/apache/dolphinscheduler) | [Apache-2.0](components/dolphinscheduler/LICENSE) · [NOTICE](components/dolphinscheduler/NOTICE) |
| OpenMetadata | `2.1.1-release` | 资产搜索、元数据和数据血缘。[上游](https://github.com/open-metadata/OpenMetadata) | [Apache-2.0](components/openmetadata/LICENSE) · [NOTICE](components/openmetadata/NOTICE) |
| Apache Superset | `6.1.0` | BI 工作台、看板和嵌入功能。[上游](https://github.com/apache/superset) | [Apache-2.0](components/superset/LICENSE.txt) · [NOTICE](components/superset/NOTICE) |
| Apache Doris | 源码 `3.0.8-rc01`，开发镜像 `3.0.8` | 分析型数据库，包含 FE 控制台和 BE 查询执行。[上游](https://github.com/apache/doris) | [Apache-2.0](components/doris/LICENSE.txt) · [NOTICE](components/doris/NOTICE.txt) |
| Apache ORC | `8c0b7f877684c4d2b5745ab271aab900f85c5cee` | Doris 源码构建使用的列式文件实现。[Doris 第三方源码仓库](https://github.com/apache/doris-thirdparty) | [Apache-2.0](components/doris/be/src/apache-orc/LICENSE) · [NOTICE](components/doris/be/src/apache-orc/NOTICE) |
| CLucene | `6046125ce7f9bb8631427ff8ee1ce93e07edb421` | Doris 源码构建使用的 C++ 索引依赖。[Doris 第三方源码仓库](https://github.com/apache/doris-thirdparty) | [核心与贡献模块的各自许可](components/doris/be/src/clucene/COPYING) |

## 运行服务与外部依赖

| 项目 | 版本或来源 | 在本项目中的用途与许可说明 |
| --- | --- | --- |
| Keycloak | `quay.io/keycloak/keycloak:26.4.7` | 集中身份认证和 OIDC。Apache-2.0。[Keycloak](https://github.com/keycloak/keycloak) |
| MySQL Community Server | `mysql:8.0` | 保存若依、Nacos 和 SeaTunnel Web 的开发数据。以 MySQL Community 发布条款和镜像公告为准。[MySQL 许可](https://www.mysql.com/about/legal/licensing/oem/) |
| MySQL Connector/J | `8.0.29` 工作台动态驱动，`8.0.33` 后端 Maven 依赖 | SeaTunnel Web 镜像构建时从 Maven Central 下载动态驱动。条款以驱动发布包内的许可证和适用例外为准。[Oracle 上游](https://github.com/mysql/mysql-connector-j) · [Maven 发布记录](https://central.sonatype.com/artifact/mysql/mysql-connector-java/8.0.29) |
| Redis | `redis:7.4-alpine` | 门户会话、票据和缓存。该系列采用 RSALv2 或 SSPLv1。[Redis 版本许可表](https://redis.io/legal/licenses/) |
| Nacos | `nacos/nacos-server:v3.0.2` | 若依服务发现和配置。Apache-2.0。[Nacos](https://github.com/alibaba/nacos) |
| PostgreSQL | OpenMetadata 随附的 `docker.getcollate.io/openmetadata/postgresql:2.1.1` 镜像 | OpenMetadata 元数据库。PostgreSQL 使用 PostgreSQL License，镜像内其他文件按其发布条款使用。[PostgreSQL 许可证](https://www.postgresql.org/about/licence/) |
| Elasticsearch | `docker.elastic.co/elasticsearch/elasticsearch:9.3.0` | OpenMetadata 服务的搜索和索引。所用默认发行包采用 Elastic License 2.0。[Elastic 许可说明](https://www.elastic.co/pricing/faq/licensing) |
| NGINX | `nginx:stable-alpine` | 提供前端静态文件和多个组件的 HTTP 代理。NGINX 源码采用 BSD-2-Clause。[NGINX](https://github.com/nginx/nginx) |
| Apache Kafka | 工作台 Maven 客户端 `3.4.0`，SeaTunnel 运行连接器跟随引擎版本 | 读取已有 Broker 中的 Topic，按需连接独立测试实例。Kafka 及 Apache 客户端采用 Apache-2.0。[Apache Kafka](https://github.com/apache/kafka) |
| Authlib 与 pydoris | `Authlib==1.9.11`，`pydoris==1.1.0` | 安装到本地 Superset 镜像，用于 OIDC 和 Doris 查询。Authlib 提供 BSD 许可，pydoris 使用 Apache-2.0。[Authlib](https://github.com/authlib/authlib) · [pydoris](https://pypi.org/project/pydoris/1.1.0/) |
| Apache Airflow | 按需单独部署 | 支持 OpenMetadata 采集流程，完整本地启动范围见 Compose 文件。Apache-2.0。[Apache Airflow](https://github.com/apache/airflow) |
| DeepSeek API | SeaTunnel Web 上游的可选配置 | Copilot 代码中的外部模型服务。门户、Kafka 读取和统一登录的启动流程可独立使用。服务按提供方条款使用。[API 文档](https://api-docs.deepseek.com/) |

## 主要开发依赖与工具

| 工具或库 | 用途 | 上游 |
| --- | --- | --- |
| Vue 3、Vue Router、Pinia、Element Plus、Apache ECharts、Vite、TypeScript | 若依门户的页面、路由、状态、组件、图表和构建 | [Vue](https://github.com/vuejs/core) · [Vue Router](https://github.com/vuejs/router) · [Pinia](https://github.com/vuejs/pinia) · [Element Plus](https://github.com/element-plus/element-plus) · [ECharts](https://github.com/apache/echarts) · [Vite](https://github.com/vitejs/vite) · [TypeScript](https://github.com/microsoft/TypeScript) |
| Superset Embedded SDK | 在门户页签里嵌入配置完成的看板 | [SDK 上游](https://github.com/apache/superset/tree/master/superset-embedded-sdk) |
| React、Ant Design、Ant Design Pro、Umi Max | SeaTunnel Web 的管理界面 | [React](https://github.com/facebook/react) · [Ant Design](https://github.com/ant-design/ant-design) · [Ant Design Pro](https://github.com/ant-design/ant-design-pro) · [Umi](https://github.com/umijs/umi) |
| Spring Boot、Spring Cloud、Spring Cloud Alibaba、MyBatis | 若依的 Java 运行框架、微服务集成和数据库访问 | [Spring Boot](https://github.com/spring-projects/spring-boot) · [Spring Cloud](https://spring.io/projects/spring-cloud) · [Spring Cloud Alibaba](https://github.com/alibaba/spring-cloud-alibaba) · [MyBatis](https://github.com/mybatis/mybatis-3) |
| Spring AI 与 Spring AI Alibaba | SeaTunnel Web 上游 Copilot 依赖 | [Spring AI](https://github.com/spring-projects/spring-ai) · [Spring AI Alibaba](https://github.com/alibaba/spring-ai-alibaba) |
| Node.js 24 / npm、Apache Maven 3.9.11、Eclipse Temurin JDK | 前端构建、Java 构建和容器运行。各组件的 JDK 要求见开发说明 | [Node.js](https://nodejs.org/) · [npm CLI](https://github.com/npm/cli) · [Apache Maven](https://maven.apache.org/) · [Eclipse Temurin](https://adoptium.net/temurin/) |
| Docker Engine、Docker Compose 与 Docker Desktop | 启动本地镜像、容器、网络和数据卷。Docker Desktop 按其订阅协议使用 | [Docker Engine](https://docs.docker.com/engine/) · [Docker Compose](https://github.com/docker/compose) · [Docker Desktop 条款](https://docs.docker.com/subscription-billing/desktop-license/) |
| IntelliJ IDEA | 运行仓库中的本地 Maven 启动配置 | [JetBrains IntelliJ IDEA](https://www.jetbrains.com/idea/) |
| Git、GitHub、GitHub Actions | 版本管理、仓库托管和门户前后端构建检查 | [Git](https://git-scm.com/) · [GitHub Actions](https://docs.github.com/actions) |
| OpenSpec | 用提案、设计、规格和任务记录集成变更。MIT | [OpenSpec](https://github.com/Fission-AI/OpenSpec) |

依赖的精确版本和间接依赖以各工程的 `pom.xml`、`package-lock.json` 及上游构建文件为准。独立编写的门户集成代码适用根目录 [MIT 许可证](LICENSE)。上游源码、发行包、镜像和工具各自适用其随附的许可证和声明。
