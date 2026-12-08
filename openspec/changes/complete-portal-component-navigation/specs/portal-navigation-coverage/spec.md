# Spec Delta

## ADDED Requirements

### Requirement: 数据集成页面与中文界面

门户 SHALL 提供 SeaTunnel Web 的数据源、批量、流式和任务监控页面。门户内的主要同步页 SHALL 使用简体中文的操作和表单标签。

#### Scenario: 浏览器偏好英文
- **WHEN** 浏览器使用英文偏好并通过中文门户进入流式同步
- **THEN** 页面 SHALL 显示中文标题、来源、目标和任务字段

#### Scenario: 英文浏览器独立打开组件
- **WHEN** 用户从英文浏览器独立打开 SeaTunnel Web
- **THEN** 流式同步工作台 SHALL 遵循组件已有的语言偏好

### Requirement: 项目级菜单可选择项目

工作流的项目级入口 SHALL 通过当前用户的组件会话检查项目。没有有效项目时 SHALL 在当前门户页签内给出项目列表。

#### Scenario: 用户打开已失效的项目
- **WHEN** 用户打开项目级菜单且记忆的项目已删除
- **THEN** 用户 SHALL 能在当前入口重新选择项目，不出现原生项目不存在错误

#### Scenario: 项目检查代理脚本缺失
- **WHEN** 项目检查在九秒内没有返回结果
- **THEN** 门户 SHALL 在当前入口打开项目列表

### Requirement: 原生功能菜单覆盖

门户 SHALL 提供工作流定时、资源和数据源等常用入口。数据资产 SHALL 对应 OpenMetadata AI 模式的主页、探索、连接、观测、数据治理、市场、上下文中心和血缘原生页面。

#### Scenario: 用户打开资产血缘或数据质量
- **WHEN** 获授权用户点击对应门户二级菜单
- **THEN** 门户 SHALL 用统一身份以 AI 模式打开对应页面并保留原生操作

#### Scenario: 当前浏览器页签记住了传统模式
- **WHEN** 当前页签已有传统模式偏好并从门户打开任意 OpenMetadata 入口
- **THEN** 门户内嵌页面 SHALL 使用 AI 模式并收起组件的全局导航

### Requirement: 组件会话回跳

原生页面会话失效时，门户 SHALL 恢复已映射的功能入口。Doris 和 SeaTunnel Web SHALL 通过一次性票据打开已配置的本地功能页。

#### Scenario: 用户直接打开已映射的原生页面
- **WHEN** 用户在组件会话缺失时打开已映射的原生路径
- **THEN** 组件代理 SHALL 将用户送回对应门户入口

### Requirement: 部署验收与嵌入兼容性

部署 SHALL 验证目标、菜单权限、组件地址和代理静态文件一致。门户 SHALL 显示组件嵌入外壳与预期不符的告警。默认菜单 SHALL 提供高频入口及打开原生工作台的方式。

#### Scenario: 组件镜像升级后导航结构发生变化
- **WHEN** 内嵌组件完成加载且外壳与适配配置不一致
- **THEN** 门户 SHALL 在工作台显示兼容性告警

#### Scenario: 发布前运行入口验收
- **WHEN** 开发环境运行入口验收
- **THEN** 验收 SHALL 检查代理文件、真实登录及目标页面到达状态
