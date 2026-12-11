# DolphinScheduler 原生功能覆盖矩阵

本矩阵覆盖锁定源码中的 53 个路由。相关 UI Service 沿页面的静态导入关系提取。主要操作按功能域汇总，弹窗、抽屉和条件操作的具体绑定仍需逐页复核。

> 大编码兼容阻断：原生工作流详情/创建页当前使用 `Number(route.params.projectCode)` 和 `Number(route.params.code)`。超过 JavaScript 安全整数范围的项目/工作流不能在原生页面完成无损往返，必须修复原生路由传参或将该验收项标记为 `BLOCKED`。

| 菜单/功能域 | 页面标题 | 原生路由 | 原生组件 | 页面源码 | 主要操作 | API 范围 | 相关 UI Service | 优先级 | 原生路由角色 | 当前状态 | 若依目标路由 | 验收状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 数据源 | 数据源中心 | /datasource | () =&gt; import('@/layouts/content') | - | 数据源列表；新增；编辑；删除；连接测试；查看库表字段；用户授权 | DataSourceController<br>UsersController | - | P1 | 无路由角色限制 | 原生布局入口 | /data-development/scheduler/datasources | 待后续 Change |
| 数据源 | 数据源中心 | /datasource | datasource-list | components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/index.tsx | 数据源列表；新增；编辑；删除；连接测试；查看库表字段；用户授权 | DataSourceController | queryDataSourceListPaging<br>createDataSource<br>connectDataSource<br>getKerberosStartupState<br>verifyDataSourceName<br>queryDataSource<br>updateDataSource<br>deleteDataSource | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/datasources | 待后续 Change |
| 监控 | monitor | /monitor | () =&gt; import('@/layouts/content') | - | Master/Worker/Alert/DB 状态；统计查询；审计日志 | MonitorController<br>AuditLogController | - | P2 | 无路由角色限制 | 原生布局入口 | /data-development/scheduler/monitor | 待后续 Change |
| 监控 | 服务管理-Master | /monitor/master | monitor-servers-master | components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/index.tsx | Master/Worker/Alert/DB 状态；统计查询；审计日志 | MonitorController | listMonitorServerNode<br>queryWorkflowExecutors<br>queryTaskExecutors | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/monitor | 待后续 Change |
| 监控 | 服务管理-Worker | /monitor/worker | monitor-servers-worker | components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/index.tsx | Master/Worker/Alert/DB 状态；统计查询；审计日志 | MonitorController | listMonitorServerNode<br>queryTaskExecutors | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/monitor | 待后续 Change |
| 监控 | 服务管理-Alert Server | /monitor/alert_server | monitor-servers-alert_server | components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/alert_server/index.tsx | Master/Worker/Alert/DB 状态；统计查询；审计日志 | MonitorController | listMonitorServerNode | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/monitor | 待后续 Change |
| 监控 | 服务管理-DB | /monitor/db | monitor-servers-db | components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/db/index.tsx | Master/Worker/Alert/DB 状态；统计查询；审计日志 | MonitorController | queryDatabaseState | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/monitor | 待后续 Change |
| 监控 | 统计管理-Statistics | /monitor/statistics | monitor-statistics-statistics | components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/statistics/statistics/index.tsx | Master/Worker/Alert/DB 状态；统计查询；审计日志 | DataAnalysisController | queryListCommandPaging<br>queryListErrorCommandPaging | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/monitor | 待后续 Change |
| 监控 | 审计日志-AuditLog | /monitor/audit-log | monitor-statistics-audit-log | components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/statistics/audit-log/index.tsx | Master/Worker/Alert/DB 状态；统计查询；审计日志 | AuditLogController | queryAuditLogListPaging<br>queryAuditModelType<br>queryAuditLogOperationType | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/monitor | 待后续 Change |
| 项目与工作流 | 项目管理 | /projects | - | - | 分页查询；搜索；新建项目；编辑项目；删除项目；授权用户 | ProjectController | - | P0 | 无路由角色限制 | 原生布局入口 | /data-development/scheduler/projects | 待后续 Change |
| 项目与工作流 | 项目 | /projects/list | projects-list | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/index.tsx | 分页查询；搜索；新建项目；编辑项目；删除项目；授权用户 | ProjectController<br>ProjectWorkerGroupController<br>WorkerGroupController | queryProjectListPaging<br>createProject<br>updateProject<br>deleteProject<br>queryWorkerGroupsByProjectCode<br>assignWorkerGroups<br>queryAllWorkerGroups | P0 | 无路由角色限制 | 若依提供独立只读查询，运行阻断 | /data-development/scheduler/projects | 原生项目只读通过，门户上游 401 |
| 项目与工作流 | 项目概览 | /projects/:projectCode | projects-overview | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/overview/index.tsx | - | DataAnalysisController | countDefinitionByUser<br>countWorkflowInstanceState<br>countTaskState | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | 待后续 Change | 待后续 Change |
| 项目与工作流 | 项目级参数 | /projects/:projectCode/parameter | projects-parameter | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/index.tsx | - | ProjectParameterController | queryProjectParameterListPaging<br>createProjectParameter<br>updateProjectParameter<br>deleteProjectParameterByCode | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | 待后续 Change | 待后续 Change |
| 项目与工作流 | 项目偏好设置 | /projects/:projectCode/preferences | projects-preference | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/preference/index.tsx | - | AlertGroupController<br>CloudController<br>DataSourceController<br>EnvironmentController<br>K8sNamespaceController<br>ProjectController<br>ProjectPreferenceController<br>ProjectWorkerGroupController<br>ResourcesController<br>TaskGroupController<br>TenantController<br>WorkflowDefinitionController | listAlertGroupById<br>queryDataFactoryFactories<br>queryDataFactoryResourceGroups<br>queryDataFactoryPipelines<br>queryDataSourceList<br>queryAllEnvironmentList<br>getAllNamespaces<br>queryAllProjectListForDependent<br>queryProjectPreferenceByProjectCode<br>updateProjectPreference<br>updateProjectPreferenceState<br>queryWorkerGroupsByProjectCode<br>queryResourceList<br>queryResourceByProgramType<br>queryTaskGroupListPagingByProjectCode<br>queryTenantList<br>queryWorkflowDefinitionList<br>querySimpleList<br>queryWorkflowDefinitionByCode<br>getTasksByDefinitionList | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | 待后续 Change | 待后续 Change |
| 项目与工作流 | 工作流关系 | /projects/:projectCode/workflow/relation | projects-workflow-relation | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/relation/index.tsx | 查看依赖关系；工作流关系图 | WorkflowLineageController | queryWorkFlowList<br>queryLineageByWorkFlowName<br>queryLineageByWorkFlowCode | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/lineage | 待后续 Change |
| 项目与工作流 | 工作流定义 | /projects/:projectCode/workflow-definition | projects-workflow-definition | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx | 分页查询；搜索；创建；编辑；删除；批量操作；复制/移动；上线/下线；版本历史；查看 DAG | AlertGroupController<br>EnvironmentController<br>ExecutorController<br>WorkflowLineageController<br>ProjectController<br>ProjectPreferenceController<br>ProjectWorkerGroupController<br>SchedulerController<br>TenantController<br>WorkflowDefinitionController | listAlertGroupById<br>queryAllEnvironmentList<br>startWorkflowInstance<br>queryDependentTasks<br>queryProjectCreatedAndAuthorizedByUser<br>queryProjectPreferenceByProjectCode<br>queryWorkerGroupsByProjectCode<br>createSchedule<br>previewSchedule<br>updateSchedule<br>offline<br>online<br>queryTenantList<br>queryListPaging<br>batchCopyByCodes<br>batchDeleteByCodes<br>queryWorkflowDefinitionByCode<br>deleteByCode<br>release<br>queryVersions<br>switchVersion<br>deleteVersion | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/workflows | 待后续 Change |
| 项目与工作流 | 定时管理 | /projects/:projectCode/workflow-definition/timing/:definitionCode | projects-workflow-definition-timing | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/index.tsx | 查询调度；创建调度；编辑调度；预览 Cron；上线；下线；删除调度 | AlertGroupController<br>EnvironmentController<br>ExecutorController<br>WorkflowLineageController<br>ProjectPreferenceController<br>ProjectWorkerGroupController<br>SchedulerController<br>TenantController<br>WorkflowDefinitionController | listAlertGroupById<br>queryAllEnvironmentList<br>startWorkflowInstance<br>queryDependentTasks<br>queryProjectPreferenceByProjectCode<br>queryWorkerGroupsByProjectCode<br>queryScheduleListPaging<br>createSchedule<br>previewSchedule<br>updateSchedule<br>deleteScheduleById<br>offline<br>online<br>queryTenantList<br>batchCopyByCodes<br>queryWorkflowDefinitionByCode | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/schedules | 待后续 Change |
| 项目与工作流 | 创建工作流定义 | /projects/:projectCode/workflow/definitions/create | projects-workflow-definition-create | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/create/index.tsx | DAG 编辑；任务配置；全局参数；保存；校验；上线；运行；导入/导出 | AlertGroupController<br>CloudController<br>FavTaskController<br>DataSourceController<br>DynamicTaskTypeController<br>EnvironmentController<br>ExecutorController<br>K8sNamespaceController<br>WorkflowLineageController<br>LoggerController<br>ProjectController<br>ProjectPreferenceController<br>ProjectWorkerGroupController<br>ResourcesController<br>SchedulerController<br>TaskDefinitionController<br>TaskGroupController<br>TenantController<br>WorkerGroupController<br>WorkflowDefinitionController<br>WorkflowInstanceController | listAlertGroupById<br>queryDataFactoryFactories<br>queryDataFactoryResourceGroups<br>queryDataFactoryPipelines<br>getDagMenu<br>Collection<br>CancelCollection<br>queryDataSourceList<br>queryDynamicTaskCategories<br>queryDynamicTaskResourceList<br>queryDynamicTaskResource<br>queryAllEnvironmentList<br>executeTask<br>startWorkflowInstance<br>getAllNamespaces<br>queryDependentTasks<br>queryLog<br>queryAllProjectListForDependent<br>queryProjectPreferenceByProjectCode<br>queryWorkerGroupsByProjectCode<br>queryResourceList<br>queryResourceByProgramType<br>createSchedule<br>previewSchedule<br>updateSchedule<br>genTaskCodeList<br>queryTaskGroupListPagingByProjectCode<br>queryTenantList<br>queryAllWorkerGroups<br>createWorkflowDefinition<br>queryWorkflowDefinitionList<br>batchCopyByCodes<br>querySimpleList<br>verifyName<br>queryWorkflowDefinitionByCode<br>getTasksByDefinitionList<br>queryVersions<br>switchVersion<br>deleteVersion<br>viewWorkflowDefinitionVariables<br>querySubWorkflowInstanceByTaskCode<br>queryTaskListByWorkflowId<br>viewVariables | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/workflow-editor | 待后续 Change |
| 项目与工作流 | 工作流定义详情 | /projects/:projectCode/workflow/definitions/:code | projects-workflow-definition-detail | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/detail/index.tsx | DAG 编辑；任务配置；全局参数；保存；校验；上线；运行；导入/导出 | AlertGroupController<br>CloudController<br>FavTaskController<br>DataSourceController<br>EnvironmentController<br>ExecutorController<br>K8sNamespaceController<br>WorkflowLineageController<br>LoggerController<br>ProjectController<br>ProjectPreferenceController<br>ProjectWorkerGroupController<br>ResourcesController<br>SchedulerController<br>TaskDefinitionController<br>TaskGroupController<br>TenantController<br>WorkerGroupController<br>WorkflowDefinitionController<br>WorkflowInstanceController | listAlertGroupById<br>queryDataFactoryFactories<br>queryDataFactoryResourceGroups<br>queryDataFactoryPipelines<br>getDagMenu<br>Collection<br>CancelCollection<br>queryDataSourceList<br>queryAllEnvironmentList<br>executeTask<br>startWorkflowInstance<br>getAllNamespaces<br>queryDependentTasks<br>queryLog<br>queryAllProjectListForDependent<br>queryProjectPreferenceByProjectCode<br>queryWorkerGroupsByProjectCode<br>queryResourceList<br>queryResourceByProgramType<br>createSchedule<br>previewSchedule<br>updateSchedule<br>genTaskCodeList<br>queryTaskGroupListPagingByProjectCode<br>queryTenantList<br>queryAllWorkerGroups<br>queryWorkflowDefinitionList<br>batchCopyByCodes<br>querySimpleList<br>verifyName<br>queryWorkflowDefinitionByCode<br>updateWorkflowDefinition<br>getTasksByDefinitionList<br>queryVersions<br>switchVersion<br>deleteVersion<br>viewWorkflowDefinitionVariables<br>querySubWorkflowInstanceByTaskCode<br>queryTaskListByWorkflowId<br>viewVariables | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/workflow-editor | 待后续 Change |
| 项目与工作流 | 工作流定时管理 | /projects/:projectCode/workflow/timings | projects-workflow-timing | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/timing/index.tsx | 查询调度；创建调度；编辑调度；预览 Cron；上线；下线；删除调度 | AlertGroupController<br>EnvironmentController<br>ExecutorController<br>WorkflowLineageController<br>ProjectPreferenceController<br>ProjectWorkerGroupController<br>SchedulerController<br>TenantController<br>WorkflowDefinitionController | listAlertGroupById<br>queryAllEnvironmentList<br>startWorkflowInstance<br>queryDependentTasks<br>queryProjectPreferenceByProjectCode<br>queryWorkerGroupsByProjectCode<br>queryScheduleListPaging<br>createSchedule<br>previewSchedule<br>updateSchedule<br>deleteScheduleById<br>offline<br>online<br>queryTenantList<br>queryWorkflowDefinitionList<br>batchCopyByCodes<br>queryWorkflowDefinitionByCode | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/schedules | 待后续 Change |
| 项目与工作流 | 工作流实例 | /projects/:projectCode/workflow/instances | projects-workflow-instance | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/index.tsx | 查询实例；筛选状态；查看 DAG；查看变量；重跑；恢复；暂停；停止；删除；甘特图 | ExecutorController<br>WorkflowDefinitionController<br>WorkflowInstanceController | execute<br>queryWorkflowDefinitionList<br>queryWorkflowInstanceListPaging<br>batchDeleteWorkflowInstanceByIds<br>deleteWorkflowInstanceById | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/instances | 待后续 Change |
| 项目与工作流 | 工作流实例详情 | /projects/:projectCode/workflow/instances/:id | projects-workflow-instance-detail | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/detail/index.tsx | 查询实例；筛选状态；查看 DAG；查看变量；重跑；恢复；暂停；停止；删除；甘特图 | AlertGroupController<br>CloudController<br>FavTaskController<br>DataSourceController<br>EnvironmentController<br>ExecutorController<br>K8sNamespaceController<br>WorkflowLineageController<br>LoggerController<br>ProjectController<br>ProjectPreferenceController<br>ProjectWorkerGroupController<br>ResourcesController<br>SchedulerController<br>TaskDefinitionController<br>TaskGroupController<br>TenantController<br>WorkerGroupController<br>WorkflowDefinitionController<br>WorkflowInstanceController | listAlertGroupById<br>queryDataFactoryFactories<br>queryDataFactoryResourceGroups<br>queryDataFactoryPipelines<br>getDagMenu<br>Collection<br>CancelCollection<br>queryDataSourceList<br>queryAllEnvironmentList<br>executeTask<br>startWorkflowInstance<br>getAllNamespaces<br>queryDependentTasks<br>queryLog<br>queryAllProjectListForDependent<br>queryProjectPreferenceByProjectCode<br>queryWorkerGroupsByProjectCode<br>queryResourceList<br>queryResourceByProgramType<br>createSchedule<br>previewSchedule<br>updateSchedule<br>genTaskCodeList<br>queryTaskGroupListPagingByProjectCode<br>queryTenantList<br>queryAllWorkerGroups<br>queryWorkflowDefinitionList<br>batchCopyByCodes<br>querySimpleList<br>verifyName<br>queryWorkflowDefinitionByCode<br>getTasksByDefinitionList<br>queryVersions<br>switchVersion<br>deleteVersion<br>viewWorkflowDefinitionVariables<br>querySubWorkflowInstanceByTaskCode<br>queryWorkflowInstanceById<br>updateWorkflowInstance<br>queryTaskListByWorkflowId<br>viewVariables | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/instances | 待后续 Change |
| 项目与工作流 | 工作流实例甘特图 | /projects/:projectCode/workflow/instances/:id/gantt | projects-workflow-instance-gantt | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/gantt/index.tsx | 查询实例；筛选状态；查看 DAG；查看变量；重跑；恢复；暂停；停止；删除；甘特图 | WorkflowInstanceController | viewGanttTree | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/instances | 待后续 Change |
| 项目与工作流 | 任务实例 | /projects/:projectCode/task/instances | projects-task-instance | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/index.tsx | 查询任务实例；筛选任务类型/状态；查看详情；强制成功；停止；查看日志 | LoggerController<br>TaskInstanceController | queryLog<br>queryTaskListPaging<br>forceSuccess<br>streamTaskStop<br>savePoint | P0 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/task-instances | 待后续 Change |
| 项目与工作流 | 工作流定义树形图 | /projects/:projectCode/workflow-definition/tree/:definitionCode | projects-workflow-definition-tree | components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/tree/index.tsx | 查看工作流历史运行树 | WorkflowDefinitionController | viewTree | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/workflows | 待后续 Change |
| 资源中心 | 资源中心 | /resource | () =&gt; import('@/layouts/content') | - | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ResourcesController<br>TaskGroupController | - | P1 | 无路由角色限制 | 原生布局入口 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 文件管理 | /resource/file-manage | resource-file | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ResourcesController | queryResourceListPaging<br>createResource<br>createDirectory<br>updateResource<br>deleteResource<br>updateResourceContent<br>viewResource | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 文件创建 | /resource/file/create | resource-file-create | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/create/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ResourcesController | onlineCreateResource | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 文件编辑 | /resource/file/edit | resource-file-edit | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/edit/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ResourcesController | queryResourceListPaging<br>deleteResource<br>updateResourceContent<br>viewResource | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 文件管理 | /resource/file/subdirectory | resource-file | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ResourcesController | queryResourceListPaging<br>createResource<br>createDirectory<br>updateResource<br>deleteResource<br>updateResourceContent<br>viewResource | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 文件详情 | /resource/file/list | resource-file-edit | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/edit/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ResourcesController | queryResourceListPaging<br>deleteResource<br>updateResourceContent<br>viewResource | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 文件创建 | /resource/file/create | resource-file-create | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/create/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ResourcesController | onlineCreateResource | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 任务组配置 | /resource/task-group-option | resource-task-group-option | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | ProjectController<br>TaskGroupController | queryProjectCreatedAndAuthorizedByUser<br>queryTaskGroupListPaging<br>createTaskGroup<br>updateTaskGroup<br>closeTaskGroup<br>startTaskGroup | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 资源中心 | 任务组队列 | /resource/task-group-queue | resource-task-group-queue | components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/index.tsx | 目录浏览；上传；下载；预览；编辑文本；重命名；删除；任务组配置 | TaskGroupController | queryTaskGroupListPaging<br>queryTaskListInTaskGroupQueueById<br>modifyTaskGroupQueuePriority<br>forceStartTaskInQueue | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/resources | 待后续 Change |
| 安全与告警 | 安全中心 | /security | () =&gt; import('@/layouts/content') | - | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | UsersController<br>TenantController<br>WorkerGroupController<br>QueueController<br>EnvironmentController<br>ClusterController<br>AccessTokenController<br>AlertGroupController<br>AlertPluginInstanceController<br>K8sNamespaceController | - | P1 | 无路由角色限制 | 原生布局入口 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | 租户管理 | /security/tenant-manage | security-tenant-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | QueueController<br>TenantController | queryList<br>queryTenantListPaging<br>createTenant<br>verifyTenantCode<br>updateTenant<br>deleteTenantById | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | 用户管理 | /security/user-manage | security-user-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | DataSourceController<br>K8sNamespaceController<br>ProjectController<br>QueueController<br>TenantController<br>UsersController | authedDatasource<br>unAuthDatasource<br>authNamespaceFunc<br>unAuthNamespaceFunc<br>queryProjectWithAuthorizedLevelListPaging<br>queryList<br>queryTenantList<br>createUser<br>delUserById<br>grantDataSource<br>revokeProjectById<br>grantProject<br>grantProjectWithReadPerm<br>grantNamespaceFunc<br>queryUserList<br>updateUser<br>verifyUserName | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | 告警组管理 | /security/alarm-group-manage | security-alarm-group-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | AlertGroupController<br>AlertPluginInstanceController | queryAlertGroupListPaging<br>createAlertGroup<br>verifyGroupName<br>updateAlertGroup<br>delAlertGroupById<br>queryAlertPluginInstanceList | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | Worker分组管理 | /security/worker-group-manage | security-worker-group-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | WorkerGroupController | queryAllWorkerGroupsPaging<br>saveWorkerGroup<br>queryWorkerAddressList<br>deleteById | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | Yarn队列管理 | /security/yarn-queue-manage | security-yarn-queue-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | QueueController | queryQueueListPaging<br>createQueue<br>verifyQueue<br>updateQueue<br>deleteQueueById | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | 环境管理 | /security/environment-manage | security-environment-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | EnvironmentController<br>WorkerGroupController | createEnvironment<br>deleteEnvironmentByCode<br>queryEnvironmentListPaging<br>updateEnvironment<br>verifyEnvironment<br>queryAllWorkerGroups | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | 集群管理 | /security/cluster-manage | security-cluster-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | ClusterController | createCluster<br>deleteClusterByCode<br>queryClusterListPaging<br>updateCluster<br>verifyCluster | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | 令牌管理管理 | /security/token-manage | security-token-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | AccessTokenController<br>UsersController | queryAccessTokenList<br>createToken<br>updateToken<br>deleteToken<br>generateToken<br>listAll | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | 告警实例管理 | /security/alarm-instance-manage | security-alarm-instance-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | AlertPluginInstanceController<br>UiPluginController | queryAlertPluginInstanceListPaging<br>createAlertPluginInstance<br>testAlertPluginInstance<br>verifyAlertInstanceName<br>updateAlertPluginInstance<br>deleteAlertPluginInstance<br>queryUiPluginsByType<br>queryUiPluginDetailById | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 安全与告警 | K8S命名空间管理 | /security/k8s-namespace-manage | security-k8s-namespace-manage | components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/index.tsx | 用户管理；租户管理；Worker Group；队列；环境；集群；Token；告警组/实例；Namespace | ClusterController<br>K8sNamespaceController | queryAllClusterList<br>queryNamespaceListPaging<br>verifyNamespaceK8s<br>createK8sNamespace<br>delNamespaceById | P1 | ADMIN_USER | 原生页面存在，自研待实现 | /data-development/scheduler/security | 待后续 Change |
| 界面设置 | 设置 | /ui-setting | () =&gt; import('@/layouts/content') | - | - | - | - | P1 | 无路由角色限制 | 原生布局入口 | 待后续 Change | 待后续 Change |
| 界面设置 | 设置 | /ui-setting | ui-setting | components/dolphinscheduler/dolphinscheduler-ui/src/views/ui-setting/index.tsx | - | - | - | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | 待后续 Change | 待后续 Change |
| 基础页面 | 首页 | / | () =&gt; import('@/layouts/content') | - | - | - | - | P1 | 无路由角色限制 | 原生布局入口 | 待后续 Change | 待后续 Change |
| 基础页面 | 首页 | /home | home | components/dolphinscheduler/dolphinscheduler-ui/src/views/home/index.tsx | - | DataAnalysisController | countDefinitionByUser<br>countWorkflowInstanceState<br>countTaskState | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | 待后续 Change | 待后续 Change |
| 基础页面 | 修改密码 | /password | password | components/dolphinscheduler/dolphinscheduler-ui/src/views/password/index.tsx | 登录/密码/用户信息由统一身份处理 | UsersController | updateUser | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | 保留若依/Keycloak 认证入口 | 待后续 Change |
| 基础页面 | 用户信息 | /profile | profile | components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx | 登录/密码/用户信息由统一身份处理 | UsersController | getUserInfo<br>updateUser | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | 保留若依/Keycloak 认证入口 | 待后续 Change |
| 基础页面 | 产品信息 | /about | about | components/dolphinscheduler/dolphinscheduler-ui/src/views/about/index.tsx | - | UiPluginController | queryProductInfo | P1 | 无路由角色限制 | 原生页面存在，自研待实现 | 待后续 Change | 待后续 Change |
| 基础页面 | login | /login | login | components/dolphinscheduler/dolphinscheduler-ui/src/views/login/index.tsx | 登录/密码/用户信息由统一身份处理 | LoginController<br>ResourcesController<br>UsersController | login<br>ssoLoginUrl<br>getOauth2Provider<br>getOidcProviders<br>clearCookie<br>queryBaseDir<br>getUserInfo | P2 | 无路由角色限制 | 原生页面存在，自研待实现 | 保留若依/Keycloak 认证入口 | 待后续 Change |

## 原生交互源码索引

索引列出页面及其专有子组件中可静态定位的点击、确认、菜单选择、表单字段、弹窗和抽屉。运行时可见条件及共享组件内的行为仍需结合调用页复核。

### /datasource

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/index.tsx:140 | onClick={onCreate} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/index.tsx:153 | &lt;NButton type='primary' size='small' onClick={onUpdatedList}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/index.tsx:185 | &lt;SourceModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/index.tsx:190 | &lt;DetailModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/use-columns.ts:112 | onClick: () =&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/use-columns.ts:127 | onPositiveClick: () =&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:81 | const onSubmit = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:185 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:191 | onConfirm={onSubmit} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:206 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:220 | onClick={handleSourceModalOpen} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:226 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:239 | &lt;NFormItem label={t('datasource.description')} path='note'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:247 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:262 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:277 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:292 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:307 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:322 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:336 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:353 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:366 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:379 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:397 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:410 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:424 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:439 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:455 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:468 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:484 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:501 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:514 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:527 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:540 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:554 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:567 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:585 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:597 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:609 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:628 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:645 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:659 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:675 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:689 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:706 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:721 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:741 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:754 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:771 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/detail.tsx:791 | onClick={onTest} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/source-modal.tsx:63 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/datasource/list/source-modal.tsx:78 | onClick={() =&gt; handleTypeSelect(item.value)} |

### /monitor/master

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/index.tsx:155 | onClick={() =&gt; clickDetails(item.serverDirectory)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/index.tsx:162 | onClick={() =&gt; clickRunningWorkflows(item)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/index.tsx:170 | onClick={() =&gt; clickRunningTasks(item)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/index.tsx:231 | &lt;MasterModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/index.tsx:236 | &lt;RunningWorkflowsModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/index.tsx:241 | &lt;RunningTasksModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/master-modal.tsx:49 | const onConfirm = () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/master-modal.tsx:59 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/master-modal.tsx:63 | onConfirm={onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/running-workflows-modal.tsx:62 | onClick: (e: MouseEvent) =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/running-workflows-modal.tsx:105 | const onConfirm = () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/running-workflows-modal.tsx:115 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/master/running-workflows-modal.tsx:119 | onConfirm={onConfirm} |

### /monitor/worker

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/index.tsx:138 | onClick={() =&gt; clickDetails(item.serverDirectory)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/index.tsx:145 | onClick={() =&gt; clickRunningTasks(item)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/index.tsx:220 | &lt;WorkerModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/index.tsx:225 | &lt;RunningTasksModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/worker-modal.tsx:49 | const onConfirm = () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/worker-modal.tsx:59 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/worker-modal.tsx:63 | onConfirm={onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/running-tasks-modal.tsx:64 | onClick: (e: MouseEvent) =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/running-tasks-modal.tsx:101 | const onConfirm = () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/running-tasks-modal.tsx:111 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/worker/running-tasks-modal.tsx:115 | onConfirm={onConfirm} |

### /monitor/alert_server

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/alert_server/index.tsx:106 | onClick={() =&gt; clickDetails(item.serverDirectory)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/alert_server/index.tsx:166 | &lt;NodeModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/alert_server/node-modal.tsx:49 | const onConfirm = () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/alert_server/node-modal.tsx:59 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/servers/alert_server/node-modal.tsx:63 | onConfirm={onConfirm} |

### /monitor/audit-log

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/monitor/statistics/audit-log/index.tsx:154 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |

### /projects/list

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/index.tsx:124 | onClick={this.handleModalChange} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/index.tsx:138 | &lt;NButton size='small' type='primary' onClick={this.handleSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/index.tsx:170 | &lt;ProjectModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/index.tsx:177 | &lt;WorkerGroupModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/use-table.ts:95 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/use-table.ts:159 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/use-table.ts:186 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/use-table.ts:200 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/components/project-modal.tsx:104 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/components/project-modal.tsx:111 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/components/project-modal.tsx:119 | &lt;NFormItem label={t('project.list.project_name')} path='projectName'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/components/project-modal.tsx:127 | &lt;NFormItem label={t('project.list.owned_users')} path='userName'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/components/project-modal.tsx:135 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/components/worker-group-modal.tsx:73 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/list/components/worker-group-modal.tsx:77 | onConfirm={this.confirmModal} |

### /projects/:projectCode/parameter

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/index.tsx:112 | &lt;NButton size='small' type='primary' onClick={onCreateParameter}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/index.tsx:132 | &lt;NButton size='small' type='primary' onClick={handleSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/index.tsx:164 | &lt;ParameterModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/use-table.ts:116 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/use-table.ts:130 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/components/parameter-modal.tsx:113 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/components/parameter-modal.tsx:121 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/components/parameter-modal.tsx:134 | &lt;NFormItem label={t('project.parameter.name')} path='name'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/components/parameter-modal.tsx:141 | &lt;NFormItem label={t('project.parameter.value')} path='value'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/parameter/components/parameter-modal.tsx:148 | &lt;NFormItem |

### /projects/:projectCode/preferences

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/preference/detail.tsx:76 | &lt;NButton v-show={stateRef.value} type='info' onClick={handleUpdate}&gt; |

### /projects/:projectCode/workflow/relation

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/relation/index.tsx:146 | onClick={handleResetDate} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/relation/index.tsx:164 | onClick={() =&gt; (this.labelShow = !this.labelShow)} |

### /projects/:projectCode/workflow-definition

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:155 | onClick={this.createDefinition} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:164 | onClick={this.createDefinitionDynamic} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:177 | &lt;NButton type='primary' size='small' onClick={this.handleSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:203 | &lt;NPopconfirm onPositiveClick={this.batchDeleteWorkflow}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:231 | onClick={() =&gt; (this.copyShowRef = true)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:254 | &lt;StartModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:259 | &lt;TimingModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:266 | &lt;VersionModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:271 | &lt;CopyModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:276 | &lt;DependenciesModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/index.tsx:282 | onConfirm={this.dependenciesData.action} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/use-table.ts:119 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/use-table.ts:155 | onClick: () =&gt; void copy(row.name) |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/use-table.ts:176 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:321 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:325 | onConfirm={this.handleStart} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:329 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:337 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:351 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:370 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:380 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:394 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:404 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:415 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:426 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:439 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:454 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:472 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:490 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:506 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:527 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:543 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:584 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/start-modal.tsx:655 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:334 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:338 | onConfirm={this.handleTiming} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:347 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:357 | &lt;NFormItem label={t('project.workflow.timing')} path='crontab'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:379 | &lt;NButton type='primary' ghost onClick={this.handlePreview}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:384 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:395 | &lt;NFormItem label=' ' showFeedback={false}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:415 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:437 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:450 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:477 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:491 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:501 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:512 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/timing-modal.tsx:522 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/version-modal.tsx:81 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/version-modal.tsx:85 | onConfirm={this.hideModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/copy-modal.tsx:88 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/copy-modal.tsx:92 | onConfirm={this.handleCopy} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/copy-modal.tsx:96 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:124 | onClick={this.handleEditWorkflow} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:145 | onClick={this.handleStartWorkflow} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:163 | &lt;NPopconfirm onPositiveClick={this.handleReleaseWorkflow}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:200 | onClick={this.handleTimingWorkflow} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:216 | &lt;NPopconfirm onPositiveClick={this.handleReleaseScheduler}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:256 | onClick={this.handleCopyWorkflow} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:271 | onPositiveClick={this.handleDeleteWorkflow} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:323 | onClick={this.handleGotoWorkflowTree} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/table-action.tsx:341 | onClick={this.handleVersionWorkflow} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/use-table.ts:94 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/components/use-table.ts:126 | onPositiveClick: () =&gt; { |

### /projects/:projectCode/workflow-definition/timing/:definitionCode

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/index.tsx:83 | &lt;NButton type='primary' size='small' onClick={() =&gt; router.go(-1)}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/index.tsx:113 | &lt;TimingModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/index.tsx:119 | &lt;DependenciesModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/index.tsx:124 | onConfirm={this.dependenciesData.action} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/use-table.ts:156 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/use-table.ts:295 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/use-table.ts:318 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/timing/use-table.ts:340 | onPositiveClick: () =&gt; { |

### /projects/:projectCode/workflow/timings

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/timing/index.tsx:108 | &lt;TimingModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/timing/index.tsx:114 | &lt;DependenciesModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/timing/index.tsx:119 | onConfirm={this.dependenciesData.action} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/timing/components/timing-condition.tsx:107 | &lt;NButton type='primary' size='small' onClick={this.handleSearch}&gt; |

### /projects/:projectCode/workflow/instances

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/index.tsx:133 | &lt;NPopconfirm onPositiveClick={this.handleBatchDelete}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/use-table.ts:100 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/workflow-instance-condition.tsx:208 | &lt;NButton type='primary' size='small' onClick={this.handleSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/table-action.tsx:126 | onClick={this.handleEdit} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/table-action.tsx:145 | onClick={this.handleReRun} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/table-action.tsx:176 | onClick={this.handleReStore} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/table-action.tsx:202 | onClick={this.handleStop} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/table-action.tsx:235 | onClick={this.handleSuspend} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/table-action.tsx:252 | &lt;NPopconfirm onPositiveClick={this.handleDeleteInstance}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/instance/components/table-action.tsx:289 | onClick={this.handleGantt} |

### /projects/:projectCode/task/instances

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/batch-task.tsx:259 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/batch-task.tsx:290 | &lt;LogModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/stream-task.tsx:239 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/stream-task.tsx:269 | &lt;LogModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-table.ts:108 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-table.ts:216 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-table.ts:242 | onClick: () =&gt; handleLog(row) |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-table.ts:266 | onClick: () =&gt; downloadLog(row.id) |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-stream-table.ts:163 | onClick: () =&gt; onSavePoint(row.id) |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-stream-table.ts:187 | onClick: () =&gt; onExecute(row.id) |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-stream-table.ts:211 | onClick: () =&gt; handleLog(row) |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/instance/use-stream-table.ts:234 | onClick: () =&gt; downloadLog(row.id) |

### /projects/:projectCode/workflow-definition/tree/:definitionCode

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/tree/index.tsx:261 | &lt;NButton type='primary' onClick={() =&gt; router.go(-1)}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/workflow/definition/tree/index.tsx:266 | &lt;NFormItem |

### /resource/file-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/index.tsx:25 | return &lt;ResourceListModal resourceType={'FILE'} /&gt; |

### /resource/file/create

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/create/index.tsx:25 | return &lt;ResourceCreateModal /&gt; |

### /resource/file/edit

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/edit/index.tsx:25 | return &lt;ResourceEditModal /&gt; |

### /resource/file/subdirectory

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/index.tsx:25 | return &lt;ResourceListModal resourceType={'FILE'} /&gt; |

### /resource/file/list

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/edit/index.tsx:25 | return &lt;ResourceEditModal /&gt; |

### /resource/file/create

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/file/create/index.tsx:25 | return &lt;ResourceCreateModal /&gt; |

### /resource/task-group-option

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/index.tsx:73 | const onConfirm = () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/index.tsx:155 | onClick={() =&gt; this.onCreate()} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/index.tsx:167 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/index.tsx:200 | &lt;FormModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/index.tsx:203 | onConfirm={onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/form-modal.tsx:78 | const onConfirm = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/form-modal.tsx:105 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/form-modal.tsx:112 | onConfirm={onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/form-modal.tsx:122 | &lt;NFormItem label={t('resource.task_group_option.name')} path='name'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/form-modal.tsx:130 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/form-modal.tsx:143 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/form-modal.tsx:156 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/table-action.tsx:108 | onClick={() =&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/option/components/table-action.tsx:135 | onClick={() =&gt; handleViewQueue(this.row.id)} |

### /resource/task-group-queue

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/index.tsx:85 | const onConfirm = () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/index.tsx:191 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/index.tsx:223 | &lt;FormModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/index.tsx:226 | onConfirm={onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/components/form-modal.tsx:52 | const onConfirm = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/components/form-modal.tsx:79 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/components/form-modal.tsx:82 | onConfirm={onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/components/form-modal.tsx:87 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/components/table-action.tsx:71 | onClick={() =&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/resource/task-group/queue/components/table-action.tsx:91 | onClick={() =&gt; handleStartTask(this.row.id)} |

### /security/tenant-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/index.tsx:102 | onClick={this.handleModalChange} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/index.tsx:114 | &lt;NButton size='small' type='primary' onClick={this.handleSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/index.tsx:145 | &lt;TenantModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/use-table.ts:108 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/use-table.ts:123 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/components/tenant-modal.tsx:104 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/components/tenant-modal.tsx:112 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/components/tenant-modal.tsx:127 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/components/tenant-modal.tsx:139 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/tenant-manage/components/tenant-modal.tsx:150 | &lt;NFormItem |

### /security/user-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/index.tsx:74 | onClick={this.onAddUser} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/index.tsx:86 | &lt;NButton type='primary' size='small' onClick={this.onUpdatedList}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/index.tsx:117 | &lt;UserDetailModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/index.tsx:123 | &lt;AuthorizeModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/index.tsx:129 | &lt;PasswordModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/use-columns.ts:152 | onSelect: (key) =&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/use-columns.ts:191 | onClick: () =&gt; void onCallback({ rowData }, 'edit') |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/use-columns.ts:211 | onClick: () =&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/use-columns.ts:222 | onPositiveClick: () =&gt; void onCallback({ rowData }, 'delete') |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:62 | const onConfirm = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:94 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:103 | onConfirm={this.onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:115 | &lt;NFormItem label={t('security.user.username')} path='userName'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:126 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:140 | &lt;NFormItem label={t('security.user.tenant_code')} path='tenantId'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:149 | &lt;NFormItem label={t('security.user.queue')} path='queue'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:158 | &lt;NFormItem label={t('security.user.email')} path='email'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:166 | &lt;NFormItem label={t('security.user.phone')} path='phone'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/user-detail-modal.tsx:174 | &lt;NFormItem label={t('security.user.state')} path='state'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:70 | const onConfirm = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:118 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:123 | onConfirm={this.onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:133 | onClick={this.onRevokeProject} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:140 | onClick={this.onGrantReadPerm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:147 | onClick={this.onGrantAllPerm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:157 | {/* &lt;NButton size='small' type='primary' onClick={this.handleSearch}&gt; */} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/authorize-modal.tsx:161 | onClick={() =&gt; this.getProjects(userId)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/password-modal.tsx:55 | const onConfirm = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/password-modal.tsx:89 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/password-modal.tsx:94 | onConfirm={this.onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/password-modal.tsx:106 | &lt;NFormItem label={t('security.user.username')} path='userName'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/password-modal.tsx:117 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/user-manage/components/password-modal.tsx:129 | &lt;NFormItem |

### /security/alarm-group-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/index.tsx:110 | &lt;NButton size='small' type='primary' onClick={handleModalChange}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/index.tsx:119 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/index.tsx:148 | &lt;AlarmGroupModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/use-table.ts:80 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/use-table.ts:95 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/components/alarm-group-modal.tsx:113 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/components/alarm-group-modal.tsx:121 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/components/alarm-group-modal.tsx:134 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/components/alarm-group-modal.tsx:146 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-group-manage/components/alarm-group-modal.tsx:159 | &lt;NFormItem |

### /security/worker-group-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/index.tsx:113 | onClick={handleModalChange} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/index.tsx:124 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/index.tsx:154 | &lt;WorkerGroupModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/use-table.ts:107 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/use-table.ts:122 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/components/worker-group-modal.tsx:105 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/components/worker-group-modal.tsx:113 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/components/worker-group-modal.tsx:126 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/worker-group-manage/components/worker-group-modal.tsx:137 | &lt;NFormItem |

### /security/yarn-queue-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/index.tsx:113 | onClick={handleModalChange} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/index.tsx:124 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/index.tsx:154 | &lt;YarnQueueModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/use-table.ts:90 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/use-table.ts:105 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/components/yarn-queue-modal.tsx:94 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/components/yarn-queue-modal.tsx:102 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/components/yarn-queue-modal.tsx:115 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/yarn-queue-manage/components/yarn-queue-modal.tsx:126 | &lt;NFormItem |

### /security/environment-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/index.tsx:113 | onClick={handleModalChange} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/index.tsx:124 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/index.tsx:155 | &lt;EnvironmentModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/use-table.ts:117 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/use-table.ts:132 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/components/environment-modal.tsx:122 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/components/environment-modal.tsx:130 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/components/environment-modal.tsx:143 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/components/environment-modal.tsx:156 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/components/environment-modal.tsx:168 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/environment-manage/components/environment-modal.tsx:180 | &lt;NFormItem |

### /security/cluster-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/index.tsx:113 | onClick={handleModalChange} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/index.tsx:124 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/index.tsx:155 | &lt;ClusterModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/use-table.ts:120 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/use-table.ts:135 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/components/cluster-modal.tsx:130 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/components/cluster-modal.tsx:138 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/components/cluster-modal.tsx:147 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/components/cluster-modal.tsx:158 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/components/cluster-modal.tsx:171 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/cluster-manage/components/cluster-modal.tsx:183 | &lt;NFormItem |

### /security/token-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/index.tsx:114 | onClick={handleModalChange} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/index.tsx:124 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/index.tsx:154 | &lt;TokenModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/use-table.ts:86 | onClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/use-table.ts:101 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/components/token-modal.tsx:150 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/components/token-modal.tsx:158 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/components/token-modal.tsx:173 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/components/token-modal.tsx:187 | &lt;NFormItem label={t('security.token.user')} path='userId'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/components/token-modal.tsx:198 | &lt;NFormItem label={t('security.token.token')} path='token'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/token-manage/components/token-modal.tsx:214 | onClick={() =&gt; getToken()} |

### /security/alarm-instance-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/index.tsx:121 | &lt;NButton onClick={onCreate} type='primary' size='small'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/index.tsx:133 | &lt;NButton type='primary' size='small' onClick={onUpdatedList}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/index.tsx:164 | &lt;DetailModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/detail.tsx:80 | const onSubmit = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/detail.tsx:183 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/detail.tsx:190 | onConfirm={onSubmit} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/detail.tsx:249 | onClick={onTest} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/use-columns.ts:65 | onClick: () =&gt; void onCallback(rowData, 'edit') |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/alarm-instance-manage/use-columns.ts:79 | onPositiveClick: () =&gt; void onCallback(rowData, 'delete'), |

### /security/k8s-namespace-manage

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/index.tsx:110 | &lt;NButton size='small' type='primary' onClick={handleModalChange}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/index.tsx:119 | &lt;NButton size='small' type='primary' onClick={onSearch}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/index.tsx:149 | &lt;K8sNamespaceModal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/use-table.ts:93 | onPositiveClick: () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/components/k8s-namespace-modal.tsx:105 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/components/k8s-namespace-modal.tsx:109 | onConfirm={this.confirmModal} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/components/k8s-namespace-modal.tsx:124 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/security/k8s-namespace-manage/components/k8s-namespace-modal.tsx:135 | &lt;NFormItem |

### /password

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/password/index.tsx:46 | &lt;NFormItem label={t('password.password')} path='password'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/password/index.tsx:59 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/password/index.tsx:81 | onClick={this.handleUpdate} |

### /profile

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx:56 | const onConfirm = async () =&gt; { |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx:78 | onClick={() =&gt; (this.showModalRef = !this.showModalRef)} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx:85 | &lt;Modal |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx:89 | onConfirm={onConfirm} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx:100 | &lt;NFormItem label={t('profile.username')} path='username'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx:107 | &lt;NFormItem label={t('profile.email')} path='email'&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/profile/index.tsx:114 | &lt;NFormItem label={t('profile.phone')} path='phone'&gt; |

### /login

| 源码位置 | 原生事件或容器 |
| --- | --- |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/login/index.tsx:132 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/login/index.tsx:148 | &lt;NFormItem |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/login/index.tsx:172 | onClick={this.handleLogin} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/login/index.tsx:187 | onClick={this.handleLogin} |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/login/index.tsx:201 | &lt;div onClick={() =&gt; this.gotoOAuth2Page(e)}&gt; |
| components/dolphinscheduler/dolphinscheduler-ui/src/views/login/index.tsx:205 | &lt;NButton onClick={() =&gt; this.gotoOAuth2Page(e)}&gt; |
