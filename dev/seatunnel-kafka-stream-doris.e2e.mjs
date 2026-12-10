import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const apiPrefix = '/prod-api/system/portal/seatunnel/api'
const kafkaContainer = 'portal-kafka-test'
const kafkaName = 'portal-kafka-realtime'
const dorisName = 'portal-kafka-doris'
const jobName = 'portal-kafka-realtime-to-doris'
const topic = 'portal_realtime_orders'
const database = 'portal_seatunnel_demo'
const table = 'portal_realtime_orders'
const targetUser = 'portal_kafka_sink'
const schema = JSON.stringify({
  order_id: 'bigint',
  customer_name: 'string',
  amount: 'decimal(10,2)',
  event_time: 'timestamp'
})

function runtimeEnv() {
  return Object.fromEntries(
    readFileSync(join(dev, '.state/runtime.env'), 'utf8')
      .trim()
      .split(/\r?\n/)
      .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  )
}

function docker(args, options = {}) {
  const result = spawnSync('docker', args, { encoding: 'utf8', ...options })
  if (result.error) throw result.error
  if (result.status !== 0 && !options.allowFailure) {
    throw new Error(result.stderr || result.stdout)
  }
  return result
}

function dockerExec(container, args, input) {
  const result = docker(['exec', '-i', container, ...args], {
    input,
    encoding: 'utf8'
  })
  return result.stdout.trim()
}

function doris(sql) {
  return dockerExec(
    'data-development-portal-dev-doris-fe-1',
    ['mysql', '--host=127.0.0.1', '--port=9030', '--user=root', '-N'],
    sql
  )
}

function ensureKafka() {
  const running = docker(
    ['inspect', '-f', '{{.State.Running}}', kafkaContainer],
    { allowFailure: true }
  )
  if (running.status === 0 && running.stdout.trim() === 'true') return

  docker(['rm', '-f', kafkaContainer], { allowFailure: true })
  const network = docker([
    'inspect',
    'data-development-portal-dev-seatunnel-1',
    '--format',
    '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}'
  ]).stdout.trim()
  docker([
    'run',
    '-d',
    '--rm',
    '--name',
    kafkaContainer,
    '--network',
    network,
    '--network-alias',
    'kafka',
    '-e',
    'KAFKA_NODE_ID=1',
    '-e',
    'KAFKA_PROCESS_ROLES=broker,controller',
    '-e',
    'KAFKA_LISTENERS=PLAINTEXT://:9092,CONTROLLER://:9093',
    '-e',
    'KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://kafka:9092',
    '-e',
    'KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER',
    '-e',
    'KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT',
    '-e',
    'KAFKA_CONTROLLER_QUORUM_VOTERS=1@kafka:9093',
    '-e',
    'KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1',
    '-e',
    'KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1',
    '-e',
    'KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1',
    '-e',
    'KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0',
    '-e',
    'KAFKA_NUM_PARTITIONS=1',
    'apache/kafka:3.7.0'
  ])

  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    const ready = docker(
      [
        'exec',
        kafkaContainer,
        '/opt/kafka/bin/kafka-topics.sh',
        '--bootstrap-server',
        'kafka:9092',
        '--list'
      ],
      { allowFailure: true }
    )
    if (ready.status === 0) return
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500)
  }
  throw new Error('Kafka broker did not become ready')
}

function prepareKafkaTopic() {
  dockerExec(kafkaContainer, [
    '/opt/kafka/bin/kafka-topics.sh',
    '--bootstrap-server',
    'kafka:9092',
    '--create',
    '--if-not-exists',
    '--topic',
    topic,
    '--partitions',
    '1',
    '--replication-factor',
    '1'
  ])
}

function prepareDoris(password) {
  const escapedPassword = password.replaceAll("'", "''")
  doris(`
DROP TABLE IF EXISTS ${database}.${table};
CREATE TABLE ${database}.${table} (
  order_id BIGINT,
  customer_name VARCHAR(100),
  amount DECIMAL(10,2),
  event_time DATETIME
) UNIQUE KEY(order_id)
DISTRIBUTED BY HASH(order_id) BUCKETS 1
PROPERTIES ('replication_num'='1');
DROP USER IF EXISTS '${targetUser}'@'%';
CREATE USER '${targetUser}'@'%' IDENTIFIED BY '${escapedPassword}';
GRANT ALL ON ${database}.* TO '${targetUser}'@'%';
`)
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
  throw new Error('Portal login did not complete')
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
  const created = await callApi(page, '/datasource', 'POST', body)
  return created.id
}

function streamDefinition(sourceId, targetId) {
  return {
    source: {
      dbType: 'KAFKA',
      connectorType: 'Kafka',
      datasourceId: sourceId,
      pluginName: 'Kafka',
      extraParams: [
        { key: 'consumerGroup', value: 'portal-kafka-stream-e2e' },
        { key: 'format', value: 'json' },
        { key: 'schema', value: schema }
      ],
      startMode: 'earliest',
      stopMode: 'never',
      schemaChange: true
    },
    target: {
      dbType: 'DORIS',
      connectorType: 'Doris',
      datasourceId: targetId,
      pluginName: 'Doris',
      extraParams: [],
      dataSaveMode: 'APPEND_DATA',
      batchSize: 1000,
      exactlyOnce: false,
      schemaSaveMode: 'CREATE_SCHEMA_WHEN_NOT_EXIST',
      enableUpsert: true
    },
    tableMatch: {
      mode: '1',
      tables: [topic]
    }
  }
}

async function waitForRuntime(
  page,
  definitionId,
  expectedStatus,
  timeoutMs = 120_000,
  requireEngineId = true
) {
  const deadline = Date.now() + timeoutMs
  let latest
  while (Date.now() < deadline) {
    latest = await callApi(page, `/stream/${definitionId}/runtime`)
    const status = String(latest?.jobStatus || '').toUpperCase()
    if (status === expectedStatus && (!requireEngineId || latest?.jobEngineId)) return latest
    if (status === 'FAILED' || status === 'UNKNOWABLE') {
      throw new Error(
        `Kafka task entered ${status}: ${latest?.errorMessage || 'unknown engine error'}`
      )
    }
    await new Promise(resolve => setTimeout(resolve, 1500))
  }
  throw new Error(`Kafka task did not reach ${expectedStatus}: ${JSON.stringify(latest)}`)
}

const env = runtimeEnv()
ensureKafka()
prepareKafkaTopic()
prepareDoris(env.DEV_MYSQL_PASSWORD)

const { chromium } = await import('playwright-core')
const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
let instanceId

try {
  await authenticate(page)

  const kafkaId = await ensureDataSource(page, {
    dbName: kafkaName,
    dbType: 'KAFKA',
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      type: 'KAFKA',
      bootstrapServers: 'kafka:9092',
      securityProtocol: 'PLAINTEXT',
      topic,
      consumerGroup: 'portal-kafka-stream-e2e',
      startMode: 'earliest',
      format: 'json',
      commitOnCheckpoint: true
    }),
    remark: 'Kafka real-time source verification'
  })
  const dorisId = await ensureDataSource(page, {
    dbName: dorisName,
    dbType: 'DORIS',
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      type: 'DORIS',
      host: 'doris-fe',
      port: '9030',
      database,
      user: targetUser,
      password: env.DEV_MYSQL_PASSWORD,
      driverLocation: 'mysql-connector-java-8.0.29.jar',
      other: []
    }),
    remark: 'Kafka to Doris real-time target verification'
  })

  assert.equal(await callApi(page, `/datasource/${kafkaId}/test`), true)
  assert.equal(await callApi(page, `/datasource/${dorisId}/test`), true)

  const existing = await callApi(page, '/stream/page', 'POST', {
    pageNo: 1,
    pageSize: 50,
    jobName
  })
  for (const item of existing.bizData.filter(entry => entry.jobName === jobName)) {
    const runtime = await callApi(page, `/stream/${item.id}/runtime`)
    if (
      runtime?.id &&
      ['INITIALIZING', 'CREATED', 'PENDING', 'SCHEDULED', 'RUNNING', 'CANCELING']
        .includes(String(runtime.jobStatus || '').toUpperCase())
    ) {
      await callApi(page, `/stream/instances/${runtime.id}/stop?savepoint=false`, 'POST')
    }
    await callApi(page, `/stream/${item.id}`, 'DELETE')
  }

  const definition = streamDefinition(kafkaId, dorisId)
  const payload = {
    jobName,
    jobDesc: 'Kafka real-time to Doris verification',
    jobType: 'STREAMING',
    clientId: 9910001,
    pluginName: 'Kafka',
    checkpointInterval: 5000,
    checkpointTimeout: 30000,
    parallelism: 1,
    sourceType: 'KAFKA',
    sourceTable: topic,
    sinkType: 'DORIS',
    sinkTable: topic,
    jobDefinitionInfo: JSON.stringify(definition)
  }

  const hocon = await callApi(page, '/stream/hocon', 'POST', payload)
  const requireHocon = (pattern, message) => {
    if (!pattern.test(hocon)) throw new Error(message)
  }
  requireHocon(/Kafka\s*\{/, 'Kafka source is missing from generated HOCON')
  requireHocon(/portal_realtime_orders/, 'Kafka topic is missing from generated HOCON')
  requireHocon(
    /schema\s*\{[\s\S]*"?order_id"?\s*=\s*"?bigint"?/,
    'Kafka JSON schema is missing from generated HOCON'
  )
  requireHocon(/Doris\s*\{/, 'Doris sink is missing from generated HOCON')

  const definitionId = await callApi(page, '/stream', 'POST', payload)

  await page.goto(portal + '/integration/seatunnel?target=seatunnel-home&tab=datasource', {
    waitUntil: 'domcontentloaded'
  })
  await page.getByRole('heading', { name: '数据集成中心' }).waitFor({ timeout: 30000 })
  const streamResponse = page.waitForResponse(
    response => response.url().includes('/stream/page'),
    { timeout: 30000 }
  )
  await page.getByRole('tab', { name: /实时同步/ }).click()
  assert.equal((await streamResponse).status(), 200)

  const row = page.getByRole('row').filter({ hasText: jobName })
  await row.waitFor({ timeout: 30000 })
  const executeResponse = page.waitForResponse(
    response =>
      response.url().includes(`/stream/${definitionId}/execute`) &&
      response.request().method() === 'POST',
    { timeout: 30000 }
  )
  await row.getByRole('button', { name: '提交运行', exact: true }).click()
  await page.getByRole('button', { name: '确定', exact: true }).click()
  const executeResult = await (await executeResponse).json()
  assert.equal(executeResult.code, 0, executeResult.message)
  instanceId = executeResult.data

  const runtime = await waitForRuntime(page, definitionId, 'RUNNING')
  assert.equal(String(runtime.id), String(instanceId))
  assert.equal(String(runtime.jobType).toUpperCase(), 'STREAMING')
  assert.ok(runtime.jobEngineId)

  dockerExec(
    kafkaContainer,
    [
      '/opt/kafka/bin/kafka-console-producer.sh',
      '--bootstrap-server',
      'kafka:9092',
      '--topic',
      topic
    ],
    [
      '{"order_id":910001,"customer_name":"Kafka Alpha","amount":12.34,"event_time":"2026-12-10 10:00:00"}',
      '{"order_id":910002,"customer_name":"Kafka Beta","amount":56.78,"event_time":"2026-12-10 10:01:00"}'
    ].join('\n')
  )

  const deadline = Date.now() + 90_000
  let rows = []
  while (Date.now() < deadline) {
    const output = doris(
      `SELECT order_id, customer_name, amount FROM ${database}.${table} ` +
      'WHERE order_id IN (910001, 910002) ORDER BY order_id;'
    )
    rows = output ? output.split(/\r?\n/) : []
    if (rows.length === 2) break
    await new Promise(resolve => setTimeout(resolve, 2000))
  }
  assert.equal(rows.length, 2, rows.join('\n'))
  assert.match(rows[0], /910001\tKafka Alpha\t12\.34/)
  assert.match(rows[1], /910002\tKafka Beta\t56\.78/)

  const log = await callApi(page, `/instances/${instanceId}/log`)
  assert.equal(typeof log, 'string')

  await callApi(page, `/stream/instances/${instanceId}/stop?savepoint=false`, 'POST')
  const stopped = await waitForRuntime(page, definitionId, 'CANCELED', 60_000, false)
  assert.equal(String(stopped.jobStatus).toUpperCase(), 'CANCELED')

  console.log('Kafka -> Doris real-time task passed')
  console.log(`kafka=${kafkaName}(${kafkaId}) topic=${topic}`)
  console.log(`doris=${dorisName}(${dorisId}) table=${database}.${table}`)
  console.log(`job=${definitionId} instance=${instanceId} engine=${runtime.jobEngineId}`)
  console.log(`rows=${rows.length}`)
} finally {
  await browser.close()
}
