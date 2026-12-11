# DolphinScheduler 3.4.3 审计摘要

| 指标 | 结果 |
| --- | --- |
| Controller | 35 |
| 源码 HTTP Operation | 238 |
| OpenAPI HTTP Operation | 238 |
| Method/Path 匹配 | 238/238 |
| 原生 UI Service 函数 | 222 |
| UI Service 已映射 | 219 |
| UI Service 未映射 | 3 |
| 原生路由 | 53 |
| 任务插件/逻辑任务 | 37 |
| 参数契约差异 | 41 |
| 真实只读调用验证 | 2 |

## 结论

- 当前完成源码接口、运行 OpenAPI Method/Path 和原生 UI 静态关系审计。
- 当前未证明 238 个接口均已完成鉴权业务调用；后续 Change 必须使用专用测试项目逐项升级状态。
- 门户当前覆盖见下表。接口与路由总数包含管理、监控和任务插件等功能域。

## 工作流开发对照

| 功能域 | 原生控制台及接口 | 门户当前覆盖 |
| --- | --- | --- |
| 项目 | 项目页经 `GET /projects` 分页与搜索，经 `POST /projects` 创建，另有编辑、删除与 Worker Group 授权 | 项目分页、搜索、新建和进入项目。编辑、删除与授权在原生工作台操作 |
| 工作流定义 | `GET /projects/{projectCode}/workflow-definition` 返回定义、版本和调度发布状态。定义页提供编辑、批量复制与移动、导入导出、版本历史、发布与运行 | 项目内支持定义分页、搜索、DAG 编辑、上线、下线、手动运行和删除。批量复制移动、导入导出和版本历史在右上角原生项目工作台 |
| 创建与 DAG | 设计器先调用 `task-definition/gen-task-codes`，再将节点、依赖、位置、全局参数等通过 `POST /projects/{projectCode}/workflow-definition` 保存 | 门户提供全部 37 种节点目录、五种任务表单、标准批任务原生 JSON 和画布连线删除。需要专用编排规则的类型由原生设计器配置 |
| 调度和实例 | `SchedulerController` 提供 Cron 预览、调度配置与上下线。原生实例页支持详情、重跑、补数、暂停与停止 | 门户提供项目定时列表和管理操作，以及实例详情 DAG、编辑、重跑、重跑失败任务、暂停、恢复、停止和删除。补数及实例甘特图在原生项目工作台 |
| 项目设置和平台管理 | 项目参数、项目偏好、血缘、任务组、资源、数据源、安全中心和监控 | 由原生控制台提供 |

来源见 [原生页面与 UI Service](./FEATURE-MATRIX.md)、[DAG 保存契约](./DATA-MODEL-AND-DAG.md) 和 [Controller 接口清单](./API-INVENTORY.md)。
