import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const root = fileURLToPath(new URL('../', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const realmFile = join(dev, '.state/realm.json')
const state = join(dev, '.state')

async function authenticate(page) {
  const user = JSON.parse(readFileSync(realmFile, 'utf8')).users.find(entry => entry.username === 'admin')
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

const { chromium } = await import('playwright-core').catch(() => {
  throw new Error('缺少 playwright-core，请先运行 npm ci --prefix dev')
})

const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const consoleErrors = []
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})

try {
  await authenticate(page)
  const capability = page.waitForResponse(
    response => response.url().includes('/system/portal/seatunnel/api/capabilities'),
    { timeout: 30000 }
  ).catch(() => undefined)
  const dataSources = page.waitForResponse(
    response => response.url().includes('/system/portal/seatunnel/api/datasource/page'),
    { timeout: 30000 }
  ).catch(() => undefined)
  await page.goto(portal + '/integration/seatunnel?target=seatunnel-home&tab=datasource', {
    waitUntil: 'domcontentloaded'
  })
  const headingVisible = await page.getByRole('heading', { name: '数据集成中心' })
    .waitFor({ timeout: 30000 }).then(() => true).catch(() => false)
  const capabilityResponse = await capability
  const dataSourceResponse = await dataSources
  if (!headingVisible || !capabilityResponse || !dataSourceResponse) {
    const body = (await page.locator('body').innerText().catch(() => '')).slice(0, 1000)
    throw new Error([
      `数据集成页面未完成加载: ${page.url()}`,
      `title=${await page.title().catch(() => '')}`,
      `capability=${capabilityResponse?.status() || 'missing'}`,
      `datasource=${dataSourceResponse?.status() || 'missing'}`,
      `console=${consoleErrors.join(' | ')}`,
      body
    ].join('\n'))
  }
  assert.equal(capabilityResponse.status(), 200)
  const capabilityBody = await capabilityResponse.json()
  assert.equal(capabilityBody.code, 0)
  assert.equal(capabilityBody.data.configured, true)
  assert.equal(capabilityBody.data.view, true)

  assert.equal(await page.locator('iframe.workspace-frame').count(), 0)
  await page.getByRole('tab', { name: /数据源/ }).waitFor()
  await page.locator('.el-table__body-wrapper').waitFor({ timeout: 30000 })
  await page.screenshot({ path: join(state, 'seatunnel-center-desktop.png'), fullPage: true })

  const nativePopup = page.waitForEvent('popup', { timeout: 30000 })
  await page.getByRole('button', { name: '原生工作台', exact: true }).click()
  const nativePage = await nativePopup
  await nativePage.waitForLoadState('domcontentloaded')
  await nativePage.locator('aside.ant-pro-sider').waitFor({ timeout: 30000 })
  const nativeUrl = new URL(nativePage.url())
  assert.equal(nativeUrl.origin, 'http://127.0.0.1:15802')
  assert.match(nativeUrl.pathname, /^\/data-source\/?$/)
  assert.notEqual(nativePage.url(), page.url())
  await nativePage.close()

  const connectorCatalogResponse = page.waitForResponse(
    response => response.url().includes('/system/portal/seatunnel/api/connectors'),
    { timeout: 30000 }
  )
  await page.getByRole('button', { name: '连接器', exact: true }).click()
  const catalogResponse = await connectorCatalogResponse
  assert.equal(catalogResponse.status(), 200)
  const catalogBody = await catalogResponse.json()
  assert.equal(catalogBody.code, 0)
  assert.ok(catalogBody.data.length >= 20)
  const connectorDialog = page.getByRole('dialog', { name: 'SeaTunnel Connector' })
  await connectorDialog.getByText('JDBC', { exact: true }).waitFor()
  await connectorDialog.getByText('Kafka', { exact: true }).waitFor()
  await connectorDialog.locator('.el-dialog__headerbtn').click()

  const mysqlRow = page.locator('.el-table__row').filter({ hasText: 'portal-demo-mysql' }).first()
  await mysqlRow.locator('button').first().click()
  const catalogDrawer = page.locator('.el-drawer').filter({ hasText: 'portal-demo-mysql' })
  await catalogDrawer.waitFor({ timeout: 15000 })
  await catalogDrawer.locator('.table-select').click()
  const columnsResponse = page.waitForResponse(
    response => response.url().includes('/catalog/') && response.url().includes('/columns'),
    { timeout: 30000 }
  )
  await page.getByRole('option', { name: 'orders', exact: true }).click()
  const columnsBody = await (await columnsResponse).json()
  assert.equal(columnsBody.code, 0)
  assert.ok(columnsBody.data.length > 0)
  const catalogButtons = catalogDrawer.locator('.catalog-toolbar button')
  const previewResponse = page.waitForResponse(
    response => response.url().includes('/catalog/') && response.url().includes('/preview'),
    { timeout: 30000 }
  )
  await catalogButtons.nth(1).click()
  assert.equal((await (await previewResponse).json()).code, 0)
  await catalogDrawer.locator('.catalog-section').nth(1).waitFor({ timeout: 15000 })
  await catalogDrawer.screenshot({
    path: join(state, 'seatunnel-catalog-preview.png'),
    animations: 'disabled'
  })
  const countResponse = page.waitForResponse(
    response => response.url().includes('/catalog/') && response.url().includes('/count'),
    { timeout: 30000 }
  )
  await catalogButtons.nth(2).click()
  assert.equal((await (await countResponse).json()).code, 0)
  await catalogDrawer.locator('.el-drawer__close-btn').click()

  const created = await page.evaluate(async name => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const response = await fetch('/prod-api/system/portal/seatunnel/api/datasource', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        dbName: name,
        dbType: 'KAFKA',
        environment: 'DEVELOP',
        connectionParams: JSON.stringify({
          bootstrapServers: '127.0.0.1:9092',
          securityProtocol: 'PLAINTEXT',
          type: 'KAFKA'
        }),
        remark: 'seatunnel-center-e2e'
      })
    })
    return response.json()
  }, `portal-e2e-${Date.now()}`)
  assert.equal(created.code, 0)
  assert.equal(typeof created.data.id, 'string')
  const deleted = await page.evaluate(async id => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const response = await fetch(`/prod-api/system/portal/seatunnel/api/datasource/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    })
    return response.json()
  }, created.data.id)
  assert.equal(deleted.code, 0)

  for (const [tab, responsePath] of [
    ['离线同步', '/batch/page'],
    ['实时同步', '/stream/page'],
    ['运行实例', '/instances/page'],
    ['运行监控', '/metrics/summary']
  ]) {
    const response = page.waitForResponse(
      item => item.url().includes(responsePath),
      { timeout: 30000 }
    )
    await page.getByRole('tab', { name: new RegExp(tab) }).click()
    assert.equal((await response).status(), 200)
  }

  await page.getByRole('tab', { name: /数据源/ }).click()
  const connectorEnsure = page.waitForResponse(
    item => item.url().includes('/connectors/jdbc/ensure'),
    { timeout: 30000 }
  )
  const pluginConfig = page.waitForResponse(
    item => item.url().includes('/datasource/plugin/config'),
    { timeout: 30000 }
  )
  await page.getByRole('button', { name: '新增数据源', exact: true }).click()
  assert.equal((await connectorEnsure).status(), 200)
  const pluginResponse = await pluginConfig
  assert.equal(pluginResponse.status(), 200)
  const pluginBody = await pluginResponse.json()
  assert.equal(pluginBody.code, 0)
  assert.ok(pluginBody.data.formFields.length > 0)
  const dataSourceDialog = page.getByRole('dialog').filter({ hasText: '新增数据源' })
  await dataSourceDialog.locator('.el-select').first().click()
  for (const name of [
    'MySQL', 'Oracle', 'PostgreSQL', 'Doris', 'StarRocks', 'ClickHouse',
    'SQL Server', 'Kafka', 'MongoDB', 'Redis'
  ]) {
    await page.getByRole('option', { name }).waitFor()
  }
  assert.equal(await dataSourceDialog.getByText('JDBC 驱动文件', { exact: true }).count(), 0)
  assert.equal(await dataSourceDialog.getByText('JDBC 连接参数', { exact: true }).count(), 0)
  const kafkaPluginConfig = page.waitForResponse(
    item => item.url().includes('/datasource/plugin/config') && item.url().includes('KAFKA'),
    { timeout: 30000 }
  )
  await page.getByRole('option', { name: 'Kafka' }).click()
  assert.equal((await kafkaPluginConfig).status(), 200)
  await dataSourceDialog.getByText('Broker 地址', { exact: true }).waitFor()
  await dataSourceDialog.getByText('安全协议', { exact: true }).waitFor()
  await dataSourceDialog.getByText('默认 Topic', { exact: true }).waitFor()
  await dataSourceDialog.getByText('消费组', { exact: true }).waitFor()
  await dataSourceDialog.getByText('起始位点', { exact: true }).waitFor()
  await dataSourceDialog.getByText('消息格式', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await dataSourceDialog.screenshot({ path: join(state, 'seatunnel-kafka-form.png') })
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('tab', { name: /数据源/ }).click()
  await page.screenshot({ path: join(state, 'seatunnel-center-mobile.png'), fullPage: true })
  assert.equal(consoleErrors.length, 0, consoleErrors.join('\n'))
  console.log('数据集成中心浏览器验收通过')
  console.log(join(state, 'seatunnel-center-desktop.png'))
  console.log(join(state, 'seatunnel-center-mobile.png'))
  console.log(join(state, 'seatunnel-kafka-form.png'))
} finally {
  await browser.close()
}
