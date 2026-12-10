import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const apiPrefix = '/prod-api/system/portal/seatunnel/api'
const connectorId = 'rabbitmq'

function runtimeEnv() {
  return Object.fromEntries(
    readFileSync(join(dev, '.state/runtime.env'), 'utf8')
      .trim()
      .split(/\r?\n/)
      .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  )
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

async function callApi(page, path, method = 'GET') {
  return page.evaluate(async ({ apiPrefix, path, method }) => {
    const token = document.cookie
      .split('; ')
      .find(item => item.startsWith('Admin-Token='))
      ?.slice('Admin-Token='.length)
    const response = await fetch(apiPrefix + path, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    const result = await response.json()
    if (result.code !== 0) throw new Error(result.message || `${method} ${path} failed`)
    return result.data
  }, { apiPrefix, path, method })
}

function docker(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  return result.stdout.trim()
}

function compose() {
  return [
    'compose',
    '--env-file', join(dev, '.state/runtime.env'),
    '-f', join(dev, 'compose.yml'),
    '-f', join(dev, 'compose.components.yml')
  ]
}

async function waitForTask(page, taskId) {
  const deadline = Date.now() + 180_000
  while (Date.now() < deadline) {
    const task = await callApi(page, `/connectors/tasks/${taskId}`)
    if (task.status === 'INSTALLED') return task
    if (task.status === 'FAILED') throw new Error(task.error || task.message)
    await new Promise(resolve => setTimeout(resolve, 1500))
  }
  throw new Error(`Connector 安装任务 ${taskId} 超时`)
}

const { chromium } = await import('playwright-core')
const browser = await chromium.launch({
  headless: true,
  channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
})
const page = await browser.newPage()

try {
  await authenticate(page)
  const catalog = await callApi(page, '/connectors')
  const required = catalog.find(item => item.id === 'jdbc')
  assert.equal(required.installed, true)
  assert.equal(required.verified, true)

  const ensured = await callApi(page, '/connectors/jdbc/ensure', 'POST')
  assert.equal(ensured.status, 'INSTALLED')
  assert.equal(ensured.taskId, null)

  let container = docker([...compose(), 'ps', '-q', 'seatunnel'])
  assert.ok(container)
  docker(['exec', container, 'rm', '-f',
    `/opt/seatunnel/connectors/connector-${connectorId}-3.1.0.jar`])

  const action = await callApi(page, `/connectors/${connectorId}/sync`, 'POST')
  assert.ok(action.taskId)
  await waitForTask(page, action.taskId)

  const updated = (await callApi(page, '/connectors'))
    .find(item => item.id === connectorId)
  assert.equal(updated.installed, true)
  assert.equal(updated.verified, true)

  const file = docker(['exec', container, 'sh', '-lc',
    `test -s /opt/seatunnel/connectors/connector-${connectorId}-3.1.0.jar && echo present`])
  assert.equal(file, 'present')

  docker([...compose(), 'up', '-d', '--no-deps', '--force-recreate', 'seatunnel'])
  container = docker([...compose(), 'ps', '-q', 'seatunnel'])
  const deadline = Date.now() + 90_000
  let health
  while (Date.now() < deadline) {
    health = docker(['inspect', '--format',
      '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}', container])
    if (health === 'healthy') break
    await new Promise(resolve => setTimeout(resolve, 2000))
  }
  assert.equal(health, 'healthy')

  const persisted = (await callApi(page, '/connectors'))
    .find(item => item.id === connectorId)
  assert.equal(persisted.installed, true)
  assert.equal(persisted.verified, true)
  console.log(`Connector 下载安装与持久化通过：${connectorId} ${action.taskId}`)
} finally {
  await browser.close()
}
