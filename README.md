# 数据开发平台门户

基于 RuoYi-Cloud 和 RuoYi-Cloud-Vue3 TypeScript，将工作流、元数据治理和 BI 报表接入若依的菜单与页签。门户用 Keycloak 建立统一身份，组件继续按各自角色控制业务操作。

| 入口 | 功能 |
| --- | --- |
| 工作台首页 | 从 DolphinScheduler 读取近期工作流运行记录 |
| 工作流开发 | 在原生 DolphinScheduler 中打开项目、DAG、运行实例和日志 |
| 数据资产 | 在原生 OpenMetadata 中搜索资产、查看详情和血缘 |
| 分析报表 | 查看嵌入的 Superset 看板，或通过单点登录进入原生工作台编辑 |

## 项目结构

- [RuoYi-Cloud-Vue3](RuoYi-Cloud-Vue3/) 包含前端和页签接入。
- [RuoYi-Cloud](RuoYi-Cloud/) 包含网关、认证和系统服务，以及门户菜单 SQL 与部署模板。
- [components](components/) 包含 SeaTunnel、DolphinScheduler、OpenMetadata、Superset 和 Doris 的上游源码。
- [dev](dev/) 包含独立的本地开发环境和组件镜像构建说明。
- [OpenSpec](openspec/) 记录当前需求、设计和完成的工作。

## 本地开发

准备 Docker Compose、Node.js 24、JDK 21 和 Maven 3.9。用 IntelliJ IDEA 打开仓库根目录，运行 `Portal Local`。只调试若依门户时可以运行 `Portal Core`。浏览器访问 `http://127.0.0.1:15173`，首次启动生成 `admin` 的本地登录密码。 [开发与启动说明](dev/README.md)

## 独立部署

在后端目录执行 `mvn -B -ntp -DskipTests package`。初始化若依数据库和 Nacos 后，执行 `sql/data-portal-menu.sql`，再按门户部署指南配置 OIDC、组件地址、身份组和独立的看板令牌服务账号。 [门户部署指南](RuoYi-Cloud/deploy/portal/README.md)

在前端目录执行 `npm ci`、`npm run dev`。开发环境将 `/dev-api` 转发到 `localhost:8080` 的若依网关。发布构建使用 `npm run build:prod`。

## 上游与许可证

后端基于 RuoYi-Cloud `873131269b0d6bb774928f712ce81b506c0602de`，前端基于 TypeScript 分支 `189b8663267a629bb2dd133f5487da6e1dd1520e`。两个目录各自保留上游 MIT 许可及版权信息。 [后端上游](https://gitee.com/y_project/RuoYi-Cloud) · [前端上游](https://gitcode.com/yangzongzhuan/RuoYi-Cloud-Vue3/tree/typescript) · [许可证](LICENSE)

组件沿用各自目录中的许可证和版权声明。 [上游版本和提交](components/versions.json)
