import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const apiPrefix = '/prod-api/system/portal/seatunnel/api'
const jobName = 'portal-kafka-editor-e2e'
const topic = 'portal_realtime_orders'
const targetTable = 'portal_realtime_orders'
const schema = '{"order_id":"bigint","customer_name":"string","amount":"decimal(10,2)","event_time":"timestamp"}'

async function authenticate(page) {
  const user = JSON.parse(readFileSync(join(dev, '.state/realm.json'), 'utf8'))
    .users.find(item => item.username === 'admin')
  await page.goto(portal + '/login', { waitUntil: 'domcontentloaded' })
  const signIn = page.getByRole('button', { name: '\u7edf\u4e00\u8eab\u4efd\u767b\u5f55' })
  const retry = page.getByRole('button', { name: '\u91cd\u8bd5', exact: true })
  await signIn.or(retry).waitFor({ timeout: 45000 })
  if (await retry.isVisible().catch(() => false)) await retry.click()
  await signIn.click({ noWaitAfter: true })
  await page.locator('#username').fill(user.username)
  await page.locator('#password').fill(user.credentials[0].value)
  await page.locator('#kc-login').click({ waitUntil: 'domcontentloaded' })
  await page.locator('.app-wrapper').waitFor({ timeout: 45000 })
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

async function removeExistingJob(page) {
  const result = await callApi(page, '/stream/page', 'POST', {
    pageNo: 1,
    pageSize: 50,
    jobName
  })
  for (const item of result.bizData.filter(entry => entry.jobName === jobName)) {
    await callApi(page, `/stream/${item.id}`, 'DELETE')
  }
}

const { chromium } = await import('playwright-core')
const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
let catalogRequests = 0
let topicRequests = 0
page.on('request', request => {
  if (request.url().includes('/catalog/') && request.url().includes('/tables')) catalogRequests += 1
  if (request.url().includes('/datasource/kafka/') && request.url().includes('/topics')) topicRequests += 1
})

try {
  await authenticate(page)
  await removeExistingJob(page)
  await page.goto(portal + '/integration/seatunnel?target=seatunnel-home&tab=datasource', {
    waitUntil: 'domcontentloaded'
  })
  await page.locator('.el-tabs__item').nth(2).click()
  await page.waitForTimeout(1500)
  await page.getByRole('button', {
    name: '\u65b0\u5efa\u5b9e\u65f6\u540c\u6b65\u4efb\u52a1',
    exact: true
  }).click()

  const dialog = page.locator('.el-dialog:visible')
  await dialog.waitFor({ timeout: 15000 })
  const item = label => dialog.locator(
    `xpath=.//div[contains(concat(' ',normalize-space(@class),' '),' el-form-item ')]`
      + `[.//label[normalize-space(.)='${label}']]`
  )

  await item('\u6765\u6e90\u7c7b\u578b').locator('.el-select').click()
  await page.getByRole('option', { name: 'Kafka', exact: true }).click()
  await page.waitForTimeout(800)
  await item('\u6765\u6e90\u6570\u636e\u6e90').locator('.el-select').click()
  await page.getByRole('option', { name: 'portal-kafka-realtime', exact: true }).click()
  await page.waitForTimeout(1200)

  assert.equal(catalogRequests, 0, 'Kafka stream must not call JDBC Catalog')
  assert.ok(topicRequests > 0, 'Kafka stream must load topics from the Kafka endpoint')
  assert.match(await item('Topic').innerText(), new RegExp(topic))

  await item('\u76ee\u6807\u6570\u636e\u6e90').locator('.el-select').click()
  await page.getByRole('option', { name: 'portal-kafka-doris', exact: true }).click()
  await item('\u4efb\u52a1\u540d\u79f0').locator('input').fill(jobName)
  await item('Doris \u76ee\u6807\u8868').locator('input').fill(targetTable)
  await item('\u6d88\u8d39\u7ec4').locator('input').fill('portal-kafka-editor-e2e')
  await item('\u6d88\u606f\u5b57\u6bb5 Schema').locator('textarea').fill(schema)

  const hoconResponse = page.waitForResponse(
    response => response.url().includes('/stream/hocon') && response.request().method() === 'POST',
    { timeout: 30000 }
  )
  await dialog.getByRole('button', { name: '\u751f\u6210 HOCON', exact: true }).click()
  const hocon = await (await hoconResponse).json()
  assert.equal(hocon.code, 0, hocon.message)
  assert.match(hocon.data, new RegExp(topic))
  assert.match(hocon.data, new RegExp(`table="${targetTable}"`))
  assert.match(hocon.data, /schema\s*\{[\s\S]*order_id/)

  await page.getByRole('dialog', { name: 'SeaTunnel HOCON' })
    .locator('.el-dialog__headerbtn')
    .click()

  const saveResponse = page.waitForResponse(
    response =>
      response.url().endsWith('/seatunnel/api/stream') &&
      response.request().method() === 'POST',
    { timeout: 30000 }
  )
  await dialog.getByRole('button', { name: '\u4fdd\u5b58', exact: true }).click()
  const saved = await (await saveResponse).json()
  assert.equal(saved.code, 0, saved.message)

  const row = page.locator('.el-table__body tr').filter({ hasText: jobName })
  await row.waitFor({ timeout: 30000 })
  assert.match(await row.innerText(), new RegExp(topic))
  assert.match(await row.innerText(), new RegExp(targetTable))
  await row.getByRole('button', { name: '\u7f16\u8f91', exact: true }).click()

  const editDialog = page.locator('.el-dialog:visible')
  await editDialog.waitFor({ timeout: 15000 })
  await page.waitForTimeout(1200)
  const editItem = label => editDialog.locator(
    `xpath=.//div[contains(concat(' ',normalize-space(@class),' '),' el-form-item ')]`
      + `[.//label[normalize-space(.)='${label}']]`
  )
  assert.match(await editItem('Topic').innerText(), new RegExp(topic))
  assert.equal(await editItem('Doris \u76ee\u6807\u8868').locator('input').inputValue(), targetTable)
  assert.equal(await editItem('\u6d88\u8d39\u7ec4').locator('input').inputValue(), 'portal-kafka-editor-e2e')
  assert.equal(await editItem('\u6d88\u606f\u5b57\u6bb5 Schema').locator('textarea').inputValue(), schema)

  await editDialog.screenshot({
    path: join(dev, '.state/kafka-stream-editor-fixed.png'),
    fullPage: true
  })
  console.log('Kafka stream create/edit UI passed')
  console.log(`job=${jobName} topic=${topic} target=${targetTable}`)
  console.log(`topicRequests=${topicRequests} catalogRequests=${catalogRequests}`)
} finally {
  await browser.close()
}
