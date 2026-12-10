import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { catalog, menuUrl } from './portal-catalog.mjs'

const { groups, targets, workspaces } = catalog
const defaultScopes = Object.keys(workspaces)
const primaryTargets = groups.slice().sort((a, b) => a.order - b.order)
  .map(group => Object.values(workspaces).find(workspace => targets[workspace.default].menu.parent === group.id).default)
const navigation = {
  scheduler: '.tab-horizontal .n-menu',
  seatunnel: 'aside.ant-pro-sider',
  doris: '.ant-layout-header:has(> .userSet)',
  metadata: '[data-testid="ask-sidebar"]',
  superset: 'header.top:has([data-test="navbar-top"])'
}
const commonFiles = ['component-return.js', 'component-embedded.css', 'component-embed-check.js', 'portal-target-routes.js']
const requiredFiles = workspace => [...commonFiles, ...workspace.proxyFiles].map(file => `/usr/share/nginx/html/${file}`)

function docker(compose, args) {
  const result = spawnSync('docker', [...compose, ...args], { encoding: 'utf8', timeout: 45_000 })
  if (result.error) throw result.error
  return result
}

export function checkProxyFiles(compose, scopes = defaultScopes) {
  const errors = []
  for (const [name, workspace] of Object.entries(workspaces)) {
    if (!scopes.includes(name)) continue
    const { service } = workspace
    const args = ['exec', '-T', service, 'sh', '-c', 'for file do test -s "$file" || printf "%s\\n" "$file"; done', 'sh', ...requiredFiles(workspace)]
    const result = docker(compose, args)
    if (result.status !== 0) errors.push(`${service}: 容器不可用`)
    if (result.stdout.trim()) errors.push(`${service}: 缺少 ${result.stdout.trim().split(/\s+/).join(', ')}`)
  }
  if (errors.length) throw new Error(errors.join('\n'))
  console.log('组件代理的静态文件检查通过')
}

export function componentOrigins(compose, scopes = defaultScopes) {
  const result = docker(compose, ['config', '--format', 'json'])
  if (result.status !== 0) throw new Error('无法读取 Compose 配置')
  const { services } = JSON.parse(result.stdout)
  const { environment } = services.system
  const origins = {}
  const errors = []
  for (const [name, workspace] of Object.entries(workspaces)) {
    if (!scopes.includes(name)) continue
    const { env, service } = workspace
    const mounted = new Set(services[service]?.volumes?.map(volume => volume.target))
    for (const path of ['/etc/nginx/portal', ...requiredFiles(workspace)]) {
      if (!mounted.has(path)) errors.push(`${service}: 未配置挂载 ${path}`)
    }
    const origin = environment[`PORTAL_${env}_ORIGIN`]
    const loginPath = environment[`PORTAL_${env}_LOGIN_PATH`]
    try {
      const url = new URL(origin)
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin.replace(/\/$/, '') ||
          typeof loginPath !== 'string' || !/^\/(?!\/|\\)/.test(loginPath) ||
          new URL(loginPath, url).origin !== url.origin) throw new Error()
      origins[name] = url.origin
    } catch {
      errors.push(`${name}: 缺少有效的 origin 或 login-path`)
    }
  }
  if (errors.length) throw new Error(errors.join('\n'))
  return origins
}

function curl(request, options = []) {
  const executable = process.platform === 'win32' ? 'curl.exe' : 'curl'
  const result = spawnSync(executable, ['-fsS', '--max-time', '30', ...options, request], {
    encoding: 'utf8', timeout: 35_000
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`HTTP 检查失败 ${new URL(request).pathname}`)
  return result.stdout
}

async function authenticate(page, portal, realmFile) {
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
  const shell = page.locator('.app-wrapper')
  for (let attempt = 0; attempt < 3; attempt++) {
    await shell.or(retry).waitFor({ timeout: 45000 })
    if (await shell.isVisible()) return
    await retry.click({ noWaitAfter: true })
    await retry.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {})
  }
  throw new Error('门户统一登录未完成')
}

async function removeVerifyProject(context, page, portal, origin, project) {
  async function remove() {
    const session = (await context.cookies(origin)).find(cookie => cookie.name === 'sessionId')
    if (!session) return undefined
    return context.request.delete(origin + '/dolphinscheduler/projects/' + project, {
      headers: { sessionId: session.value }
    })
  }
  let response = await remove()
  if (!response || response.status() === 401) {
    await page.goto(new URL(menuUrl('scheduler-projects'), portal).href, { waitUntil: 'domcontentloaded' })
    await page.frameLocator('iframe.workspace-frame').locator('.tab-horizontal').waitFor({ state: 'attached', timeout: 85000 })
    response = await remove()
  }
  if (response?.status() === 204) return
  assert(response?.ok(), `无法清理验收用项目（HTTP ${response?.status() ?? '无会话'}）`)
  assert.equal((await response.json()).code, 0, '无法清理验收用项目')
}

export async function verifyPortal({ compose, portal, realmFile, args, scopes = defaultScopes }) {
  checkProxyFiles(compose, scopes)
  const origins = componentOrigins(compose, scopes)
  for (const workspace of scopes) {
    curl(origins[workspace] + '/portal/embed-check.js')
    if (workspace === 'scheduler') curl(origins[workspace] + '/portal/project-check.js')
    if (workspace === 'metadata') curl(origins[workspace] + '/portal/embedded-mode.js')
  }
  if (args.includes('--files')) return

  const { chromium } = await import('playwright-core').catch(() => {
    throw new Error('请先运行 npm ci --prefix dev 安装浏览器验收依赖')
  })
  const requested = args.filter(arg => arg.startsWith('--target=')).map(arg => arg.slice(9))
  for (const target of requested) {
    if (!targets[target] || targets[target].legacy) throw new Error(`不可验收的入口 ${target}`)
    if (!scopes.includes(targets[target].workspace)) {
      throw new Error(`入口 ${target} 不在当前验收范围 ${scopes.join(', ')} 内`)
    }
  }
  const names = requested.length
    ? requested
    : primaryTargets.filter(name => scopes.includes(targets[name].workspace))
  const browser = await chromium.launch({
    channel: process.env.DEV_VERIFY_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined)
  })
  const context = await browser.newContext()
  const directory = mkdtempSync(join(tmpdir(), 'portal-verify-'))
  const cookieJar = join(directory, 'cookies.txt')
  const requestConfig = join(directory, 'curl.conf')
  const origin = origins.scheduler
  const page = await context.newPage()
  let project
  try {
    page.setDefaultTimeout(45000)
    await page.addInitScript(metadataOrigin => {
      if (window.parent !== window && location.origin === metadataOrigin) {
        sessionStorage.setItem('omAppMode', JSON.stringify({ personaAppMode: null, mode: 'default', source: 'manual' }))
      }
      window.addEventListener('message', event => {
        if (event.data?.type === 'data-portal:embed-check') {
          const frame = document.querySelector('iframe.workspace-frame')
          if (frame && event.source === frame.contentWindow && event.origin === frame.dataset.componentOrigin) {
            window.portalVerifyEmbed = event.data.missing
          }
        }
      })
    }, origins.metadata)
    await authenticate(page, portal, realmFile)
    console.log('门户统一登录通过')
    const sidebar = page.locator('.sidebar-container')
    for (const group of groups) {
      const title = sidebar.getByText(group.title, { exact: true })
      await title.waitFor({ state: 'visible' })
      assert.equal(await title.locator('xpath=ancestor::*[contains(@class,"el-sub-menu__title")]').count(), 0,
        `${group.title}: 应作为一级入口直接打开`)
    }
    const cookies = await context.cookies(portal)
    const token = cookies.find(cookie => cookie.name === 'Admin-Token')?.value
    assert(token, '缺少门户会话')
    writeFileSync(cookieJar, '# Netscape HTTP Cookie File\n' + cookies.map(cookie =>
      [cookie.domain, 'FALSE', cookie.path, cookie.secure ? 'TRUE' : 'FALSE', Math.max(0, cookie.expires), cookie.name, cookie.value].join('\t')
    ).join('\n') + '\n', { mode: 0o600 })
    writeFileSync(requestConfig, `header = "Authorization: Bearer ${token}"\n`, { mode: 0o600 })

    async function open(name) {
      const { workspace, path } = targets[name]
      const entryRequest = new URL(`/prod-api/system/portal/entry/${name}`, portal)
      const url = new URL(menuUrl(name), portal)
      if (path.includes('{project}')) {
        url.searchParams.set('project', project)
        entryRequest.searchParams.set('project', project)
      }
      const payload = JSON.parse(curl(entryRequest.href, ['-b', cookieJar, '-K', requestConfig]))
      assert.equal(payload.code, 200, `${name}: 入口接口返回业务错误`)
      assert.equal(payload.data?.mode, 'frame', `${name}: 入口尚未配置`)
      await page.evaluate(() => { window.portalVerifyEmbed = undefined })
      if (primaryTargets.includes(name)) {
        const group = groups.find(group => group.id === targets[name].menu.parent)
        await sidebar.getByText(group.title, { exact: true }).click({ noWaitAfter: true })
      } else {
        await page.evaluate(next => {
          void document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(next)
        }, url.pathname + url.search)
      }
      await page.waitForURL(current => current.pathname === url.pathname, { timeout: 60000 })
      const expected = new URL(payload.data.url).pathname.replace(/\/$/, '')
      const targetOrigin = origins[workspace]
      const deadline = Date.now() + 85000
      let retries = 0
      let nextRetry = Date.now()
      while (Date.now() < deadline) {
        const frame = page.frames().find(candidate => {
          if (!candidate.url().startsWith(targetOrigin + '/')) return false
          const actual = new URL(candidate.url())
          const pathname = actual.pathname.replace(/\/$/, '')
          return actual.origin === targetOrigin && (pathname === expected ||
            (workspace === 'metadata' && pathname.startsWith(expected + '/')))
        })
        const retry = page.locator('.workspace').getByRole('button', { name: '重试', exact: true })
        if (Date.now() >= nextRetry && await retry.isVisible()) {
          if (retries++ >= 2) throw new Error(`${name}: 工作台重试后仍不可用`)
          nextRetry = Date.now() + 2500
          await retry.click({ noWaitAfter: true })
        }
        if (frame) {
          const embed = await page.evaluate(() => window.portalVerifyEmbed)
          if (Array.isArray(embed)) {
            assert.deepEqual(embed, [], `${name}: 嵌入外壳结构不匹配`)
            assert.equal(await frame.locator('input[type=password]:visible').count(), 0, name + ': 落到登录页')
            const left = await frame.locator(navigation[workspace]).first().evaluate(node => node.getBoundingClientRect().left)
            assert(left >= 0 && left <= 24, `${name}: 导航未位于左侧（${left}px）`)
            if (workspace === 'scheduler') {
              const controls = await frame.locator('.tab-horizontal > :last-child > .n-button:visible')
                .evaluateAll(buttons => buttons.map(button => {
                  const { x, y, height } = button.getBoundingClientRect()
                  return { x, y, height }
                }))
              const aligned = controls.every((control, index) =>
                control.height <= 40 && Math.abs(control.x - controls[0].x) < 1 &&
                (!index || control.y >= controls[index - 1].y + controls[index - 1].height))
              assert(controls.length > 0 && aligned, `${name}: 设置区布局异常（${JSON.stringify(controls)}）`)
            }
            if (workspace === 'metadata') {
              const mode = await frame.evaluate(() => JSON.parse(sessionStorage.getItem('omAppMode')).mode)
              assert.equal(mode, 'ai', 'OpenMetadata 必须使用 AI 模式')
              const switchers = frame.locator('[data-testid="app-mode-switcher-trigger"], [data-testid="app-mode-switcher-card"], [data-testid="interface-mode-option-classic"]')
              assert.equal(await switchers.filter({ visible: true }).count(), 0, 'OpenMetadata 仍显示模式切换')
              await frame.getByTestId('ask-ai-user-menu-trigger').filter({ visible: true }).first().waitFor()
              await frame.getByTestId('ai-inbox-icon-btn').filter({ visible: true }).first().waitFor()
            }
            console.log(`${name} → ${expected}`)
            return
          }
        }
        await new Promise(resolve => setTimeout(resolve, 250))
      }
      const frames = page.frames().slice(1).map(frame => {
        const url = new URL(frame.url())
        return url.protocol === 'about:' ? url.href : url.origin + url.pathname
      })
      const embed = await page.evaluate(() => window.portalVerifyEmbed)
      throw new Error(`${name}: 未进入目标页面或嵌入自检未返回（页面 ${frames.join(', ') || '无'}；自检 ${JSON.stringify(embed) ?? '无'}）`)
    }

    if (names.some(name => targets[name].path?.includes('{project}'))) {
      await open('scheduler-projects')
      const session = (await context.cookies(origin)).find(cookie => cookie.name === 'sessionId')
      assert(session, '缺少 DolphinScheduler 会话')
      const response = await context.request.post(origin + '/dolphinscheduler/projects', {
        headers: { sessionId: session.value },
        form: { projectName: `portal-verify-${Date.now()}`, description: 'Portal verification fixture' }
      })
      assert.equal(response.status(), 201)
      const text = await response.text()
      assert.equal(JSON.parse(text).code, 0)
      project = /"code"\s*:\s*"?(\d{8,19})/.exec(text)?.[1]
      assert(project, '验收用项目未返回编号')
    }
    for (const name of names) {
      if (name !== 'scheduler-projects' || !project) await open(name)
    }
  } finally {
    try {
      if (project) await removeVerifyProject(context, page, portal, origin, project)
    } finally {
      rmSync(directory, { recursive: true, force: true })
      await browser.close()
    }
  }
}
