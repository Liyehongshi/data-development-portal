# Proposal

## Why

SeaTunnel Web 的数据源管理目前仅列出 JDBC 数据库。需要从 Kafka Topic 读取数据的用户无法在工作台登记 Kafka 连接和查看消息。

## What Changes

- 在数据源管理的新增和类型筛选菜单中提供 Kafka，支持保存 Broker 地址、连接协议并测试连通性。
- 流式同步的来源下拉菜单提供 Kafka，选择后可直接打开读取窗口。
- 从数据源管理与流式同步进入同一个读取窗口，选择 Topic 后预览文本消息，或生成 SeaTunnel 读取配置。
- 默认开发引擎安装与 SeaTunnel 同版本的 Kafka 连接器。由用户选择所连接的 Kafka 服务。

## Capabilities

### New Capabilities

- `seatunnel-kafka-reader` 记录 Kafka 数据源管理和只读消息访问。

### Modified Capabilities

无。

## Impact

涉及 SeaTunnel Web 的数据源表单、Kafka 读取接口、流式同步入口和开发镜像。
