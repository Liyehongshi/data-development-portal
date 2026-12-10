import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const realmFile = join(dev, '.state/realm.json')
const runtimeFile = join(dev, '.state/runtime.env')
const mysqlContainer = 'data-development-portal-dev-mysql-1'
const dorisContainer = 'data-development-portal-dev-doris-fe-1'

const runtime = Object.fromEntries(
  readFileSync(runtimeFile, 'utf8')
    .split(/\r?\n/)
    .filter(line => line && !line.startsWith('#') && line.includes('='))
    .map(line => {
      const index = line.indexOf('=')
      return [line.slice(0, index), line.slice(index + 1)]
    })
)

function runDocker(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error([result.stdout, result.stderr].filter(Boolean).join('\n'))
  }
  return result.stdout.trim()
}

function mysql(sql) {
  return runDocker([
    'exec', mysqlContainer, 'mysql',
    '-uroot', `-p${runtime.DEV_MYSQL_PASSWORD}`, '-N', '-e', sql
  ])
}

function doris(sql) {
  return runDocker([
    'exec', dorisContainer, 'mysql',
    '--host=127.0.0.1', '--port=9030', '--user=root', '-N', '-e', sql
  ])
}

async function authenticate(page) {
  const user = JSON.parse(readFileSync(realmFile, 'utf8')).users.find(entry => entry.username === 'admin')
  await page.goto(portal + '/login', { waitUntil: 'domcontentloaded' })
  const signIn = page.getByRole('button', { name: '统一身份登录' })
  const retry = page.getByRole('button', { name: '重试', exact: true })
  for (let attempt = 0; attempt < 3; attempt++) {
    await signIn.or(retry).waitFor({ timeout: 45000 })
    if (await signIn.isVisible()) break
    await retry.click({ noWaitAfter: true })
  }
  await signIn.click({ noWaitAfter: true })
  await page.locator('#username').fill(user.username)
  await page.locator('#password').fill(user.credentials[0].value)
  await page.locator('#kc-login').click({ noWaitAfter: true })
  await page.locator('.app-wrapper').or(retry).waitFor({ timeout: 45000 })
  if (await retry.isVisible().catch(() => false)) {
    await retry.click({ noWaitAfter: true })
    await page.locator('.app-wrapper').waitFor({ timeout: 45000 })
  }
}

mysql(`
CREATE TABLE IF NOT EXISTS portal_seatunnel_demo.portal_sync_customers (
  id BIGINT NOT NULL PRIMARY KEY,
  customer_name VARCHAR(100) NOT NULL,
  city VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS portal_seatunnel_demo.portal_sync_products (
  id BIGINT NOT NULL PRIMARY KEY,
  product_name VARCHAR(100) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
DELETE FROM portal_seatunnel_demo.portal_sync_customers;
DELETE FROM portal_seatunnel_demo.portal_sync_products;
INSERT INTO portal_seatunnel_demo.portal_sync_customers VALUES
  (1, 'Alice', 'Shanghai', '2026-12-09 10:00:00'),
  (2, 'Bob', 'Beijing', '2026-12-09 10:10:00'),
  (3, 'Carol', 'Shenzhen', '2026-12-09 10:20:00');
INSERT INTO portal_seatunnel_demo.portal_sync_products VALUES
  (101, 'Keyboard', 199.00, '2026-12-09 11:00:00'),
  (102, 'Mouse', 89.50, '2026-12-09 11:10:00'),
  (103, 'Monitor', 1299.00, '2026-12-09 11:20:00');
`)

doris(`
CREATE TABLE IF NOT EXISTS portal_seatunnel_demo.portal_sync_customers (
  id BIGINT NOT NULL,
  customer_name VARCHAR(100) NOT NULL,
  city VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL
) ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_allocation" = "tag.location.default: 1");
CREATE TABLE IF NOT EXISTS portal_seatunnel_demo.portal_sync_products (
  id BIGINT NOT NULL,
  product_name VARCHAR(100) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  created_at DATETIME NOT NULL
) ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_allocation" = "tag.location.default: 1");
TRUNCATE TABLE portal_seatunnel_demo.portal_sync_customers;
TRUNCATE TABLE portal_seatunnel_demo.portal_sync_products;
`)

const { chromium } = await import('playwright-core').catch(() => {
  throw new Error('缺少 playwright-core，请先运行 npm ci --prefix dev')
})

const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const page = await browser.newPage()

try {
  await authenticate(page)

  const result = await page.evaluate(async tableNames => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
    const api = async (path, options = {}) => {
      const response = await fetch(`/prod-api/system/portal/seatunnel/api${path}`, {
        headers,
        ...options
      })
      const body = await response.json()
      if (body.code !== 0) throw new Error(`${path}: ${body.message || 'SeaTunnel operation failed'}`)
      return body.data
    }

    const dataSources = await api('/datasource/all')
    const mysql = dataSources.find(item => item.dbType === 'MYSQL' && item.dbName === 'portal-demo-mysql')
    const doris = dataSources.find(item => item.dbType === 'DORIS' && item.dbName === 'portal-demo-doris')
    if (!mysql?.id || !doris?.id) throw new Error('缺少 portal-demo-mysql 或 portal-demo-doris')

    const outputs = []
    for (const table of tableNames) {
      const jobName = `portal-sync-${table}-to-doris`
      const existing = await api('/batch/page', {
        method: 'POST',
        body: JSON.stringify({ pageNo: 1, pageSize: 20, jobName })
      })
      const current = existing.bizData?.find(item => item.jobName === jobName)
      const id = current?.id || await api('/batch/unique-id')
      const definition = {
        source: {
          dbType: 'MYSQL',
          connectorType: 'Jdbc',
          datasourceId: mysql.id,
          pluginName: 'JDBC-MYSQL',
          extraParams: [],
          fetchSize: 8000,
          splitSize: 8096,
          startMode: 'initial'
        },
        target: {
          dbType: 'DORIS',
          connectorType: 'Doris',
          datasourceId: doris.id,
          pluginName: 'Doris',
          extraParams: [],
          dataSaveMode: 'APPEND_DATA',
          batchSize: 10000,
          schemaSaveMode: 'CREATE_SCHEMA_WHEN_NOT_EXIST',
          enableUpsert: true,
          fieldIde: 'ORIGINAL'
        },
        tableMatch: { mode: '1', tables: [table] }
      }
      const payload = {
        id,
        jobName,
        jobDesc: `${table} MySQL to Doris two-table demo`,
        wholeSync: true,
        parallelism: 1,
        sourceType: 'MYSQL',
        sourceTable: table,
        sinkType: 'DORIS',
        sinkTable: table,
        jobDefinitionInfo: JSON.stringify(definition),
        scheduleStatus: 'PAUSED'
      }

      const hocon = await api('/batch/hocon', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
      await api('/batch', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
      const instanceId = await api(`/batch/${encodeURIComponent(id)}/execute`)
      outputs.push({ table, id, instanceId, hocon })
    }
    return outputs
  }, ['portal_sync_customers', 'portal_sync_products'])

  for (const output of result) {
    let instance
    for (let attempt = 0; attempt < 60; attempt++) {
      instance = await page.evaluate(async id => {
        const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
          ?.slice('Admin-Token='.length)
        const response = await fetch(
          `/prod-api/system/portal/seatunnel/api/instances/${encodeURIComponent(id)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        )
        return response.json()
      }, output.instanceId)
      if (instance.code === 0 && ['FINISHED', 'FAILED', 'CANCELED'].includes(instance.data?.jobStatus)) {
        break
      }
      await new Promise(resolve => setTimeout(resolve, 3000))
    }
    assert.equal(instance?.code, 0, JSON.stringify(instance))
    assert.equal(instance.data.jobStatus, 'FINISHED', instance.data.errorMessage || instance.data.jobStatus)
    assert.match(output.hocon, new RegExp(`table="?${output.table}"?`))
  }

  const mysqlCounts = mysql(`
SELECT 'customers', COUNT(*) FROM portal_seatunnel_demo.portal_sync_customers
UNION ALL
SELECT 'products', COUNT(*) FROM portal_seatunnel_demo.portal_sync_products;
`)
  const dorisCounts = doris(`
SELECT 'customers', COUNT(*) FROM portal_seatunnel_demo.portal_sync_customers
UNION ALL
SELECT 'products', COUNT(*) FROM portal_seatunnel_demo.portal_sync_products;
`)
  assert.deepEqual(dorisCounts, mysqlCounts)
  assert.match(mysqlCounts, /customers\t3/)
  assert.match(mysqlCounts, /products\t3/)

  console.log('MySQL -> Doris 两表离线同步完成')
  for (const output of result) {
    console.log(`${output.table}: job=${output.id}, instance=${output.instanceId}`)
  }
  console.log(mysqlCounts)
  console.log(dorisCounts)
} finally {
  await browser.close()
}
