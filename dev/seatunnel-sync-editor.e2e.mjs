import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const realmFile = join(dev, '.state/realm.json')
const screenshot = join(dev, '.state/seatunnel-sync-editor.png')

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
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } })
const consoleErrors = []
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})

try {
  await authenticate(page)
  await page.goto(portal + '/integration/seatunnel?target=seatunnel-home&tab=datasource', {
    waitUntil: 'domcontentloaded'
  })
  await page.getByRole('heading', { name: '数据集成中心' }).waitFor({ timeout: 30000 })
  const batchResponse = page.waitForResponse(
    response => response.url().includes('/batch/page'),
    { timeout: 30000 }
  )
  await page.getByRole('tab', { name: /离线同步/ }).click()
  assert.equal((await batchResponse).status(), 200)
  const uniqueIdResponse = page.waitForResponse(
    response => response.url().includes('/batch/unique-id'),
    { timeout: 30000 }
  )
  await page.getByRole('button', { name: '新建离线同步任务', exact: true }).click()
  assert.equal((await uniqueIdResponse).status(), 200)

  const dialog = page.getByRole('dialog').filter({ hasText: '新建离线同步任务' })
  await dialog.waitFor({ timeout: 15000 }).catch(async error => {
    await page.screenshot({ path: join(dev, '.state/seatunnel-sync-editor-debug.png'), fullPage: true })
    console.error((await page.locator('body').innerText()).slice(0, 2000))
    throw error
  })
  await dialog
    .locator('.el-form-item')
    .filter({ hasText: '目标类型' })
    .getByText('Doris', { exact: true })
    .waitFor()

  const catalogResponse = page.waitForResponse(
    response => response.url().includes('/catalog/') && response.url().includes('/tables'),
    { timeout: 30000 }
  )
  await dialog.getByRole('button', { name: '加载表清单', exact: true }).click()
  const catalog = await catalogResponse
  assert.equal(catalog.status(), 200)
  const catalogBody = await catalog.json()
  assert.equal(catalogBody.code, 0)
  await dialog.locator('.el-transfer').waitFor({ timeout: 30000 })
  assert.ok(catalogBody.data.length > 0, JSON.stringify(catalogBody))

  const wholeDatabaseResponse = page.waitForResponse(
    response => response.url().includes('/catalog/') && response.url().includes('/tables'),
    { timeout: 30000 }
  )
  await dialog.getByText('整库', { exact: true }).click()
  assert.equal((await wholeDatabaseResponse).status(), 200)
  await dialog.getByText(/整库已选择 \d+ 张表/).waitFor({ timeout: 30000 })

  const previewResponses = [
    page.waitForResponse(response => response.url().includes('/columns'), { timeout: 30000 }),
    page.waitForResponse(response => response.url().includes('/preview'), { timeout: 30000 }),
    page.waitForResponse(response => response.url().includes('/count'), { timeout: 30000 })
  ]
  await dialog.getByRole('button', { name: '字段与数据预览', exact: true }).click()
  for (const response of await Promise.all(previewResponses)) {
    assert.equal(response.status(), 200)
    assert.equal((await response.json()).code, 0)
  }
  const previewDialog = page.getByRole('dialog', { name: /字段与数据预览/ })
  await previewDialog.getByRole('tab', { name: '来源字段', exact: true }).waitFor({ timeout: 15000 })
  await previewDialog.locator('.el-loading-mask').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {})
  await page.screenshot({ path: screenshot, fullPage: true })
  await previewDialog.locator('.el-dialog__headerbtn').click()

  const fetchSize = dialog.locator('.el-form-item').filter({ hasText: '每次拉取行数' }).locator('input')
  const splitSize = dialog.locator('.el-form-item').filter({ hasText: '读取分片大小' }).locator('input')
  const batchSize = dialog.locator('.el-form-item').filter({ hasText: '批次大小' }).locator('input')
  assert.equal(await fetchSize.inputValue(), '8000')
  assert.equal(await splitSize.inputValue(), '8096')
  assert.equal(await batchSize.inputValue(), '10000')

  await dialog.getByRole('button', { name: '按当前选择生成模板', exact: true }).click()
  const definition = await dialog.locator('textarea').last().inputValue()
  const parsed = JSON.parse(definition)
  assert.equal(parsed.target.dataSaveMode, 'APPEND_DATA')
  assert.equal(parsed.target.enableUpsert, true)
  assert.equal(parsed.target.fieldIde, 'ORIGINAL')
  assert.equal(parsed.tableMatch.mode, '4')
  assert.ok(parsed.tableMatch.tables.length > 0)

  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  const historyResponse = page.waitForResponse(
    response => response.url().includes('/instances/page'),
    { timeout: 30000 }
  )
  await page.getByRole('button', { name: '历史', exact: true }).first().click()
  const history = await historyResponse
  assert.equal(history.status(), 200)
  assert.equal((await history.json()).code, 0)
  assert.ok(history.request().postDataJSON().jobDefinitionId)
  await page.getByText(/运行历史：/).waitFor({ timeout: 15000 })

  const hoconResult = await page.evaluate(async () => {
    const token = document.cookie.split('; ').find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
    const sourceList = await (await fetch('/prod-api/system/portal/seatunnel/api/datasource/all', { headers })).json()
    const mysql = sourceList.data.find(item => item.dbType === 'MYSQL' && item.dbName === 'portal-demo-mysql')
    const doris = sourceList.data.find(item => item.dbType === 'DORIS' && item.dbName === 'portal-demo-doris')
    if (!mysql?.id || !doris?.id) throw new Error('缺少 MySQL 或 Doris 演示数据源')

    const generate = async (mode, keyword) => {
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
        tableMatch: { mode, keyword, tables: ['orders'] }
      }
      const response = await fetch('/prod-api/system/portal/seatunnel/api/batch/hocon', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jobName: `sync-editor-hocon-${mode}`,
          wholeSync: true,
          sourceType: 'MYSQL',
          sinkType: 'DORIS',
          sourceTable: keyword,
          sinkTable: 'orders',
          jobDefinitionInfo: JSON.stringify(definition)
        })
      })
      return response.json()
    }

    return {
      regex: await generate('2', '^orders$'),
      exact: await generate('3', 'orders')
    }
  })
  assert.equal(hoconResult.regex.code, 0, hoconResult.regex.message)
  assert.match(hoconResult.regex.data, /use_regex"?\s*=\s*true/)
  assert.equal(hoconResult.exact.code, 0, hoconResult.exact.message)
  assert.match(hoconResult.exact.data, /orders/)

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
  await page.getByRole('button', { name: '新建实时同步任务', exact: true }).click()
  const streamDialog = page.getByRole('dialog').filter({ hasText: '新建实时同步任务' })
  await streamDialog.waitFor({ timeout: 15000 })
  await streamDialog
    .locator('.el-form-item')
    .filter({ hasText: '目标类型' })
    .getByText('Doris', { exact: true })
    .waitFor()
  const streamTableResponse = page.waitForResponse(
    response => response.url().includes('/catalog/') && response.url().includes('/tables'),
    { timeout: 30000 }
  )
  await streamDialog.getByRole('button', { name: '加载表清单', exact: true }).click()
  assert.equal((await streamTableResponse).status(), 200)
  const streamWholeResponse = page.waitForResponse(
    response => response.url().includes('/catalog/') && response.url().includes('/tables'),
    { timeout: 30000 }
  )
  await streamDialog.getByText('整库', { exact: true }).click()
  assert.equal((await streamWholeResponse).status(), 200)
  await streamDialog.getByText(/整库已选择 \d+ 张表/).waitFor({ timeout: 30000 })
  await page.waitForTimeout(300)
  await streamDialog.getByRole('button', { name: '按当前选择生成模板', exact: true }).click()
  const streamDefinitionInput = streamDialog
    .locator('.el-form-item')
    .filter({ hasText: '任务定义' })
    .locator('textarea')
  await page.waitForFunction(
    element => element.value.trim().length > 0,
    await streamDefinitionInput.elementHandle(),
    { timeout: 15000 }
  ).catch(async error => {
    await streamDialog.screenshot({
      path: join(dev, '.state/seatunnel-stream-editor-debug.png'),
      animations: 'disabled'
    })
    console.error((await page.locator('body').innerText()).slice(-2500))
    throw error
  })
  const streamDefinition = JSON.parse(await streamDefinitionInput.inputValue())
  assert.equal(streamDefinition.source.stopMode, 'never')
  assert.equal(streamDefinition.target.dataSaveMode, 'APPEND_DATA')
  assert.equal(streamDefinition.target.batchSize, 10000)
  assert.equal(streamDefinition.target.enableUpsert, true)
  assert.equal(streamDefinition.target.exactlyOnce, false)
  await streamDialog.getByRole('button', { name: '取消', exact: true }).click()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(portal + '/integration/seatunnel?target=seatunnel-home&tab=batch', {
    waitUntil: 'domcontentloaded'
  })
  await page.getByRole('button', { name: '新建离线同步任务', exact: true }).click()
  const mobileDialog = page.getByRole('dialog').filter({ hasText: '新建离线同步任务' })
  await mobileDialog.waitFor({ timeout: 15000 })
  await mobileDialog.screenshot({
    path: join(dev, '.state/seatunnel-sync-editor-mobile.png'),
    animations: 'disabled'
  })
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  assert.equal(overflows, false)

  assert.equal(consoleErrors.length, 0, consoleErrors.join('\n'))
  console.log('离线同步编辑器浏览器验收通过')
  console.log(screenshot)
} finally {
  await browser.close()
}
