# 门户授权矩阵

此表从入口清单生成。授予一级入口时同时选中对应的目录和入口菜单。组件账号只授予所需操作权限。受权用户仍可访问已隐藏的历史链接。

| 若依权限 | 入口 | 组件侧权限 | 建议授予 |
| --- | --- | --- | --- |
| `portal:entry:scheduler-projects` | 工作流开发 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:metadata-search` | 数据资产 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:report-workspace` | 分析报表 | 拥有对应对象访问权的角色，编辑需单独授权 | 报表用户或分析师 |
| `portal:entry:seatunnel-home` | 数据集成 | 绑定可用的 SeaTunnel Web 用户并授予对应操作权限 | 数据集成人员 |
| `portal:entry:doris-console` | 数据查询 | 绑定独立 Doris 账号，仅授予所需库表和操作权限 | 获准访问数据的查询人员 |
