# Spec Delta

## ADDED Requirements

### Requirement: 二级菜单访问组件功能

门户 SHALL 在数据集成、工作流开发、数据查询、数据资产和分析报表下提供指向原生功能页面的二级菜单。

#### Scenario: 打开项目管理
- **WHEN** 有权限的用户点击「工作流开发 → 项目管理」
- **THEN** 门户 SHALL 在页签内加载 DolphinScheduler 项目列表，表格和项目操作可用

#### Scenario: 继承项目上下文
- **WHEN** 用户通过项目管理打开某项目，并点击工作流定义、运行实例或任务实例
- **THEN** 门户 SHALL 打开该项目的对应页面

### Requirement: 在门户内使用精简的原生页面

门户内的组件页面 SHALL 收起组件全局导航，并保留目标功能需要的本地操作。原生地址直接打开时 SHALL 保持原有布局。

#### Scenario: 查看页签和原生工作台
- **WHEN** 用户分别在门户页签和原生地址打开已登录的组件页面
- **THEN** 门户页签 SHALL 只展示功能页面所需内容，原生地址继续显示全局导航

### Requirement: 统一身份下打开目标页面

组件页面 SHALL 复用统一身份认证，按入口和组件权限打开指定功能。Doris 和 SeaTunnel Web 的门户票据 MUST 由服务端解析已登记的目标路径。

#### Scenario: 登录后从菜单进入成员页面
- **WHEN** 用户在门户打开批量同步、SQL 查询或看板管理
- **THEN** 浏览器 SHALL 在完成认证后到达该菜单指定的功能页面
