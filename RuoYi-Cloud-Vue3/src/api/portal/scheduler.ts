import { requestWithBusinessError } from '@/utils/request'

type Result<T> = { code: number; data: T; msg: string }

export type SchedulerProject = {
  id: number
  code: string
  name: string
  description?: string
  userName?: string
  createTime?: string
  updateTime?: string
  defCount?: number
  instRunningCount?: number
}

export type SchedulerWorkflowInstance = {
  id: number
  name: string
  state: string
  startTime?: string
  endTime?: string
  duration?: string
  executorName?: string
  host?: string
  workflowDefinitionCode?: string
  workflowDefinitionVersion?: number
  commandType?: string
  scheduleTime?: string
  runTimes?: number
  recovery?: string
  dryRun?: number
}

export type SchedulerInstanceAction = 'REPEAT_RUNNING' | 'START_FAILURE_TASK_PROCESS' |
  'RECOVER_SUSPENDED_PROCESS' | 'PAUSE' | 'STOP'

export type SchedulerWorkflow = {
  code: string
  name: string
  description?: string
  version?: number
  releaseState?: string
  scheduleReleaseState?: string
  userName?: string
  updateTime?: string
}

export type SchedulerReleaseState = 'ONLINE' | 'OFFLINE'
export type SchedulerScheduleInput = {
  id?: number
  startTime: string
  endTime: string
  timezoneId: string
  crontab: string
  missedFirePolicy: 'SKIP_MISSED' | 'FIRE_ONCE_NOW' | 'FIRE_ALL_MISSED'
  failureStrategy: 'END' | 'CONTINUE'
}
export type SchedulerSchedule = SchedulerScheduleInput & {
  id: number
  releaseState: SchedulerReleaseState
  workflowReleaseState?: SchedulerReleaseState
  workflowDefinitionCode?: string
  workflowDefinitionName?: string
  workerGroup?: string
  tenantCode?: string
  environmentName?: string
  createTime?: string
  updateTime?: string
}

function workflowUrl(projectCode: string, workflowCode: string) {
  return `/system/portal/dolphinscheduler/projects/${encodeURIComponent(projectCode)}/workflows/${encodeURIComponent(workflowCode)}`
}

export function releaseSchedulerWorkflow(project: string, workflow: string, state: SchedulerReleaseState) {
  return requestWithBusinessError<Result<unknown>>({
    url: workflowUrl(project, workflow) + '/release', method: 'post', data: { state }
  })
}

export async function runSchedulerWorkflow(project: string, workflow: string, failureStrategy: 'END' | 'CONTINUE') {
  const result = await requestWithBusinessError<Result<number[]>>({
    url: workflowUrl(project, workflow) + '/run', method: 'post', data: { failureStrategy }
  })
  return result.data
}

export function deleteSchedulerWorkflow(project: string, workflow: string, name: string) {
  return requestWithBusinessError<Result<unknown>>({
    url: workflowUrl(project, workflow), method: 'delete', data: { name }, timeout: 60000
  })
}

export function copySchedulerWorkflow(project: string, workflow: string) {
  return requestWithBusinessError<Result<unknown>>({
    url: workflowUrl(project, workflow) + '/copy', method: 'post'
  })
}

export async function getProjectSchedulerSchedules(project: string, params: {
  pageNo: number; pageSize: number; searchVal?: string
}) {
  const result = await requestWithBusinessError<Result<SchedulerPage<SchedulerSchedule>>>({
    url: `/system/portal/dolphinscheduler/projects/${encodeURIComponent(project)}/workflow-schedules`,
    method: 'get', params
  })
  return result.data
}

export async function getSchedulerSchedule(project: string, workflow: string) {
  const result = await requestWithBusinessError<Result<SchedulerSchedule>>({
    url: workflowUrl(project, workflow) + '/schedule', method: 'get'
  })
  return result.data || null
}

export async function previewSchedulerSchedule(project: string, workflow: string, data: SchedulerScheduleInput) {
  const result = await requestWithBusinessError<Result<string[]>>({
    url: workflowUrl(project, workflow) + '/schedule/preview', method: 'post', data
  })
  return result.data
}

export async function saveSchedulerSchedule(project: string, workflow: string, data: SchedulerScheduleInput) {
  const result = await requestWithBusinessError<Result<SchedulerSchedule>>({
    url: workflowUrl(project, workflow) + '/schedule', method: 'put', data
  })
  return result.data
}

export function releaseSchedulerSchedule(project: string, workflow: string, id: number, state: SchedulerReleaseState) {
  return requestWithBusinessError<Result<unknown>>({
    url: workflowUrl(project, workflow) + `/schedule/${id}/release`, method: 'post', data: { state }
  })
}

export function deleteSchedulerSchedule(project: string, workflow: string, id: number) {
  return requestWithBusinessError<Result<unknown>>({
    url: workflowUrl(project, workflow) + `/schedule/${id}`, method: 'delete'
  })
}

export type SchedulerDagNode = {
  id: string
  name: string
  type: string
  script?: string
  url?: string
  httpMethod?: string
  httpBody?: string
  datasourceType?: string
  datasourceId?: number
  sqlType?: number
  deployMode?: string
  taskParamsJson?: string
  x: number
  y: number
}

export type SchedulerDagEdge = { source: string; target: string }
export type SchedulerTaskType = { type: string; label: string; mode: 'form' | 'json' | 'native' }

export type SchedulerDagInput = {
  name: string
  description: string
  nodes: SchedulerDagNode[]
  edges: SchedulerDagEdge[]
  version?: number
}

export type SchedulerDag = SchedulerWorkflow & SchedulerDagInput & { editable: boolean }

export type SchedulerPage<T> = {
  totalList: T[]
  total: number
  pageSize: number
  currentPage: number
  totalPage?: number
}

export async function getSchedulerProjects(params: {
  pageNo: number
  pageSize: number
  searchVal?: string
}) {
  const result: Result<SchedulerPage<SchedulerProject>> = await requestWithBusinessError({
    url: '/system/portal/dolphinscheduler/projects',
    method: 'get',
    params
  })
  return result.data
}

export async function createSchedulerProject(data: { name: string; description: string }) {
  const result = await requestWithBusinessError<Result<SchedulerProject>>({
    url: '/system/portal/dolphinscheduler/projects',
    method: 'post',
    data
  })
  return result.data
}

export function deleteSchedulerProject(code: string, name: string) {
  return requestWithBusinessError({
    url: `/system/portal/dolphinscheduler/projects/${encodeURIComponent(code)}`,
    method: 'delete',
    data: { name }
  })
}

export async function getSchedulerWorkflows(projectCode: string, params: {
  pageNo: number
  pageSize: number
  searchVal?: string
}) {
  const result = await requestWithBusinessError<Result<SchedulerPage<SchedulerWorkflow>>>({
    url: `/system/portal/dolphinscheduler/projects/${encodeURIComponent(projectCode)}/workflows`,
    method: 'get',
    params
  })
  return result.data
}

export async function createSchedulerWorkflow(
  projectCode: string,
  data: { name: string; description: string; taskName: string; script: string }
) {
  const result = await requestWithBusinessError<Result<SchedulerWorkflow>>({
    url: `/system/portal/dolphinscheduler/projects/${encodeURIComponent(projectCode)}/workflows`,
    method: 'post',
    data
  })
  return result.data
}

export async function getSchedulerDag(projectCode: string, workflowCode: string) {
  const result = await requestWithBusinessError<Result<SchedulerDag>>({
    url: `/system/portal/dolphinscheduler/projects/${encodeURIComponent(projectCode)}/workflows/${encodeURIComponent(workflowCode)}/dag`,
    method: 'get'
  })
  return result.data
}

export async function getSchedulerDagDatasources(type: string) {
  const result = await requestWithBusinessError<Result<{ id: number; name: string }[]>>({
    url: '/system/portal/dolphinscheduler/dag/datasources',
    method: 'get',
    params: { type }
  })
  return result.data
}

export async function getSchedulerTaskTypes() {
  const result = await requestWithBusinessError<Result<SchedulerTaskType[]>>({
    url: '/system/portal/dolphinscheduler/dag/task-types',
    method: 'get'
  })
  return result.data
}

export async function saveSchedulerDag(projectCode: string, data: SchedulerDagInput, workflowCode?: string) {
  const base = `/system/portal/dolphinscheduler/projects/${encodeURIComponent(projectCode)}/workflows`
  const result = await requestWithBusinessError<Result<SchedulerWorkflow>>({
    url: workflowCode ? `${base}/${encodeURIComponent(workflowCode)}/dag` : `${base}/dag`,
    method: workflowCode ? 'put' : 'post',
    timeout: 30000,
    headers: { repeatSubmit: false },
    data
  })
  return result.data
}

export async function getSchedulerWorkflowInstances(
  projectCode: string,
  params: { pageNo: number; pageSize: number; workflowCode?: string; searchVal?: string; state?: string }
) {
  const result: Result<SchedulerPage<SchedulerWorkflowInstance>> = await requestWithBusinessError({
    url: `/system/portal/dolphinscheduler/projects/${encodeURIComponent(projectCode)}/workflow-instances`,
    method: 'get',
    params
  })
  return result.data
}

function instanceUrl(project: string, id: number) {
  return `/system/portal/dolphinscheduler/projects/${encodeURIComponent(project)}/workflow-instances/${id}`
}

export async function getSchedulerInstanceDag(project: string, id: number) {
  const result = await requestWithBusinessError<Result<SchedulerDag>>({
    url: instanceUrl(project, id) + '/dag', method: 'get'
  })
  return result.data
}

export async function saveSchedulerInstanceDag(project: string, id: number, data: SchedulerDagInput) {
  const result = await requestWithBusinessError<Result<SchedulerWorkflow>>({
    url: instanceUrl(project, id) + '/dag', method: 'put', data, timeout: 30000,
    headers: { repeatSubmit: false }
  })
  return result.data
}

export function controlSchedulerInstance(project: string, id: number, action: SchedulerInstanceAction) {
  return requestWithBusinessError<Result<unknown>>({
    url: instanceUrl(project, id) + '/control', method: 'post', data: { action }
  })
}

export function deleteSchedulerInstance(project: string, id: number, name: string) {
  return requestWithBusinessError<Result<unknown>>({
    url: instanceUrl(project, id), method: 'delete', data: { name }, timeout: 60000
  })
}

export async function getSchedulerSessionTicket() {
  const result: Result<{ url: string }> = await requestWithBusinessError({
    url: '/system/portal/dolphinscheduler/session-ticket',
    method: 'post'
  })
  return new URL(result.data.url)
}
