import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const apiPrefix = '/prod-api/system/portal/seatunnel/api'
const sourceName = 'portal-demo-mysql'
const targetName = 'portal-demo-doris'
const jobName = 'portal-demo-mysql-to-doris'
const database = 'portal_seatunnel_demo'
const table = 'orders'
const targetUser = 'portal_mysql_sink'

function runtimeEnv() {
  return Object.fromEntries(
    readFileSync(join(dev, '.state/runtime.env'), 'utf8')
      .trim()
      .split(/\r?\n/)
      .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  )
}

function mysql(sql) {
  const result = spawnSync(
    'docker',
    ['exec', '-i', 'data-development-portal-dev-mysql-1', 'sh', '-lc',
      'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N'],
    { input: sql, encoding: 'utf8' }
  )
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  return result.stdout.trim()
}

function doris(sql) {
  const result = spawnSync(
    'docker',
    ['exec', '-i', 'data-development-portal-dev-doris-fe-1',
      'mysql', '--host=127.0.0.1', '--port=9030', '--user=root', '-N'],
    { input: sql, encoding: 'utf8' }
  )
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  return result.stdout.trim()
}

function prepareDemoTable(targetPassword) {
  mysql(`
CREATE DATABASE IF NOT EXISTS ${database} CHARACTER SET utf8mb4;
DROP TABLE IF EXISTS ${database}.${table};
CREATE TABLE ${database}.${table} (
  id INT PRIMARY KEY,
  customer_name VARCHAR(100) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  created_at DATETIME NOT NULL
);
INSERT INTO ${database}.${table} VALUES
  (1, 'Alice', 128.50, '2026-12-09 09:00:00'),
  (2, 'Bob', 256.00, '2026-12-09 09:05:00'),
  (3, 'Carol', 512.25, '2026-12-09 09:10:00'),
  (4, 'David', 1024.00, '2026-12-09 09:15:00'),
  (5, 'Eve', 2048.75, '2026-12-09 09:20:00');
`)

  doris(`
CREATE DATABASE IF NOT EXISTS ${database};
DROP TABLE IF EXISTS ${database}.${table};
CREATE TABLE ${database}.${table} (
  id INT NOT NULL,
  customer_name VARCHAR(100) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  created_at DATETIME NOT NULL
) DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ('replication_num'='1');
DROP USER IF EXISTS '${targetUser}'@'%';
CREATE USER '${targetUser}'@'%' IDENTIFIED BY '${targetPassword}';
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
  throw new Error('门户统一登录未完成')
}

async function callApi(page, path, method = 'GET', body) {
  return page.evaluate(async ({ apiPrefix, path, method, body }) => {
    const cookie = document.cookie
      .split('; ')
      .find(item => item.startsWith('Admin-Token='))
    const token = cookie?.slice('Admin-Token='.length)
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

function dataSourceBody(name, host, port, user, password, dbType = 'MYSQL') {
  return {
    dbName: name,
    dbType,
    environment: 'DEVELOP',
    connectionParams: JSON.stringify({
      host,
      port: String(port),
      database,
      user,
      password,
      driverLocation: 'mysql-connector-java-8.0.29.jar',
      other: dbType === 'MYSQL'
        ? [
            { key: 'useSSL', value: 'false' },
            { key: 'allowPublicKeyRetrieval', value: 'true' }
          ]
        : [],
      type: dbType
    }),
    remark: 'Portal MySQL to Doris demonstration'
  }
}

async function ensureDataSource(page, body) {
  const pageResult = await callApi(page, '/datasource/page', 'POST', {
    pageNo: 1,
    pageSize: 20,
    dbName: body.dbName
  })
  const existing = pageResult.bizData.find(item => item.dbName === body.dbName)
  if (existing) {
    await callApi(page, `/datasource/${existing.id}`, 'PUT', body)
    return existing.id
  }
  const created = await callApi(page, '/datasource', 'POST', body)
  return created.id
}

function wholeSyncDraft(sourceId, targetId) {
  return {
    source: {
      dbType: 'MYSQL',
      connectorType: 'Jdbc',
      datasourceId: sourceId,
      pluginName: 'JDBC-MYSQL',
      extraParams: [],
      fetchSize: '1000',
      splitSize: '8096'
    },
    target: {
      dbType: 'DORIS',
      connectorType: 'Doris',
      datasourceId: targetId,
      pluginName: 'Doris',
      extraParams: [],
      dataSaveMode: 'DROP_DATA',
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

async function waitForInstance(page, instanceId) {
  const terminal = new Set(['FINISHED', 'FAILED', 'CANCELED'])
  const deadline = Date.now() + 120_000
  let instance
  while (Date.now() < deadline) {
    instance = await callApi(page, `/instances/${instanceId}`)
    if (terminal.has(instance.jobStatus)) return instance
    await new Promise(resolve => setTimeout(resolve, 2000))
  }
  throw new Error(`实例 ${instanceId} 在 120 秒内未结束，最后状态 ${instance?.jobStatus || 'unknown'}`)
}

const env = runtimeEnv()
prepareDemoTable(env.DEV_MYSQL_PASSWORD)

const { chromium } = await import('playwright-core')
const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()

try {
  await authenticate(page)
  const sourceId = await ensureDataSource(
    page,
    dataSourceBody(sourceName, 'mysql', 3306, 'root', env.DEV_MYSQL_PASSWORD)
  )
  const targetId = await ensureDataSource(
    page,
    dataSourceBody(targetName, 'doris-fe', 9030, targetUser, env.DEV_MYSQL_PASSWORD, 'DORIS')
  )

  assert.equal(await callApi(page, `/datasource/${sourceId}/test`), true)
  assert.equal(await callApi(page, `/datasource/${targetId}/test`), true)

  const existingJobs = await callApi(page, '/batch/page', 'POST', {
    pageNo: 1,
    pageSize: 50,
    jobName
  })
  const existing = existingJobs.bizData.find(item => item.jobName === jobName)
  const jobId = existing?.id || await callApi(page, '/batch/unique-id')
  const job = {
    id: jobId,
    jobName,
    jobDesc: 'Portal MySQL to Doris demonstration',
    wholeSync: true,
    parallelism: 1,
    sourceType: 'MYSQL',
    sourceTable: table,
    sinkType: 'DORIS',
    sinkTable: table,
    jobDefinitionInfo: JSON.stringify(wholeSyncDraft(sourceId, targetId)),
    scheduleStatus: 'PAUSED'
  }

  const hocon = await callApi(page, '/batch/hocon', 'POST', job)
  assert.match(hocon, /portal_seatunnel_demo/)
  assert.match(hocon, /query-port=9030/)
  assert.match(hocon, /doris-fe:8030/)
  assert.match(hocon, /Doris\s*\{/)
  await callApi(page, '/batch', 'POST', job)
  const instanceId = await callApi(page, `/batch/${jobId}/execute`)
  const instance = await waitForInstance(page, instanceId)
  const log = await callApi(page, `/instances/${instanceId}/log`)

  if (instance.jobStatus !== 'FINISHED') {
    throw new Error(`任务失败，状态=${instance.jobStatus}\n${log.slice(-4000)}`)
  }

  const sourceCount = Number(mysql(`SELECT COUNT(*) FROM ${database}.${table};`))
  const targetCount = Number(doris(`SELECT COUNT(*) FROM ${database}.${table};`))
  assert.equal(sourceCount, 5)
  assert.equal(targetCount, sourceCount)

  console.log('MySQL -> Doris 单表采集通过')
  console.log(`source=${sourceName}(${sourceId}) target=${targetName}(${targetId})`)
  console.log(`job=${jobName}(${jobId}) instance=${instanceId}`)
  console.log(`rows=${targetCount}`)
} finally {
  await browser.close()
}
