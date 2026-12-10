# 门户授权矩阵

此表从入口清单生成。授予一级入口时同时选中对应的目录和入口菜单。组件账号只授予所需操作权限。受权用户仍可访问已隐藏的历史链接。

| 若依权限 | 入口 | 组件侧权限 | 建议授予 |
| --- | --- | --- | --- |
| `portal:entry:scheduler-projects` | 工作流开发 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:seatunnel-home` | 数据集成 | 绑定可用的 SeaTunnel Web 用户并授予对应操作权限 | 数据集成人员 |
| `portal:entry:doris-console` | 数据查询 | 绑定独立 Doris 账号，仅授予所需库表和操作权限 | 获准访问数据的查询人员 |

## 操作权限

入口权限默认只读。需要在角色管理中额外授予以下隐藏按钮权限，才能执行写操作或任务运行。

| 若依权限 | 入口 | 操作范围 | 建议授予 |
| --- | --- | --- | --- |
| `portal:entry:scheduler-runs` | 工作流开发 | 历史运行实例兼容入口 | 工作流开发人员 |
| `portal:seatunnel:datasource:write` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
| `portal:seatunnel:job:write` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
| `portal:seatunnel:job:execute` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
| `portal:seatunnel:connector:install` | 数据集成 | 门户 BFF 写或执行操作 | 数据集成人员 |
