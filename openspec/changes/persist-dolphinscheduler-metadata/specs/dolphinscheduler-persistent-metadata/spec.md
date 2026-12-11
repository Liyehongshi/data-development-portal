## ADDED Requirements

### Requirement: 开发环境调度元数据持久化

本地 DolphinScheduler MUST 使用独立 MySQL 元数据库保存项目、工作流及运行记录。初始化流程 MUST 保护已有的受支持版本元数据。

#### Scenario: 重建调度容器

- **WHEN** 用户创建项目和工作流后重复应用初始化并重建调度器容器
- **THEN** 用户 SHALL 在重新完成门户单点登录后看到原项目、工作流及工作流节点
