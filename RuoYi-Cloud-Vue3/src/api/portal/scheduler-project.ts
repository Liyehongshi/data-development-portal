import { requestWithBusinessError } from '@/utils/request'
import type { SchedulerPage, SchedulerProject } from './scheduler'

type Result<T> = { data: T }
type Query = Record<string, string | number | boolean | undefined>

async function request<T>(project: string, path: string, method = 'get', params?: Query, data?: unknown) {
  const result = await requestWithBusinessError<Result<T>>({
    url: `/system/portal/dolphinscheduler/projects/${encodeURIComponent(project)}${path}`, method, params, data
  })
  return result.data
}

export const parameterTypes = ['VARCHAR', 'INTEGER', 'LONG', 'FLOAT', 'DOUBLE', 'DATE', 'TIME',
  'TIMESTAMP', 'BOOLEAN', 'LIST', 'FILE']

export type ProjectParameter = {
  code: string
  paramName: string
  paramValue: string
  paramDataType: string
  createUser?: string
  modifyUser?: string
  createTime?: string
  updateTime?: string
}

export type ProjectPreferences = {
  taskPriority: string
  tenant?: string
  workerGroup: string
  environmentCode: string | null
  failRetryTimes: number
  failRetryInterval: number
  warningType?: string
  alertGroups?: number
  cpuQuota: number
  memoryMax: number
  timeoutFlag: boolean
  timeoutNotifyStrategy: string[]
  timeout: number
}

export type ProjectCount = { state?: string; userName?: string; count: number }
export type ProjectOverview = { project: SchedulerProject; tasks: ProjectCount[]; workflows: ProjectCount[]; definitions: ProjectCount[] }
export type ProjectTask = {
  code: string
  name: string
  taskType: string
  description?: string
  flag?: string
  version?: number
  taskPriority?: string
  workerGroup?: string
  failRetryTimes?: number
  failRetryInterval?: number
  updateTime?: string
}

export type ProjectTaskInstance = {
  id: number
  name: string
  workflowInstanceId?: number
  workflowInstanceName?: string
  taskType: string
  state: string
  executorName?: string
  submitTime?: string
  startTime?: string
  endTime?: string
  duration?: string
  retryTimes?: number
  dryRun?: number
  host?: string
  appLink?: string
}

export const getProjectOverview = (project: string, params: Query) =>
  request<ProjectOverview>(project, '/overview', 'get', params)

export const getProjectParameters = (project: string, params: Query) =>
  request<SchedulerPage<ProjectParameter>>(project, '/parameters', 'get', params)

export const saveProjectParameter = (project: string, code: string | undefined, data: { name: string; value: string; dataType: string }) =>
  request<void>(project, code ? `/parameters/${encodeURIComponent(code)}` : '/parameters', code ? 'put' : 'post', undefined, data)

export const deleteProjectParameter = (project: string, code: string) =>
  request<void>(project, `/parameters/${encodeURIComponent(code)}`, 'delete')

export const getProjectPreferences = (project: string) =>
  request<{ state: number; preferences: Partial<ProjectPreferences> }>(project, '/preferences')

export const saveProjectPreferences = (project: string, data: ProjectPreferences) =>
  request<void>(project, '/preferences', 'put', undefined, data)

export const setProjectPreferenceState = (project: string, enabled: boolean) =>
  request<void>(project, '/preferences/state', 'post', undefined, { enabled })

export const getWorkflowTasks = (project: string, workflow: string) =>
  request<ProjectTask[]>(project, `/workflows/${encodeURIComponent(workflow)}/tasks`)

export const getProjectTaskInstances = (project: string, params: Query) =>
  request<SchedulerPage<ProjectTaskInstance>>(project, '/task-instances', 'get', params)

export const forceProjectTaskSuccess = (project: string, id: number) =>
  request<void>(project, `/task-instances/${id}/force-success`, 'post')

export const getProjectTaskLog = async (id: number, skipLineNum: number, limit: number) => {
  const result = await requestWithBusinessError<Result<{ message: string; lineNum: number }>>({
    url: `/system/portal/dolphinscheduler/task-instances/${id}/log`, params: { skipLineNum, limit }
  })
  return result.data
}
