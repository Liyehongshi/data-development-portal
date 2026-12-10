export type SeaTunnelDbType =
  | 'MYSQL'
  | 'ORACLE'
  | 'PGSQL'
  | 'DORIS'
  | 'STARROCKS'
  | 'CLICKHOUSE'
  | 'SQLSERVER'
  | 'KAFKA'
  | 'MONGO'
  | 'REDIS'

export type DbTypeOption = {
  label: string
  value: SeaTunnelDbType
  connectorId: string
  connectorName: string
  connectorType: string
  pluginName: string
  description: string
  objectLabel: string
  sourcePlaceholder: string
  targetPlaceholder: string
}

const dbTypeMeta: Record<SeaTunnelDbType, DbTypeOption> = {
  MYSQL: {
    label: 'MySQL',
    value: 'MYSQL',
    connectorId: 'jdbc',
    connectorName: 'JDBC',
    connectorType: 'Jdbc',
    pluginName: 'JDBC-MYSQL',
    description: 'MySQL 兼容 JDBC 数据源；Doris FE 的 9030 端口也使用此类型接入。',
    objectLabel: '表',
    sourcePlaceholder: '例如 source_db.orders',
    targetPlaceholder: '例如 target_db.orders'
  },
  ORACLE: {
    label: 'Oracle',
    value: 'ORACLE',
    connectorId: 'jdbc',
    connectorName: 'JDBC',
    connectorType: 'Jdbc',
    pluginName: 'JDBC-ORACLE',
    description: 'Oracle JDBC 数据源，需准备 Oracle JDBC 驱动并填写服务名或 SID。',
    objectLabel: '表',
    sourcePlaceholder: '例如 SCHEMA.ORDERS',
    targetPlaceholder: '例如 SCHEMA.ORDERS'
  },
  PGSQL: {
    label: 'PostgreSQL',
    value: 'PGSQL',
    connectorId: 'jdbc',
    connectorName: 'JDBC',
    connectorType: 'Jdbc',
    pluginName: 'JDBC-PGSQL',
    description: 'PostgreSQL JDBC 数据源，支持 schema 下的表同步。',
    objectLabel: '表',
    sourcePlaceholder: '例如 public.orders',
    targetPlaceholder: '例如 public.orders'
  },
  DORIS: {
    label: 'Doris',
    value: 'DORIS',
    connectorId: 'doris',
    connectorName: 'Doris',
    connectorType: 'Doris',
    pluginName: 'Doris',
    description: 'Doris 使用原生 Stream Load/Source Connector，FE 查询端口默认 9030、HTTP 端口默认 8030。',
    objectLabel: '表',
    sourcePlaceholder: '例如 db.orders',
    targetPlaceholder: '例如 db.orders'
  },
  STARROCKS: {
    label: 'StarRocks',
    value: 'STARROCKS',
    connectorId: 'jdbc',
    connectorName: 'JDBC',
    connectorType: 'Jdbc',
    pluginName: 'JDBC-MYSQL',
    description: 'StarRocks 使用 MySQL 兼容协议接入 FE，默认端口 9030；任务复用 JDBC Source/Sink。',
    objectLabel: '表',
    sourcePlaceholder: '例如 db.orders',
    targetPlaceholder: '例如 db.orders'
  },
  CLICKHOUSE: {
    label: 'ClickHouse',
    value: 'CLICKHOUSE',
    connectorId: 'jdbc',
    connectorName: 'JDBC',
    connectorType: 'Jdbc',
    pluginName: 'JDBC-CLICKHOUSE',
    description: 'ClickHouse 使用 JDBC 连接，默认 HTTP 端口 8123，需安装或保留 ClickHouse JDBC 驱动。',
    objectLabel: '表',
    sourcePlaceholder: '例如 default.orders',
    targetPlaceholder: '例如 default.orders'
  },
  SQLSERVER: {
    label: 'SQL Server',
    value: 'SQLSERVER',
    connectorId: 'jdbc',
    connectorName: 'JDBC',
    connectorType: 'Jdbc',
    pluginName: 'JDBC-SQLSERVER',
    description: 'SQL Server 使用 JDBC 连接，默认端口 1433，需安装或保留 Microsoft JDBC 驱动。',
    objectLabel: '表',
    sourcePlaceholder: '例如 dbo.orders',
    targetPlaceholder: '例如 dbo.orders'
  },
  KAFKA: {
    label: 'Kafka',
    value: 'KAFKA',
    connectorId: 'kafka',
    connectorName: 'Kafka',
    connectorType: 'Kafka',
    pluginName: 'Kafka',
    description: 'Kafka Connector 支持 Topic 读取和写入；连接协议由数据源统一保存。',
    objectLabel: 'Topic',
    sourcePlaceholder: '例如 orders',
    targetPlaceholder: '例如 orders.sink'
  },
  MONGO: {
    label: 'MongoDB',
    value: 'MONGO',
    connectorId: 'mongodb',
    connectorName: 'MongoDB',
    connectorType: 'MongoDB',
    pluginName: 'MongoDB',
    description: 'MongoDB 使用标准 URI 连接，任务对象填写集合名称，可选 query/projection。',
    objectLabel: '集合',
    sourcePlaceholder: '例如 users',
    targetPlaceholder: '例如 users_copy'
  },
  REDIS: {
    label: 'Redis',
    value: 'REDIS',
    connectorId: 'redis',
    connectorName: 'Redis',
    connectorType: 'Redis',
    pluginName: 'Redis',
    description: 'Redis 支持 SINGLE/CLUSTER；来源填写 key 或匹配模式，目标填写 key。',
    objectLabel: 'Key',
    sourcePlaceholder: '例如 user:*',
    targetPlaceholder: '例如 user:sync'
  }
}

export const dbTypeOptions: DbTypeOption[] = [
  dbTypeMeta.MYSQL,
  dbTypeMeta.ORACLE,
  dbTypeMeta.PGSQL,
  dbTypeMeta.DORIS,
  dbTypeMeta.STARROCKS,
  dbTypeMeta.CLICKHOUSE,
  dbTypeMeta.SQLSERVER,
  dbTypeMeta.KAFKA,
  dbTypeMeta.MONGO,
  dbTypeMeta.REDIS
]

export function connectorMeta(dbType?: string) {
  return dbTypeMeta[(dbType || 'MYSQL') as SeaTunnelDbType] || dbTypeMeta.MYSQL
}

export function connectorIdForDbType(dbType?: string) {
  return connectorMeta(dbType).connectorId
}

export function objectLabelForDbType(dbType?: string) {
  return connectorMeta(dbType).objectLabel
}

export function objectPlaceholderForDbType(dbType?: string, direction: 'source' | 'target' = 'source') {
  const meta = connectorMeta(dbType)
  return direction === 'source' ? meta.sourcePlaceholder : meta.targetPlaceholder
}

export function formatStatus(status?: string) {
  const labels: Record<string, string> = {
    CONNECTED_SUCCESS: '已连接',
    CONNECTED_FAILED: '连接失败',
    CONNECTING: '连接中',
    CONNECTED_NONE: '未连接',
    INITIALIZING: '初始化',
    CREATED: '已创建',
    PENDING: '等待中',
    SCHEDULED: '已调度',
    RUNNING: '运行中',
    RUNNING_EXECUTION: '运行中',
    FAILING: '失败处理中',
    FAILED: '失败',
    FAILURE: '失败',
    DOING_SAVEPOINT: '保存点中',
    SAVEPOINT_DONE: '保存点完成',
    CANCELING: '取消中',
    CANCELED: '已取消',
    FINISHED: '已完成',
    SUCCESS: '成功',
    UNKNOWABLE: '状态未知',
    NORMAL: '正常',
    PAUSED: '已暂停',
    STOPPED: '已停止',
    ACTIVE: '运行中'
  }
  return labels[status || ''] || status || '未知'
}

export function statusType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  const value = (status || '').toUpperCase()
  if (['CONNECTED_SUCCESS', 'FINISHED', 'SUCCESS', 'SAVEPOINT_DONE', 'NORMAL', 'ACTIVE'].includes(value)) {
    return 'success'
  }
  if (['CONNECTING', 'INITIALIZING', 'CREATED', 'PENDING', 'SCHEDULED', 'DOING_SAVEPOINT', 'CANCELING', 'PAUSED'].includes(value)) {
    return 'warning'
  }
  if (['CONNECTED_FAILED', 'FAILING', 'FAILED', 'FAILURE', 'CANCELED', 'STOPPED'].includes(value)) {
    return 'danger'
  }
  if (['RUNNING', 'RUNNING_EXECUTION'].includes(value)) {
    return 'primary'
  }
  return 'info'
}

export function parseJson<T>(value?: string, fallback?: T): T | undefined {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

export function errorMessage(error: unknown, fallback = '操作失败') {
  if (error instanceof Error && error.message) return error.message
  return fallback
}

export function createWholeSyncDefinition(options: {
  sourceType: string
  targetType: string
  sourceId?: string
  targetId?: string
  targetTable?: string
  table?: string
  tables?: string[]
  matchMode?: string
  tableKeyword?: string
  startMode?: string
  fetchSize?: string | number
  splitSize?: string | number
  dataSaveMode?: string
  batchSize?: string | number
  schemaSaveMode?: string
  enableUpsert?: boolean | string
  fieldIde?: string
  sourceParams?: Record<string, unknown>
  targetParams?: Record<string, unknown>
}) {
  const source = connectorMeta(options.sourceType)
  const target = connectorMeta(options.targetType)
  const tables = options.tables?.length
    ? options.tables
    : options.table
      ? [options.table]
      : []
  return {
    source: {
      dbType: options.sourceType,
      connectorType: source.connectorType,
      datasourceId: options.sourceId || '',
      pluginName: source.pluginName,
      extraParams: toExtraParams(options.sourceParams),
      fetchSize: Number(options.fetchSize ?? 8000),
      splitSize: Number(options.splitSize ?? 8096),
      startMode: options.startMode || (options.sourceType === 'KAFKA' ? 'earliest' : 'initial')
    },
    target: {
      dbType: options.targetType,
      connectorType: target.connectorType,
      datasourceId: options.targetId || '',
      pluginName: target.pluginName,
      extraParams: toExtraParams(options.targetParams),
      ...(options.targetTable ? { tableName: options.targetTable } : {}),
      dataSaveMode: options.dataSaveMode || 'APPEND_DATA',
      batchSize: Number(options.batchSize ?? 10000),
      schemaSaveMode: options.schemaSaveMode || 'CREATE_SCHEMA_WHEN_NOT_EXIST',
      enableUpsert: options.enableUpsert ?? true,
      fieldIde: options.fieldIde || 'ORIGINAL'
    },
    tableMatch: {
      mode: options.matchMode || '1',
      tables,
      ...(options.tableKeyword ? { keyword: options.tableKeyword } : {})
    }
  }
}

export function createStreamDefinition(options: {
  sourceType: string
  targetType: string
  sourceConnectorType?: string
  sourcePluginName?: string
  sourceId?: string
  targetId?: string
  table?: string
  tables?: string[]
  matchMode?: string
  tableKeyword?: string
  startMode?: string
  stopMode?: string
  schemaChange?: boolean | string
  dataSaveMode?: string
  batchSize?: string | number
  exactlyOnce?: boolean | string
  schemaSaveMode?: string
  enableUpsert?: boolean | string
  sourceParams?: Record<string, unknown>
  targetParams?: Record<string, unknown>
}) {
  const source = connectorMeta(options.sourceType)
  const target = connectorMeta(options.targetType)
  const tables = options.tables?.length
    ? options.tables
    : options.table
      ? [options.table]
      : []
  return {
    source: {
      dbType: options.sourceType,
      connectorType: options.sourceConnectorType || source.connectorType,
      datasourceId: options.sourceId || '',
      pluginName: options.sourcePluginName || source.pluginName,
      extraParams: toExtraParams(options.sourceParams),
      startMode: options.startMode || (options.sourceType === 'KAFKA' ? 'earliest' : 'initial'),
      stopMode: options.stopMode || 'never',
      schemaChange: options.schemaChange ?? true
    },
    target: {
      dbType: options.targetType,
      connectorType: target.connectorType,
      datasourceId: options.targetId || '',
      pluginName: target.pluginName,
      extraParams: toExtraParams(options.targetParams),
      dataSaveMode: options.dataSaveMode || 'APPEND_DATA',
      batchSize: Number(options.batchSize ?? 10000),
      exactlyOnce: options.exactlyOnce ?? false,
      schemaSaveMode: options.schemaSaveMode || 'CREATE_SCHEMA_WHEN_NOT_EXIST',
      enableUpsert: options.enableUpsert ?? true
    },
    tableMatch: {
      mode: options.matchMode || '1',
      tables,
      ...(options.tableKeyword ? { keyword: options.tableKeyword } : {})
    }
  }
}

function toExtraParams(params?: Record<string, unknown>) {
  return Object.entries(params || {})
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([key, value]) => ({ key, value: String(value) }))
}
