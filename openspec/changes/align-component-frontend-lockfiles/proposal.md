## Why

DolphinScheduler 的前端锁文件和 Maven 工具链版本不一致。SeaTunnel Engine UI 和门户验收工具使用 npm，额外生成的 pnpm 文件会使本地与构建使用不同的依赖结果。

## What Changes

- 对齐 DolphinScheduler 的 Node、pnpm、Vite 插件和锁文件。
- SeaTunnel Engine UI 与门户验收工具各保留 npm 锁文件。
- 组件前端构建使用冻结安装。

## Capabilities

### New Capabilities

- `component-frontend-lockfiles` 记录组件前端的依赖复现要求。

### Modified Capabilities

无。

## Impact

涉及两个组件前端的源码构建和门户验收依赖。各工作台继续使用原有业务入口。
