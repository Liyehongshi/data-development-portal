# 门户授权矩阵

此表从入口清单生成。授予一级入口时同时选中对应的目录和入口菜单。组件账号只授予所需操作权限。受权用户仍可访问已隐藏的历史链接。

| 若依权限 | 入口 | 组件侧权限 | 建议授予 |
| --- | --- | --- | --- |
| `portal:entry:scheduler-projects` | 工作流开发 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:seatunnel-home` | 数据集成 | 绑定可用的 SeaTunnel Web 用户并授予对应操作权限 | 数据集成人员 |
| `portal:entry:doris-workbench` | SQL 工作台 | 为门户用户配置独立只读 Doris 账号 | 获准访问数据的查询人员 |
| `portal:entry:doris-console` | 原生控制台 | 绑定独立 Doris 账号，仅授予所需库表和操作权限 | 获准访问数据的查询人员 |

## 操作权限

以下权限分别控制目录读取、SQL 执行及组件的业务操作。在角色管理中按需授予。

| 若依权限 | 入口 | 操作范围 | 建议授予 |
| --- | --- | --- | --- |
| `portal:entry:scheduler-runs` | 工作流开发 | 历史运行实例兼容入口 | 工作流开发人员 |
| `scheduler:project:create` | 工作流开发 | 创建 DolphinScheduler 项目 | 工作流开发人员 |
| `scheduler:task:log` | 工作流开发 | 分段读取 DolphinScheduler 任务日志 | 工作流开发人员 |
| `scheduler:resource:list` | 工作流开发 | 下载当前租户资源根目录中的文件 | 工作流开发人员 |
| `scheduler:resource:manage` | 工作流开发 | 上传文件到当前租户资源根目录 | 工作流开发人员 |
| `scheduler:workflow:create` | 工作流开发 | 在有写权限的项目创建 DolphinScheduler 工作流 | 工作流开发人员 |
| `scheduler:workflow:edit` | 工作流开发 | 在有写权限的项目编辑 DolphinScheduler 下线工作流 | 工作流开发人员 |
| `scheduler:workflow:publish` | 工作流开发 | 上线或下线工作流 | 工作流开发人员 |
| `scheduler:workflow:run` | 工作流开发 | 提交手动运行 | 工作流开发人员 |
| `scheduler:workflow:delete` | 工作流开发 | 删除下线工作流及原生关联记录 | 工作流开发人员 |
| `scheduler:workflow:schedule` | 工作流开发 | 预览、保存、上线、下线和删除定时 | 工作流开发人员 |
| `scheduler:workflow:copy` | 工作流开发 | 在项目内复制工作流定义 | 工作流开发人员 |
| `scheduler:instance:edit` | 工作流开发 | 编辑已结束实例的 DAG 版本 | 工作流开发人员 |
| `scheduler:instance:control` | 工作流开发 | 重跑、恢复、暂停和停止运行实例 | 工作流开发人员 |
| `scheduler:instance:delete` | 工作流开发 | 删除已结束的运行实例和关联任务记录 | 工作流开发人员 |
| `scheduler:project:parameters` | 工作流开发 | 创建、修改和删除当前项目的参数 | 工作流开发人员 |
| `scheduler:project:preferences` | 工作流开发 | 编辑、启用和停用当前项目的偏好 | 工作流开发人员 |
| `scheduler:task:control` | 工作流开发 | 按原生权限标记任务实例为强制成功 | 工作流开发人员 |
| `scheduler:project:delete` | 工作流开发 | 按原生权限删除没有工作流定义的项目 | 工作流开发人员 |
| `portal:seatunnel:datasource:write` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
| `portal:seatunnel:job:write` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
| `portal:seatunnel:job:execute` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
| `portal:seatunnel:connector:install` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
| `doris:workbench:read` | 数据查询 | 浏览目录、字段和数据预览 | 获准访问数据的查询人员 |
| `doris:workbench:execute` | 数据查询 | 执行只读查询及 EXPLAIN | 获准访问数据的查询人员 |
