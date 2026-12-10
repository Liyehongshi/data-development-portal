import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const apiPrefix = '/prod-api/system/portal/seatunnel/api'
const redisName = 'portal-demo-redis'
const mongoName = 'portal-demo-mongo'
const kafkaName = 'portal-demo-kafka'
const extendedNames = {
  DORIS: 'portal-demo-doris-type',
  STARROCKS: 'portal-demo-starrocks-type',
  CLICKHOUSE: 'portal-demo-clickhouse-type',
  SQLSERVER: 'portal-demo-sqlserver-type'
}
const mongoContainer = 'data-development-portal-mongo-test'

function docker(args, options = {}) {
  const result = spawnSync('docker', args, { encoding: 'utf8', ...options })
  if (result.error) throw result.error
  if (result.status !== 0 && !options.allowFailure) {
    throw new Error(result.stderr || result.stdout)
  }
  return result
}

function ensureMongo() {
  const existing = docker(['inspect', mongoContainer], { allowFailure: true })
  if (existing.status === 0) return false
  const network = docker(['inspect', 'data-development-portal-dev-system-1', '--format',
    '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}']).stdout.trim()
  docker(['run', '-d', '--rm', '--name', mongoContainer, '--network', network, 'mongo:7'])
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    const ping = docker(['exec', mongoContainer, 'mongosh', '--quiet', '--eval',
      'db.adminCommand({ping:1}).ok'], { allowFailure: true })
    if (ping.status === 0 && ping.stdout.trim() === '1') return true
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500)
  }
  throw new Error('MongoDB 测试容器未就绪')
}

async function authenticate(page) {
  const user = JSON.parse(readFileSync(join(dev, '.state/realm.json'), 'utf8'))
    .users.find(entry => entry.username === 'admin')
  await page.goto(portal + '/login', { waitUntil: 'domcontentloaded' })
  const signIn = page.getByRole('button', { name: '统一身份登录' })
  const retry = page.getByRole('button', { name: '重试', exact: true })
  for (let attempt = 0; attempt < 3; attempt++) {
    await signIn.or(retry).waitFor({ timeout: 45000 })
    if (await signIn.isVisible()) break
    await retry.click({ noWaitAfter: true })
    await retry.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {})
  }
  await signIn.click({ noWaitAfter: true })
  await page.locator('#username').fill(user.username)
  await page.locator('#password').fill(user.credentials[0].value)
  await page.locator('#kc-login').click({ noWaitAfter: true })
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.locator('.app-wrapper').or(retry).waitFor({ timeout: 45000 })
    if (await page.locator('.app-wrapper').isVisible()) return
    await retry.click({ noWaitAfter: true })
    await retry.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {})
  }
  throw new Error('门户统一登录未完成')
}

async function callApi(page, path, method = 'GET', body) {
  return page.evaluate(async ({ apiPrefix, path, method, body }) => {
    const token = document.cookie
      .split('; ')
      .find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const response = await fetch(apiPrefix + path, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    const result = await response.json()
    if (result.code !== 0) throw new Error(result.message || `${method} ${path} failed`)
    return result.data
  }, { apiPrefix, path, method, body })
}

async function ensureDataSource(page, body) {
  const result = await callApi(page, '/datasource/page', 'POST', {
    pageNo: 1,
    pageSize: 20,
    dbName: body.dbName
  })
  const existing = result.bizData.find(item => item.dbName === body.dbName)
  if (existing) {
    await callApi(page, `/datasource/${existing.id}`, 'PUT', body)
    return existing.id
  }
  return (await callApi(page, '/datasource', 'POST', body)).id
}

function wholeSync(sourceId, targetId, sourceType, sinkType, table) {
  const connector = ({ MONGO: 'MongoDB', REDIS: 'Redis', KAFKA: 'Kafka' })[sourceType] || 'Jdbc'
  const plugin = type => ({
    MONGO: 'MongoDB',
    REDIS: 'Redis',
    KAFKA: 'Kafka',
    MYSQL: 'JDBC-MYSQL',
    ORACLE: 'JDBC-ORACLE',
    PGSQL: 'JDBC-PGSQL',
    DORIS: 'Doris',
    STARROCKS: 'JDBC-MYSQL',
    CLICKHOUSE: 'JDBC-CLICKHOUSE',
    SQLSERVER: 'JDBC-SQLSERVER'
  })[type] || 'JDBC-MYSQL'
  const targetConnector = ({ MONGO: 'MongoDB', REDIS: 'Redis', KAFKA: 'Kafka' })[sinkType] || 'Jdbc'
  return {
    source: {
      dbType: sourceType,
      connectorType: connector,
      datasourceId: sourceId,
      pluginName: plugin(sourceType),
      extraParams: [],
      fetchSize: '1000',
      splitSize: '8096'
    },
    target: {
      dbType: sinkType,
      connectorType: targetConnector,
      datasourceId: targetId,
      pluginName: plugin(sinkType),
      extraParams: [],
      dataSaveMode: 'APPEND_DATA',
      batchSize: '1000',
      schemaSaveMode: 'CREATE_SCHEMA_WHEN_NOT_EXIST',
      enableUpsert: 'false',
      fieldIde: 'LOWERCASE'
    },
    tableMatch: {
      mode: '1',
      tables: [table]
    }
  }
}

const { chromium } = await import('playwright-core')
const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const page = await browser.newPage()
let createdMongo = false

try {
  createdMongo = ensureMongo()
  await authenticate(page)
  const redisId = await ensureDataSource(page, {
    dbName: redisName,
    dbType: 'REDIS',
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      type: 'REDIS',
      mode: 'SINGLE',
      host: 'redis',
      port: '6379',
      dbNum: '0',
      user: '',
      auth: '',
      nodes: []
    }),
    remark: 'Portal Redis datasource verification'
  })
  assert.equal(await callApi(page, `/datasource/${redisId}/test`), true)
  const redisForm = await callApi(page, '/datasource/plugin/config?pluginType=REDIS')
  assert.ok(redisForm.formFields.some(field => field.key === 'mode'))

  const mongoId = await ensureDataSource(page, {
    dbName: mongoName,
    dbType: 'MONGO',
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      type: 'MONGO',
      uri: 'mongodb://data-development-portal-mongo-test:27017',
      database: 'portal_demo'
    }),
    remark: 'Portal MongoDB datasource verification'
  })
  assert.equal(await callApi(page, `/datasource/${mongoId}/test`), true)
  const mongoForm = await callApi(page, '/datasource/plugin/config?pluginType=MONGO')
  assert.ok(mongoForm.formFields.some(field => field.key === 'uri'))

  const kafkaId = await ensureDataSource(page, {
    dbName: kafkaName,
    dbType: 'KAFKA',
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      type: 'KAFKA',
      bootstrapServers: 'kafka:9092',
      securityProtocol: 'PLAINTEXT',
      topic: 'portal-input',
      consumerGroup: 'portal-e2e-consumer',
      startMode: 'earliest',
      format: 'json',
      commitOnCheckpoint: true
    }),
    remark: 'Portal Kafka HOCON verification'
  })
  const kafkaForm = await callApi(page, '/datasource/plugin/config?pluginType=KAFKA')
  assert.ok(kafkaForm.formFields.some(field => field.key === 'bootstrapServers'))
  assert.ok(kafkaForm.formFields.some(field => field.key === 'securityProtocol'))
  for (const key of ['topic', 'consumerGroup', 'startMode', 'format', 'commitOnCheckpoint']) {
    assert.ok(kafkaForm.formFields.some(field => field.key === key))
  }
  const kafkaDetail = await callApi(page, `/datasource/${kafkaId}`)
  const kafkaParams = JSON.parse(kafkaDetail.originalJson || kafkaDetail.connectionParams)
  assert.equal(kafkaParams.topic, 'portal-input')
  assert.equal(kafkaParams.consumerGroup, 'portal-e2e-consumer')
  assert.equal(kafkaParams.startMode, 'earliest')

  const extendedForms = {}
  for (const type of Object.keys(extendedNames)) {
    const form = await callApi(page, `/datasource/plugin/config?pluginType=${type}`)
    assert.ok(form.formFields.some(field => field.key === 'host'))
    assert.ok(form.formFields.some(field => field.key === 'port'))
    assert.ok(form.formFields.some(field => field.key === 'database'))
    const port = form.formFields.find(field => field.key === 'port')
    const driver = form.formFields.find(field => field.key === 'driverLocation')
    assert.equal(String(port.defaultValue), type === 'CLICKHOUSE'
      ? '8123'
      : type === 'SQLSERVER' ? '1433' : '9030')
    assert.ok(driver.defaultValue)
    extendedForms[type] = form
  }

  const clickHouseId = await ensureDataSource(page, {
    dbName: extendedNames.CLICKHOUSE,
    dbType: 'CLICKHOUSE',
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      type: 'CLICKHOUSE',
      host: 'clickhouse',
      port: '8123',
      database: 'default',
      user: 'default',
      password: '',
      driverLocation: 'clickhouse-jdbc-0.3.2-patch11.jar'
    }),
    remark: 'Portal ClickHouse form/HOCON verification'
  })
  const sqlServerId = await ensureDataSource(page, {
    dbName: extendedNames.SQLSERVER,
    dbType: 'SQLSERVER',
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      type: 'SQLSERVER',
      host: 'sqlserver',
      port: '1433',
      database: 'master',
      user: 'sa',
      password: 'not-used-by-hocon',
      driverLocation: 'mssql-jdbc-9.2.1.jre8.jar'
    }),
    remark: 'Portal SQL Server form/HOCON verification'
  })

  const kafkaHocon = await callApi(page, '/batch/hocon', 'POST', {
    jobName: 'portal-kafka-hocon',
    wholeSync: true,
    parallelism: 1,
    sourceType: 'KAFKA',
    sinkType: 'KAFKA',
    sourceTable: 'portal-input',
    sinkTable: 'portal-output',
    jobDefinitionInfo: JSON.stringify(
      wholeSync(kafkaId, kafkaId, 'KAFKA', 'KAFKA', 'portal-input')
    ),
    scheduleStatus: 'PAUSED'
  })
  assert.match(kafkaHocon, /Kafka/)
  assert.match(kafkaHocon, /bootstrap\s*\{[\s\S]*servers/)
  assert.match(kafkaHocon, /topic/)
  assert.match(kafkaHocon, /consumer\s*\{[\s\S]*group/)

  const clickHouseHocon = await callApi(page, '/batch/hocon', 'POST', {
    jobName: 'portal-clickhouse-hocon',
    wholeSync: true,
    parallelism: 1,
    sourceType: 'KAFKA',
    sinkType: 'CLICKHOUSE',
    sourceTable: 'portal-input',
    sinkTable: 'portal_output',
    jobDefinitionInfo: JSON.stringify(
      wholeSync(kafkaId, clickHouseId, 'KAFKA', 'CLICKHOUSE', 'portal_output')
    ),
    scheduleStatus: 'PAUSED'
  })
  assert.match(clickHouseHocon, /jdbc:clickhouse:\/\/clickhouse:8123\/default/)
  assert.match(clickHouseHocon, /com\.clickhouse\.jdbc\.ClickHouseDriver/)

  const sqlServerHocon = await callApi(page, '/batch/hocon', 'POST', {
    jobName: 'portal-sqlserver-hocon',
    wholeSync: true,
    parallelism: 1,
    sourceType: 'KAFKA',
    sinkType: 'SQLSERVER',
    sourceTable: 'portal-input',
    sinkTable: 'portal_output',
    jobDefinitionInfo: JSON.stringify(
      wholeSync(kafkaId, sqlServerId, 'KAFKA', 'SQLSERVER', 'portal_output')
    ),
    scheduleStatus: 'PAUSED'
  })
  assert.match(sqlServerHocon, /jdbc:sqlserver:\/\/sqlserver:1433/)
  assert.match(sqlServerHocon, /com\.microsoft\.sqlserver\.jdbc\.SQLServerDriver/)

  const redisHocon = await callApi(page, '/batch/hocon', 'POST', {
    jobName: 'portal-redis-hocon',
    wholeSync: true,
    parallelism: 1,
    sourceType: 'REDIS',
    sinkType: 'REDIS',
    sourceTable: 'portal:hocon:*',
    sinkTable: 'portal:hocon:result',
    jobDefinitionInfo: JSON.stringify(
      wholeSync(redisId, redisId, 'REDIS', 'REDIS', 'portal:hocon:*')
    ),
    scheduleStatus: 'PAUSED'
  })
  assert.match(redisHocon, /Redis/)
  assert.match(redisHocon, /keys/)

  const mongoHocon = await callApi(page, '/batch/hocon', 'POST', {
    jobName: 'portal-mongo-hocon',
    wholeSync: true,
    parallelism: 1,
    sourceType: 'MONGO',
    sinkType: 'MONGO',
    sourceTable: 'orders',
    sinkTable: 'orders_copy',
    jobDefinitionInfo: JSON.stringify(
      wholeSync(mongoId, mongoId, 'MONGO', 'MONGO', 'orders')
    ),
    scheduleStatus: 'PAUSED'
  })
  assert.match(mongoHocon, /MongoDB/)
  assert.match(mongoHocon, /sync-string\s*=\s*true/)
  await callApi(page, `/datasource/${sqlServerId}`, 'DELETE')
  await callApi(page, `/datasource/${clickHouseId}`, 'DELETE')
  await callApi(page, `/datasource/${kafkaId}`, 'DELETE')
  await callApi(page, `/datasource/${mongoId}`, 'DELETE')
  console.log(`Redis/MongoDB/Kafka/扩展 JDBC 数据源与 HOCON 验收通过：${redisId}, ${mongoId}, ${kafkaId}, ${clickHouseId}, ${sqlServerId}`)
} finally {
  await browser.close()
  if (createdMongo) {
    docker(['rm', '-f', mongoContainer], { allowFailure: true })
  }
}
