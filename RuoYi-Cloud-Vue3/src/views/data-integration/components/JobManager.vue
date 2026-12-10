<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { InfoFilled, Plus, Refresh, Search, VideoPlay, View } from '@element-plus/icons-vue'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  unwrapSeaTunnelPage,
  type SeaTunnelCapabilities,
  type SeaTunnelCatalogOption,
  type SeaTunnelColumn,
  type SeaTunnelDataSource,
  type SeaTunnelJob,
  type SeaTunnelJobDraft,
  type SeaTunnelQueryResult
} from '@/api/portal/seatunnel'
import {
  createStreamDefinition,
  createWholeSyncDefinition,
  connectorMeta,
  dbTypeOptions,
  errorMessage,
  formatStatus,
  objectLabelForDbType,
  objectPlaceholderForDbType,
  parseJson,
  statusType
} from '../utils'
import TaskHistoryDrawer from './TaskHistoryDrawer.vue'

const props = defineProps<{
  mode: 'batch' | 'stream'
  capabilities: SeaTunnelCapabilities
}>()

const isBatch = computed(() => props.mode === 'batch')
const title = computed(() => (isBatch.value ? '离线同步' : '实时同步'))
const loading = ref(false)
const list = ref<SeaTunnelJob[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const dataSources = ref<SeaTunnelDataSource[]>([])
const selectedRows = ref<SeaTunnelJob[]>([])
const dialogVisible = ref(false)
const editing = ref(false)
const saving = ref(false)
const hoconVisible = ref(false)
const hoconText = ref('')
const hoconLoading = ref(false)
const streamLogVisible = ref(false)
const streamLogText = ref('')
const streamLogLoading = ref(false)
const formRef = ref()
const catalogLoading = ref(false)
const tableOptions = ref<SeaTunnelCatalogOption[]>([])
const referenceTables = ref<SeaTunnelCatalogOption[]>([])
const kafkaTopics = ref<string[]>([])
const kafkaTopicsLoading = ref(false)
const historyVisible = ref(false)
const historyJob = ref<SeaTunnelJob>()
const cronTimes = ref<string[]>([])
const cronLoading = ref(false)
const fieldPreviewVisible = ref(false)
const fieldPreviewLoading = ref(false)
const sourceColumns = ref<SeaTunnelColumn[]>([])
const targetColumns = ref<SeaTunnelColumn[]>([])
const previewResult = ref<SeaTunnelQueryResult>()
const previewCount = ref<number>()
const previewTable = ref('')
let catalogRequestSequence = 0

const query = reactive({
  keyword: ''
})

const editor = reactive({
  id: '' as string | undefined,
  jobName: '',
  jobDesc: '',
  jobType: 'STREAMING',
  clientId: 123456,
  checkpointInterval: 30000,
  checkpointTimeout: 30000,
  parallelism: 1,
  sourceType: 'MYSQL',
  targetType: 'DORIS',
  sourceConnector: 'MySQL-CDC',
  sourceId: '',
  targetId: '',
  kafkaTopic: '',
  targetTableName: '',
  matchMode: '1',
  sourceTables: [] as string[],
  tableKeyword: '',
  fetchSize: 8000,
  splitSize: 8096,
  consumerGroup: 'seatunnel-web-consumer',
  startMode: 'earliest',
  kafkaSchemaText: '',
  stopMode: 'never',
  schemaChange: true,
  format: 'json',
  mongoQuery: '',
  mongoProjection: '',
  redisDataType: 'string',
  dataSaveMode: 'APPEND_DATA',
  batchSize: 10000,
  schemaSaveMode: 'CREATE_SCHEMA_WHEN_NOT_EXIST',
  enableUpsert: true,
  exactlyOnce: false,
  fieldIde: 'ORIGINAL',
  wholeSync: true,
  sourceExtraText: '',
  targetExtraText: '',
  jobDefinitionInfo: '',
  cronExpression: ''
})

const sourceOptions = computed(() =>
  dataSources.value.filter(
    (item: SeaTunnelDataSource) => !editor.sourceType || item.dbType === editor.sourceType
  )
)
const targetOptions = computed(() =>
  dataSources.value.filter(
    (item: SeaTunnelDataSource) => !editor.targetType || item.dbType === editor.targetType
  )
)
const availableDbTypes = computed(() => dbTypeOptions)
const sourceMeta = computed(() => connectorMeta(editor.sourceType))
const targetMeta = computed(() => connectorMeta(editor.targetType))
const sourceObjectLabel = computed(() => objectLabelForDbType(editor.sourceType))
const targetObjectLabel = computed(() => objectLabelForDbType(editor.targetType))
const sourceObjectPlaceholder = computed(() =>
  objectPlaceholderForDbType(editor.sourceType, 'source')
)
const targetObjectPlaceholder = computed(() =>
  objectPlaceholderForDbType(editor.targetType, 'target')
)
const tableTransferData = computed(() =>
  flattenCatalogOptions(tableOptions.value).map((item) => ({
    key: String(item.value),
    label: String(item.label || item.value),
    description: item.description
  }))
)
const selectedTableSummary = computed(() => {
  if (editor.matchMode === '2' || editor.matchMode === '3') {
    return editor.tableKeyword.trim() || '-'
  }
  if (editor.matchMode === '4') {
    return editor.sourceTables.length ? `整库 ${editor.sourceTables.length} 张表` : '-'
  }
  return editor.sourceTables.join(', ')
})
const structuredMode = computed(() => isBatch.value && editor.wholeSync)
const isKafkaStream = computed(() => !isBatch.value && editor.sourceType === 'KAFKA')

function flattenCatalogOptions(
  options: SeaTunnelCatalogOption[],
  result: SeaTunnelCatalogOption[] = []
) {
  for (const option of options || []) {
    if (option.children?.length) {
      flattenCatalogOptions(option.children, result)
    } else {
      result.push(option)
    }
  }
  return result
}

async function loadDataSources() {
  try {
    dataSources.value = unwrapSeaTunnel(await seatunnelApi.dataSourceAll())
  } catch {
    dataSources.value = []
  }
}

async function enrichStreamRuntime() {
  await Promise.all(
    list.value.map(async (row: SeaTunnelJob) => {
      try {
        const instance = unwrapSeaTunnel(await seatunnelApi.streamRuntime(row.id))
        if (!instance) return
        row.executionId = instance.id
        row.lastJobStatus = instance.jobStatus
        row.lastStartTime = instance.startTime
        row.lastEndTime = instance.endTime
        row.errorMessage = instance.errorMessage
      } catch {
        row.executionId = undefined
      }
    })
  )
}

async function load() {
  loading.value = true
  try {
    const params = {
      pageNo: currentPage.value,
      pageSize: pageSize.value,
      jobName: query.keyword.trim() || undefined
    }
    const page = unwrapSeaTunnelPage(
      isBatch.value
        ? await seatunnelApi.batchPage(params)
        : await seatunnelApi.streamPage(params)
    )
    list.value = page.bizData || []
    if (!isBatch.value) {
      await enrichStreamRuntime()
    }
    total.value = page.pagination?.total || 0
    selectedRows.value = []
  } catch (error) {
    ElMessage.error(errorMessage(error, `${title.value}任务加载失败`))
  } finally {
    loading.value = false
  }
}

function search() {
  currentPage.value = 1
  void load()
}

function isActiveStatus(status?: string) {
  return [
    'INITIALIZING',
    'CREATED',
    'PENDING',
    'SCHEDULED',
    'RUNNING',
    'FAILING',
    'DOING_SAVEPOINT',
    'CANCELING'
  ].includes((status || '').toUpperCase())
}

function resetEditor() {
  editing.value = false
  editor.id = undefined
  editor.jobName = `${props.mode}_sync_${Date.now()}`
  editor.jobDesc = ''
  editor.jobType = 'STREAMING'
  editor.clientId = Math.floor(6500 + Math.random() * 1_999_993_500)
  editor.checkpointInterval = 30000
  editor.checkpointTimeout = 30000
  editor.parallelism = 1
  editor.sourceType = 'MYSQL'
  editor.targetType = 'DORIS'
  editor.sourceConnector = 'MySQL-CDC'
  editor.sourceId = ''
  editor.targetId = ''
  editor.kafkaTopic = ''
  editor.targetTableName = ''
  editor.matchMode = '1'
  editor.sourceTables = []
  editor.tableKeyword = ''
  editor.fetchSize = 8000
  editor.splitSize = 8096
  editor.consumerGroup = 'seatunnel-web-consumer'
  editor.startMode = 'earliest'
  editor.kafkaSchemaText = ''
  editor.stopMode = 'never'
  editor.schemaChange = true
  editor.format = 'json'
  editor.mongoQuery = ''
  editor.mongoProjection = ''
  editor.redisDataType = 'string'
  editor.dataSaveMode = 'APPEND_DATA'
  editor.batchSize = 10000
  editor.schemaSaveMode = 'CREATE_SCHEMA_WHEN_NOT_EXIST'
  editor.enableUpsert = true
  editor.exactlyOnce = false
  editor.fieldIde = 'ORIGINAL'
  editor.wholeSync = true
  editor.sourceExtraText = ''
  editor.targetExtraText = ''
  editor.jobDefinitionInfo = ''
  editor.cronExpression = ''
  tableOptions.value = []
  referenceTables.value = []
  kafkaTopics.value = []
  cronTimes.value = []
  formRef.value?.clearValidate()
}

function firstSource(type: string) {
  return dataSources.value.find((item: SeaTunnelDataSource) => item.dbType === type)
}

function parseExtraParams(text: string) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const index = line.indexOf('=')
        if (index < 0) return ['', '']
        return [line.slice(0, index).trim(), line.slice(index + 1).trim()]
      })
      .filter(([key]) => key)
  )
}

function formatExtraParams(value: Record<string, unknown> | undefined) {
  return (Array.isArray(value?.extraParams) ? value.extraParams : [])
    .filter((item: any) => item && item.key !== undefined && item.value !== undefined)
    .map((item: any) => `${String(item.key)}=${String(item.value)}`)
    .join('\n')
}

function connectorParams(type: string, direction: 'source' | 'target', extraText: string) {
  const params = parseExtraParams(extraText)
  if (type === 'KAFKA') {
    if (direction === 'source') {
      params.consumerGroup = editor.consumerGroup
      if (editor.kafkaSchemaText.trim()) {
        params.schema = editor.kafkaSchemaText.trim()
      }
    }
    params.format = editor.format
  }
  if (type === 'MONGO' && direction === 'source') {
    if (editor.mongoQuery) params.query = editor.mongoQuery
    if (editor.mongoProjection) params.projection = editor.mongoProjection
  }
  if (type === 'REDIS') {
    params.dataType = editor.redisDataType
    params.format = editor.format
  }
  return params
}

async function loadKafkaTopics(preferredTopic = '') {
  if (!isKafkaStream.value || !editor.sourceId) {
    kafkaTopics.value = []
    editor.kafkaTopic = ''
    return
  }
  kafkaTopicsLoading.value = true
  try {
    const topics = unwrapSeaTunnel(await seatunnelApi.kafkaTopics(editor.sourceId))
    kafkaTopics.value = Array.from(new Set((topics || []).map(String))).sort()
    const candidate = preferredTopic || editor.kafkaTopic
    editor.kafkaTopic = kafkaTopics.value.includes(candidate)
      ? candidate
      : kafkaTopics.value[0] || ''
  } catch (error) {
    kafkaTopics.value = []
    editor.kafkaTopic = ''
    ElMessage.error(errorMessage(error, 'Kafka Topic 加载失败'))
  } finally {
    kafkaTopicsLoading.value = false
  }
}

async function loadCatalogTables() {
  const requestSequence = ++catalogRequestSequence
  if (isKafkaStream.value) {
    tableOptions.value = []
    referenceTables.value = []
    return
  }
  if (!editor.sourceId) {
    tableOptions.value = []
    referenceTables.value = []
    return
  }
  const mode = editor.matchMode
  const keyword = editor.tableKeyword.trim()
  if ((mode === '2' || mode === '3') && !keyword) {
    tableOptions.value = []
    referenceTables.value = []
    editor.sourceTables = []
    catalogLoading.value = false
    return
  }
  catalogLoading.value = true
  try {
    const response = await seatunnelApi.catalogTables(
      editor.sourceId,
      mode === '2' || mode === '3' ? mode : undefined,
      mode === '2' || mode === '3' ? keyword : undefined
    )
    if (requestSequence !== catalogRequestSequence) return
    const options = unwrapSeaTunnel(response)
    if (mode === '2' || mode === '3') {
      referenceTables.value = flattenCatalogOptions(options)
      editor.sourceTables = referenceTables.value.map((item: SeaTunnelCatalogOption) =>
        String(item.value)
      )
      return
    }
    tableOptions.value = flattenCatalogOptions(options)
    const available = new Set(
      tableOptions.value.map((item: SeaTunnelCatalogOption) => String(item.value))
    )
    if (mode === '4') {
      editor.sourceTables = tableOptions.value.map((item: SeaTunnelCatalogOption) =>
        String(item.value)
      )
    } else {
      editor.sourceTables = editor.sourceTables.filter((item: string) => available.has(item))
    }
    referenceTables.value = []
  } catch (error) {
    if (requestSequence === catalogRequestSequence) {
      ElMessage.error(errorMessage(error, '数据源表清单加载失败'))
    }
  } finally {
    if (requestSequence === catalogRequestSequence) {
      catalogLoading.value = false
    }
  }
}

function buildDefinition() {
  const sourceParams = connectorParams(editor.sourceType, 'source', editor.sourceExtraText)
  const targetParams = connectorParams(editor.targetType, 'target', editor.targetExtraText)
  if (isBatch.value) {
    return createWholeSyncDefinition({
      sourceType: editor.sourceType,
      targetType: editor.targetType,
      sourceId: editor.sourceId,
      targetId: editor.targetId,
      tables: editor.sourceTables,
      matchMode: editor.matchMode,
      tableKeyword: editor.tableKeyword.trim(),
      startMode: editor.startMode,
      fetchSize: editor.fetchSize,
      splitSize: editor.splitSize,
      dataSaveMode: editor.dataSaveMode,
      batchSize: editor.batchSize,
      schemaSaveMode: editor.schemaSaveMode,
      enableUpsert: editor.enableUpsert,
      fieldIde: editor.fieldIde,
      sourceParams,
      targetParams
    })
  }
  return createStreamDefinition({
    sourceType: editor.sourceType,
    targetType: editor.targetType,
    sourceConnectorType: editor.sourceType === 'MYSQL' ? editor.sourceConnector : undefined,
    sourcePluginName: editor.sourceType === 'MYSQL' ? editor.sourceConnector : undefined,
    sourceId: editor.sourceId,
    targetId: editor.targetId,
    tables: isKafkaStream.value ? [editor.kafkaTopic] : editor.sourceTables,
    targetTable: isKafkaStream.value ? editor.targetTableName.trim() : undefined,
    matchMode: isKafkaStream.value ? '1' : editor.matchMode,
    tableKeyword: editor.tableKeyword.trim(),
    startMode: editor.startMode,
    stopMode: editor.stopMode,
    schemaChange: editor.schemaChange,
    dataSaveMode: editor.dataSaveMode,
    batchSize: editor.batchSize,
    exactlyOnce: editor.exactlyOnce,
    schemaSaveMode: editor.schemaSaveMode,
    enableUpsert: editor.enableUpsert,
    sourceParams,
    targetParams
  })
}

function validateStructuredDefinition() {
  if (!editor.sourceId || !editor.targetId) {
    ElMessage.warning('请选择来源数据源和目标数据源')
    return false
  }
  if (isKafkaStream.value) {
    if (!editor.kafkaTopic) {
      ElMessage.warning('请选择 Kafka Topic')
      return false
    }
    if (!editor.targetTableName.trim()) {
      ElMessage.warning('请输入 Doris 目标表')
      return false
    }
  } else if (editor.matchMode === '2' || editor.matchMode === '3') {
    if (!editor.tableKeyword.trim()) {
      ElMessage.warning(editor.matchMode === '2' ? '请输入表名正则' : '请输入逗号分隔的完整表名')
      return false
    }
  } else if (!editor.sourceTables.length) {
    ElMessage.warning('请至少选择一张来源表')
    return false
  }
  if (isKafkaStream.value && editor.format === 'json') {
    let schema: Record<string, unknown> | undefined
    try {
      schema = JSON.parse(editor.kafkaSchemaText || '{}')
    } catch {
      ElMessage.warning('Kafka 消息字段 Schema 必须是合法 JSON')
      return false
    }
    if (
      !schema ||
      Array.isArray(schema) ||
      !Object.keys(schema).length ||
      Object.values(schema).some((value) => !String(value || '').trim())
    ) {
      ElMessage.warning('Kafka JSON Source 必须填写消息字段 Schema')
      return false
    }
  }
  return true
}

function generateTemplate() {
  if (isBatch.value && !editor.wholeSync) {
    ElMessage.warning('当前为手动 JSON 模式，请直接编辑任务定义')
    return
  }
  if (!validateStructuredDefinition()) return
  editor.jobDefinitionInfo = JSON.stringify(buildDefinition(), null, 2)
}

async function openCreate() {
  resetEditor()
  await loadDataSources()
  if (isBatch.value) {
    try {
      editor.id = unwrapSeaTunnel(await seatunnelApi.batchUniqueId())
    } catch (error) {
      ElMessage.error(errorMessage(error, '任务编号生成失败'))
      return
    }
  }
  editor.sourceId = firstSource(editor.sourceType)?.id || ''
  editor.targetId = firstSource(editor.targetType)?.id || ''
  dialogVisible.value = true
}

function normalizeBoolean(value: unknown, fallback: boolean) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') return value.toLowerCase() !== 'false'
  return fallback
}

function restoreStructuredFields(value?: string) {
  const definition = parseJson<Record<string, any>>(value || '')
  if (!definition) return
  const source = definition.source
  const target = definition.target
  const tableMatch = definition.tableMatch
  if (source) {
    editor.sourceType = source.dbType || editor.sourceType
    editor.sourceId = String(source.datasourceId || '')
    editor.sourceConnector =
      source.pluginName === 'MySQL-CDC' || source.connectorType === 'MySQL-CDC'
        ? 'MySQL-CDC'
        : source.dbType === 'MYSQL'
          ? 'JDBC-MYSQL'
          : editor.sourceConnector
    editor.fetchSize = Number(source.fetchSize ?? editor.fetchSize)
    editor.splitSize = Number(source.splitSize ?? editor.splitSize)
    editor.startMode = String(source.startMode || source.startupMode || editor.startMode)
    editor.stopMode = String(source.stopMode || editor.stopMode)
    editor.schemaChange = normalizeBoolean(source.schemaChange, editor.schemaChange)
    editor.sourceExtraText = formatExtraParams(source)
  }
  if (target) {
    editor.targetType = target.dbType || editor.targetType
    editor.targetId = String(target.datasourceId || '')
    editor.dataSaveMode = String(target.dataSaveMode || editor.dataSaveMode)
    editor.batchSize = Number(target.batchSize ?? editor.batchSize)
    editor.schemaSaveMode = String(target.schemaSaveMode || editor.schemaSaveMode)
    editor.enableUpsert = normalizeBoolean(target.enableUpsert, editor.enableUpsert)
    editor.exactlyOnce = normalizeBoolean(target.exactlyOnce, editor.exactlyOnce)
    editor.fieldIde = String(target.fieldIde || editor.fieldIde)
    editor.targetTableName = String(target.tableName || target.table || '')
    editor.targetExtraText = formatExtraParams(target)
  }
  const sourceExtra = parseExtraParams(editor.sourceExtraText)
  if (sourceExtra.format) editor.format = String(sourceExtra.format)
  if (sourceExtra.consumerGroup) editor.consumerGroup = String(sourceExtra.consumerGroup)
  if (sourceExtra.schema) editor.kafkaSchemaText = String(sourceExtra.schema)
  if (sourceExtra.query) editor.mongoQuery = String(sourceExtra.query)
  if (sourceExtra.projection) editor.mongoProjection = String(sourceExtra.projection)
  if (sourceExtra.dataType) editor.redisDataType = String(sourceExtra.dataType)
  const targetExtra = parseExtraParams(editor.targetExtraText)
  if (targetExtra.format) editor.format = String(targetExtra.format)
  if (targetExtra.dataType) editor.redisDataType = String(targetExtra.dataType)
  if (tableMatch) {
    editor.matchMode = String(tableMatch.mode || '1')
    editor.tableKeyword = String(tableMatch.keyword || '')
    editor.sourceTables = Array.isArray(tableMatch.tables)
      ? tableMatch.tables.map((item: unknown) => String(item))
      : []
    if (isKafkaStream.value) {
      editor.kafkaTopic = editor.sourceTables[0] || ''
      if (!editor.targetTableName) {
        editor.targetTableName = editor.kafkaTopic
      }
    }
  }
}

async function openEdit(row: SeaTunnelJob) {
  resetEditor()
  await loadDataSources()
  try {
    const detail = unwrapSeaTunnel(
      isBatch.value
        ? await seatunnelApi.batchDetail(row.id)
        : await seatunnelApi.streamDetail(row.id)
    )
    editing.value = true
    editor.id = detail.id
    editor.jobName = detail.jobName
    editor.jobDesc = detail.jobDesc || ''
    editor.jobType = detail.jobType || 'STREAMING'
    editor.clientId = detail.clientId || 123456
    editor.checkpointInterval = detail.checkpointInterval || 30000
    editor.checkpointTimeout = detail.checkpointTimeout || 30000
    editor.parallelism = detail.parallelism || 1
    editor.wholeSync = detail.wholeSync !== false
    editor.jobDefinitionInfo = detail.jobDefinitionInfo || ''
    editor.cronExpression = detail.cronExpression || ''
    restoreStructuredFields(editor.jobDefinitionInfo)
    dialogVisible.value = true
    if (editor.sourceId && (structuredMode.value || !isBatch.value)) {
      if (isKafkaStream.value) {
        await loadKafkaTopics(editor.kafkaTopic)
      } else {
        await loadCatalogTables()
      }
    }
  } catch (error) {
    ElMessage.error(errorMessage(error, '任务详情加载失败'))
  }
}

function onSourceTypeChange() {
  editor.sourceId = firstSource(editor.sourceType)?.id || ''
  editor.sourceConnector =
    editor.sourceType === 'MYSQL' ? 'MySQL-CDC' : connectorMeta(editor.sourceType).pluginName
  editor.sourceTables = []
  if (isKafkaStream.value) {
    editor.format = 'json'
    editor.startMode = 'earliest'
    void loadKafkaTopics()
  } else {
    kafkaTopics.value = []
    editor.kafkaTopic = ''
    void loadCatalogTables()
  }
}

function onTargetTypeChange() {
  editor.targetId = firstSource(editor.targetType)?.id || ''
  if (editor.targetType === 'KAFKA') {
    editor.format = 'json'
  }
}

function onSourceChange(id: string) {
  const source = dataSources.value.find((item: SeaTunnelDataSource) => item.id === id)
  if (source) {
    editor.sourceType = source.dbType
    if (!isBatch.value && source.dbType === 'KAFKA') {
      const config = parseJson<Record<string, any>>(
        source.originalJson || source.connectionParams,
        {}
      ) || {}
      editor.consumerGroup = String(config.consumerGroup || 'seatunnel-web-consumer')
      editor.startMode = String(config.startMode || 'group_offsets')
      editor.format = String(config.format || 'json')
      void loadKafkaTopics(String(config.topic || ''))
      return
    }
  }
  editor.sourceTables = []
  kafkaTopics.value = []
  editor.kafkaTopic = ''
  void loadCatalogTables()
}

function onTargetChange(id: string) {
  const target = dataSources.value.find((item: SeaTunnelDataSource) => item.id === id)
  if (target) editor.targetType = target.dbType
}

function onMatchModeChange() {
  editor.sourceTables = []
  editor.tableKeyword = ''
  referenceTables.value = []
  if (editor.matchMode === '1' || editor.matchMode === '4') {
    void loadCatalogTables()
  } else {
    tableOptions.value = []
  }
}

async function previewFields() {
  if (!editor.sourceId || !editor.sourceTables.length) {
    ElMessage.warning('请先选择至少一张表')
    return
  }
  const table = editor.sourceTables[0]
  previewTable.value = table
  fieldPreviewVisible.value = true
  fieldPreviewLoading.value = true
  sourceColumns.value = []
  targetColumns.value = []
  previewResult.value = undefined
  previewCount.value = undefined
  try {
    const sourceRequest = {
      taskExecuteType: 'SINGLE_TABLE',
      table_path: table
    }
    const sourcePromise = seatunnelApi.catalogColumns(editor.sourceId, sourceRequest)
    const previewPromise = seatunnelApi.catalogPreview(editor.sourceId, sourceRequest)
    const countPromise = seatunnelApi.catalogCount(editor.sourceId, sourceRequest)
    const targetPromise =
      editor.targetId && editor.targetId !== editor.sourceId
        ? seatunnelApi.catalogColumns(editor.targetId, sourceRequest)
        : Promise.resolve(undefined)
    const [columns, preview, count, target] = await Promise.all([
      sourcePromise,
      previewPromise,
      countPromise,
      targetPromise
    ])
    sourceColumns.value = unwrapSeaTunnel(columns)
    previewResult.value = unwrapSeaTunnel(preview)
    previewCount.value = unwrapSeaTunnel(count)
    if (target) targetColumns.value = unwrapSeaTunnel(target)
  } catch (error) {
    ElMessage.error(errorMessage(error, '字段或数据预览加载失败'))
  } finally {
    fieldPreviewLoading.value = false
  }
}

async function loadCronTimes() {
  if (!editor.cronExpression.trim()) {
    ElMessage.warning('请先填写 Cron 表达式')
    return
  }
  cronLoading.value = true
  try {
    cronTimes.value = unwrapSeaTunnel(await seatunnelApi.scheduleTimes(editor.cronExpression.trim()))
  } catch (error) {
    ElMessage.error(errorMessage(error, 'Cron 执行时间预览失败'))
  } finally {
    cronLoading.value = false
  }
}

function draft(): SeaTunnelJobDraft {
  const sourceTable =
    isKafkaStream.value
      ? editor.kafkaTopic
      : editor.matchMode === '2' || editor.matchMode === '3'
        ? editor.tableKeyword.trim()
        : editor.sourceTables.join(',')
  const sinkTable =
    isKafkaStream.value ? editor.targetTableName.trim() : sourceTable
  return {
    id: isBatch.value ? editor.id : undefined,
    jobName: editor.jobName.trim(),
    jobDesc: editor.jobDesc,
    jobType: isBatch.value ? undefined : editor.jobType,
    clientId: isBatch.value ? undefined : editor.clientId,
    pluginName: isBatch.value ? undefined : editor.sourceConnector,
    checkpointInterval: isBatch.value ? undefined : editor.checkpointInterval,
    checkpointTimeout: isBatch.value ? undefined : editor.checkpointTimeout,
    wholeSync: isBatch.value ? editor.wholeSync : undefined,
    parallelism: editor.parallelism,
    sourceType: editor.sourceType,
    sourceTable,
    sinkType: editor.targetType,
    sinkTable,
    jobDefinitionInfo: editor.jobDefinitionInfo,
    cronExpression: editor.cronExpression || undefined,
    scheduleStatus: isBatch.value ? 'PAUSED' : undefined
  }
}

async function save() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  if (structuredMode.value || !isBatch.value) {
    if (!validateStructuredDefinition()) return
    editor.jobDefinitionInfo = JSON.stringify(buildDefinition(), null, 2)
  }
  try {
    JSON.parse(editor.jobDefinitionInfo)
  } catch {
    ElMessage.error('任务定义必须是合法 JSON')
    return
  }
  saving.value = true
  try {
    const payload = draft()
    if (isBatch.value) {
      unwrapSeaTunnel(await seatunnelApi.batchSave(payload))
    } else if (editor.id) {
      unwrapSeaTunnel(await seatunnelApi.streamUpdate(editor.id, payload))
    } else {
      unwrapSeaTunnel(await seatunnelApi.streamCreate(payload))
    }
    ElMessage.success('任务已保存')
    dialogVisible.value = false
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error, '任务保存失败'))
  } finally {
    saving.value = false
  }
}

async function previewHocon() {
  if (structuredMode.value || !isBatch.value) {
    if (!validateStructuredDefinition()) return
    editor.jobDefinitionInfo = JSON.stringify(buildDefinition(), null, 2)
  }
  hoconLoading.value = true
  hoconVisible.value = true
  hoconText.value = ''
  try {
    hoconText.value = unwrapSeaTunnel(
      isBatch.value
        ? await seatunnelApi.batchHocon(draft())
        : await seatunnelApi.streamHocon(draft())
    )
  } catch (error) {
    hoconText.value = errorMessage(error, 'HOCON 生成失败')
  } finally {
    hoconLoading.value = false
  }
}

function viewDefinition(row: SeaTunnelJob) {
  hoconText.value = row.jobDefinitionInfo || ''
  hoconVisible.value = true
}

async function execute(row: SeaTunnelJob) {
  try {
    await ElMessageBox.confirm(
      isBatch.value ? `确认立即执行“${row.jobName}”？` : `确认提交运行“${row.jobName}”？`,
      isBatch.value ? '执行任务' : '提交实时任务',
      { type: 'warning' }
    )
    const instanceId = unwrapSeaTunnel(
      isBatch.value
        ? await seatunnelApi.batchExecute(row.id)
        : await seatunnelApi.streamExecute(row.id)
    )
    ElMessage.success(`任务已提交，实例编号 ${instanceId}`)
    await load()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error, '任务执行失败'))
  }
}

async function stopStream(row: SeaTunnelJob) {
  if (!row.executionId) {
    ElMessage.warning('该任务没有可停止的实时实例')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认停止“${row.jobName}”的实时实例？`,
      '停止实时任务',
      { type: 'warning' }
    )
    unwrapSeaTunnel(await seatunnelApi.streamStop(row.executionId))
    ElMessage.success('停止请求已提交')
    await load()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error, '实时任务停止失败'))
  }
}

async function openStreamLog(row: SeaTunnelJob) {
  if (!row.executionId) return
  streamLogVisible.value = true
  streamLogLoading.value = true
  streamLogText.value = ''
  try {
    streamLogText.value = unwrapSeaTunnel(await seatunnelApi.instanceLog(row.executionId))
  } catch (error) {
    streamLogText.value = errorMessage(error, '实时任务日志加载失败')
  } finally {
    streamLogLoading.value = false
  }
}

async function batchExecute() {
  if (!selectedRows.value.length) return
  try {
    await ElMessageBox.confirm(
      `确认依次执行选中的 ${selectedRows.value.length} 个任务？`,
      '批量执行',
      { type: 'warning' }
    )
    let success = 0
    const failures: string[] = []
    for (const row of selectedRows.value) {
      try {
        unwrapSeaTunnel(await seatunnelApi.batchExecute(row.id))
        success += 1
      } catch (error) {
        failures.push(`${row.jobName}: ${errorMessage(error)}`)
      }
    }
    if (failures.length) {
      ElMessage.warning(`成功 ${success} 个，失败 ${failures.length} 个`)
    } else {
      ElMessage.success(`已提交 ${success} 个任务`)
    }
    await load()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error, '批量执行失败'))
  }
}

function openHistory(row: SeaTunnelJob) {
  historyJob.value = row
  historyVisible.value = true
}

async function remove(row: SeaTunnelJob) {
  try {
    await ElMessageBox.confirm(`确认删除“${row.jobName}”？`, '删除任务', { type: 'warning' })
    unwrapSeaTunnel(
      isBatch.value
        ? await seatunnelApi.batchDelete(row.id)
        : await seatunnelApi.streamDelete(row.id)
    )
    ElMessage.success('任务已删除')
    await load()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error, '任务删除失败'))
  }
}

async function toggleSchedule(row: SeaTunnelJob) {
  if (!row.scheduleId) {
    ElMessage.warning('该任务没有可操作的调度记录')
    return
  }
  const active = ['ACTIVE', 'RUNNING', 'NORMAL'].includes((row.scheduleStatus || '').toUpperCase())
  try {
    unwrapSeaTunnel(
      active
        ? await seatunnelApi.scheduleStop(row.scheduleId)
        : await seatunnelApi.scheduleStart(row.scheduleId)
    )
    ElMessage.success(active ? '调度已停止' : '调度已启动')
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error, '调度状态更新失败'))
  }
}

watch(
  () => props.mode,
  () => {
    currentPage.value = 1
    void load()
  }
)

onMounted(async () => {
  await Promise.all([loadDataSources(), load()])
})
</script>

<template>
  <section class="manager">
    <header class="toolbar">
      <el-input
        v-model="query.keyword"
        clearable
        placeholder="任务名称"
        :prefix-icon="Search"
        class="search"
        @keyup.enter="search"
        @clear="search"
      />
      <el-button :icon="Search" @click="search">查询</el-button>
      <el-button :icon="Refresh" @click="load">刷新</el-button>
      <div class="toolbar-spacer" />
      <el-button
        v-if="isBatch && capabilities.jobExecute"
        :icon="VideoPlay"
        :disabled="!selectedRows.length"
        @click="batchExecute"
      >
        批量执行{{ selectedRows.length ? `（${selectedRows.length}）` : '' }}
      </el-button>
      <el-button v-if="capabilities.jobWrite" :icon="Plus" type="primary" @click="openCreate">
        新建{{ title }}任务
      </el-button>
    </header>

    <el-alert
      v-if="!isBatch"
      title="实时任务通过 MySQL CDC 或其它流式 Source 提交 Zeta Engine。运行中的任务可停止并查看实例日志。"
      type="info"
      :closable="false"
      show-icon
    />

    <el-alert
      v-if="false"
      title="实时任务支持定义、表选择、参数保存和 HOCON 预览。当前锁定的 SeaTunnel Web 后端没有可用的流任务执行接口，因此不自研伪造执行能力。"
      type="info"
      :closable="false"
      show-icon
    />

    <el-table
      v-loading="loading"
      :data="list"
      row-key="id"
      border
      @selection-change="(rows: SeaTunnelJob[]) => (selectedRows = rows)"
    >
      <el-table-column v-if="isBatch" type="selection" width="44" />
      <el-table-column prop="jobName" label="任务名称" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="job-name">{{ row.jobName }}</div>
          <span class="muted">{{ row.jobDesc || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="sourceType" label="来源" width="100" />
      <el-table-column prop="sourceTable" label="来源对象" min-width="150" show-overflow-tooltip />
      <el-table-column prop="sinkType" label="目标" width="100" />
      <el-table-column prop="sinkTable" label="目标对象" min-width="150" show-overflow-tooltip />
      <el-table-column prop="lastJobStatus" label="最近运行" width="120">
        <template #default="{ row }">
          <el-tag :type="statusType(row.lastJobStatus)" effect="plain">
            {{ formatStatus(row.lastJobStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="scheduleStatus" label="调度" width="100">
        <template #default="{ row }">
          <el-tag v-if="row.scheduleStatus" :type="statusType(row.scheduleStatus)" effect="plain">
            {{ formatStatus(row.scheduleStatus) }}
          </el-tag>
          <span v-else class="muted">-</span>
        </template>
      </el-table-column>
      <el-table-column prop="updateTime" label="更新时间" width="180" show-overflow-tooltip />
      <el-table-column label="操作" width="420" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="!isBatch && capabilities.streamExecute && !isActiveStatus(row.lastJobStatus)"
            link
            type="primary"
            :icon="VideoPlay"
            @click="execute(row)"
          >
            提交运行
          </el-button>
          <el-button
            v-if="!isBatch && capabilities.jobExecute && isActiveStatus(row.lastJobStatus) && row.executionId"
            link
            type="danger"
            @click="stopStream(row)"
          >
            停止
          </el-button>
          <el-button
            v-if="!isBatch && row.executionId"
            link
            type="primary"
            @click="openStreamLog(row)"
          >
            日志
          </el-button>
          <el-button
            v-if="isBatch && capabilities.jobExecute"
            link
            type="primary"
            :icon="VideoPlay"
            @click="execute(row)"
          >
            执行
          </el-button>
          <el-button v-if="isBatch" link type="primary" @click="openHistory(row)">历史</el-button>
          <el-button
            v-if="isBatch && capabilities.jobExecute && row.scheduleId"
            link
            type="primary"
            @click="toggleSchedule(row)"
          >
            {{ ['ACTIVE', 'RUNNING', 'NORMAL'].includes((row.scheduleStatus || '').toUpperCase()) ? '停止调度' : '启动调度' }}
          </el-button>
          <el-button v-if="capabilities.jobWrite" link type="primary" @click="openEdit(row)">
            编辑
          </el-button>
          <el-button link type="primary" :icon="View" @click="viewDefinition(row)">定义</el-button>
          <el-button v-if="capabilities.jobWrite" link type="danger" @click="remove(row)">
            删除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :description="`暂无${title}任务`" :image-size="76" />
      </template>
    </el-table>

    <el-pagination
      v-if="total > pageSize"
      v-model:current-page="currentPage"
      v-model:page-size="pageSize"
      :total="total"
      layout="total, prev, pager, next"
      class="pagination"
      @current-change="load"
    />

    <el-dialog
      v-model="dialogVisible"
      :title="editing ? `编辑${title}任务` : `新建${title}任务`"
      width="min(1120px, 96vw)"
      destroy-on-close
    >
      <el-form ref="formRef" :model="editor" label-width="118px">
        <div class="form-grid">
          <el-form-item label="任务名称" prop="jobName" :rules="[{ required: true, message: '请输入任务名称' }]">
            <el-input v-model="editor.jobName" maxlength="200" />
          </el-form-item>
          <el-form-item label="并行度">
            <el-input-number v-model="editor.parallelism" :min="1" :max="1000" />
          </el-form-item>
          <el-form-item
            v-if="!isBatch && editor.sourceType === 'MYSQL' && editor.sourceConnector === 'MySQL-CDC'"
            label="CDC Server ID"
          >
            <el-input-number
              v-model="editor.clientId"
              :min="1"
              :max="2148492146"
              :controls="false"
              class="full"
            />
            <span class="field-hint">读取同一 MySQL 的并发 CDC 任务必须使用不同编号。</span>
          </el-form-item>
        </div>
        <el-form-item label="描述">
          <el-input v-model="editor.jobDesc" type="textarea" :rows="2" />
        </el-form-item>

        <div class="form-grid">
          <el-form-item label="来源类型">
            <el-select v-model="editor.sourceType" class="full" @change="onSourceTypeChange">
              <el-option v-for="item in availableDbTypes" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="来源数据源">
            <el-select v-model="editor.sourceId" filterable clearable class="full" @change="onSourceChange">
              <el-option v-for="item in sourceOptions" :key="item.id" :label="item.dbName" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="!isBatch && editor.sourceType === 'MYSQL'" label="来源连接器">
            <el-select v-model="editor.sourceConnector" class="full">
              <el-option label="MySQL CDC（实时增量）" value="MySQL-CDC" />
              <el-option label="JDBC（快照/兼容）" value="JDBC-MYSQL" />
            </el-select>
          </el-form-item>
          <el-form-item label="目标类型">
            <el-select v-model="editor.targetType" class="full" @change="onTargetTypeChange">
              <el-option v-for="item in availableDbTypes" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="目标数据源">
            <el-select v-model="editor.targetId" filterable clearable class="full" @change="onTargetChange">
              <el-option v-for="item in targetOptions" :key="item.id" :label="item.dbName" :value="item.id" />
            </el-select>
          </el-form-item>
        </div>
        <el-alert
          :title="`${sourceMeta.connectorName} -> ${targetMeta.connectorName}`"
          :description="`${sourceMeta.description} ${targetMeta.description}`"
          type="info"
          :closable="false"
          class="connector-hint"
        />
        <div v-if="!isBatch && editor.sourceType === 'KAFKA'" class="form-grid">
          <el-form-item :label="editor.targetType === 'DORIS' ? 'Doris 目标表' : targetObjectLabel">
            <el-input
              v-model="editor.targetTableName"
              :placeholder="targetObjectPlaceholder"
              class="full"
            />
            <span class="field-hint">目标库由目标数据源决定，这里填写实际写入的表名。</span>
          </el-form-item>
        </div>

        <el-form-item v-if="isBatch" label="任务模式">
          <el-radio-group v-model="editor.wholeSync">
            <el-radio-button :value="true">整表同步</el-radio-button>
            <el-radio-button :value="false">手动 JSON</el-radio-button>
          </el-radio-group>
          <span v-if="!editor.wholeSync" class="field-hint">图形 DAG 暂不在本次范围内，保留手动 JSON 作为高级兼容入口。</span>
        </el-form-item>

        <template v-if="structuredMode || !isBatch">
          <div class="section-title">
            {{ isKafkaStream ? 'Kafka 来源' : '表匹配' }}
          </div>
          <template v-if="isKafkaStream">
            <el-form-item label="Topic">
              <div class="inline-control">
                <el-select
                  v-model="editor.kafkaTopic"
                  filterable
                  clearable
                  :loading="kafkaTopicsLoading"
                  placeholder="请选择 Kafka Topic"
                  class="grow"
                >
                  <el-option v-for="item in kafkaTopics" :key="item" :label="item" :value="item" />
                </el-select>
                <el-button :loading="kafkaTopicsLoading" @click="loadKafkaTopics()">
                  刷新 Topic
                </el-button>
              </div>
            </el-form-item>
          </template>
          <template v-else>
            <el-form-item label="匹配方式">
            <el-radio-group v-model="editor.matchMode" @change="onMatchModeChange">
              <el-radio-button value="1">自定义多表</el-radio-button>
              <el-radio-button value="2">正则匹配</el-radio-button>
              <el-radio-button v-if="isBatch" value="3">精准匹配</el-radio-button>
              <el-radio-button value="4">整库</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="editor.matchMode === '2' || editor.matchMode === '3'" label="匹配关键字">
            <div class="inline-control">
              <el-input
                v-model="editor.tableKeyword"
                :placeholder="editor.matchMode === '2' ? `例如 ^orders_.*$` : '例如 orders,order_items'"
                class="grow"
                @keyup.enter="loadCatalogTables"
              />
              <el-button :loading="catalogLoading" @click="loadCatalogTables">查询匹配表</el-button>
            </div>
            <div v-if="referenceTables.length" class="reference-list">
              <el-tag v-for="item in referenceTables" :key="String(item.value)" effect="plain">
                {{ item.label || item.value }}
              </el-tag>
            </div>
          </el-form-item>
          <el-form-item v-else label="来源对象">
            <div class="table-picker">
              <div class="inline-control">
                <span class="field-hint">
                  {{ editor.matchMode === '4' ? `整库已选择 ${editor.sourceTables.length} 张表` : `已选择 ${editor.sourceTables.length} 张表` }}
                </span>
                <el-button :loading="catalogLoading" @click="loadCatalogTables">加载表清单</el-button>
                <el-button :disabled="!editor.sourceTables.length" @click="previewFields">字段与数据预览</el-button>
              </div>
              <el-transfer
                v-if="editor.matchMode === '1'"
                v-model="editor.sourceTables"
                :data="tableTransferData"
                :titles="['可选表', '已选表']"
                filterable
                filter-placeholder="搜索表名"
                class="table-transfer"
              />
              <div v-else class="reference-list">
                <el-tag v-for="table in editor.sourceTables" :key="table" effect="plain">{{ table }}</el-tag>
              </div>
            </div>
            </el-form-item>
          </template>

          <div class="section-title">同步参数</div>
          <div class="form-grid">
            <el-form-item v-if="isBatch" label="每次拉取行数">
              <el-input-number v-model="editor.fetchSize" :min="0" :max="1000000" class="full" />
            </el-form-item>
            <el-form-item v-if="isBatch" label="读取分片大小">
              <el-input-number v-model="editor.splitSize" :min="1" :max="1000000" class="full" />
            </el-form-item>
            <el-form-item label="数据保存模式">
              <el-select v-model="editor.dataSaveMode" class="full">
                <el-option label="追加数据" value="APPEND_DATA" />
                <el-option label="清空后写入" value="DROP_DATA" />
              </el-select>
            </el-form-item>
            <el-form-item label="Schema 保存模式">
              <el-select v-model="editor.schemaSaveMode" class="full">
                <el-option label="不存在则创建" value="CREATE_SCHEMA_WHEN_NOT_EXIST" />
                <el-option label="重新创建" value="RECREATE_SCHEMA" />
                <el-option label="不存在则报错" value="ERROR_WHEN_SCHEMA_NOT_EXIST" />
                <el-option label="忽略" value="IGNORE" />
              </el-select>
            </el-form-item>
            <el-form-item label="批次大小">
              <el-input-number v-model="editor.batchSize" :min="1" :max="1000000" class="full" />
            </el-form-item>
            <el-form-item label="启用 Upsert">
              <el-switch v-model="editor.enableUpsert" />
            </el-form-item>
            <el-form-item v-if="isBatch" label="字段标识格式">
              <el-select v-model="editor.fieldIde" class="full">
                <el-option label="保持原样" value="ORIGINAL" />
                <el-option label="转大写" value="UPPERCASE" />
                <el-option label="转小写" value="LOWERCASE" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="!isBatch" label="Exactly Once">
              <el-switch v-model="editor.exactlyOnce" />
            </el-form-item>
          </div>

          <div v-if="editor.sourceType === 'KAFKA'" class="form-grid">
            <el-form-item label="消费组">
              <el-input v-model="editor.consumerGroup" placeholder="seatunnel-web-consumer" />
            </el-form-item>
            <el-form-item label="起始位点">
              <el-select v-model="editor.startMode" class="full">
                <el-option label="消费组位点" value="group_offsets" />
                <el-option label="最早位点" value="earliest" />
                <el-option label="最新位点" value="latest" />
              </el-select>
            </el-form-item>
            <el-form-item label="消息格式">
              <el-select v-model="editor.format" class="full">
                <el-option label="JSON" value="json" />
                <el-option label="Text" value="text" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="editor.format === 'json'" label="消息字段 Schema">
              <el-input
                v-model="editor.kafkaSchemaText"
                type="textarea"
                :rows="3"
                placeholder='{"order_id":"bigint","customer_name":"string","amount":"decimal(10,2)","event_time":"timestamp"}'
                class="full"
              />
              <span class="field-hint">JSON 字段名映射为行字段；类型使用 SeaTunnel schema 类型。</span>
            </el-form-item>
            <el-form-item v-if="!isBatch" label="停止位点">
              <el-select v-model="editor.stopMode" class="full">
                <el-option label="持续运行" value="never" />
                <el-option label="停止在最新位点" value="latest" />
              </el-select>
            </el-form-item>
          </div>
          <div v-if="!isBatch" class="form-grid">
            <el-form-item label="同步 Schema 变更">
              <el-switch v-model="editor.schemaChange" />
            </el-form-item>
          </div>
          <div v-if="editor.sourceType === 'MONGO'" class="form-grid">
            <el-form-item label="查询条件">
              <el-input v-model="editor.mongoQuery" placeholder='例如 {"status":"active"}' />
            </el-form-item>
            <el-form-item label="字段投影">
              <el-input v-model="editor.mongoProjection" placeholder='例如 {"name":1,"status":1}' />
            </el-form-item>
          </div>
          <div v-if="editor.sourceType === 'REDIS' || editor.targetType === 'REDIS'" class="form-grid">
            <el-form-item label="Redis 数据类型">
              <el-select v-model="editor.redisDataType" class="full">
                <el-option label="String" value="string" />
                <el-option label="Hash" value="hash" />
                <el-option label="List" value="list" />
                <el-option label="Set" value="set" />
                <el-option label="Sorted Set" value="zset" />
              </el-select>
            </el-form-item>
          </div>
          <div class="form-grid">
            <el-form-item label="来源扩展参数">
              <el-input v-model="editor.sourceExtraText" type="textarea" :rows="3" placeholder="每行 key=value" />
            </el-form-item>
            <el-form-item label="目标扩展参数">
              <el-input v-model="editor.targetExtraText" type="textarea" :rows="3" placeholder="每行 key=value" />
            </el-form-item>
          </div>
        </template>

        <el-form-item v-if="isBatch" label="Cron">
          <div class="inline-control">
            <el-input v-model="editor.cronExpression" placeholder="可选，例如 0 0 2 * * ?" class="grow" />
            <el-button :loading="cronLoading" @click="loadCronTimes">预览执行时间</el-button>
          </div>
          <div v-if="cronTimes.length" class="reference-list">
            <el-tag v-for="item in cronTimes" :key="item" effect="plain">{{ item }}</el-tag>
          </div>
        </el-form-item>

        <el-form-item
          label="任务定义"
          prop="jobDefinitionInfo"
          :rules="[{ required: true, message: '请生成或填写任务定义' }]"
        >
          <div class="definition-box">
            <div class="definition-actions">
              <el-button :disabled="isBatch && !editor.wholeSync" @click="generateTemplate">
                按当前选择生成模板
              </el-button>
              <el-button :loading="hoconLoading" @click="previewHocon">生成 HOCON</el-button>
            </div>
            <el-input v-model="editor.jobDefinitionInfo" type="textarea" :rows="16" />
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="hoconVisible" title="SeaTunnel HOCON" width="min(960px, 96vw)">
      <el-input v-model="hoconText" v-loading="hoconLoading" type="textarea" :rows="24" readonly />
    </el-dialog>

    <el-dialog v-model="streamLogVisible" title="实时任务日志" width="min(960px, 96vw)">
      <el-input
        v-model="streamLogText"
        v-loading="streamLogLoading"
        type="textarea"
        :rows="24"
        readonly
      />
    </el-dialog>

    <el-dialog v-model="fieldPreviewVisible" :title="`字段与数据预览：${previewTable}`" width="min(1120px, 96vw)">
      <div v-loading="fieldPreviewLoading">
        <el-descriptions :column="3" border class="preview-summary">
          <el-descriptions-item label="预览表">{{ previewTable || '-' }}</el-descriptions-item>
          <el-descriptions-item label="行数">{{ previewCount ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="来源字段">{{ sourceColumns.length }}</el-descriptions-item>
        </el-descriptions>
        <el-tabs>
          <el-tab-pane label="来源字段">
            <el-table :data="sourceColumns" border size="small">
              <el-table-column prop="fieldName" label="字段" min-width="150" />
              <el-table-column prop="fieldType" label="类型" min-width="140" />
              <el-table-column prop="isNullable" label="可空" width="80" />
              <el-table-column prop="fieldComment" label="备注" min-width="180" />
            </el-table>
          </el-tab-pane>
          <el-tab-pane v-if="targetColumns.length" label="目标字段">
            <el-table :data="targetColumns" border size="small">
              <el-table-column prop="fieldName" label="字段" min-width="150" />
              <el-table-column prop="fieldType" label="类型" min-width="140" />
              <el-table-column prop="isNullable" label="可空" width="80" />
              <el-table-column prop="fieldComment" label="备注" min-width="180" />
            </el-table>
          </el-tab-pane>
          <el-tab-pane label="前 20 行">
            <el-table :data="previewResult?.data || []" border size="small" max-height="420">
              <el-table-column
                v-for="column in previewResult?.columns || []"
                :key="column.name"
                :prop="column.name"
                :label="column.name"
                min-width="140"
                show-overflow-tooltip
              />
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-dialog>

    <TaskHistoryDrawer v-if="isBatch" v-model="historyVisible" :job="historyJob" />
  </section>
</template>

<style scoped>
.manager {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}

.toolbar-spacer {
  flex: 1;
}

.search {
  width: 260px;
}

.pagination {
  justify-content: flex-end;
}

.job-name {
  font-weight: 600;
}

.muted,
.field-hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 18px;
}

.connector-hint {
  margin: 0 0 14px;
}

.full,
.grow {
  width: 100%;
}

.section-title {
  margin: 10px 0 14px;
  padding-left: 10px;
  border-left: 3px solid var(--el-color-primary);
  font-size: 15px;
  font-weight: 600;
}

.inline-control {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.table-picker,
.definition-box {
  width: 100%;
}

.table-transfer {
  margin-top: 12px;
}

.reference-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.definition-actions {
  display: flex;
  gap: 10px;
  margin-bottom: 10px;
}

.preview-summary {
  margin-bottom: 14px;
}

@media (max-width: 760px) {
  .form-grid {
    grid-template-columns: 1fr;
  }

  .inline-control {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
