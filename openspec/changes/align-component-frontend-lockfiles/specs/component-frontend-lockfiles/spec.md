## ADDED Requirements

### Requirement: 组件源码构建使用冻结依赖

DolphinScheduler UI SHALL 使用与 Maven 和 CI 匹配的 pnpm 锁文件。SeaTunnel Engine UI 与门户开发验收工具 SHALL 使用其 npm 锁文件。

#### Scenario: 在干净目录构建组件前端

- **WHEN** 开发者使用项目声明的 Node 和包管理器安装依赖
- **THEN** 冻结安装 SHALL 使用已提交的依赖版本，并能进行生产构建。
