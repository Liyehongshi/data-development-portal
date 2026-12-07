# 数据开发平台门户部署

前端在 `RuoYi-Cloud-Vue3`，认证服务、网关和门户接口在 `RuoYi-Cloud`。门户沿用若依动态菜单、页签、用户和角色管理。

## 若依

1. 启动若依、MySQL、Redis 和 Nacos。构建时包含 `ruoyi-auth`、`ruoyi-gateway` 和 `ruoyi-modules/ruoyi-system`。
2. 在若依系统库执行 `sql/data-portal-menu.sql`。脚本可重复执行，菜单管理中的修改会保留。新增菜单首次只对管理员可见。用「角色管理」分别分配工作流、资产和看板权限。
3. 为系统服务加载 `system-portal.yml`，为认证服务加载 `auth-portal.yml`。可使用 `--spring.config.additional-location=file:/path/to/config.yml`，也可将对应配置放入 Nacos 的服务配置。部署环境通过环境变量或密钥管理提供凭据。
4. 在「菜单管理」将组件路径设为 `portal/workspace/index`，路由参数可以填写 `{"target":"scheduler-projects"}`，权限字符对应为 `portal:entry:scheduler-projects`。目标标识在系统服务配置的 `data-portal.targets` 中定义。首页工作流查询使用 `portal:entry:scheduler-runs` 权限。

每个二级菜单对应一个目标功能。将 `component-embedded.css` 挂到各组件代理的 `/usr/share/nginx/html/`，代理只为嵌入页加载这份样式。升级上游镜像后复核配置中的目标路径与样式选择器。

## 统一身份

为若依、DolphinScheduler 和 OpenMetadata 在同一身份服务中分别建立机密客户端。若依回调使用实际门户 API 前缀，例如 `https://portal.example.com/prod-api/auth/login/oauth2/code/portal`。在 `portal-oidc.users` 中用身份服务的 `sub` 关联已存在的若依用户名。设置 `PORTAL_OIDC_ENABLED=true`。需要统一身份作为唯一入口时再设置 `PORTAL_OIDC_REQUIRED=true`。配置身份服务注销地址和已登记的返回地址。

生产环境使用 HTTPS。门户与组件使用独立的主机名，由组件反向代理允许指定的门户源嵌入。认证服务横向部署时需让 OIDC 发起请求与回调命中同一认证实例，或配置共享 Servlet 会话。

## 数据组件

- **DolphinScheduler 3.4.3** 使用 `dolphinscheduler-oidc.yml` 配置原生 OIDC，按正确的 `preferred_username` 预建用户并授权可访问的项目。`dolphinscheduler-proxy.conf.template` 提供原生工作台与 `/portal/connect`。将两个 JS 文件挂到代理的 `/usr/share/nginx/html/`。首页只读令牌应属于仅可读指定项目的账号，项目编号和令牌由 `PORTAL_SCHEDULER_*` 配置提供。
- **OpenMetadata 2.1.1** 使用 Keycloak 的机密客户端与授权码模式。登记 `/callback`，配置服务账号的原有 JWT 公钥及 IdP JWKS，并在启用后复测 Airflow 采集及血缘采集器。反向代理使用 `openmetadata-proxy.conf.template` 和同一组 JS。将实际表 FQN 对应的详情和血缘路径配置到 `PORTAL_METADATA_SCORES_PATH` 和 `PORTAL_METADATA_LINEAGE_PATH`。
- **Superset 6.1.0** 通过 `superset_portal_config.py` 扩展现有配置，启用嵌入并设置独立签名密钥和访客角色。发布看板，在其嵌入配置中限制门户源。将嵌入 UUID 配到 `PORTAL_SUPERSET_SCORES_DASHBOARD_ID`。令牌服务账号在 `SecurityRestApi` 上需要 `can_read` 和 `can_grant_guest_token`，分别用于读取 CSRF 令牌和签发五分钟访客令牌。多看板各使用独立目标标识和菜单权限。涉及行级隔离时配置 Superset 的数据集 RLS，并按用户验证可见数据。
- **Doris** 的 SQL 查询、集群信息和查询分析加载 FE 的原生功能页面。使用 `doris-proxy.conf.template` 将公共入口接到私有 FE 和系统服务，挂载 `doris-session.html`、`doris-session.js` 和 `component-return.js`。将 `PORTAL_DORIS_ORIGIN` 和 `PORTAL_DORIS_LOGIN_PATH=/portal/session` 配到系统服务。系统服务使用 `PORTAL_DORIS_API_ORIGIN` 连接 FE，并检查 `PORTAL_DORIS_PORTAL_ORIGIN`。代理和系统服务共用 `PORTAL_DORIS_SERVICE_KEY`。在 `data-portal.doris.users` 下以若依用户 ID 为键绑定预建的 Doris 账号和密码，凭据通过运行环境提供。角色管理按二级入口分配权限，业务操作继续由 Doris 账号授权。
- **Airflow 与 SeaTunnel** 可作为独立服务运行。Airflow 执行 OpenMetadata 采集。SeaTunnel 支持在原生工作台查看引擎任务。 [本地开发说明](../../../dev/README.md)

DolphinScheduler、OpenMetadata 和 Superset 通过 `/portal/connect` 自动复用 Keycloak 会话，原生回调完成后返回门户原路由并加载工作台。组件令牌由组件管理。为了让浏览器在门户页签里保留组件会话，使用同站点的门户和组件子域。

## Superset 原生工作台

1. 用 `superset-oidc.Dockerfile` 基于带 Doris 驱动的镜像构建 Superset。为其在同一 Keycloak Realm 注册机密 OIDC 客户端，启用授权码和 S256 PKCE，登记回调 `https://<Superset 地址>/oauth-authorized/keycloak`。通过组映射器在 UserInfo 返回 `groups`。
2. 设置 `PORTAL_SUPERSET_OIDC_ISSUER`、`PORTAL_SUPERSET_OIDC_CLIENT_ID`、`PORTAL_SUPERSET_OIDC_CLIENT_SECRET`、`PORTAL_SUPERSET_PUBLIC_URL` 和 `PORTAL_SUPERSET_OIDC_ROLES`。角色配置格式为 `{"portal-superset-editors":["Alpha"]}`。用户名由发行者与主体标识生成，用户角色在每次登录时更新。生产环境使用 HTTPS，同站点的门户和组件可部署在不同子域。
3. 在 Superset 公共入口加载 `superset-proxy.conf.template`，设置 `PORTAL_ORIGIN` 和 `PORTAL_SUPERSET_UPSTREAM`，挂载两个组件会话 JS。在若依系统服务设置 `PORTAL_SUPERSET_LOGIN_PATH=/portal/connect`，执行菜单 SQL 并按需授予 `portal:entry:report-workspace`。
4. 从「分析报表」打开看板管理、图表管理或数据集管理。已有 Keycloak 会话会自动完成认证并返回原页签。编辑和数据集管理由 Superset 角色授权，嵌入看板由专用服务账号签发访客令牌。

[DolphinScheduler 3.4.3 OIDC](https://github.com/apache/dolphinscheduler/blob/3.4.3/docs/docs/en/guide/security/oidc-local-environment-setup.md) · [OpenMetadata Keycloak 配置](https://docs.open-metadata.org/v2.1.x/deployment/security/keycloak/docker) · [Superset 看板嵌入](https://superset.apache.org/docs/using-superset/embedding/)
