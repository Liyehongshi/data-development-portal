## ADDED Requirements

### Requirement: 编排多个 Shell 节点

门户 MUST 支持拖动布局、配置 Shell 节点并连接有向依赖。

#### Scenario: 保存合法工作流

- **WHEN** 有权限的用户保存合法 DAG
- **THEN** DolphinScheduler 保存下线工作流，回读显示节点、脚本、依赖及坐标。

#### Scenario: 拒绝环路

- **WHEN** 节点关系形成环路
- **THEN** 门户和适配 API 拒绝保存。

### Requirement: 读取和编辑现有工作流

门户 MUST 显示已保存的 DAG，且在更新已有定义时保留工作流全局设置与已有节点的其他参数。

#### Scenario: 受保护的工作流

- **WHEN** 定义已上线、包含高级任务或缺少编辑权限
- **THEN** 门户仅提供查看，适配 API 拒绝不支持或未授权的更新。
