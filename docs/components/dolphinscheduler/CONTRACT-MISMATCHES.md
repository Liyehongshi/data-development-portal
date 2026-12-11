# DolphinScheduler 源码与 OpenAPI 契约差异

本文件只记录可复核差异，不把解析失败自动当作产品缺陷。

| Operation | Controller | 参数 | 位置 | 源码名 | Wire 名 | 证据 | 说明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| POST /projects/{projectCode}/executors/start-workflow-instance | ExecutorController.triggerWorkflowDefinition | workflowInstancePriority | query/form | workflowInstancePriority | workflowInstancePriority | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| POST /projects/{projectCode}/executors/batch-start-workflow-instance | ExecutorController.batchTriggerWorkflowDefinitions | warningGroupId | query/form | warningGroupId | warningGroupId | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| POST /projects/{projectCode}/executors/batch-start-workflow-instance | ExecutorController.batchTriggerWorkflowDefinitions | workflowInstancePriority | query/form | workflowInstancePriority | workflowInstancePriority | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| GET /log/detail | LoggerController.queryLog | skipLineNum | query/form | skipNum | skipLineNum | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /projects/{projectCode}/project-parameter/delete | ProjectParameterController.deleteProjectParametersByCode | code | query/form | code | code | OpenAPI 已确认 | 源码类型 long 与 OpenAPI string 不同 |
| POST /projects/{projectCode}/project-preference | ProjectPreferenceController.enableProjectPreference | state | query/form | state | state | OpenAPI 已确认 | 源码类型 int 与 OpenAPI string 不同 |
| POST /resources/directory | ResourcesController.createDirectory | name | query/form | directoryName | name | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /resources/directory | ResourcesController.createDirectory | currentDir | query/form | parentDirectory | currentDir | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /resources | ResourcesController.createFile | name | query/form | fileName | name | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /resources | ResourcesController.createFile | currentDir | query/form | parentDirectoryAbsolutePath | currentDir | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /resources/online-create | ResourcesController.createFileFromContent | suffix | query/form | fileSuffix | suffix | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /resources/online-create | ResourcesController.createFileFromContent | content | query/form | fileContent | content | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /resources/online-create | ResourcesController.createFileFromContent | currentDir | query/form | fileParentDirectoryAbsolutePath | currentDir | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| PUT /resources/update-content | ResourcesController.updateFileContent | fullName | query/form | fileAbsolutePath | fullName | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| PUT /resources/update-content | ResourcesController.updateFileContent | content | query/form | fileContent | content | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| PUT /resources | ResourcesController.updateResource | fullName | query/form | resourceAbsolutePath | fullName | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| PUT /resources | ResourcesController.updateResource | name | query/form | resourceName | name | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /resources | ResourcesController.pagingResourceItemRequest | fullName | query/form | resourceAbsolutePath | fullName | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /resources | ResourcesController.pagingResourceItemRequest | type | query/form | resourceType | type | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /resources | ResourcesController.pagingResourceItemRequest | searchVal | query/form | resourceNameKeyWord | searchVal | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| DELETE /resources | ResourcesController.deleteResource | fullName | query/form | resourceAbsolutePath | fullName | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /resources/view | ResourcesController.viewResource | fullName | query/form | resourceAbsoluteFilePath | fullName | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /resources/download | ResourcesController.downloadResource | fullName | query/form | fileAbsolutePath | fullName | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| PUT /projects/{projectCode}/schedules/update/{code} | SchedulerController.updateScheduleByWorkflowDefinitionCode | code | path | workflowDefinitionCode | code | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /projects/{projectCode}/task-definition/{code}/release | TaskDefinitionController.releaseTaskDefinition | releaseState | query/form | releaseState | releaseState | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| GET /task-group/query-list-by-status | TaskGroupController.queryTaskGroupByStatus | status | query/form | status | status | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| GET /task-group/query-list-by-projectCode | TaskGroupController.queryTaskGroupByCode | projectCode | query/form | projectCode | projectCode | OpenAPI 已确认 | 源码类型 Long 与 OpenAPI string 不同; 源码 required 与 OpenAPI required 不同 |
| POST /task-group/close-task-group | TaskGroupController.closeTaskGroup | id | query/form | id | id | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| POST /task-group/start-task-group | TaskGroupController.startTaskGroup | id | query/form | id | id | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| POST /task-group/forceStart | TaskGroupController.forceStart | queueId | query/form | id | queueId | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /task-group/query-list-by-group-id | TaskGroupController.queryTaskGroupQueues | taskInstanceName | query/form | taskName | taskInstanceName | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /projects/{projectCode}/task-instances | TaskInstanceController.queryTaskListPaging | startDate | query/form | startTime | startDate | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /projects/{projectCode}/task-instances | TaskInstanceController.queryTaskListPaging | endDate | query/form | endTime | endDate | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /ui-plugins/{id} | UiPluginController.queryUiPluginDetailById | id | path | pluginId | id | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /projects/{projectCode}/workflow-definition | WorkflowDefinitionController.createWorkflowDefinition | locations | query/form | locations | locations | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| PUT /projects/{projectCode}/workflow-definition/{code} | WorkflowDefinitionController.updateWorkflowDefinition | locations | query/form | locations | locations | OpenAPI 已确认 | 源码 required 与 OpenAPI required 不同 |
| POST /projects/{projectCode}/workflow-definition/{code}/release | WorkflowDefinitionController.releaseWorkflowDefinition | code | path | workflowDefinitionCode | code | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| DELETE /projects/{projectCode}/workflow-definition/{code} | WorkflowDefinitionController.deleteWorkflowDefinitionByCode | code | path | code | code | OpenAPI 已确认 | 源码类型 long 与 OpenAPI integer int32 不同 |
| GET /projects/{projectCode}/workflow-instances | WorkflowInstanceController.queryWorkflowInstanceList | startDate | query/form | startTime | startDate | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| GET /projects/{projectCode}/workflow-instances | WorkflowInstanceController.queryWorkflowInstanceList | endDate | query/form | endTime | endDate | OpenAPI 已确认 | 源码 Java 参数名与运行 OpenAPI wire name 不同 |
| POST /projects/{projectCode}/workflow-instances/batch-delete | WorkflowInstanceController.batchDeleteWorkflowInstanceByIds | projectCode | path | projectCode | projectCode | OpenAPI 已确认 | 源码类型 long 与 OpenAPI integer int32 不同 |

## 未映射的 UI Service

| Module | Function | Method | URL | 源码 |
| --- | --- | --- | --- | --- |
| dynamic-dag/index.ts | queryDynamicTaskResource | GET | - | components/dolphinscheduler/dolphinscheduler-ui/src/service/modules/dynamic-dag/index.ts:34 |
| task-definition/index.ts | save | POST | /projects/${projectCode}/task-definition | components/dolphinscheduler/dolphinscheduler-ui/src/service/modules/task-definition/index.ts:21 |
| users/index.ts | grantResource | POST | /users/grant-file | components/dolphinscheduler/dolphinscheduler-ui/src/service/modules/users/index.ts:82 |

- `queryDynamicTaskResource` 由动态 DAG 表单实际调用，URL 来自任务类型返回的 `task.json` 路径。它没有固定 Controller Operation，需验证部署静态资源及路径范围。
- `task-definition.save` 声明了 `POST /projects/{projectCode}/task-definition`。锁定版本的 TaskDefinitionController 没有根路径 POST，原生页面在工作流保存时提交任务定义。全局未找到对该函数的调用。
- `users.grantResource` 声明了 `POST /users/grant-file`。锁定 Controller 和 OpenAPI 均未提供此路径，全局未找到对该函数的调用。


## Multipart 与 OpenAPI 差异

| Operation | Controller | 有效 Content-Type | 原始 OpenAPI | 原因 |
| --- | --- | --- | --- | --- |
| POST /resources | ResourcesController.createFile | multipart/form-data | application/json | 源码 MultipartFile/RequestPart 需要 multipart/form-data |
| PUT /resources | ResourcesController.updateResource | multipart/form-data | application/json | 源码 MultipartFile/RequestPart 需要 multipart/form-data |

## RequestBody 形状差异

| Operation | Controller | 源码形状 | OpenAPI 形状 |
| --- | --- | --- | --- |
| POST /users/batch/activate | UsersController.batchActivateUser | List&lt;String&gt; | string |

## OpenAPI-only Operations

| Method | Path | Operation ID |
| --- | --- | --- |
