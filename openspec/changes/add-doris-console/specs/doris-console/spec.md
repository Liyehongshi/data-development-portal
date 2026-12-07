# Spec Delta

## Purpose

让有权限的用户通过统一门户访问 Doris FE 原生控制台。

## ADDED Requirements

### Requirement: 门户内访问 Doris 控制台

门户 SHALL 提供「数据查询 → Doris 控制台」，加载浏览器可访问的 Doris FE 控制台源地址。门户 MUST 检查 `portal:entry:doris-console` 权限。

#### Scenario: 管理员打开控制台
- **WHEN** 具有入口权限的用户从菜单打开 Doris 控制台
- **THEN** 门户 SHALL 在当前页签内加载 FE 的原生控制台，并由 Doris 认证其操作账号

#### Scenario: 访问需要授权
- **WHEN** 未登录门户的浏览器请求 Doris 入口配置
- **THEN** 门户 SHALL 拒绝该请求

### Requirement: 本地配置与已有数据库升级

完整开发环境 SHALL 配置与 Doris FE HTTP 端口对应的浏览器地址。门户菜单脚本 SHALL 支持初始化和重复执行。

#### Scenario: 将入口应用到已有环境
- **WHEN** 已有环境重新执行更新后的门户菜单脚本并加载完整开发配置
- **THEN** 管理员 SHALL 能看到 Doris 控制台入口，重复执行后仍有一项入口
