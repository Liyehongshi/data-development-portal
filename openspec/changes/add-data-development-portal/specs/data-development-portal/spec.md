## ADDED Requirements

### Requirement: 授权导航和原生页签
门户 MUST 使用若依角色菜单和页签承载已授权的 DolphinScheduler、OpenMetadata 和 Superset 页面。组件 SHALL 校验自己的业务权限。

#### Scenario: 打开授权页签
- **WHEN** 用户点击已授权的二级菜单
- **THEN** 门户在原有布局下显示该菜单配置的业务页面

#### Scenario: 请求未授权入口
- **WHEN** 用户手工构造对未授权入口的请求
- **THEN** 系统服务拒绝该请求

### Requirement: 近期运行和看板授权
门户 SHALL 从限定项目的真实运行记录读取近期结果，并在组件不可用时显示状态。Superset 访客令牌 MUST 依据当前用户对指定看板的授权签发。

#### Scenario: 读取最近工作流
- **WHEN** 有权限的用户打开首页，且调度服务返回记录
- **THEN** 工作台展示状态、时间和实例入口

#### Scenario: 更改报表标识
- **WHEN** 用户尝试获取未授权看板的令牌
- **THEN** 后端拒绝并且不向 Superset 申请令牌

### Requirement: 统一身份与教务验收
若依和需要原生会话的组件 SHALL 使用同一身份服务。初次组件认证后 SHALL 返回目标页签。独立 SeaTunnel Web 页面 SHALL 在部署和身份联调通过后启用。

#### Scenario: 打开教务项目
- **WHEN** 已登录用户首次打开已授权的教务项目
- **THEN** 用户无需再输入密码并能查看真实 DAG、实例和日志

#### Scenario: 完成教务场景
- **WHEN** 教务工作流运行成功且看板已发布
- **THEN** 可以核对 Doris 示例 58 行、OpenMetadata 四条上游血缘及已授权的成绩看板
