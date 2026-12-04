# 数据开发平台门户部署

前端在 `RuoYi-Cloud-Vue3`，认证服务、网关和门户接口在 `RuoYi-Cloud`。门户沿用若依动态菜单、页签、用户和角色管理。

## 若依

1. 启动若依、MySQL、Redis 和 Nacos。构建时包含 `ruoyi-auth`、`ruoyi-gateway` 和 `ruoyi-modules/ruoyi-system`。
2. 在若依系统库执行 `sql/data-portal-menu.sql`。脚本可重复执行，菜单管理中的修改会保留。新增菜单首次只对管理员可见。用「角色管理」分别分配工作流、资产和看板权限。本机验收账号 `ry` 使用仅授权资产菜单的 `portal_demo_viewer` 角色，若依上游的示例 `common` 角色含系统菜单编辑权限。
3. 为系统服务加载 `system-portal.yml`，为认证服务加载 `auth-portal.yml`。可使用 `--spring.config.additional-location=file:/path/to/config.yml`，也可将对应配置放入 Nacos 的服务配置。部署环境通过环境变量或密钥管理提供凭据。
4. 在「菜单管理」将组件路径设为 `portal/workspace/index`，路由参数填写 `{"target":"scheduler-school"}` 一类目标标识，权限字符使用 `portal:entry:<目标标识>`。目标标识在系统服务配置的 `data-portal.targets` 中定义。首页工作流查询使用 `portal:entry:scheduler-runs` 权限。

## 统一身份

为若依、DolphinScheduler 和 OpenMetadata 在同一身份服务中分别建立机密客户端。若依回调使用实际门户 API 前缀，例如 `https://portal.example.com/prod-api/auth/login/oauth2/code/portal`。在 `portal-oidc.users` 中用身份服务的 `sub` 关联已存在的若依用户名。设置 `PORTAL_OIDC_ENABLED=true`。需要统一身份作为唯一入口时再设置 `PORTAL_OIDC_REQUIRED=true`。配置身份服务注销地址和已登记的返回地址。

生产环境使用 HTTPS。门户与组件使用独立的主机名，由组件反向代理允许指定的门户源嵌入。认证服务横向部署时需让 OIDC 发起请求与回调命中同一认证实例，或配置共享 Servlet 会话。

## 数据组件

- **DolphinScheduler 3.4.3** 使用 `dolphinscheduler-oidc.yml` 配置原生 OIDC，按正确的 `preferred_username` 预建用户并授权教务项目。`dolphinscheduler-proxy.conf.template` 提供原生工作台与 `/portal/connect`。将两个 JS 文件挂到代理的 `/usr/share/nginx/html/`。首页只读令牌应属于仅可读指定项目的账号，项目编号和令牌由 `PORTAL_SCHEDULER_*` 配置提供。
- **OpenMetadata 2.1.1** 使用 Keycloak 的机密客户端与授权码模式。登记 `/callback`，配置服务账号的原有 JWT 公钥及 IdP JWKS，并在启用后复测 Airflow 采集及血缘采集器。反向代理使用 `openmetadata-proxy.conf.template` 和同一组 JS。将实际表 FQN 对应的详情和血缘路径配置到 `PORTAL_METADATA_SCORES_PATH` 和 `PORTAL_METADATA_LINEAGE_PATH`。
- **Superset 6.1.0** 通过 `superset_portal_config.py` 扩展现有配置，启用嵌入并设置独立签名密钥和访客角色。发布看板，在其嵌入配置中限制门户源。将嵌入 UUID 配到 `PORTAL_SUPERSET_SCORES_DASHBOARD_ID`。令牌服务账号在 `SecurityRestApi` 上需要 `can_read` 和 `can_grant_guest_token`，分别用于读取 CSRF 令牌和签发五分钟访客令牌。多看板各使用独立目标标识和菜单权限。涉及行级隔离时配置 Superset 的数据集 RLS，并按用户验证可见数据。
- **Doris 与 Airflow** 继续使用数据平台部署包。Doris 存储教务数据并执行 SQL 加工，Airflow 执行 OpenMetadata 采集。SeaTunnel 3.1.0 任务继续通过 DolphinScheduler 查看，独立 SeaTunnel Web 通过部署和身份接入验收后再新增菜单。

组件登录回调由原生页面处理。代理脚本仅在从 `/portal/connect` 发起的窗口完成登录后通知原若依页签刷新。通知不携带组件令牌。

## Superset 原生工作台

1. 用 `superset-oidc.Dockerfile` 基于带 Doris 驱动的镜像构建 Superset。为其在同一 Keycloak Realm 注册机密 OIDC 客户端，启用授权码和 S256 PKCE，登记回调 `https://<Superset 地址>/oauth-authorized/keycloak`。通过组映射器在 UserInfo 返回 `groups`。
2. 设置 `PORTAL_SUPERSET_OIDC_ISSUER`、`PORTAL_SUPERSET_OIDC_CLIENT_ID`、`PORTAL_SUPERSET_OIDC_CLIENT_SECRET`、`PORTAL_SUPERSET_PUBLIC_URL` 和 `PORTAL_SUPERSET_OIDC_ROLES`。角色配置格式为 `{"portal-superset-editors":["Alpha"]}`。用户名由发行者与主体标识生成，用户角色在每次登录时更新。生产环境使用 HTTPS，同站点的门户和组件可部署在不同子域。
3. 在 Superset 公共入口加载 `superset-proxy.conf.template`，设置 `PORTAL_ORIGIN` 和 `PORTAL_SUPERSET_UPSTREAM`，挂载两个组件会话 JS。在若依系统服务设置 `PORTAL_SUPERSET_LOGIN_PATH=/portal/connect`，执行菜单 SQL 并按需授予 `portal:entry:report-workspace`。
4. 第一次打开「分析报表 → Superset 工作台」时，点击「连接组件会话」。已有 Keycloak 会话会直接完成认证并返回原页签。编辑和数据集管理由 Superset 角色授权，成绩看板继续由专用服务账号签发访客令牌。

本机将 `admin` 加入 `portal-superset-admins`，映射为 Superset `Admin`。浏览器实测可以从若依打开原生看板编辑器。`ry` 未分配 Superset 身份组，门户入口请求及直接原生登录均被拒绝。独立浏览器会话通过访客令牌打开原成绩看板，显示 58 条记录。

## 本机教务验收

| 检查项 | 结果 |
| --- | --- |
| 教务工作流 | 实例 `2` 成功。四个任务均成功，门户中的原生工作流会话可以读取四份任务日志。 |
| Doris 成绩表 | `school_file_demo.ads_student_course_scores` 共 58 行。 |
| OpenMetadata | 资产搜索和成绩表血缘页可在若依页签打开，已核对 `courses`、`scores`、`students`、`teachers` 四条上游关系。 |
| Superset | 已发布本机教务成绩看板，确认在门户页签查询 Doris 并显示 58。实测访客令牌只绑定该看板，有效期五分钟。 |
| 角色权限 | 资产查看账号可读取资产入口。直接请求看板令牌和菜单写入均返回 403。 |
| 登录与退出 | 若依可返回携带完整参数的工作流深链接。退出后原若依令牌返回 401，Keycloak 要求重新登录，OpenMetadata 会话续期返回 401。DolphinScheduler 原生会话退出门户后仍有效，退出该组件需要使用其原生注销。 |

本机 Docker 中 Master 和 Worker 因内存使用率约 87% 进入 `BUSY`。验收环境使用单独的 Compose 覆盖，将两者的内存保护阈值从 80% 调整为 92%，原排队实例随后完成。历史实例 `1` 的日志文件仍在数据卷，但登记的 Worker 地址属于重建前的容器，原生日志 API 无法定位该 Worker。

[DolphinScheduler 3.4.3 OIDC](https://github.com/apache/dolphinscheduler/blob/3.4.3/docs/docs/en/guide/security/oidc-local-environment-setup.md) · [OpenMetadata Keycloak 配置](https://docs.open-metadata.org/v2.1.x/deployment/security/keycloak/docker) · [Superset 看板嵌入](https://superset.apache.org/docs/using-superset/embedding/)
