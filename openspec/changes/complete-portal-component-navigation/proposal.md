# Proposal

## Why

门户已拆分组件导航，但 SeaTunnel Web 部分页面仍显示英文，DolphinScheduler 的项目级入口可能打开不存在的项目，OpenMetadata 只接入了少数功能。

## What Changes

- 补齐数据集成常用页面及中文界面。
- 在项目级入口直接选择项目，并对失效项目回退到项目列表。
- 补齐原生工作流资源入口，并按部署版本的 OpenMetadata AI 模式导航登记资产页面。
- 门户内嵌 OpenMetadata 在应用加载前固定使用 AI 模式。

## Capabilities

### New Capabilities

- `portal-navigation-coverage` 记录二级菜单覆盖、项目选择及页面语言要求。

### Modified Capabilities

无。

## Impact

涉及门户菜单、工作台项目流程、DolphinScheduler 代理、SeaTunnel Web 界面和 OpenMetadata 目标登记。
