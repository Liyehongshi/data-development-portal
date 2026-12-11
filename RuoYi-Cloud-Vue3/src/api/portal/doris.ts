import { BusinessError, requestWithBusinessError } from '@/utils/request'
import type { AxiosRequestConfig } from 'axios'

export interface DorisContext { catalog: string; database: string }
export interface DorisTable extends DorisContext { table: string }
export interface DorisField { name: string; type: string; nullable: boolean }
export interface DorisResult {
  columns: { name: string; type: string }[]
  rows: (string | null)[][]
  elapsedMs: number
  truncated: boolean
  traceId: string
}

async function request<T>(path: string, config: AxiosRequestConfig = {}) {
  const response = await requestWithBusinessError<{ data: T }>({
    ...config, url: '/system/portal/doris/workbench' + path, timeout: 35_000,
    headers: { repeatSubmit: false }
  }).catch((error: unknown) => {
    if (typeof error === 'string' && error.includes('会话')) throw new BusinessError(error, 401)
    throw error
  })
  return response.data
}

export const dorisCatalogs = () => request<string[]>('/catalogs')
export const dorisDatabases = (catalog: string) => request<string[]>('/databases', { params: { catalog } })
export const dorisTables = (params: DorisContext) => request<string[]>('/tables', { params })
export const dorisColumns = (params: DorisTable) => request<DorisField[]>('/columns', { params })
export const dorisPreview = (data: DorisTable) => request<DorisResult>('/preview', { method: 'post', data })
export const dorisQuery = (data: DorisContext & { sql: string; mode: 'query' | 'explain' }) =>
  request<DorisResult>('/query', { method: 'post', data })
