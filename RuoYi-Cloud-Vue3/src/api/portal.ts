import request from '@/utils/request'

type Result<T> = { code: number; data: T; msg: string }

export type WorkflowRun = {
  id: number
  name: string
  state: string
  startTime: string | null
  endTime: string | null
  duration: string | null
}

export type RecentRuns = {
  status: 'ready' | 'forbidden' | 'unconfigured' | 'unavailable'
  runs: WorkflowRun[]
}

export type PortalEntry = {
  mode: 'frame' | 'report' | 'unconfigured'
  url: string | null
  origin: string | null
  loginUrl: string | null
  dashboardId: string | null
}

export type PortalOidc = { enabled: boolean; required: boolean; endSessionUrl: string }

export async function getPortalOidc(): Promise<PortalOidc> {
  const result: Result<PortalOidc> = await request({ url: '/auth/portal-oidc/config', method: 'get', headers: { isToken: false } })
  return result.data
}

export async function exchangePortalSession(): Promise<string> {
  const result: Result<{ access_token: string }> = await request({
    url: '/auth/portal-oidc/exchange',
    method: 'post',
    timeout: 30_000,
    headers: { isToken: false, repeatSubmit: false }
  })
  return result.data.access_token
}

export async function getRecentRuns(): Promise<RecentRuns> {
  const result: Result<RecentRuns> = await request({ url: '/system/portal/workflow/recent', method: 'get' })
  return result.data
}

export async function getPortalEntry(target: string, instance?: string): Promise<PortalEntry> {
  const result: Result<PortalEntry> = await request({
    url: `/system/portal/entry/${encodeURIComponent(target)}`,
    method: 'get',
    params: { instance }
  })
  return result.data
}

export async function getComponentSessionTicket(target: 'seatunnel-home' | 'doris-console'): Promise<string> {
  const component = target === 'seatunnel-home' ? 'seatunnel' : 'doris'
  const result: Result<{ ticket: string }> = await request({
    url: `/system/portal/${component}/ticket`,
    method: 'post',
    headers: { repeatSubmit: false }
  })
  return result.data.ticket
}

export async function getGuestToken(target: string): Promise<string> {
  const result: Result<{ token: string }> = await request({
    url: `/system/portal/report/${encodeURIComponent(target)}/guest-token`,
    method: 'post',
    headers: { repeatSubmit: false }
  })
  return result.data.token
}
