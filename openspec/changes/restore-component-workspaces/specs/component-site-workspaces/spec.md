## ADDED Requirements

### Requirement: 五个一级菜单直达组件整站

门户 SHALL 将数据集成、工作流开发、数据查询、数据资产、分析报表分别映射到 SeaTunnel Web、DolphinScheduler、Doris、OpenMetadata、Superset。

#### Scenario: 已登录用户打开一级入口

- **WHEN** 用户点击已获授权的组件一级菜单
- **THEN** 门户 SHALL 使用统一会话打开该站点，用户可通过站点左栏切换页面。

### Requirement: 嵌入态统一左侧导航

组件工作台 SHALL 在左侧显示可用的站点主导航，隐藏组件品牌展示。OpenMetadata 工作台 SHALL 使用 AI 模式。

#### Scenario: 打开数据资产

- **WHEN** OpenMetadata 在门户工作台启动
- **THEN** AI 模式的左栏 SHALL 显示，品牌和模式切换控件 SHALL 隐藏。

#### Scenario: 用户已有经典模式偏好

- **WHEN** 用户以经典模式的历史偏好打开门户内的 OpenMetadata
- **THEN** 工作台 SHALL 仍以 AI 模式启动。展开或折叠侧栏时，账号区域 SHALL 提供原有账号与收件箱操作，界面模式选择和记住模式的控件 SHALL 隐藏。

#### Scenario: 打开工作流开发

- **WHEN** DolphinScheduler 在门户工作台启动
- **THEN** 原生导航和设置控件 SHALL 紧凑排列在左栏，语言、时区和账号菜单仍可操作。
