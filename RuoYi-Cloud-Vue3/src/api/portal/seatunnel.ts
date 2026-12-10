import request from '@/utils/request'

const base = '/system/portal/seatunnel/api'

export const SEA_TUNNEL_SUCCESS = 0

export type SeaTunnelResponse<T> = {
  code: number
  message?: string
  data: T
  success?: boolean
}

export type SeaTunnelPagination = {
  total: number
  pageNo?: number
  pageSize?: number
  pageNum?: number
}

export type SeaTunnelPageData<T> = {
  bizData: T[]
  pagination: SeaTunnelPagination
}

export type SeaTunnelCapabilities = {
  configured: boolean
  view: boolean
  datasourceWrite: boolean
  jobWrite: boolean
  jobExecute: boolean
  connectorInstall: boolean
  streamExecute: boolean
  datasource: boolean
  batch: boolean
  stream: boolean
  instances: boolean
  metrics: boolean
  catalog: boolean
  schedule: boolean
}

export type SeaTunnelDataSource = {
  id: string
  dbName: string
  dbType: string
  environment?: string
  environmentName?: string
  connectionParams?: string
  originalJson?: string
  remark?: string
  jdbcUrl?: string
  connStatus?: string
  createTime?: string
  updateTime?: string
}

export type SeaTunnelFormFieldType =
  | 'INPUT'
  | 'PASSWORD'
  | 'SELECT'
  | 'NUMBER'
  | 'SWITCH'
  | 'TEXTAREA'
  | 'CUSTOM_SELECT'

export type SeaTunnelFormRule = {
  required?: boolean
  pattern?: string
  min?: number
  max?: number
  message?: string
}

export type SeaTunnelFormField = {
  key: string
  label: string
  type: SeaTunnelFormFieldType
  placeholder?: string
  options?: Array<{ label: string; value: string | number }>
  defaultValue?: unknown
  rules?: SeaTunnelFormRule[]
  hidden?: boolean
}

export type SeaTunnelPluginConfig = {
  pluginType: string
  formFields: SeaTunnelFormField[]
}

export type SeaTunnelCatalogOption = {
  label: string
  value: string | number
  description?: string
  children?: SeaTunnelCatalogOption[]
}

export type SeaTunnelColumn = {
  key?: number
  fieldName?: string
  fieldType?: string
  ordinalPosition?: number
  isNullable?: string
  fieldComment?: string
  fieldKey?: string
}

export type SeaTunnelQueryColumn = {
  name?: string
  type?: string
  comment?: string
}

export type SeaTunnelQueryResult = {
  columns?: SeaTunnelQueryColumn[]
  data?: Array<Record<string, unknown>>
}

export type SeaTunnelKafkaMessage = {
  partition: number
  offset: string
  timestamp?: string | null
  key?: string | null
  value?: string | null
}

export type SeaTunnelJob = {
  id: string
  jobName: string
  jobDesc?: string
  jobType?: string
  clientId?: number
  pluginName?: string
  checkpointInterval?: number
  checkpointTimeout?: number
  wholeSync?: boolean
  sourceType?: string
  sourceTable?: string
  sinkType?: string
  sinkTable?: string
  lastJobStatus?: string
  lastStartTime?: string
  lastEndTime?: string
  errorMessage?: string
  parallelism?: number
  jobDefinitionInfo?: string
  jobVersion?: number
  scheduleId?: string
  executionId?: string
  cronExpression?: string
  scheduleStatus?: string
  lastScheduleTime?: string
  nextScheduleTime?: string
  updateTime?: string
  createTime?: string
}

export type SeaTunnelInstance = {
  id: string
  jobDefinitionId?: string
  jobName: string
  jobDesc?: string
  jobVersion?: number
  sourceType?: string
  sinkType?: string
  sourceTable?: string
  sinkTable?: string
  parallelism?: number
  jobStatus: string
  jobEngineId?: string
  jobConfig?: string
  logPath?: string
  runMode?: string
  jobType?: string
  startTime?: string
  endTime?: string
  readRowCount?: number
  writeRowCount?: number
  readQps?: number
  writeQps?: number
  recordDelay?: number
  errorMessage?: string
}

export type SeaTunnelMetricSummary = {
  totalRecords: number
  totalBytes: number
  totalTasks: number
  successTasks: number
  totalRecordsUnit?: string
  totalBytesUnit?: string
}

export type SeaTunnelChartItem = {
  date: string
  value: number
  unit?: string
}

export type SeaTunnelCharts = {
  recordsTrend?: SeaTunnelChartItem[]
  bytesTrend?: SeaTunnelChartItem[]
  recordsSpeedTrend?: SeaTunnelChartItem[]
  bytesSpeedTrend?: SeaTunnelChartItem[]
}

export type SeaTunnelConnector = {
  id: string
  name: string
  version: string
  fileName: string
  dataSourceTypes: string[]
  description?: string
  downloadable: boolean
  installed: boolean
  verified: boolean
  status: 'INSTALLED' | 'MISMATCH' | 'AVAILABLE' | 'MISSING' | 'FAILED'
  digestAlgorithm: 'SHA-512' | 'SHA-1'
  actualDigest?: string | null
  error?: string | null
}

export type SeaTunnelConnectorAction = {
  status: 'INSTALLED' | 'QUEUED' | 'DOWNLOADING' | 'VERIFYING' | 'FAILED'
  taskId?: string | null
  connector: SeaTunnelConnector
}

export type SeaTunnelConnectorTask = {
  taskId: string
  connectorId: string
  status: 'QUEUED' | 'DOWNLOADING' | 'VERIFYING' | 'INSTALLED' | 'FAILED'
  progress: number
  message: string
  error?: string | null
  startedAt: string
  finishedAt?: string | null
}

export type SeaTunnelJobDraft = {
  id?: string
  jobName: string
  jobDesc?: string
  jobType?: string
  clientId?: string
  checkpointInterval?: number
  checkpointTimeout?: number
  wholeSync?: boolean
  parallelism?: number
  sourceType?: string
  sourceTable?: string
  sinkType?: string
  sinkTable?: string
  jobDefinitionInfo: string
  cronExpression?: string
  scheduleStatus?: string
}

async function send<T>(method: 'get' | 'post' | 'put' | 'delete', path: string, options?: {
  data?: unknown
  params?: Record<string, unknown>
}) {
  return request({
    url: base + path,
    method,
    data: options?.data,
    params: options?.params
  }) as Promise<SeaTunnelResponse<T>>
}

export function unwrapSeaTunnel<T>(response: SeaTunnelResponse<T>): T {
  if (response?.code !== SEA_TUNNEL_SUCCESS) {
    throw new Error(response?.message || 'SeaTunnel Web 操作失败')
  }
  return response.data
}

export function unwrapSeaTunnelPage<T>(
  response: SeaTunnelResponse<SeaTunnelPageData<T>>
): SeaTunnelPageData<T> {
  return unwrapSeaTunnel(response)
}

export const seatunnelApi = {
  capabilities: () => send<SeaTunnelCapabilities>('get', '/capabilities'),

  dataSourcePage: (data: Record<string, unknown>) =>
    send<SeaTunnelPageData<SeaTunnelDataSource>>('post', '/datasource/page', { data }),
  dataSourceAll: () => send<SeaTunnelDataSource[]>('get', '/datasource/all'),
  dataSourceOptions: (dbType?: string) =>
    send<Array<{ label: string; value: string; dbType?: string }>>('get', '/datasource/option', {
      params: dbType ? { dbType } : undefined
    }),
  dataSourceDetail: (id: string) =>
    send<SeaTunnelDataSource>('get', `/datasource/${encodeURIComponent(id)}`),
  dataSourceCreate: (data: Record<string, unknown>) =>
    send<SeaTunnelDataSource>('post', '/datasource', { data }),
  dataSourceUpdate: (id: string, data: Record<string, unknown>) =>
    send<string>('put', `/datasource/${encodeURIComponent(id)}`, { data }),
  dataSourceDelete: (id: string) =>
    send<boolean>('delete', `/datasource/${encodeURIComponent(id)}`),
  dataSourceBatchDelete: (ids: string[]) =>
    send<boolean>('delete', '/datasource/batch', { data: ids }),
  dataSourceTest: (id: string) =>
    send<boolean>('get', `/datasource/${encodeURIComponent(id)}/test`),
  dataSourceTestParams: (data: Record<string, unknown>) =>
    send<boolean>('post', '/datasource/test', { data }),
  dataSourceBatchTest: (ids: string[]) =>
    send<boolean>('post', '/datasource/batch-test', { data: ids }),
  pluginConfig: (pluginType: string) =>
    send<SeaTunnelPluginConfig>('get', '/datasource/plugin/config', {
      params: { pluginType }
    }),
  installPlugin: (pluginType: string) =>
    send<boolean>('post', '/datasource/plugin/install', {
      params: { pluginType },
      data: {}
    }),
  kafkaTopics: (id: string) =>
    send<string[]>('get', `/datasource/kafka/${encodeURIComponent(id)}/topics`),
  kafkaMessages: (id: string, topic: string) =>
    send<SeaTunnelKafkaMessage[]>('get', `/datasource/kafka/${encodeURIComponent(id)}/messages`, {
      params: { topic }
    }),
  kafkaConfiguration: (id: string, topic: string, startMode: string) =>
    send<string>('get', `/datasource/kafka/${encodeURIComponent(id)}/configuration`, {
      params: { topic, startMode }
    }),

  catalogTables: (id: string, matchMode?: string, keyword?: string) =>
    send<SeaTunnelCatalogOption[]>('get', `/catalog/${encodeURIComponent(id)}/tables`, {
      params: { matchMode, keyword }
    }),
  catalogColumns: (id: string, data: Record<string, unknown>) =>
    send<SeaTunnelColumn[]>('post', `/catalog/${encodeURIComponent(id)}/columns`, { data }),
  catalogPreview: (id: string, data: Record<string, unknown>) =>
    send<SeaTunnelQueryResult>('post', `/catalog/${encodeURIComponent(id)}/preview`, { data }),
  catalogCount: (id: string, data: Record<string, unknown>) =>
    send<number>('post', `/catalog/${encodeURIComponent(id)}/count`, { data }),
  catalogSqlTemplate: (id: string, data: Record<string, unknown>) =>
    send<string>('post', `/catalog/${encodeURIComponent(id)}/sql-template`, { data }),
  catalogResolveSql: (id: string, data: Record<string, unknown>) =>
    send<string>('post', `/catalog/${encodeURIComponent(id)}/resolve-sql`, { data }),

  batchPage: (data: Record<string, unknown>) =>
    send<SeaTunnelPageData<SeaTunnelJob>>('post', '/batch/page', { data }),
  batchDetail: (id: string) =>
    send<SeaTunnelJob>('get', `/batch/${encodeURIComponent(id)}`),
  batchUniqueId: () => send<string>('get', '/batch/unique-id'),
  batchSave: (data: SeaTunnelJobDraft) => send<string>('post', '/batch', { data }),
  batchDelete: (id: string) =>
    send<boolean>('delete', `/batch/${encodeURIComponent(id)}`),
  batchHocon: (data: SeaTunnelJobDraft) => send<string>('post', '/batch/hocon', { data }),
  batchExecute: (id: string) =>
    send<string>('get', `/batch/${encodeURIComponent(id)}/execute`),

  streamPage: (data: Record<string, unknown>) =>
    send<SeaTunnelPageData<SeaTunnelJob>>('post', '/stream/page', { data }),
  streamDetail: (id: string) =>
    send<SeaTunnelJob>('get', `/stream/${encodeURIComponent(id)}`),
  streamCreate: (data: SeaTunnelJobDraft) => send<string>('post', '/stream', { data }),
  streamUpdate: (id: string, data: SeaTunnelJobDraft) =>
    send<string>('put', `/stream/${encodeURIComponent(id)}`, { data }),
  streamDelete: (id: string) =>
    send<boolean>('delete', `/stream/${encodeURIComponent(id)}`),
  streamHocon: (data: SeaTunnelJobDraft) => send<string>('post', '/stream/hocon', { data }),
  streamExecute: (id: string) =>
    send<string>('post', `/stream/${encodeURIComponent(id)}/execute`),
  streamRuntime: (id: string) =>
    send<SeaTunnelInstance | null>('get', `/stream/${encodeURIComponent(id)}/runtime`),
  streamStop: (instanceId: string) =>
    send<string>('post', `/stream/instances/${encodeURIComponent(instanceId)}/stop`, {
      params: { savepoint: false }
    }),
  streamInstancesPage: (data: Record<string, unknown>) =>
    send<SeaTunnelPageData<SeaTunnelInstance>>('post', '/stream/instances/page', { data }),

  instancesPage: (data: Record<string, unknown>) =>
    send<SeaTunnelPageData<SeaTunnelInstance>>('post', '/instances/page', { data }),
  instanceDetail: (id: string) =>
    send<SeaTunnelInstance>('get', `/instances/${encodeURIComponent(id)}`),
  instanceLog: (id: string) =>
    send<string>('get', `/instances/${encodeURIComponent(id)}/log`),

  metricsSummary: (timeRange: string, taskType: string) =>
    send<SeaTunnelMetricSummary>('get', '/metrics/summary', {
      params: { timeRange, taskType }
    }),
  metricsCharts: (timeRange: string, taskType: string) =>
    send<SeaTunnelCharts>('get', '/metrics/charts', {
      params: { timeRange, taskType }
    }),

  scheduleStart: (id: string) =>
    send<boolean>('get', `/schedule/${encodeURIComponent(id)}/start`),
  scheduleStop: (id: string) =>
    send<boolean>('get', `/schedule/${encodeURIComponent(id)}/stop`),
  scheduleTimes: (cron: string) =>
    send<string[]>('get', '/schedule/times', { params: { cron } }),

  connectorCatalog: () =>
    send<SeaTunnelConnector[]>('get', '/connectors'),
  connectorEnsure: (id: string) =>
    send<SeaTunnelConnectorAction>('post', `/connectors/${encodeURIComponent(id)}/ensure`),
  connectorSync: (id: string) =>
    send<SeaTunnelConnectorAction>('post', `/connectors/${encodeURIComponent(id)}/sync`),
  connectorSyncMissing: () =>
    send<SeaTunnelConnectorAction[]>('post', '/connectors/sync-missing'),
  connectorTask: (taskId: string) =>
    send<SeaTunnelConnectorTask>('get', `/connectors/tasks/${encodeURIComponent(taskId)}`)
}
