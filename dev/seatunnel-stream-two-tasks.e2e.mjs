import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const realmFile = join(dev, '.state/realm.json')
const runtimeEnvFile = join(dev, '.state/runtime.env')
const tasks = [
  {
    name: 'stream-mysql-customers-to-doris',
    table: 'portal_sync_customers',
    insertSql: `
      INSERT INTO portal_seatunnel_demo.portal_sync_customers
        (id, customer_name, city, created_at)
      VALUES (900001, 'CDC E2E Customer', 'Shanghai', NOW(3))
      ON DUPLICATE KEY UPDATE customer_name = VALUES(customer_name), city = VALUES(city)
    `,
    verifySql: 'SELECT COUNT(*) FROM portal_seatunnel_demo.portal_sync_customers WHERE id = 900001'
  },
  {
    name: 'stream-mysql-products-to-doris',
    table: 'portal_sync_products',
    insertSql: `
      INSERT INTO portal_seatunnel_demo.portal_sync_products
        (id, product_name, price, created_at)
      VALUES (900002, 'CDC E2E Product', 19.90, NOW(3))
      ON DUPLICATE KEY UPDATE product_name = VALUES(product_name), price = VALUES(price)
    `,
    verifySql: 'SELECT COUNT(*) FROM portal_seatunnel_demo.portal_sync_products WHERE id = 900002'
  }
]

function runtimeEnv() {
  return Object.fromEntries(
    readFileSync(runtimeEnvFile, 'utf8')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#') && line.includes('='))
      .map(line => {
        const index = line.indexOf('=')
        return [line.slice(0, index), line.slice(index + 1)]
      })
  )
}

function dockerExec(container, args) {
  return execFileSync('docker', ['exec', container, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim()
}

function mysqlExec(sql) {
  const password = runtimeEnv().DEV_MYSQL_PASSWORD
  return dockerExec('data-development-portal-dev-mysql-1', [
    'mysql',
    '-uroot',
    `-p${password}`,
    '-N',
    '-e',
    sql
  ])
}

function dorisExec(sql) {
  return dockerExec('data-development-portal-dev-doris-fe-1', [
    '/usr/bin/mysql',
    '-h',
    '127.0.0.1',
    '-P',
    '9030',
    '-u',
    'root',
    '-N',
    '-e',
    sql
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

const { chromium } = await import('playwright-core').catch(() => {
  throw new Error('缺少 playwright-core，请先运行 npm ci --prefix dev')
})

const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const consoleErrors = []
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})

try {
  await authenticate(page)

  const capability = await page.evaluate(async () => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const response = await fetch('/prod-api/system/portal/seatunnel/api/capabilities', {
      headers: { Authorization: `Bearer ${token}` }
    })
    return response.json()
  })
  assert.equal(capability.code, 0)
  assert.equal(capability.data.streamExecute, true)

  await page.evaluate(async names => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
    for (const name of names) {
      const response = await fetch('/prod-api/system/portal/seatunnel/api/stream/page', {
        method: 'POST',
        headers,
        body: JSON.stringify({ pageNo: 1, pageSize: 50, jobName: name })
      })
      const body = await response.json()
      for (const item of body.data?.bizData || []) {
        if (item.jobName === name) {
          const runtime = await fetch(
            `/prod-api/system/portal/seatunnel/api/stream/${encodeURIComponent(item.id)}/runtime`,
            { headers }
          ).then(response => response.json())
          if (
            runtime.data?.id &&
            ['INITIALIZING', 'CREATED', 'PENDING', 'SCHEDULED', 'RUNNING', 'CANCELING']
              .includes(String(runtime.data.jobStatus || '').toUpperCase())
          ) {
            await fetch(
              `/prod-api/system/portal/seatunnel/api/stream/instances/${encodeURIComponent(runtime.data.id)}/stop?savepoint=false`,
              { method: 'POST', headers }
            )
            const deadline = Date.now() + 30000
            while (Date.now() < deadline) {
              const current = await fetch(
                `/prod-api/system/portal/seatunnel/api/stream/${encodeURIComponent(item.id)}/runtime`,
                { headers }
              ).then(response => response.json())
              if (['CANCELED', 'FAILED'].includes(String(current.data?.jobStatus || '').toUpperCase())) {
                break
              }
              await new Promise(resolve => setTimeout(resolve, 1000))
            }
          }
          await fetch(
            `/prod-api/system/portal/seatunnel/api/stream/${encodeURIComponent(item.id)}`,
            { method: 'DELETE', headers }
          )
        }
      }
    }
  }, tasks.map(item => item.name))

  await page.goto(portal + '/integration/seatunnel?target=seatunnel-home&tab=datasource', {
    waitUntil: 'domcontentloaded'
  })
  await page.getByRole('heading', { name: '数据集成中心' }).waitFor({ timeout: 30000 })
  const streamPageResponse = page.waitForResponse(
    response => response.url().includes('/stream/page'),
    { timeout: 30000 }
  )
  await page.getByRole('tab', { name: /实时同步/ }).click()
  assert.equal((await streamPageResponse).status(), 200)

  for (const task of tasks) {
    await page.getByRole('button', { name: '新建实时同步任务', exact: true }).click()
    const dialog = page.getByRole('dialog').filter({ hasText: '新建实时同步任务' })
    await dialog.waitFor({ timeout: 15000 })

    await dialog.locator('.el-form-item').filter({ hasText: '任务名称' }).locator('input').fill(task.name)
    await dialog
      .locator('.el-form-item')
      .filter({ hasText: '目标类型' })
      .getByText('Doris', { exact: true })
      .waitFor()

    await dialog.getByText('正则匹配', { exact: true }).click()
    const keywordInput = dialog
      .locator('.el-form-item')
      .filter({ hasText: '匹配关键字' })
      .locator('input')
    await keywordInput.fill(`^${task.table}$`)
    const tableResponse = page.waitForResponse(
      response =>
        response.url().includes('/catalog/') &&
        response.url().includes('/tables') &&
        response.url().includes('matchMode=2'),
      { timeout: 30000 }
    )
    await dialog.getByRole('button', { name: '查询匹配表', exact: true }).click()
    const tableBody = await (await tableResponse).json()
    assert.equal(tableBody.code, 0)
    assert.ok(tableBody.data.some(item => item.value === task.table))
    await dialog.getByText(task.table, { exact: true }).waitFor()

    const hoconResponse = page.waitForResponse(
      response =>
        response.url().includes('/stream/hocon') &&
        response.request().method() === 'POST',
      { timeout: 30000 }
    )
    await dialog.getByRole('button', { name: '生成 HOCON', exact: true }).click()
    const hocon = await (await hoconResponse).json()
    assert.equal(hocon.code, 0, hocon.message)
    assert.match(hocon.data, new RegExp(task.table))
    assert.match(hocon.data, /MySQL-CDC/)
    assert.match(hocon.data, /startup\s*\{[\s\S]*mode=initial/)
    await page.getByRole('dialog', { name: 'SeaTunnel HOCON' }).locator('.el-dialog__headerbtn').click()

    const saveResponse = page.waitForResponse(
      response =>
        response.url().endsWith('/seatunnel/api/stream') &&
        response.request().method() === 'POST',
      { timeout: 30000 }
    )
    await dialog.getByRole('button', { name: '保存', exact: true }).click()
    const saved = await (await saveResponse).json()
    assert.equal(saved.code, 0, saved.message)
    await page.getByText(task.name, { exact: true }).waitFor({ timeout: 30000 })
  }

  const definitions = await page.evaluate(async names => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
    const response = await fetch('/prod-api/system/portal/seatunnel/api/stream/page', {
      method: 'POST',
      headers,
      body: JSON.stringify({ pageNo: 1, pageSize: 50 })
    })
    const body = await response.json()
    return body.data.bizData
      .filter(item => names.includes(item.jobName))
      .map(item => ({
        name: item.jobName,
        id: item.id,
        clientId: String(item.clientId),
        definition: JSON.parse(item.jobDefinitionInfo)
      }))
  }, tasks.map(item => item.name))

  assert.equal(definitions.length, 2)
  assert.equal(new Set(definitions.map(item => item.clientId)).size, 2)
  for (const task of tasks) {
    const definition = definitions.find(item => item.name === task.name)
    assert.ok(definition)
    assert.equal(definition.definition.source.dbType, 'MYSQL')
    assert.equal(definition.definition.source.connectorType, 'MySQL-CDC')
    assert.equal(definition.definition.source.pluginName, 'MySQL-CDC')
    assert.equal(definition.definition.target.dbType, 'DORIS')
    assert.equal(definition.definition.source.stopMode, 'never')
    assert.equal(definition.definition.target.dataSaveMode, 'APPEND_DATA')
    assert.deepEqual(definition.definition.tableMatch.tables, [task.table])
  }

  const executions = []
  for (const definition of definitions) {
    const row = page.getByRole('row').filter({ hasText: definition.name })
    await row.waitFor({ timeout: 30000 })
    const executeResponse = page.waitForResponse(
      response =>
        response.url().includes(`/stream/${definition.id}/execute`) &&
        response.request().method() === 'POST',
      { timeout: 30000 }
    )
    await row.getByRole('button', { name: '提交运行', exact: true }).click()
    await page.getByRole('button', { name: '确定', exact: true }).click()
    const executeBody = await (await executeResponse).json()
    assert.equal(executeBody.code, 0, executeBody.message)
    assert.equal(typeof executeBody.data, 'string')
    executions.push({ ...definition, instanceId: executeBody.data })
  }

  async function runtime(definitionId) {
    return page.evaluate(async id => {
      const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
        ?.slice('Admin-Token='.length)
      const response = await fetch(
        `/prod-api/system/portal/seatunnel/api/stream/${encodeURIComponent(id)}/runtime`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
      return response.json()
    }, definitionId)
  }

  async function waitForStatus(
    definitionId,
    expected,
    timeoutMs = 90000,
    requireEngineId = false
  ) {
    const deadline = Date.now() + timeoutMs
    let latest
    while (Date.now() < deadline) {
      latest = await runtime(definitionId)
      const status = String(latest.data?.jobStatus || '').toUpperCase()
      if (status === expected && (!requireEngineId || latest.data?.jobEngineId)) {
        return latest.data
      }
      if (status === 'FAILED' || status === 'UNKNOWABLE') {
        throw new Error(
          `${definitionId} 进入 ${status}: ${latest.data?.errorMessage || latest.message || 'unknown'}`
        )
      }
      await page.waitForTimeout(1000)
    }
    throw new Error(`${definitionId} 未在限定时间进入 ${expected}: ${JSON.stringify(latest)}`)
  }

  for (const execution of executions) {
    const instance = await waitForStatus(execution.id, 'RUNNING', 90000, true)
    assert.equal(String(instance.id), execution.instanceId)
    assert.equal(String(instance.jobType).toUpperCase(), 'STREAMING')
  }

  const duplicate = await page.evaluate(async id => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const response = await fetch(
      `/prod-api/system/portal/seatunnel/api/stream/${encodeURIComponent(id)}/execute`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      }
    )
    return { status: response.status, body: await response.json() }
  }, executions[0].id)
  assert.ok(
    duplicate.status >= 400 || duplicate.body.code !== 0,
    '同一流任务的活动实例存在时必须拒绝重复提交'
  )

  await page.waitForTimeout(3000)
  for (const task of tasks) {
    mysqlExec(task.insertSql.replace(/\s+/g, ' ').trim())
  }

  const replicationDeadline = Date.now() + 90000
  const replicated = new Set()
  while (Date.now() < replicationDeadline && replicated.size < tasks.length) {
    for (const task of tasks) {
      if (replicated.has(task.name)) continue
      const count = Number(dorisExec(task.verifySql))
      if (count > 0) replicated.add(task.name)
    }
    if (replicated.size < tasks.length) await page.waitForTimeout(2000)
  }
  assert.equal(replicated.size, tasks.length, 'MySQL CDC 增量数据未全部进入 Doris')

  const firstRow = page.getByRole('row').filter({ hasText: executions[0].name })
  const logButton = firstRow.getByRole('button', { name: '日志', exact: true })
  await logButton.waitFor({ timeout: 30000 })
  await logButton.click()
  const logDialog = page.getByRole('dialog', { name: '实时任务日志' })
  await logDialog.waitFor({ timeout: 15000 })
  await logDialog.locator('.el-dialog__headerbtn').click()

  for (const execution of executions) {
    const row = page.getByRole('row').filter({ hasText: execution.name })
    const stopResponse = page.waitForResponse(
      response =>
        response.url().includes(`/stream/instances/${execution.instanceId}/stop`) &&
        response.request().method() === 'POST',
      { timeout: 30000 }
    )
    await row.getByRole('button', { name: '停止', exact: true }).click()
    await page.getByRole('button', { name: '确定', exact: true }).click()
    const stopBody = await (await stopResponse).json()
    assert.equal(stopBody.code, 0, stopBody.message)
    await waitForStatus(execution.id, 'CANCELED')
  }

  assert.equal(consoleErrors.length, 0, consoleErrors.join('\n'))
  console.log('两个 MySQL CDC 实时任务已通过前端提交、增量写入 Doris 并停止')
  for (const execution of executions) {
    console.log(
      `${execution.name}: definition=${execution.id}, instance=${execution.instanceId}, clientId=${execution.clientId}`
    )
  }
} finally {
  await browser.close()
}
