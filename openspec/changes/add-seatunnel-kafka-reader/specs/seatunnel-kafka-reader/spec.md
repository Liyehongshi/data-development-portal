# Spec Delta

## Purpose

让数据开发人员在统一认证后的 SeaTunnel Web 中登记现有 Kafka 服务、选择 Topic 并查看消息，同时为 SeaTunnel 引擎生成可用于调试的读取配置。

## ADDED Requirements

### Requirement: Kafka 数据源管理

SeaTunnel Web SHALL 在数据源管理的新增和类型筛选菜单中提供 Kafka，允许保存 Broker 地址、选择 PLAINTEXT 或 SSL 并检测 Kafka 连通性。未保存连接协议的旧记录 SHALL 使用 PLAINTEXT。

#### Scenario: 保存可连接的 Kafka
- **WHEN** 用户登记 Kafka Broker 地址并测试连接
- **THEN** 工作台 SHALL 通过 Kafka 协议验证连接，保存后可重新打开该数据源

#### Scenario: 查看连接器安装方式
- **WHEN** 用户打开 Kafka 数据源表单
- **THEN** 工作台 SHALL 说明工作台自带客户端，默认开发镜像在构建时自动安装 Kafka 连接器

### Requirement: 只读访问 Kafka 消息

工作台 SHALL 从已保存的 Kafka 数据源列出 Topic 并预览最多 20 条文本消息。预览 MUST 不提交消费位点或修改 Kafka 中的数据。工作台 SHALL 能为选定 Topic 生成 SeaTunnel Kafka 源配置。

#### Scenario: 查看 Topic 消息
- **WHEN** 用户从数据源管理或流式同步选择 Kafka 数据源和 Topic
- **THEN** 工作台 SHALL 显示可用消息，空 Topic 应显示空结果

#### Scenario: 从来源下拉菜单打开 Kafka 读取
- **WHEN** 用户在流式同步的来源下拉菜单选择 Kafka 并点击读取
- **THEN** 工作台 SHALL 直接打开 Kafka 读取窗口并使用数据源保存的连接协议生成引擎配置

#### Scenario: 使用开发引擎读取
- **WHEN** 使用默认开发镜像和工作台生成的配置读取已有 Topic
- **THEN** SeaTunnel SHALL 加载 Kafka 连接器并从该 Topic 消费数据
