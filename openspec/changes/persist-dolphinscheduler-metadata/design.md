## Decisions

- 复用现有 MySQL 持久卷，业务数据存于独立的 `dolphinscheduler` 库。调度器使用单独的元数据库账号和 Connector/J。
- 初始化服务以 3.4.3 上游 SQL 为源，在空库执行加法建表，已存在的库只检查版本和表数量。关闭调度器内置的 schema 初始化。
- 验收先创建项目和工作流，再重复初始化并重建容器，最后通过新的门户会话回读。只清理验收创建的项目和工作流。

## 验收

独立的空 MySQL 实例通过首次及重复初始化检查。当前本地实例通过 `node dev/dolphinscheduler-persistence.e2e.mjs`，重新登录后回读相同的项目编码、工作流编码和 Shell 节点，并清理测试数据。既有 MySQL 项目及工作流保留。
