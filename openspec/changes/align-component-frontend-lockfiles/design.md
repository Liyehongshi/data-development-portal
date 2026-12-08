## Context

DolphinScheduler 源码已使用 Vite 6，Maven 和分项目 CI 仍配置旧的 Node 与 pnpm。SeaTunnel Engine UI 原有 npm 锁已记录依赖版本。

## Decisions

- DolphinScheduler 的 Maven 和前端 CI 使用 Node.js 24.18.1 与 pnpm 10.34.0 冻结安装，并只运行构建所需的依赖脚本。Vue、Pinia 和 Vue Router 保持在彼此兼容的版本范围，Vite 插件对齐现有的 Vite 6。
- SeaTunnel Engine UI 和门户验收工具使用 npm 11.16.0 与 `npm ci`。Cypress 二进制由端到端测试环境安装。
- 用隔离目录执行两个组件的生产构建，避免开发机已有依赖掩盖问题。
