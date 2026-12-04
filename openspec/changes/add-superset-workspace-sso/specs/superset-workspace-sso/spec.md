## ADDED Requirements

### Requirement: Superset 工作台统一身份
获授权用户 SHALL 在若依页签进入原生 Superset 工作台。统一身份有效时无需再次输入密码，Superset MUST 根据身份组授予业务角色。

#### Scenario: 已授权用户进入工作台
- **WHEN** 具有门户菜单和 Superset 身份组的用户打开工作台
- **THEN** 用户回到原页签并可使用 Superset 角色允许的功能

#### Scenario: 没有 Superset 身份组
- **WHEN** 没有任何允许组的用户直接请求原生登录
- **THEN** Superset 拒绝建立原生会话

### Requirement: 成绩看板保持可用
已有成绩看板 SHALL 继续通过独立的短期访客令牌在门户显示。

#### Scenario: 工作台单点登录已启用
- **WHEN** 有成绩看板权限的用户打开看板
- **THEN** SDK 使用限定看板的令牌加载成绩报表
