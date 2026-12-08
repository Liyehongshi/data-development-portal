# 门户授权矩阵

此表从入口清单生成。若依入口权限与组件操作授权应分别配置，组件账号只授予所需权限。隐藏菜单仍可能存在于已授权用户的路由中。

| 若依权限 | 入口 | 组件侧权限 | 建议授予 |
| --- | --- | --- | --- |
| `portal:entry:scheduler-projects` | 项目管理 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-school` | 教务工作流（历史示例） | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-definitions` | 工作流定义 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-runs` | 运行实例 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-tasks` | 任务实例 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:metadata-home` | 术语表 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-search` | 资产搜索 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-tags` | 标签分类 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-lineage` | 成绩表血缘（历史示例） | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-scores` | 成绩表详情（历史示例） | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:report-scores` | 成绩看板（历史示例） | 配置的独立 Superset Guest 角色与 RLS | 指定看板访客 |
| `portal:entry:report-workspace` | 看板管理 | 拥有对应对象访问权的角色，编辑需单独授权 | 报表用户或分析师 |
| `portal:entry:report-charts` | 图表管理 | 拥有对应对象访问权的角色，编辑需单独授权 | 报表用户或分析师 |
| `portal:entry:report-datasets` | 数据集管理 | 拥有对应对象访问权的角色，编辑需单独授权 | 报表用户或分析师 |
| `portal:entry:seatunnel-home` | 数据源管理 | 绑定可用的 SeaTunnel Web 用户并授予对应操作权限 | 数据集成人员 |
| `portal:entry:seatunnel-batch` | 批量同步 | 绑定可用的 SeaTunnel Web 用户并授予对应操作权限 | 数据集成人员 |
| `portal:entry:seatunnel-stream` | 流式同步 | 绑定可用的 SeaTunnel Web 用户并授予对应操作权限 | 数据集成人员 |
| `portal:entry:doris-console` | SQL 查询 | 绑定独立 Doris 账号，仅授予所需库表和操作权限 | 获准访问数据的查询人员 |
| `portal:entry:doris-system` | 集群信息 | 独立 Doris 账号及所需集群监控权限 | Doris 运维人员 |
| `portal:entry:doris-profiles` | 查询分析 | 独立 Doris 账号及所需查询诊断权限 | Doris 性能诊断人员 |
| `portal:entry:seatunnel-metrics` | 任务监控 | 绑定可用的 SeaTunnel Web 用户并授予对应操作权限 | 数据集成人员 |
| `portal:entry:scheduler-overview` | 项目概览 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-relations` | 工作流关系 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-timings` | 定时管理 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-parameters` | 项目参数 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-preferences` | 项目偏好 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-files` | 资源文件 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-group-config` | 任务组配置 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-group-queue` | 任务组队列 | 项目成员按项目和操作授权 | 工作流开发人员 |
| `portal:entry:scheduler-datasources` | 数据源中心 | 数据源管理操作授权，限制连接信息与凭据访问 | 负责数据源的调度管理员 |
| `portal:entry:scheduler-monitor` | 服务监控 | 能查看服务监控的 DolphinScheduler 运维角色 | 调度平台运维人员 |
| `portal:entry:metadata-overview` | 资产主页 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-global-lineage` | 全局血缘 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-quality` | 数据质量 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-incidents` | 事件管理 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-alerts` | 观测告警 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-tests` | 测试规则库 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-marketplace` | 数据市场 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-domains` | 数据域 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-products` | 数据产品 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-ontology` | 本体模型 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-metrics` | 数据指标 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-governance-workflows` | 治理工作流 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-context` | 上下文中心 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-ai-context` | AI 上下文 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-articles` | 上下文文章 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-documents` | 上下文文档 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-memories` | 上下文记忆 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-archive` | 上下文归档 | 查看对应资产或功能的角色 | 资产消费者或数据治理人员 |
| `portal:entry:metadata-services` | 连接与采集 | 允许管理服务连接或采集的 OpenMetadata 角色 | 元数据采集运维人员 |
