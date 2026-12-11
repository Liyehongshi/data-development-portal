# Proposal

## Why

门户的「数据查询 → SQL 查询」在若依页签内加载 Doris FE 的原生 Playground。常用查数需要在门户内统一完成库表浏览、SQL 编辑和结果查看，并沿用既有的若依入口授权及 Doris 逐用户授权。

## What Changes

- 在若依 Vue3 中提供自研只读 SQL 工作台，首期覆盖 Catalog/库表导航、字段结构、限量预览、单条查询和 EXPLAIN、结果查看及 CSV 导出。
- 在若依系统服务增加面向工作台的窄接口，以门户用户绑定的 Doris 账号执行查询并记录审计。查询历史、草稿持久化、主动取消和管理功能另列后续阶段。
- 并行提供自研入口与原生控制台。通过真实权限与浏览器验收后切换默认页，并验证已有环境菜单升级和入口回滚。

## Capabilities

### New Capabilities

- `doris-portal-workbench` 覆盖门户内查数、查询契约、逐用户授权、执行约束及入口切换。

### Modified Capabilities

## Impact

涉及 `RuoYi-Cloud-Vue3` 的工作台和 API 封装、`ruoyi-system` 的 Doris 绑定与查询适配、生成式门户菜单和测试。沿用 Doris FE/BE 3.0.8 和既有原生票据链路。首期计划通过 Doris MySQL 协议接入，前端按需加载 Monaco，首期数据模型限于查询请求、结果及审计事件。
