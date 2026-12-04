## ADDED Requirements

### Requirement: 组件源码随仓库管理
开发仓库 SHALL 包含 SeaTunnel、DolphinScheduler、OpenMetadata、Superset 和 Doris 的固定版本源码，并保留上游授权信息。

#### Scenario: 获取开发仓库
- **WHEN** 开发者克隆仓库
- **THEN** 可以直接打开各组件的源码以及对应的版本和构建说明

### Requirement: 独立本地启动
开发仓库 SHALL 提供 IDEA 可运行的启动入口，配置本地依赖、门户和业务组件。开发者 MUST 可以让本地构建的组件镜像替换对应的开发服务。

#### Scenario: 启动干净的开发环境
- **WHEN** 开发者从 IDEA 启动本地配置
- **THEN** 服务由仓库内的配置创建，并使用独立的环境和数据卷

#### Scenario: 启动修改后的组件
- **WHEN** 开发者从仓库中的组件源码构建并指定本地制品
- **THEN** 启动入口使用该本地制品运行目标组件
