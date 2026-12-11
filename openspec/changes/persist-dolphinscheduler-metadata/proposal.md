## Why

本地 DolphinScheduler 默认使用内存 H2，停止容器会丢失项目、工作流与运行记录。

## What Changes

- 使用已有持久化 MySQL 上的独立 DolphinScheduler 元数据库。
- 为新库提供初始化流程，复用当前版本的既有库。
- 通过门户创建工作流，并在重建调度器后复核。

## Capabilities

### New Capabilities

- `dolphinscheduler-persistent-metadata`：本地调度元数据跨容器重建保留。

## Impact

本地 Compose、DolphinScheduler 镜像驱动与开发验收说明。
