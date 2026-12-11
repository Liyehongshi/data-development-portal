## ADDED Requirements

### Requirement: 门户管理工作流生命周期

门户 MUST 使用原生 API 执行编辑、发布、运行和删除，并检查对应操作权限。

#### Scenario: 已上线的工作流

- **WHEN** 用户需要修改一个已上线的工作流
- **THEN** 门户提供下线操作，下线后可以编辑受支持的 DAG。

#### Scenario: 手动运行与删除

- **WHEN** 用户提交已上线工作流的运行请求，或确认删除已下线且没有活动实例的工作流
- **THEN** 门户分别显示受理实例编号，或确认原生删除结果并刷新列表。

### Requirement: 原生定时管理

门户 MUST 使用 DolphinScheduler 管理工作流 Cron 和状态。

#### Scenario: 新增定时

- **WHEN** 用户为已上线的工作流配置 Cron、时区和起止时间
- **THEN** 门户可以预览触发时间、保存下线配置和独立启用定时。
