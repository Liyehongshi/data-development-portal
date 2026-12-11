## ADDED Requirements

### Requirement: 项目内查看工作流定义

门户 MUST 以用户绑定的调度身份查询指定项目的工作流定义，并提供分页、按名搜索和原生项目入口。

#### Scenario: 进入可读项目

- **WHEN** 用户打开已授权项目
- **THEN** 门户显示工作流定义与发布状态，并支持切换到有权访问的运行实例。

### Requirement: 授权创建项目及工作流

门户 MUST 校验创建操作权限，并使用真实 DolphinScheduler API 保存项目与工作流。

#### Scenario: 保存 Shell 工作流

- **WHEN** 具备创建权限的用户在可写项目提交名称、任务名称与脚本
- **THEN** 原生后端生成任务编码，保存带根关系的 Shell 节点，返回下线的工作流定义。

#### Scenario: 访问只读项目

- **WHEN** 用户对原生项目只有读权限
- **THEN** 保存工作流的请求被拒绝。
