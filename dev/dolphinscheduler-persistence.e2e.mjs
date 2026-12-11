import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { authenticate } from './portal-verify.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const realm = fileURLToPath(new URL('.state/realm.json', import.meta.url))
const overrides = fileURLToPath(new URL('.env.local', import.meta.url))
const portal = 'http://127.0.0.1:15173'
const schedulerOrigin = 'http://127.0.0.1:11246'
const api = portal + '/prod-api/system/portal/dolphinscheduler'
const compose = ['compose', '--env-file', 'dev/.state/runtime.env']
if (existsSync(overrides)) compose.push('--env-file', overrides)
compose.push('-f', 'dev/compose.yml', '-f', 'dev/compose.components.yml')
const dockerCompose = (...args) => execFileSync('docker', [...compose, ...args], { cwd: root, stdio: 'inherit' })
const name = 'portal-persistence-' + randomBytes(5).toString('hex')
const script = "printf '%s\\n' 'metadata persistence'"
const browser = await chromium.launch({ channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined) })

async function portalSession() {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await authenticate(page, portal, realm)
    const token = (await context.cookies(portal)).find(cookie => cookie.name === 'Admin-Token')?.value
    assert(token, '缺少门户会话')
    const headers = { Authorization: 'Bearer ' + token }
    const ticket = await (await context.request.post(api + '/session-ticket', { headers })).json()
    assert.equal(ticket.code, 200, ticket.msg)
    assert.equal(new URL(ticket.data.url).origin, schedulerOrigin)
    await page.goto(ticket.data.url, { waitUntil: 'domcontentloaded' }).catch(error => {
      if (!String(error).includes('ERR_ABORTED')) throw error
    })
    await page.waitForURL(url => url.origin === portal && url.pathname === '/component-session-return.html')
    assert.equal(new URL(page.url()).searchParams.get('status'), 'ready')
    return {
      close: () => context.close(),
      request: async (path, method = 'GET', data) => {
        const response = await context.request.fetch(api + path, { method, headers, data })
        const result = await response.json()
        assert.equal(result.code, 200, result.msg)
        return result.data
      }
    }
  } catch (error) {
    await context.close()
    throw error
  }
}

let session
let projectCode
let workflowCode
let restarted = false
try {
  session = await portalSession()
  const project = await session.request('/projects', 'POST', { name, description: 'MySQL metadata persistence check' })
  projectCode = project.code
  assert.match(projectCode, /^[1-9][0-9]{0,18}$/)
  const workflow = await session.request(`/projects/${projectCode}/workflows/dag`, 'POST', {
    name: name + '-workflow', description: 'Recreate the development container and read this DAG',
    nodes: [{ id: 'new-print', type: 'SHELL', name: 'print', script, x: 64, y: 64 }], edges: []
  })
  workflowCode = workflow.code
  assert.match(workflowCode, /^[1-9][0-9]{0,18}$/)
  await session.close()
  session = undefined

  dockerCompose('run', '--rm', '--no-deps', 'scheduler-db-init')
  restarted = true
  dockerCompose('up', '-d', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '240', 'scheduler')
  dockerCompose('restart', 'scheduler-proxy')

  session = await portalSession()
  const projects = await session.request('/projects?pageNo=1&pageSize=10&searchVal=' + name)
  assert(projects.totalList.some(row => row.code === projectCode && row.name === name))
  const dag = await session.request(`/projects/${projectCode}/workflows/${workflowCode}/dag`)
  assert.equal(dag.code, workflowCode)
  assert.equal(dag.name, name + '-workflow')
  assert(dag.nodes.some(node => node.name === 'print' && node.script === script))
  console.log('DolphinScheduler 容器重建后，项目、工作流和 DAG 节点保持一致')
} finally {
  try {
    if (projectCode) {
      session ??= await portalSession()
      if (workflowCode) {
        await session.request(`/projects/${projectCode}/workflows/${workflowCode}`, 'DELETE', { name: name + '-workflow' })
      }
      await session.request(`/projects/${projectCode}`, 'DELETE', { name })
    }
  } catch (error) {
    console.error(`未能清理验收项目 ${name}${restarted ? '（已尝试重建调度器）' : ''}`)
    throw error
  } finally {
    await session?.close()
    await browser.close()
  }
}
