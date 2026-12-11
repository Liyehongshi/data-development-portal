## ADDED Requirements

### Requirement: 多类型工作流节点

门户 MUST 支持 Shell、Python、HTTP、SQL 和 SeaTunnel 引擎内联配置节点的混合编排，并使用各自的原生任务参数保存。

#### Scenario: 编排 SQL 节点

- **WHEN** 用户选择数据库类型和可见数据源并输入 SQL
- **THEN** 保存沿用原生数据源授权，回读显示原数据源与语句。
