import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { authenticate } from './portal-verify.mjs'

const portal = 'http://127.0.0.1:15173'
const realm = fileURLToPath(new URL('.state/realm.json', import.meta.url))
const browser = await chromium.launch({
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const page = await browser.newPage()
const context = { catalog: 'internal', database: 'portal_workbench_fixture' }
const api = portal + '/prod-api/system/portal/doris/workbench'

async function authorization(session = page) {
  const token = (await session.context().cookies()).find(cookie => cookie.name === 'Admin-Token')?.value
  assert(token, '门户登录后应提供会话令牌')
  return { Authorization: 'Bearer ' + token }
}

async function post(operation, data) {
  const response = await page.request.post(api + '/' + operation, { data, headers: await authorization() })
  return response.json()
}

const query = (sql, mode = 'query') => post('query', { ...context, sql, mode })
const preview = (table, limit) => post('preview', { ...context, table, limit })

async function queryMenu(session, expectedPath) {
  const menu = session.locator('.sidebar-container a[href*="/query/"]')
  await menu.first().waitFor()
  assert.equal(await menu.count(), 1)
  assert.match(await menu.getAttribute('href'), new RegExp(`/query/${expectedPath}\\?`))
  return menu
}

async function verifyRoles(fixtureFile) {
  const { analyst, reader, unbound, analystRoleId } = JSON.parse(await readFile(fixtureFile, 'utf8'))
  const names = [analyst, reader, unbound].map(user => user.username)
  assert.equal(new Set(names).size, 3)
  assert(names.every(name => name.toLowerCase() !== 'admin'))
  for (const [user, canRead, canExecute] of [[analyst, true, true], [reader, true, false], [unbound, false, false]]) {
    const session = await browser.newPage()
    try {
      await authenticate(session, portal, realm, user)
      const headers = await authorization(session)
      const get = async (operation, params) => (await session.request.get(api + '/' + operation, { headers, params })).json()
      const tables = await get('tables', context)
      assert.equal(tables.code, canRead ? 200 : 403, tables.msg)
      if (canRead) {
        assert(tables.data.includes('orders'))
        assert.equal(tables.data.includes('alpha_only'), canExecute)
        await (await queryMenu(session, 'workbench')).click()
        await session.getByRole('heading', { name: 'SQL 工作台' }).waitFor()
        await session.getByRole('combobox', { name: '数据库' }).click()
        await session.getByRole('option', { name: context.database, exact: true }).click()
        await session.getByRole('button', { name: 'orders', exact: true }).waitFor()
        await session.locator('.monaco-editor textarea').focus()
        await session.keyboard.insertText('SELECT 1')
        assert.equal(await session.getByRole('button', { name: '运行 SQL' }).isEnabled(), canExecute)
      }
      const executed = await session.request.post(api + '/query', {
        headers, data: { ...context, sql: 'SELECT COUNT(*) FROM orders', mode: 'query' }
      })
      const result = await executed.json()
      assert.equal(result.code, canExecute ? 200 : 403, result.msg)
      if (canExecute) assert.deepEqual(result.data.rows, [['3']])
      if (canExecute && analystRoleId != null) {
        assert(Number.isSafeInteger(analystRoleId) && analystRoleId > 2)
        const adminHeaders = await authorization()
        const status = async value => {
          const response = await page.request.put(portal + '/prod-api/system/role/changeStatus', {
            headers: adminHeaders, data: { roleId: analystRoleId, status: value }
          })
          assert.equal((await response.json()).code, 200)
        }
        await status('1')
        try {
          assert.equal((await get('tables', context)).code, 403)
        } finally {
          await status('0')
        }
        assert.equal((await get('tables', context)).code, 200)
      }
    } finally {
      await session.close()
    }
  }
  console.log('Doris 普通角色的目录可见性、执行权限和未绑定访问验证通过')
}

async function verifyServiceLimits() {
  const runningQuery = query("SELECT SUM(CRC32(MD5(CAST(number AS VARCHAR)))) FROM numbers('number'='60000000')")
  let concurrent
  for (let attempt = 0; attempt < 8; attempt++) {
    await delay(100)
    concurrent = await query('SELECT 1')
    if (concurrent.code === 429) break
  }
  const timeout = await runningQuery
  assert.equal(timeout.code, 504, timeout.msg)
  assert.equal(concurrent.code, 429, concurrent.msg)
  assert.deepEqual((await query('SELECT 1')).data?.rows, [['1']])
  const marker = 'portal_audit_marker_29b0'
  const success = await query(`SELECT '${marker}'`)
  const failure = await query(`SHOW DATABASES '${marker}'`)
  const failureTrace = /追踪 ID ([\da-f-]{36})/.exec(failure.msg)?.[1]
  assert(success.data?.traceId && failureTrace)
  const logs = execFileSync('docker', ['logs', '--tail', '100', 'data-development-portal-dev-system-1'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  for (const [trace, outcome] of [[success.data.traceId, 'OK'], [failureTrace, 'INVALID']]) {
    const entry = logs.split(/\r?\n/).find(line => line.includes(`trace=${trace} `))
    assert(entry?.includes(`outcome=${outcome}`))
    assert(!entry.includes(marker) && !entry.includes('password='))
  }

  const fe = 'data-development-portal-dev-doris-fe-1'
  execFileSync('docker', ['pause', fe])
  try {
    const response = await page.request.get(api + '/catalogs', { headers: await authorization() })
    const unavailable = await response.json()
    assert.equal(unavailable.code, 503, unavailable.msg)
  } finally {
    execFileSync('docker', ['unpause', fe])
  }
  assert.deepEqual((await query('SELECT 1')).data?.rows, [['1']])
  console.log('Doris 执行超时、并发限制、FE 不可用和恢复验证通过')
}

async function verifyWorkbench() {
  const metadataHeaders = await authorization()
  const databases = await (await page.request.get(api + '/databases', {
    headers: metadataHeaders, params: { catalog: 'internal' }
  })).json()
  assert.equal(databases.code, 200, databases.msg)
  for (const database of ['mysql', 'information_schema', '__internal_schema']) {
    assert(!databases.data.includes(database))
    const tables = await (await page.request.get(api + '/tables', {
      headers: metadataHeaders, params: { catalog: 'internal', database }
    })).json()
    assert.equal(tables.code, 403, tables.msg)
  }
  assert.match((await query('EXPLAIN WITH hidden AS (SELECT * FROM internal.`information_schema`.tables) SELECT * FROM hidden')).msg, /系统库/)
  await page.goto(portal + '/query/workbench?target=doris-workbench')
  await page.getByRole('heading', { name: 'SQL 工作台' }).waitFor()
  await page.getByText('internal', { exact: true }).first().waitFor()
  await page.getByText('选择数据库以浏览库表', { exact: true }).waitFor()
  await page.getByRole('combobox', { name: '数据库' }).click()
  await page.getByRole('option', { name: context.database, exact: true }).click()
  await page.getByRole('button', { name: 'orders', exact: true }).click()
  await page.getByRole('cell', { name: 'amount', exact: true }).waitFor()
  await page.getByRole('tab', { name: '数据预览' }).click()
  await page.getByRole('cell', { name: '9007199254740993.25', exact: true }).waitFor()
  const editor = page.locator('.monaco-editor textarea')
  async function setSql(value) {
    await editor.focus()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(value)
  }
  await setSql('SELECT * FROM orders')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Control+Space')
  await page.locator('.suggest-widget .monaco-list-row').getByText('orders', { exact: true }).first().dblclick()
  const completedQuery = page.waitForRequest(request => request.url() === api + '/query'
    && request.method() === 'POST')
  await page.getByRole('button', { name: '运行 SQL' }).click()
  assert.equal((await completedQuery).postDataJSON().sql, 'SELECT * FROM `orders`')
  await page.getByRole('columnheader', { name: 'id', exact: true }).waitFor()
  await setSql('SELECT * FROM `orders`')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Control+Space')
  await page.locator('.suggest-widget .monaco-list-row').getByText('orders', { exact: true }).first().dblclick()
  const quotedQuery = page.waitForRequest(request => request.url() === api + '/query'
    && request.method() === 'POST')
  await page.getByRole('button', { name: '运行 SQL' }).click()
  assert.equal((await quotedQuery).postDataJSON().sql, 'SELECT * FROM `orders`')
  await page.getByRole('columnheader', { name: 'id', exact: true }).waitFor()
  await setSql('SELECT id AS same, amount AS same, note FROM orders ORDER BY id')
  await page.getByRole('button', { name: '运行 SQL' }).click()
  await page.getByRole('cell', { name: '9007199254740993.25', exact: true }).last().waitFor()
  assert.equal(await page.getByRole('columnheader', { name: 'same', exact: true }).count(), 2)
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: '导出 CSV' }).click()
  ])
  const csv = await readFile(await download.path(), 'utf8')
  assert.match(csv, /9007199254740993\.25/)
  assert.match(csv, /'=demo/)
  assert.match(csv, /"9007199254740993\.25",\r\n"2","2\.75",""/)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: '复制结果' }).click()
  await page.getByText('已复制结果', { exact: true }).waitFor()
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n'),
    csv.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n'))
  assert.deepEqual((await query('SELECT note FROM orders ORDER BY id')).data?.rows, [[null], [''], ['=demo']])
  const selectionRequest = page.waitForRequest(request => request.url() === api + '/query'
    && request.method() === 'POST')
  await editor.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('\nSELECT 42 AS chosen')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('Control+Enter')
  assert.deepEqual((await selectionRequest).postDataJSON(), { ...context, sql: 'SELECT 42 AS chosen', mode: 'query' })
  await page.getByRole('columnheader', { name: 'chosen', exact: true }).waitFor()
  await setSql('SELECT id FROM orders')
  await page.getByRole('button', { name: 'EXPLAIN', exact: true }).click()
  await page.getByText(/PLAN FRAGMENT/).first().waitFor()

  const sum = await query('SELECT COUNT(*), SUM(amount) FROM orders')
  assert.deepEqual(sum.data?.rows, [['3', '9007199254741000.00']], sum.msg)
  const invalid = await query('SHOW DATABASES')
  assert.equal(invalid.code, 400)
  assert.match(invalid.msg, /追踪 ID/)
  const denied = await query('SELECT * FROM portal_workbench_restricted_fixture.private_orders')
  assert.equal(denied.code, 403, denied.msg)
  const deniedPreview = await post('preview', {
    ...context, database: 'portal_workbench_restricted_fixture', table: 'private_orders'
  })
  assert.equal(deniedPreview.code, 403, deniedPreview.msg)
  const limitedPreview = await preview('orders', 1)
  assert.equal(limitedPreview.data?.rows.length, 1, limitedPreview.msg)
  assert.equal(limitedPreview.data.truncated, true)
  assert.equal((await preview('orders', 5001)).code, 400)
  assert.equal((await preview('missing_workbench_table')).code, 422)
  const manyRows = 'SELECT ROW_NUMBER() OVER () AS row_number FROM orders a CROSS JOIN orders b CROSS JOIN orders c CROSS JOIN orders d CROSS JOIN orders e CROSS JOIN orders f CROSS JOIN orders g ORDER BY row_number'
  const truncated = await query(manyRows)
  assert.equal(truncated.data?.truncated, true, truncated.msg)
  assert.equal(truncated.data?.rows.length, 1000)
  await setSql(manyRows)
  await page.getByRole('button', { name: '运行 SQL' }).click()
  await page.getByText('结果已截断', { exact: true }).waitFor()
  await page.getByText(/^1000 行 · \d+ ms$/).waitFor()
  await page.locator('.el-pager').getByText('2', { exact: true }).click()
  await page.getByRole('cell', { name: '51', exact: true }).waitFor()
  let releaseQuery
  const holdQuery = new Promise(resolve => { releaseQuery = resolve })
  let submitted = 0
  await page.route(api + '/query', async route => {
    submitted++
    const response = await route.fetch()
    await holdQuery
    await route.fulfill({ response })
  })
  await setSql('SELECT 17 AS single_submission')
  const sent = page.waitForRequest(request => request.url() === api + '/query')
  await page.keyboard.press('Control+Enter')
  await sent
  await page.keyboard.press('Control+Enter')
  releaseQuery()
  await page.getByRole('columnheader', { name: 'single_submission' }).waitFor()
  await page.unroute(api + '/query')
  assert.equal(submitted, 1)
  const byteLimited = await query('SELECT REPEAT(note, 100000) AS text_value FROM orders WHERE id = 3')
  assert.equal(byteLimited.data?.truncated, true, byteLimited.msg)
  assert.equal(byteLimited.data?.rows.length, 0)
  await setSql('SHOW DATABASES')
  await page.getByRole('button', { name: '运行 SQL' }).click()
  await page.getByText(/追踪 ID/).first().waitFor()
  const columnsUrl = `${api}/columns?**`
  let releaseColumns
  const holdColumns = new Promise(resolve => { releaseColumns = resolve })
  let columnsFetched
  const fetched = new Promise(resolve => { columnsFetched = resolve })
  await page.route(columnsUrl, async route => {
    if (new URL(route.request().url()).searchParams.get('table') !== 'orders') return route.continue()
    const response = await route.fetch()
    columnsFetched()
    await holdColumns
    await route.fulfill({ response })
  })
  const staleRequest = page.waitForRequest(request => request.url().startsWith(api + '/columns?')
    && new URL(request.url()).searchParams.get('table') === 'orders')
  const staleResponse = page.waitForResponse(response => response.url().startsWith(api + '/columns?')
    && new URL(response.url()).searchParams.get('table') === 'orders')
  await page.getByRole('button', { name: 'orders', exact: true }).click()
  await staleRequest
  await fetched
  await page.getByRole('button', { name: 'empty-table', exact: true }).click()
  await page.getByRole('cell', { name: 'id', exact: true }).waitFor()
  releaseColumns()
  await (await staleResponse).finished()
  await page.unroute(columnsUrl)
  assert.equal(await page.getByRole('cell', { name: 'amount', exact: true }).count(), 0)
  await page.getByRole('tab', { name: '数据预览' }).click()
  await page.getByText('查询结果为空', { exact: true }).waitFor()
  await page.route(columnsUrl, async route => {
    const missing = new URL(route.request().url())
    missing.searchParams.set('table', 'missing_workbench_table')
    await route.fulfill({ response: await route.fetch({ url: missing.href }) })
  }, { times: 1 })
  await page.getByRole('button', { name: 'orders', exact: true }).click()
  await page.getByText(/Doris 无法执行操作/).first().waitFor()
  const anonymous = await page.request.get(api + '/catalogs')
  assert.equal((await anonymous.json()).code, 401)
  const [consolePage] = await Promise.all([
    page.waitForEvent('popup'), page.getByRole('button', { name: '原生控制台', exact: true }).click()
  ])
  try {
    await consolePage.waitForURL(url => url.origin !== portal && url.pathname === '/Playground')
    await consolePage.locator('.ant-layout-header .userSet').waitFor({ state: 'visible' })
    assert.equal(await consolePage.locator('link[href="/portal/embedded.css"]').count(), 0)
    assert.equal(await consolePage.evaluate(() => window.opener === null), true)
    await consolePage.getByRole('menuitem', { name: 'System', exact: true }).click()
    await consolePage.waitForURL(url => url.origin !== portal && url.pathname === '/System')
    assert.equal(new URL(page.url()).pathname, '/query/workbench')
  } finally {
    await consolePage.close()
  }
  await page.goto(`${portal}/query/doris?target=doris-console`)
  await page.frameLocator('iframe.workspace-frame').locator('.ant-layout-header .userSet').waitFor({ state: 'attached' })
  if (process.env.DEV_DORIS_ROLE_FIXTURE) await verifyRoles(process.env.DEV_DORIS_ROLE_FIXTURE)
  const headers = await authorization()
  assert((await page.request.delete(portal + '/prod-api/auth/logout', { headers })).ok())
  const revoked = await page.request.get(api + '/catalogs', { headers })
  assert.equal((await revoked.json()).code, 401)
  console.log('Doris 浏览器和真实网关测试通过')
}

try {
  page.setDefaultTimeout(45_000)
  await authenticate(page, portal, realm)
  if (process.env.DEV_DORIS_DEFAULT) await queryMenu(page, process.env.DEV_DORIS_DEFAULT === 'workbench' ? 'workbench' : 'doris')
  if (process.env.DEV_DORIS_VERIFY_LIMITS === '1') await verifyServiceLimits()
  else await verifyWorkbench()
} finally {
  await browser.close()
}
