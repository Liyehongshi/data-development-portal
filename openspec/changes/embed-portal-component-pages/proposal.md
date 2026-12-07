# Proposal

## Why

门户的多个入口目前打开组件首页或整套工作台，用户还要在页签内再找组件菜单。

## What Changes

- 将五个组件的常用页面登记为一级分类下的二级菜单。
- 门户页签加载目标页面并收起组件的全局导航，保留页面内的操作。
- 从 DolphinScheduler 项目管理选择项目后，工作流定义和实例菜单继承该项目。

## Capabilities

### New Capabilities

- `embedded-component-pages` 规定门户菜单、目标页面、嵌入布局和项目上下文。

### Modified Capabilities

无。

## Impact

涉及若依菜单、工作台路由、组件会话票据、反向代理配置和本地开发文档。
