# Spec Delta

## ADDED Requirements

### Requirement: 数据查询入口顺序

门户默认菜单 SHALL 将「数据查询」放在「数据资产」前。

#### Scenario: 初始化和更新菜单
- **WHEN** 执行门户菜单初始化或更新脚本
- **THEN** 使用默认排序的菜单应显示「数据查询」在「数据资产」前

### Requirement: 从门户自动建立组件会话

通过统一身份登录且获授权的用户打开组件工作台时，门户 SHALL 尝试自动建立会话。组件登录流程 MUST 使用中央身份会话或经门户授权的短期票据。

#### Scenario: 使用现有统一身份会话
- **WHEN** 用户通过 Keycloak 登录门户后打开 DolphinScheduler、OpenMetadata、Superset 或 SeaTunnel Web
- **THEN** 门户 SHALL 载入相应工作台，组件流程不要求再次输入账号密码

#### Scenario: 组件连接无法完成
- **WHEN** 组件授权失败或会话未能建立
- **THEN** 工作台 SHALL 提供可重试的状态

### Requirement: Doris 按绑定账号建立会话

Doris 控制台 SHALL 为已通过统一身份认证且具备入口权限的用户按绑定的 Doris 账号建立会话。Doris 凭据 MUST 留在服务端。

#### Scenario: 用户打开已绑定的 Doris 控制台
- **WHEN** 绑定用户在门户打开 Doris 控制台
- **THEN** 代理 SHALL 在门户页签内加载已登录的原生控制台

#### Scenario: 门户身份不可用
- **WHEN** 门户会话失效或用户未获授权
- **THEN** 代理 MUST 拒绝签发或继续使用 Doris 控制台会话
