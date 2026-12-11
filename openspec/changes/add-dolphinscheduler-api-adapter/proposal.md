## Why

原生 OIDC 可以读取项目，现有若依项目接口的共享服务 Token 已被 DolphinScheduler 拒绝。自主页面需要可验证的逐用户身份与精确的长整数契约。

## What Changes

- 在 System 模块建立受控 `/portal/dolphinscheduler` 适配层，从已验证的项目和实例读取开始。
- 使用若依权限、逐用户原生身份绑定和 DolphinScheduler 资源权限，统一错误与分页响应。
- 在 Java 侧读取原生长整数，向浏览器输出十进制字符串。

## Capabilities

### New Capabilities

- `dolphinscheduler-api-adapter`: 自主前端访问 DolphinScheduler 的受控接口。

### Modified Capabilities

无。

## Impact

影响 `ruoyi-system`、本地部署配置和后续自主页面。DolphinScheduler 元数据库和调度引擎继续提供原生业务行为。
