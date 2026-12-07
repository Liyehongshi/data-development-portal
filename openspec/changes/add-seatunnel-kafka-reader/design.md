# Design

## Context

现有数据源表单由后端返回配置字段，JDBC 插件负责数据库连接与元数据。流式任务编辑器现有模型面向表同步。Kafka 使用 Broker、Topic 和分区位点。

## Goals / Non-Goals

- 从数据源页和流式同步页使用同一个 Kafka 读取窗口。
- 保持读取入口独立于现有 JDBC 流式任务的调度和执行模型。开发环境只增加将用户提供的 Kafka 服务作为来源的能力。

## Decisions

- 保留数据源表和现有新增、编辑、连接测试接口，Kafka 分支使用 Kafka Admin 和 Consumer 客户端。表单支持 PLAINTEXT 与 SSL，旧记录使用 PLAINTEXT。SSL 使用工作台后端和引擎各自的 Java 信任库验证 Broker 证书。
- 新增和数据源管理的类型筛选共用类型配置。流式同步选择 Kafka 来源后直接进入读取窗口。工作台表单说明默认开发镜像的连接器安装方式。
- 预览使用手动分区分配与消息数量、等待时间和显示大小上限。Kafka Consumer 不自动提交位点，也不加入业务消费组。
- 读取窗口通过已保存的数据源和所选 Topic 生成 Kafka Source 和 Console Sink 的示例配置。引擎任务使用独立消费组，按检查点提交该组位点。开发镜像用 SeaTunnel 自带脚本安装同版本连接器。

## Risks / Trade-offs

- 控制台输出适合验证链路，业务流水线仍需按用途选择下游。
- Broker 宣告的地址需要能从 Web 后端与 SeaTunnel 容器访问。预览超时或无法连接时，界面返回连接或读取错误。
