import request from '@/utils/request'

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
}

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
  const result: Result<SchedulerPage<SchedulerProject>> = await request({
    url: '/system/portal/scheduler/projects',
    method: 'get',
    params
  })
  return result.data
}

export async function getSchedulerWorkflowInstances(
  projectCode: string,
  params: { pageNo: number; pageSize: number }
) {
  const result: Result<SchedulerPage<SchedulerWorkflowInstance>> = await request({
    url: `/system/portal/scheduler/projects/${encodeURIComponent(projectCode)}/workflow-instances`,
    method: 'get',
    params
  })
  return result.data
}
