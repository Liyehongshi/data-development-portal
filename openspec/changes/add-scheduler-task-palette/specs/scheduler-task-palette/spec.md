## ADDED Requirements

### Requirement: 节点目录和依赖编辑

DAG 编辑器 MUST 在可搜索下拉框中提供锁定版本的全部原生节点类型。

#### Scenario: 选择标准批任务

- **WHEN** 用户选择可在门户配置的类型
- **THEN** 门户允许添加节点并提交表单或原生 JSON，由原生服务验证。

#### Scenario: 删除一条依赖

- **WHEN** 用户在画布选中连线并删除后保存
- **THEN** 该依赖从原生关系中移除，相关节点仍保留。
