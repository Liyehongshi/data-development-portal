# 数据开发平台门户部署

前端在 `RuoYi-Cloud-Vue3`，认证服务、网关和门户接口在 `RuoYi-Cloud`。门户沿用若依动态菜单、页签、用户和角色管理。

## 若依

1. 启动若依、MySQL、Redis 和 Nacos。构建时包含 `ruoyi-auth`、`ruoyi-gateway` 和 `ruoyi-modules/ruoyi-system`。
2. 在系统服务启动前，将生成的 `sql/data-portal-menu.sql` 应用到若依系统库。脚本配置五个一级入口，保留历史链接，并将已有有效子菜单的角色关联到相应入口。长期调整在 `targets.json` 完成，再运行 `node dev/portal-catalog.mjs` 同步配置。升级后用户应重新登录以刷新菜单授权。
3. 为系统服务加载 `system-portal.yml`，为认证服务加载 `auth-portal.yml`。可使用 `--spring.config.additional-location=file:/path/to/config.yml`，也可将对应配置放入 Nacos 的服务配置。部署环境通过环境变量或密钥管理提供凭据。
4. 在「菜单管理」将组件路径设为 `portal/workspace/index`，路由参数可以填写 `{"target":"scheduler-projects"}`，权限字符对应为 `portal:entry:scheduler-projects`。目标标识在系统服务配置的 `data-portal.targets` 中定义。首页工作流查询使用 `portal:entry:scheduler-runs` 权限。

启动时，系统服务检查目标对应的菜单、`portal:entry:*`、组件源地址及登录路径。修改入口清单后可运行 `node dev/portal-catalog.mjs --check` 检查生成文件。非超级管理员通过「角色管理」逐项授予入口及其父菜单，并按照组件实际职责绑定最小权限账号。[授权矩阵](authorization-matrix.md)

开发环境自带组件管理员绑定。生产应为 Doris 查询人员使用只具备所需库表权限的独立账号，并将服务监控、数据源配置和组件管理权限授予承担相应职责的人。

## 统一身份

为若依、DolphinScheduler 和 OpenMetadata 在同一身份服务中分别建立机密客户端。若依回调使用实际门户 API 前缀，例如 `https://portal.example.com/prod-api/auth/login/oauth2/code/portal`。在 `portal-oidc.users` 中用身份服务的 `sub` 关联已存在的若依用户名。设置 `PORTAL_OIDC_ENABLED=true`。需要统一身份作为唯一入口时再设置 `PORTAL_OIDC_REQUIRED=true`。配置身份服务注销地址和已登记的返回地址。

生产环境使用 HTTPS。门户与组件使用独立的主机名，由组件反向代理允许指定的门户源嵌入。认证服务横向部署时需让 OIDC 发起请求与回调命中同一认证实例，或配置共享 Servlet 会话。

## 数据组件

- **DolphinScheduler 3.4.3** 使用 `dolphinscheduler-oidc.yml` 配置原生 OIDC，按正确的 `preferred_username` 预建用户并授权可访问的项目。`dolphinscheduler-proxy.conf.template` 提供原生工作台与 `/portal/connect`。给代理挂上 `component-start.js`、`component-return.js`、`scheduler-project-check.js`、`component-embedded.css` 四个文件（见下面的挂载清单）。首页只读令牌应属于仅可读指定项目的账号，项目编号和令牌由 `PORTAL_SCHEDULER_*` 配置提供。
- **OpenMetadata 2.1.1** 使用 Keycloak 的机密客户端与授权码模式。登记 `/callback`，配置服务账号的原有 JWT 公钥及 IdP JWKS，并在启用后复测 Airflow 采集及血缘采集器。反向代理使用 `openmetadata-proxy.conf.template`，挂载 `component-start.js`、`component-return.js`、`openmetadata-embedded-mode.js`、`component-embedded.css`。将实际表 FQN 对应的详情和血缘路径配置到 `PORTAL_METADATA_SCORES_PATH` 和 `PORTAL_METADATA_LINEAGE_PATH`。门户内嵌页在应用启动前将 `omAppMode` 设为 AI 模式，并由门户接管全局导航。
- **Superset 6.1.0** 通过 `superset_portal_config.py` 扩展现有配置，启用嵌入并设置独立签名密钥和访客角色。发布看板，在其嵌入配置中限制门户源。将嵌入 UUID 配到 `PORTAL_SUPERSET_SCORES_DASHBOARD_ID`。令牌服务账号在 `SecurityRestApi` 上需要 `can_read` 和 `can_grant_guest_token`，分别用于读取 CSRF 令牌和签发五分钟访客令牌。多看板各使用独立目标标识和菜单权限。涉及行级隔离时配置 Superset 的数据集 RLS，并按用户验证可见数据。
- **Doris** 的 SQL 查询、集群信息和查询分析加载 FE 的原生功能页面。使用 `doris-proxy.conf.template` 将公共入口接到私有 FE 和系统服务，挂载 `doris-session.html`、`doris-session.js`、`component-return.js` 和 `component-embedded.css`。将 `PORTAL_DORIS_ORIGIN` 和 `PORTAL_DORIS_LOGIN_PATH=/portal/session` 配到系统服务。系统服务使用 `PORTAL_DORIS_API_ORIGIN` 连接 FE，并检查 `PORTAL_DORIS_PORTAL_ORIGIN`。代理和系统服务共用 `PORTAL_DORIS_SERVICE_KEY`。在 `data-portal.doris.users` 下以若依用户 ID 为键绑定预建的 Doris 账号和密码，凭据通过运行环境提供。角色管理按二级入口分配权限，业务操作继续由 Doris 账号授权。
- **SeaTunnel Web** 使用 `dev/images/seatunnel-web-proxy.conf.template` 作为公共入口，模板提供 `PORTAL_ORIGIN`，默认解析后端服务名 `seatunnel-web-api:9527`。门户侧的 `seatunnel.portal.*` 配置（`origin`、`service-key`、`exchange-url`）由 `SEATUNNEL_PORTAL_*` 环境变量注入，登录票据交换回到系统服务的 `/portal/seatunnel/exchange`。
- **Airflow 与 SeaTunnel** 可作为独立服务运行。Airflow 执行 OpenMetadata 采集。SeaTunnel 支持在原生工作台查看引擎任务。 [本地开发说明](../../../dev/README.md)

DolphinScheduler、OpenMetadata 和 Superset 通过 `/portal/connect` 自动复用 Keycloak 会话，原生回调完成后返回门户原路由并加载工作台。组件令牌由组件管理。为了让浏览器在门户页签里保留组件会话，使用同站点的门户和组件子域。

## 代理环境变量与静态文件

本目录下的 `*-proxy.conf.template` 都以模板方式挂载到 `/etc/nginx/templates/default.conf.template`，由 nginx 官方镜像的入口脚本用 `envsubst` 生成 `/etc/nginx/conf.d/default.conf`。直接把模板挂进 `conf.d/` 不会替换变量，nginx 会在启动时报未知变量。每个代理需要：

每个代理将本目录挂到 `/etc/nginx/portal`，供公共片段和生成的回跳映射使用。把 `component-return.js`、`component-embedded.css`、`component-embed-check.js` 和 `portal-target-routes.js` 挂到各代理的 `/usr/share/nginx/html/`。

| 模板 | 环境变量 | 额外需要挂到 `/usr/share/nginx/html/` 的文件 |
| --- | --- | --- |
| `dolphinscheduler-proxy.conf.template` | `PORTAL_ORIGIN`、`PORTAL_DS_UPSTREAM` | `component-start.js`、`scheduler-project-check.js` |
| `openmetadata-proxy.conf.template` | `PORTAL_ORIGIN`、`PORTAL_OM_UPSTREAM` | `component-start.js`、`openmetadata-embedded-mode.js` |
| `superset-proxy.conf.template` | `PORTAL_ORIGIN`、`PORTAL_SUPERSET_UPSTREAM` | `component-start.js` |
| `doris-proxy.conf.template` | `PORTAL_ORIGIN`、`PORTAL_DORIS_UPSTREAM`、`PORTAL_SYSTEM_UPSTREAM`、`PORTAL_DORIS_SERVICE_KEY` | `doris-session.html`、`doris-session.js` |
| `dev/images/seatunnel-web-proxy.conf.template` | `PORTAL_ORIGIN` | 共用文件即可 |

组件默认入口和已登记的原生路径由 `targets.json` 生成回跳配置。DolphinScheduler 会携带项目编号及可识别的运行实例编号。

部署后访问 DolphinScheduler 的 `/portal/project-check.js` 和 OpenMetadata 的 `/portal/embedded-mode.js`，确认代理返回 JavaScript。项目检查九秒内未完成时，门户会显示项目列表。门户内嵌 OpenMetadata 固定为 AI 模式，账号区保留个人菜单和收件箱。模式选择与记忆选项在独立工作台上可用。

`sub_filter` 只在明文上生效。Superset 的嵌入文档请求使用明文上游响应，其他请求转发浏览器的 `Accept-Encoding`。公共页面片段同时声明 CSP 和 `Vary`，允许组件同源页面及门户嵌入。自检脚本沿用上游 `script-src` 的响应 nonce。认证回调页使用独立规则。

| 组件 | 本项目使用的嵌入方式 |
| --- | --- |
| DolphinScheduler | 原生工作台 iframe，CSS 将主导航移到左侧，保留项目侧栏 |
| SeaTunnel Web | 原生工作台 iframe，沿用原生左栏并隐藏品牌和重复页头 |
| Doris | 原生 FE 页面 iframe，CSS 将主导航移到左侧，保留 SQL 编辑器和库表浏览 |
| OpenMetadata | 使用组件原生 AI 左栏，隐藏品牌和模式切换控件 |
| Superset | 原生站点 iframe，CSS 将导航移到左侧。已有独立看板继续使用官方 Embedded SDK 和 Guest Token |

内嵌页启动时检查外壳结构和实际样式。出现不匹配时，工作台顶部显示告警，并提供「打开原生工作台」入口。开发 Compose 可运行 `node dev/local.mjs verify --files` 检查代理的挂载文件，`node dev/local.mjs verify` 验收登录与页面进入状态。

## 升级注意

组件票据和会话用 `StringRedisTemplate` 写入 Redis。票据通过 Redis 6.2 起提供的 `GETDEL` 一次性消费。读取端兼容上一版封装成 JSON 字符串的值，无法识别的值按会话失效处理。旧键按原有过期时间回收。Doris 和 SeaTunnel Web 的票据目标使用具体的本地路径。DolphinScheduler 通过选定项目解析其原生路径中的 `{project}`。

## Superset 原生工作台

1. 用 `superset-oidc.Dockerfile` 基于带 Doris 驱动的镜像构建 Superset。为其在同一 Keycloak Realm 注册机密 OIDC 客户端，启用授权码和 S256 PKCE，登记回调 `https://<Superset 地址>/oauth-authorized/keycloak`。通过组映射器在 UserInfo 返回 `groups`。
2. 设置 `PORTAL_SUPERSET_OIDC_ISSUER`、`PORTAL_SUPERSET_OIDC_CLIENT_ID`、`PORTAL_SUPERSET_OIDC_CLIENT_SECRET`、`PORTAL_SUPERSET_PUBLIC_URL` 和 `PORTAL_SUPERSET_OIDC_ROLES`。角色配置格式为 `{"portal-superset-editors":["Alpha"]}`。用户名由发行者与主体标识生成，用户角色在每次登录时更新。生产环境使用 HTTPS，同站点的门户和组件可部署在不同子域。
3. 在 Superset 公共入口加载 `superset-proxy.conf.template`，设置 `PORTAL_ORIGIN` 和 `PORTAL_SUPERSET_UPSTREAM`，挂载 `component-start.js`、`component-return.js` 和 `component-embedded.css`。在若依系统服务设置 `PORTAL_SUPERSET_LOGIN_PATH=/portal/connect`，执行菜单 SQL 并按需授予 `portal:entry:report-workspace`。
4. 从「分析报表」打开看板管理、图表管理或数据集管理。已有 Keycloak 会话会自动完成认证并返回原页签。编辑和数据集管理由 Superset 角色授权，嵌入看板由专用服务账号签发访客令牌。

[DolphinScheduler 3.4.3 OIDC](https://github.com/apache/dolphinscheduler/blob/3.4.3/docs/docs/en/guide/security/oidc-local-environment-setup.md) · [OpenMetadata Keycloak 配置](https://docs.open-metadata.org/v2.1.x/deployment/security/keycloak/docker) · [Superset 看板嵌入](https://superset.apache.org/docs/using-superset/embedding/)
