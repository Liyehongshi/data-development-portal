import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')

const controller = read(
  'RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/portal/SeatunnelApiController.java'
)
const service = read(
  'RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/portal/SeatunnelApiService.java'
)
const client = read('RuoYi-Cloud-Vue3/src/api/portal/seatunnel.ts')
const utils = read('RuoYi-Cloud-Vue3/src/views/data-integration/utils.ts')
const jobManager = read('RuoYi-Cloud-Vue3/src/views/data-integration/components/JobManager.vue')
const dataSourceManager = read(
  'RuoYi-Cloud-Vue3/src/views/data-integration/components/DataSourceManager.vue'
)
const datasourcePlugin = read(
  'components/seatunnel-web/seatunnel-admin/src/main/java/org/apache/seatunnel/admin/service/impl/DatasourcePluginServiceImpl.java'
)
const menuSql = read('RuoYi-Cloud/sql/data-portal-menu.sql')
const connectorController = read(
  'RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/portal/SeatunnelConnectorController.java'
)
const connectorService = read(
  'RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/portal/SeatunnelConnectorService.java'
)
const connectorCatalog = JSON.parse(read(
  'RuoYi-Cloud/ruoyi-modules/ruoyi-system/src/main/resources/portal/seatunnel-connectors.json'
))

const portalPaths = [
  '/capabilities',
  '/datasource/page',
  '/datasource/all',
  '/datasource/option',
  '/datasource/{id}',
  '/datasource/batch',
  '/datasource/batch-test',
  '/datasource/plugin/config',
  '/datasource/plugin/install',
  '/datasource/kafka/{id}/topics',
  '/datasource/kafka/{id}/messages',
  '/datasource/kafka/{id}/configuration',
  '/catalog/{id}/tables',
  '/catalog/{id}/columns',
  '/catalog/{id}/preview',
  '/batch/page',
  '/batch/unique-id',
  '/batch/{id}',
  '/batch/hocon',
  '/batch/{id}/execute',
  '/stream/page',
  '/stream/{id}',
  '/stream/hocon',
  '/stream/{id}/execute',
  '/stream/{id}/runtime',
  '/stream/instances/{id}/stop',
  '/stream/instances/page',
  '/instances/page',
  '/instances/{id}',
  '/instances/{id}/log',
  '/metrics/summary',
  '/metrics/charts',
  '/schedule/{id}/start',
  '/schedule/{id}/stop',
  '/schedule/times'
]

test('portal adapter keeps the verified SeaTunnel Web API inventory', () => {
  for (const path of portalPaths) {
    assert.match(controller, new RegExp(path.replace(/[()]/g, '\\$&').replace(/\{id\}/g, '\\{id\\}')))
  }
})

test('portal adapter separates read, datasource write, job write and execute permissions', () => {
  assert.match(service, /portal:entry:seatunnel-home/)
  assert.match(service, /portal:seatunnel:datasource:write/)
  assert.match(service, /portal:seatunnel:job:write/)
  assert.match(service, /portal:seatunnel:job:execute/)
  assert.match(service, /IDENTIFIER_KEYS/)
  assert.match(service, /normalizeIdentifiers/)
  assert.match(service, /result\.put\("streamExecute", AuthUtil\.hasPermi\(JOB_EXECUTE_PERMISSION\)\)/)
  assert.match(client, /streamExecute:/)
  assert.match(client, /streamRuntime:/)
  assert.match(client, /streamStop:/)
  for (const permission of [
    'portal:seatunnel:datasource:write',
    'portal:seatunnel:job:write',
    'portal:seatunnel:job:execute'
  ]) {
    assert.match(menuSql, new RegExp(permission))
  }
})

test('self-developed client does not depend on missing legacy APIs', () => {
  assert.doesNotMatch(client, /\/task-definition/)
  assert.doesNotMatch(client, /\/task-execution/)
  assert.doesNotMatch(client, /\/datax\//)
})

test('self-developed client preserves snowflake identifiers as strings', () => {
  assert.match(client, /id: string/)
  assert.match(client, /jobDefinitionId\?: string/)
  assert.match(client, /jobEngineId\?: string/)
})

test('connector catalog is pinned, allowlisted and permission protected', () => {
  assert.ok(connectorCatalog.connectors.length >= 20)
  assert.match(connectorCatalog.repository, /^https:\/\/repo\.maven\.apache\.org\/maven2$/)
  for (const connector of connectorCatalog.connectors) {
    assert.equal(connector.version, '3.1.0')
    assert.match(connector.digest, connector.digestAlgorithm === 'SHA-512'
      ? /^[0-9a-f]{128}$/
      : /^[0-9a-f]{40}$/)
  }
  assert.match(connectorController, /\/\{id\}\/ensure/)
  assert.match(connectorController, /\/\{id\}\/sync/)
  assert.match(connectorController, /\/sync-missing/)
  assert.match(connectorService, /portal:seatunnel:connector:install/)
  assert.match(connectorService, /HttpClient\.Redirect\.NEVER/)
  assert.match(connectorService, /ATOMIC_MOVE/)
  assert.match(menuSql, /portal:seatunnel:connector:install/)
  assert.match(client, /connectorCatalog/)
  assert.match(client, /connectorEnsure/)
  assert.match(utils, /label: 'MongoDB'[\s\S]*value: 'MONGO'/)
  assert.match(utils, /label: 'Redis'[\s\S]*value: 'REDIS'/)
  assert.match(utils, /MONGO:[\s\S]*connectorId: 'mongodb'/)
  assert.match(utils, /REDIS:[\s\S]*connectorId: 'redis'/)
  assert.match(utils, /KAFKA:[\s\S]*connectorType: 'Kafka'/)
  assert.match(utils, /const dbTypeOptions: DbTypeOption\[\] = \[/)
  assert.match(utils, /dbTypeMeta\.MYSQL/)
  assert.match(utils, /dbTypeMeta\.ORACLE/)
  assert.match(utils, /dbTypeMeta\.PGSQL/)
  assert.match(utils, /dbTypeMeta\.KAFKA/)
  assert.match(utils, /dbTypeMeta\.MONGO/)
  assert.match(utils, /dbTypeMeta\.REDIS/)
  assert.match(utils, /dbTypeMeta\.DORIS/)
  assert.match(utils, /dbTypeMeta\.STARROCKS/)
  assert.match(utils, /dbTypeMeta\.CLICKHOUSE/)
  assert.match(utils, /dbTypeMeta\.SQLSERVER/)
  assert.match(utils, /JDBC-CLICKHOUSE/)
  assert.match(utils, /JDBC-SQLSERVER/)
  assert.match(jobManager, /const availableDbTypes = computed\(\(\) => dbTypeOptions\)/)
  assert.equal((jobManager.match(/v-for="item in availableDbTypes"/g) || []).length, 2)
  assert.match(utils, /DORIS:[\s\S]*connectorId: 'doris'/)
  assert.match(utils, /DORIS:[\s\S]*connectorType: 'Doris'/)
  assert.match(client, /hidden\?: boolean/)
  assert.match(dataSourceManager, /!field\.hidden/)
  for (const key of ['topic', 'consumerGroup', 'startMode', 'format', 'commitOnCheckpoint']) {
    assert.match(datasourcePlugin, new RegExp(`"${key}"`))
  }
  assert.ok(connectorCatalog.connectors.find(item => item.id === 'mongodb')
    .dataSourceTypes.includes('MONGO'))
  assert.ok(connectorCatalog.connectors.find(item => item.id === 'redis')
    .dataSourceTypes.includes('REDIS'))
})
