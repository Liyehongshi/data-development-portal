# Spec Delta

## ADDED Requirements

### Requirement: 数据集成页面与中文界面

门户 SHALL 提供 SeaTunnel Web 的数据源、批量、流式和任务监控页面。门户内的主要同步页 SHALL 使用简体中文的操作和表单标签。

#### Scenario: 浏览器偏好英文
- **WHEN** 浏览器使用英文偏好并通过中文门户进入流式同步
- **THEN** 页面 SHALL 显示中文标题、来源、目标和任务字段

### Requirement: 项目级菜单可选择项目

工作流的项目级入口 SHALL 通过当前用户的组件会话检查项目。没有有效项目时 SHALL 在当前门户页签内给出项目列表。

#### Scenario: 用户打开已失效的项目
- **WHEN** 用户打开项目级菜单且记忆的项目已删除
- **THEN** 用户 SHALL 能在当前入口重新选择项目，不出现原生项目不存在错误

### Requirement: 原生功能菜单覆盖

门户 SHALL 提供工作流定时、资源和数据源等常用入口，并为 OpenMetadata 的门户资产、血缘、观测、洞察、数据市场、治理和上下文中心配置原生功能页。

#### Scenario: 用户打开资产血缘或数据质量
- **WHEN** 获授权用户点击对应门户二级菜单
- **THEN** 门户 SHALL 用统一身份打开 OpenMetadata 的对应页面并保留原生操作
