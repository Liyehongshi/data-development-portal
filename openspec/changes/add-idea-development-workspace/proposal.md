# 本地一体化开发仓库

## Why

将门户和实际使用的组件源码放在同一个仓库中。开发者从 IDEA 可以找到所需源码、启动本地环境，并运行改过的组件版本。

## What Changes

- 纳入 SeaTunnel、DolphinScheduler、OpenMetadata、Superset 和 Doris 的已核对版本，保留上游许可证和构建方式。
- 新建本地开发运行配置，使用独立服务、端口和数据卷。
- 提供组件源码构建入口。保留门户工作台和权限接入。

## Capabilities

### New Capabilities

- `local-component-development`：组件源码、开发启动和版本回溯。

### Modified Capabilities

## Impact

涉及仓库体积、IDEA 运行配置、开发容器和公开仓库的持续集成配置。
