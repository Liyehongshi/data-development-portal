import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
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

export async function authenticate(page, portal, realmFile, suppliedUser) {
  const user = suppliedUser ?? JSON.parse(readFileSync(realmFile, 'utf8')).users.find(entry => entry.username === 'admin')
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

function readSchedulerRoleFixture() {
  const fixturePath = process.env.DEV_SCHEDULER_ROLE_FIXTURE
  assert(fixturePath, '请设置 DEV_SCHEDULER_ROLE_FIXTURE 为本地角色验收配置路径')
  const contents = readFileSync(fixturePath, 'utf8')
  let fixture
  try {
    fixture = JSON.parse(contents)
  } catch {
    throw new Error('角色验收配置必须是有效的 JSON 文件')
  }
  assert(fixture && typeof fixture === 'object' && !Array.isArray(fixture), '角色验收配置必须是 JSON 对象')
  const { developer, reader, visibleProject, privateProject } = fixture
  const usernames = [developer, reader].map(user =>
    typeof user?.username === 'string' ? user.username.trim().toLowerCase() : '')
  assert(usernames.every(name => name && name !== 'admin') && usernames[0] !== usernames[1],
    '必须提供两个不同的非管理员身份')
  assert([developer, reader].every(user => typeof user.credentials?.[0]?.value === 'string' &&
    user.credentials[0].value.length > 0), '每个角色都须配置 credentials[0].value')
  for (const project of [visibleProject, privateProject]) {
    assert(typeof project === 'string' && /^[1-9][0-9]{0,18}$/.test(project), '角色验收项目编码无效')
  }
  assert.notEqual(visibleProject, privateProject, '角色验收需要独立的可见和不可见项目')
  return { developer, reader, visibleProject, privateProject }
}

async function verifySchedulerRoles(browser, portal, origin, realmFile, fixture) {
  const { developer, reader, visibleProject, privateProject } = fixture
  const api = `${portal}/prod-api/system/portal/dolphinscheduler`
  const contexts = []
  const sessions = []
  try {
    for (const [user, canCreate] of [[developer, true], [reader, false]]) {
      const context = await browser.newContext()
      contexts.push(context)
      const page = await context.newPage()
      const result = await verifySchedulerSessionAfterLogin(page, context, portal, origin, realmFile, user)
      const { options, nativeOptions } = result
      const identity = await (await context.request.get(
        `${origin}/dolphinscheduler/users/get-user-info`, nativeOptions)).json()
      assert.equal(identity.code, 0, '读取原生身份失败')
      assert.equal(identity.data?.userType, 'GENERAL_USER', '角色验收必须使用原生普通用户')
      assert(Number.isSafeInteger(identity.data?.id) && identity.data.id > 0, '缺少有效的原生用户 ID')
      const instances = async code => (await context.request.get(
        `${api}/projects/${code}/workflow-instances`, options)).json()
      assert.equal((await instances(visibleProject)).code, 200, '已授权项目访问失败')
      assert.equal((await instances(privateProject)).code, 403, '未授权项目没有返回 403')
      const name = `role-verify-${randomUUID()}`
      const removeProject = async code => {
        assert(typeof code === 'string' && /^[1-9][0-9]{0,18}$/.test(code),
          '验收项目编码无效')
        const deleted = await context.request.delete(`${origin}/dolphinscheduler/projects/${code}`, nativeOptions)
        assert(deleted.status() === 204 || (deleted.ok() && (await deleted.json()).code === 0), '无法清理角色验收项目')
      }
      let created
      try {
        const response = await context.request.post(`${api}/projects`, { ...options, data: { name } })
        assert(response.status() < 500, '角色验收项目创建结果未知')
        created = await response.json()
      } catch (error) {
        try {
          const listed = await (await context.request.get(`${api}/projects`, {
            ...options, params: { searchVal: name }
          })).json()
          assert.equal(listed.code, 200, '无法查询角色验收项目')
          const project = listed.data.totalList.find(row => row.name === name)
          if (project) await removeProject(project.code)
        } catch {
          console.warn(`创建结果未知且无法确认项目已清理：${name}`)
        }
        throw error
      }
      if (created.code === 200) await removeProject(created.data?.code)
      assert.equal(created.code, canCreate ? 200 : 403, '项目创建未遵循角色权限')
      sessions.push({ context, options, instances, nativeUserId: identity.data.id })
    }
    assert.notEqual(sessions[0].nativeUserId, sessions[1].nativeUserId, '两个角色绑定了同一个原生用户')
    for (const { context, options, instances } of sessions) {
      const revoked = await context.request.post(`${api}/session-revoke`, options)
      assert.equal(revoked.status(), 204, '角色会话撤销失败')
      assert.equal((await instances(visibleProject)).code, 428, '角色会话撤销后仍可读取项目')
      if (context === sessions[0].context) {
        assert.equal((await sessions[1].instances(visibleProject)).code, 200, '开发者撤销会话影响了只读角色')
      }
    }
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
  console.log('DolphinScheduler 开发者与只读角色的项目隔离、写权限和会话撤销通过')
}

async function verifySchedulerSessionAfterLogin(page, context, portal, origin, realmFile, user) {
  await authenticate(page, portal, realmFile, user)
  return exchangeSchedulerSession(page, context, portal, origin)
}

async function exchangeSchedulerSession(page, context, portal, origin) {
  const token = (await context.cookies(portal)).find(cookie => cookie.name === 'Admin-Token')?.value
  assert(token, '缺少门户会话')
  const options = { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 }
  const response = await context.request.post(`${portal}/prod-api/system/portal/dolphinscheduler/session-ticket`, options)
  const issued = await response.json()
  assert.equal(issued.code, 200, '调度会话票据签发失败')
  const destination = new URL(issued.data.url)
  assert.equal(destination.origin, origin, '调度票据地址错误')
  const [exchange] = await Promise.all([
    page.waitForResponse(response => response.url() === new URL('/portal/api-exchange', origin).href
      && response.request().method() === 'POST'),
    page.goto(destination.href, { waitUntil: 'domcontentloaded' }).catch(error => {
      if (!String(error.message).includes('ERR_ABORTED')) throw error
    })
  ])
  assert.equal(exchange.status(), 204, '调度会话交换失败')
  const session = (await context.cookies(origin)).find(cookie => cookie.name === 'sessionId')
  assert(session, '缺少调度原生会话')
  return { options, nativeOptions: { headers: { sessionId: session.value }, timeout: 15000 } }
}

async function verifySchedulerReadOnly(page, context, portal, origin, adapter, expectForbidden) {
  const api = new URL('/dolphinscheduler/', origin)
  const projectsPath = 'projects?pageNo=1&pageSize=10'
  const unauthorized = await context.request.get(new URL(projectsPath, api).href, { timeout: 15000 })
  assert.equal(unauthorized.status(), 401, 'DolphinScheduler 匿名项目读取未返回 401')

  const discovery = await context.request.get(new URL('oidc-providers', api).href, { timeout: 15000 })
  assert.equal(discovery.status(), 200, 'DolphinScheduler OIDC 发现请求失败')
  const providers = await discovery.json()
  const providerId = providers.data?.[0]?.id
  assert(providers.code === 0 && typeof providerId === 'string' && providerId, 'DolphinScheduler OIDC 配置不可用')
  await page.goto(new URL(`oauth2/authorization/${encodeURIComponent(providerId)}`, api).href,
    { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForURL(url => url.origin === api.origin && url.pathname.startsWith('/dolphinscheduler/ui/'),
    { waitUntil: 'domcontentloaded', timeout: 15000 })
  // The native login view stores the session after the OIDC redirect finishes.
  await page.waitForFunction(() => document.cookie.split('; ').some(cookie => cookie.startsWith('sessionId=')),
    null, { timeout: 15000 })
  const session = (await context.cookies(api.href)).find(cookie => cookie.name === 'sessionId')
  assert(session, 'DolphinScheduler OIDC 未建立原生会话')

  const native = await context.request.get(new URL(projectsPath, api).href, {
    headers: { sessionId: session.value }, timeout: 15000
  })
  assert.equal(native.status(), 200, '原生项目分页请求失败')
  const result = await native.json()
  assert(result.code === 0 && Array.isArray(result.data?.totalList), '原生项目分页业务响应异常')
  console.log(`DolphinScheduler OIDC 与原生项目分页通过（总数 ${result.data.total}）`)

  if (adapter && !expectForbidden) await exchangeSchedulerSession(page, context, portal, origin)
  const token = (await context.cookies(portal)).find(cookie => cookie.name === 'Admin-Token')?.value
  assert(token, '缺少门户会话')
  const namespace = adapter ? 'dolphinscheduler' : 'scheduler'
  const bff = await context.request.get(`${portal}/prod-api/system/portal/${namespace}/${projectsPath}`, {
    headers: { Authorization: `Bearer ${token}` }, timeout: 15000
  })
  assert.equal(bff.status(), 200, '门户项目分页请求失败')
  const payload = await bff.json()
  if (expectForbidden) {
    assert.equal(payload.code, 403, '新适配器应拒绝当前门户用户')
    console.log('DolphinScheduler 门户适配器拒绝访问通过')
    return
  }
  assert.equal(payload.code, 200, '门户项目分页业务失败，请核对 System 日志中的上游响应')
  assert(Array.isArray(payload.data?.totalList), '门户项目分页响应缺少数据列表')
  if (adapter) {
    for (const row of payload.data.totalList) {
      assert(typeof row.code === 'string' && /^[1-9][0-9]{0,18}$/.test(row.code), '项目编码应是十进制字符串')
    }
    const project = payload.data.totalList[0]
    if (project) {
      const instances = await context.request.get(
        `${portal}/prod-api/system/portal/${namespace}/projects/${project.code}/workflow-instances?pageNo=1&pageSize=10`,
        { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 }
      )
      assert.equal(instances.status(), 200, '门户实例分页请求失败')
      const instancePage = await instances.json()
      assert(instancePage.code === 200 && Array.isArray(instancePage.data?.totalList), '门户实例分页业务失败')
      console.log(`门户工作流实例分页通过（总数 ${instancePage.data.total}）`)
    } else {
      console.log('门户工作流实例分页未验证：当前账号没有可读项目')
    }
  }
  console.log(`门户项目分页通过（总数 ${payload.data.total}）`)
}

async function verifySchedulerTaskLog(context, api, options, origin, nativeOptions, project) {
  const projectPath = `${origin}/dolphinscheduler/projects/${project}`
  const definitions = `${projectPath}/workflow-definition`
  const marker = 'portal-log-contract-ok'
  const asyncConfig = { ...nativeOptions, timeout: 15000 }
  async function native(method, url, form) {
    const response = await context.request.fetch(url, { ...asyncConfig, method, form })
    const result = await response.json()
    assert(response.ok() && result.code === 0, `原生验收请求失败 ${method} ${new URL(url).pathname} (${result.code})`)
    return result.data
  }
  const decimalCode = value => {
    assert(typeof value === 'string' ? /^[1-9][0-9]*$/.test(value) : Number.isSafeInteger(value) && value > 0,
      '原生测试编码不能无损解析')
    return String(value)
  }
  const [task] = await native('GET', `${projectPath}/task-definition/gen-task-codes?genNum=1`)
  const taskCode = decimalCode(task)
  const created = await native('POST', definitions, {
    name: 'portal-log-contract',
    taskDefinitionJson: JSON.stringify([{
      code: taskCode, name: 'log-contract', taskType: 'SHELL', flag: 'YES',
      workerGroup: 'default', environmentCode: -1, taskPriority: 'MEDIUM',
      failRetryTimes: 0, failRetryInterval: 0, timeoutFlag: 'CLOSE', timeout: 0,
      taskParams: { localParams: [], resourceList: [], rawScript: `printf '%s\\n' '${marker}' 'password=fixture-private'` }
    }]),
    taskRelationJson: JSON.stringify([{
      preTaskCode: 0, preTaskVersion: 0, postTaskCode: taskCode, postTaskVersion: 1,
      conditionType: 'NONE', conditionParams: {}
    }]),
    locations: JSON.stringify([{ taskCode, x: 100, y: 100 }])
  })
  const definition = `${definitions}/${decimalCode(created.code)}`
  let instance
  try {
    await native('POST', `${definition}/release`, { releaseState: 'ONLINE' })
    const [instanceId] = await native('POST', `${projectPath}/executors/start-workflow-instance`, {
      workflowDefinitionCode: decimalCode(created.code), scheduleTime: '',
      failureStrategy: 'END', warningType: 'NONE', workflowInstancePriority: 'MEDIUM'
    })
    assert(Number.isInteger(instanceId) && instanceId > 0, '缺少真实工作流实例 ID')
    instance = `${projectPath}/workflow-instances/${instanceId}`
    let taskInstance
    for (let attempt = 0; attempt < 30; attempt++) {
      const result = await native('GET', `${instance}/tasks`)
      taskInstance = result.taskList.find(row => row.name === 'log-contract')
      if (taskInstance?.state === 'SUCCESS' || taskInstance?.state === 'FAILURE') break
      await new Promise(resolve => setTimeout(resolve, 1500))
    }
    assert.equal(taskInstance?.state, 'SUCCESS', '验收 Shell 任务未成功')
    const logUrl = `${api}/task-instances/${taskInstance.id}/log`
    const segment = await (await context.request.get(logUrl, options)).json()
    assert.equal(segment.code, 200, '门户日志读取失败')
    assert(segment.data.message.includes(marker), '未读取到真实任务输出')
    assert(segment.data.message.includes('password=[REDACTED]') && !segment.data.message.includes('fixture-private'),
      '门户日志未脱敏')
    const limited = await (await context.request.get(`${logUrl}?limit=501`, options)).json()
    assert.equal(limited.code, 400, '门户日志应拒绝超出上限的分段请求')
    console.log(`DolphinScheduler 真实 Shell 日志读取、限行与脱敏通过（工作流实例 ${instanceId}，任务实例 ${taskInstance.id}）`)
  } finally {
    if (instance) await native('DELETE', instance)
    await native('POST', `${definition}/release`, { releaseState: 'OFFLINE' })
    await native('DELETE', definition)
  }
}

function prepareSchedulerSqlFixture(compose) {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12)
  const name = `portal_dag_${suffix}`
  const password = randomUUID().replaceAll('-', '')
  const run = input => {
    const result = spawnSync('docker', [...compose, 'exec', '-T', 'mysql', 'sh', '-c',
      'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot --batch'], { input, encoding: 'utf8', timeout: 20000 })
    if (result.error) throw result.error
    assert.equal(result.status, 0, '无法配置一次性 SQL 验收库')
  }
  const cleanup = () => run(`DROP USER IF EXISTS '${name}'@'%'; DROP DATABASE IF EXISTS \`${name}\`;`)
  try {
    run(`CREATE DATABASE \`${name}\`;
      CREATE TABLE \`${name}\`.probe (value VARCHAR(64));
      INSERT INTO \`${name}\`.probe VALUES ('portal-dag-sql-ok');
      CREATE USER '${name}'@'%' IDENTIFIED WITH mysql_native_password BY '${password}';
      GRANT SELECT ON \`${name}\`.probe TO '${name}'@'%';`)
  } catch (error) {
    cleanup()
    throw error
  }
  return { datasource: { database: name, userName: name, password }, cleanup }
}

async function verifyDagWorker(context, api, options, origin, nativeOptions, projectCode, workflowCode) {
  const project = `${origin}/dolphinscheduler/projects/${projectCode}`
  const release = `${project}/workflow-definition/${workflowCode}/release`
  const request = async (method, url, form) => {
    const response = await context.request.fetch(url, { ...nativeOptions, method, form })
    const result = await response.json()
    assert(response.ok() && result.code === 0, `工作流执行验收失败 ${method} ${new URL(url).pathname}（${result.code}）`)
    return result.data
  }
  await request('POST', release, { releaseState: 'ONLINE' })
  let instance
  try {
    const [id] = await request('POST', `${project}/executors/start-workflow-instance`, {
      workflowDefinitionCode: workflowCode, scheduleTime: '',
      failureStrategy: 'CONTINUE', warningType: 'NONE', workflowInstancePriority: 'MEDIUM'
    })
    assert(Number.isInteger(id) && id > 0, '缺少真实工作流实例 ID')
    instance = `${project}/workflow-instances/${id}`
    const terminal = new Set(['SUCCESS', 'FAILURE', 'STOP', 'KILL'])
    let tasks = []
    for (let attempt = 0; attempt < 40; attempt++) {
      tasks = (await request('GET', `${instance}/tasks`)).taskList
      if (tasks.length === 6 && tasks.every(task => terminal.has(task.state))) break
      await new Promise(resolve => setTimeout(resolve, 1500))
    }
    console.log(`Worker 实例 ${id}：${tasks.map(task => `${task.taskType}/${task.name}=${task.state}`).join('，')}`)
    for (const task of tasks.filter(task => task.state === 'FAILURE')) {
      const log = await (await context.request.get(`${api}/task-instances/${task.id}/log?limit=500`, options)).json()
      const hints = log.data?.message?.split('\n').filter(line =>
        /not found|No such file|Caused by|Exception|not installed|permission denied|exitCode/i.test(line))
      for (const hint of hints?.slice(-4) ?? []) console.log(`${task.taskType} 失败证据：${hint.slice(0, 250)}`)
    }
    assert.equal(tasks.length, 6, 'Worker 未产生全部任务实例')
    const failed = tasks.filter(task => task.state !== 'SUCCESS')
    assert.equal(failed.length, 0, `Worker 执行未全部成功：${failed.map(task => `${task.taskType} ${task.state}`).join('、')}`)
  } finally {
    try {
      if (instance) await request('DELETE', instance)
    } finally {
      await request('POST', release, { releaseState: 'OFFLINE' })
    }
  }
}

async function verifySchedulerResource(context, api, options, origin, nativeOptions) {
  const resources = `${origin}/dolphinscheduler/resources`
  const base = await (await context.request.get(`${resources}/base-dir?type=FILE`, nativeOptions)).json()
  assert(base.code === 0 && typeof base.data === 'string', `原生验收账号缺少可用资源目录（${base.code}）`)
  const name = `portal-verify-${Date.now()}.txt`
  const file = Buffer.from('Portal resource contract\n', 'utf8')
  const rejected = await (await context.request.get(`${api}/resources/download`, {
    ...options, params: { name: '../outside.txt' }
  })).json()
  assert.equal(rejected.code, 400, '门户应拒绝无效资源文件名')
  let uploaded = false
  try {
    const created = await (await context.request.post(`${api}/resources`, {
      ...options, multipart: { file: { name, mimeType: 'text/plain', buffer: file } }
    })).json()
    assert.equal(created.code, 200, '门户文件上传失败')
    uploaded = true
    const downloaded = await context.request.get(`${api}/resources/download`, { ...options, params: { name } })
    assert.equal(downloaded.headers()['content-type'], 'application/octet-stream', '门户返回了非文件响应')
    assert.deepEqual(await downloaded.body(), file, '上传下载内容不一致')
    console.log('DolphinScheduler 文件上传、二进制下载和文件名校验通过')
  } finally {
    if (uploaded) {
      const removed = await (await context.request.delete(resources, {
        ...nativeOptions, params: { fullName: `${base.data.replace(/\/+$/, '')}/${name}` }
      })).json()
      assert.equal(removed.code, 0, '无法清理验收文件')
    }
  }
}


async function openBatchDelete(scope, page, label, rows) {
  for (const row of rows) await row.locator('label.el-checkbox').click()
  await scope.getByRole('button', { name: `批量删除（${rows.length}）`, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `批量删除${label}`, exact: true })
  const confirm = dialog.getByRole('button', { name: '确认批量删除', exact: true })
  assert.equal(await confirm.isDisabled(), true)
  return { dialog, confirm }
}

async function confirmBatchDelete(dialog, confirm) {
  await dialog.getByRole('textbox', { name: '输入删除确认' }).fill('删除')
  await confirm.click()
}

async function verifyProjectBatchDelete(page, context, api, options, origin, nativeOptions, name, code) {
  const created = new Map()
  const original = `${api}/projects/${code}`
  try {
    const wrongName = await (await context.request.delete(original, { ...options, data: { name: 'wrong-name' } })).json()
    assert.equal(wrongName.code, 400)
    for (const suffix of ['a', 'b']) {
      const projectName = `${name}-batch-${suffix}`
      const result = await (await context.request.post(`${api}/projects`, {
        ...options, data: { name: projectName, description: '批量删除验收' }
      })).json()
      assert.equal(result.code, 200, result.msg)
      created.set(projectName, result.data.code)
    }
    await page.getByRole('button', { name: '返回项目列表' }).click()
    await page.getByPlaceholder('搜索项目名称').fill(name)
    await page.getByRole('button', { name: '查询', exact: true }).click()
    const projectRow = projectName => page.getByRole('row').filter({
      has: page.getByRole('cell', { name: projectName, exact: true })
    })
    const targets = [name, ...created.keys()]
    const deleteRequests = []
    const observe = request => {
      if (request.method() === 'DELETE' && request.url().startsWith(`${api}/projects/`)) deleteRequests.push(request.url())
    }
    page.on('request', observe)
    try {
      const first = await openBatchDelete(page, page, '项目', targets.map(projectRow))
      for (const target of targets) await first.dialog.getByText(target, { exact: true }).waitFor()
      await first.dialog.getByRole('button', { name: '取消', exact: true }).click()
      await first.dialog.waitFor({ state: 'hidden' })
      assert.equal(deleteRequests.length, 0)
      await page.getByRole('button', { name: '批量删除（3）', exact: true }).click()
      await confirmBatchDelete(first.dialog, first.confirm)
      await first.dialog.getByText('已删除 2 项，1 项未完成', { exact: true }).waitFor()
      await first.dialog.getByText(`${name}：请先删除项目内的工作流定义`, { exact: true }).waitFor()
      await first.dialog.getByRole('button', { name: '关闭', exact: true }).last().click()
      assert.equal(deleteRequests.length, 3)
    } finally {
      page.off('request', observe)
    }
    await projectRow(name).waitFor()
    for (const target of created.keys()) await projectRow(target).waitFor({ state: 'detached' })
    const refreshed = await (await context.request.get(`${api}/projects`, { ...options, params: { searchVal: name } })).json()
    assert.deepEqual(refreshed.data.totalList.map(project => project.code), [code])
    created.clear()
    console.log('项目批量删除确认、取消、非空项目拦截和部分成功通过')
  } finally {
    for (const [target, id] of created) {
      const response = await context.request.delete(`${origin}/dolphinscheduler/projects/${id}`, nativeOptions)
      const remaining = await (await context.request.get(`${api}/projects`, {
        ...options, params: { searchVal: target }
      })).json()
      assert(response.status() === 204 || remaining.data?.total === 0, `无法清理批量删除验收项目 ${id}`)
    }
  }
}

async function verifyProjectWorkspace(page, context, api, options, nativeProject, nativeOptions, project, workflow, workflowName) {
  const root = `${api}/projects/${project}`
  const tab = name => page.getByRole('tab', { name, exact: true })
  const panel = name => page.getByRole('tabpanel', { name, exact: true })
  async function action(path, method, button) {
    const [response] = await Promise.all([
      page.waitForResponse(item => item.url().split('?')[0] === root + path && item.request().method() === method),
      button.click()
    ])
    const result = await response.json()
    assert.equal(result.code, 200, result.msg)
    return result.data
  }
  await tab('项目概览').click()
  await panel('项目概览').getByText('工作流定义统计', { exact: true }).waitFor()
  const overview = await (await context.request.get(root + '/overview', options)).json()
  assert.equal(overview.code, 200, overview.msg)
  assert.equal(overview.data.project.code, project)
  assert(overview.data.definitions.some(row => row.count > 0), '概览缺少已创建的工作流')

  await tab('项目级别参数').click()
  await panel('项目级别参数').getByRole('button', { name: '新增项目参数' }).click()
  const parameter = page.getByRole('dialog', { name: '新增项目参数' })
  await parameter.getByLabel('参数名称').fill('portal_test_value')
  await parameter.getByLabel('参数值').fill('A & B + 中文')
  await action('/parameters', 'POST', parameter.getByRole('button', { name: '保存参数' }))
  const parameters = await (await context.request.get(root + '/parameters', options)).json()
  const saved = parameters.data.totalList.find(row => row.paramName === 'portal_test_value')
  assert.match(saved.code, /^[1-9][0-9]{0,18}$/)
  const row = panel('项目级别参数').getByRole('row').filter({ hasText: 'portal_test_value' })
  await row.getByText('A & B + 中文', { exact: true }).waitFor()
  await row.getByRole('button', { name: '编辑', exact: true }).click()
  const edit = page.getByRole('dialog', { name: '编辑项目参数' })
  await edit.getByLabel('参数值').fill('updated')
  await action(`/parameters/${saved.code}`, 'PUT', edit.getByRole('button', { name: '保存参数' }))
  const nativeParameter = await (await context.request.get(`${nativeProject}/project-parameter/${saved.code}`, nativeOptions)).json()
  assert.equal(nativeParameter.data.paramValue, 'updated')
  const batchParameter = await openBatchDelete(panel('项目级别参数'), page, '项目参数', [row])
  await confirmBatchDelete(batchParameter.dialog, batchParameter.confirm)
  await row.waitFor({ state: 'detached' })

  await tab('项目偏好设置').click()
  const preferences = panel('项目偏好设置')
  await preferences.getByRole('button', { name: '保存偏好设置' }).waitFor()
  const retry = preferences.getByLabel('失败重试次数')
  await retry.press('ArrowUp')
  await retry.press('ArrowUp')
  await action('/preferences', 'PUT', preferences.getByRole('button', { name: '保存偏好设置' }))
  const nativePreferences = await (await context.request.get(nativeProject + '/project-preference', nativeOptions)).json()
  assert.equal(JSON.parse(nativePreferences.data.preferences).failRetryTimes, 2)
  await action('/preferences/state', 'POST', preferences.getByRole('button', { name: '停用项目偏好' }))
  await preferences.getByText('已停用', { exact: true }).waitFor()
  await action('/preferences/state', 'POST', preferences.getByRole('button', { name: '启用项目偏好' }))
  await preferences.getByText('已启用', { exact: true }).waitFor()

  const fixture = await (await context.request.post(root + '/workflows/dag', {
    ...options, data: { name: 'preferences-fixture', description: '', edges: [],
      nodes: [{ id: 'new-preferences', name: 'preferences-shell', type: 'SHELL', script: 'echo defaults', x: 60, y: 60 }] }
  })).json()
  assert.equal(fixture.code, 200, fixture.msg)
  const fixtureUrl = `${nativeProject}/workflow-definition/${fixture.data.code}`
  try {
    const definition = await (await context.request.get(fixtureUrl, nativeOptions)).json()
    assert.equal(definition.data.taskDefinitionList[0].failRetryTimes, 2, '新任务未继承项目重试偏好')
  } finally {
    const response = await context.request.delete(fixtureUrl, nativeOptions)
    assert(response.status() === 204 || (response.ok() && (await response.json()).code === 0), '无法清理偏好验收流程')
  }

  const taskPanel = panel('任务')
  await tab('任务').click()
  const selector = taskPanel.getByRole('combobox', { name: '所属工作流' })
  await selector.click()
  const option = page.getByRole('option', { name: workflowName, exact: true })
  await option.click()
  const task = taskPanel.getByRole('row').filter({ hasText: 'lifecycle-shell' })
  await task.getByText('SHELL', { exact: true }).waitFor()
  const definitions = await (await context.request.get(`${root}/workflows/${workflow}/tasks`, options)).json()
  assert.match(definitions.data[0].code, /^[1-9][0-9]{0,18}$/)
  await task.getByRole('button', { name: '编辑任务' }).click()
  const graph = page.getByRole('dialog', { name: '工作流 DAG' })
  await graph.getByLabel('Shell 脚本').waitFor()
  assert.match(await graph.getByLabel('Shell 脚本').inputValue(), /portal-lifecycle-ok/)
  await graph.getByRole('button', { name: '关闭', exact: true }).last().click()
  await tab('工作流定义').click()
  console.log('项目概览、项目参数增改删、项目偏好保存与启停、任务定义与 DAG 联动通过')
}

async function verifyWorkflowLifecycle(page, context, api, options, origin, nativeOptions, project, projectName) {
  const name = `lifecycle-${projectName}`
  const root = `${api}/projects/${project}/workflows`
  const nativeProject = `${origin}/dolphinscheduler/projects/${project}`
  const responseFor = (url, method) => page.waitForResponse(response =>
    response.url() === url && response.request().method() === method)
  async function clickAndRead(url, method, button) {
    const [response] = await Promise.all([responseFor(url, method), button.click()])
    const result = await response.json()
    assert.equal(result.code, 200, result.msg)
    return result.data
  }
  let code
  try {
    await page.getByRole('button', { name: '新建工作流', exact: true }).click()
    const create = page.getByRole('dialog', { name: '新建工作流' })
    await create.getByLabel('工作流名称').fill(name)
    await create.getByLabel('Shell 任务名称').fill('lifecycle-shell')
    await create.getByLabel('Shell 脚本').fill("printf '%s\\n' 'portal-lifecycle-ok'")
    const workflow = await clickAndRead(root + '/dag', 'POST', create.getByRole('button', { name: '保存工作流' }))
    code = workflow.code
    assert.match(code, /^[1-9][0-9]{0,18}$/)
    const resource = `${root}/${code}`
    const workflowTab = page.getByRole('tab', { name: '工作流定义', exact: true })
    const row = page.getByRole('row').filter({ has: page.getByText(name, { exact: true }) })
    await row.getByRole('button', { name: '复制工作流', exact: true }).click()
    await clickAndRead(resource + '/copy', 'POST', page.getByRole('button', { name: '确认复制', exact: true }))
    const copies = await (await context.request.get(root, { ...options, params: { searchVal: name } })).json()
    const copy = copies.data?.totalList?.find(item => item.code !== code && item.name.startsWith(name))
    assert(copy && copy.releaseState === 'OFFLINE', '原生工作流副本不存在')
    const deletedCopy = await context.request.delete(`${nativeProject}/workflow-definition/${copy.code}`, nativeOptions)
    assert(deletedCopy.ok() && (await deletedCopy.json()).code === 0, '无法清理复制验收流程')
    async function release(state) {
      const action = state === 'ONLINE' ? '上线' : '下线'
      await row.getByRole('button', { name: action, exact: true }).click()
      await clickAndRead(resource + '/release', 'POST', page.getByRole('button', { name: `确认${action}`, exact: true }))
      await row.getByRole('button', { name: state === 'ONLINE' ? '下线' : '上线', exact: true }).waitFor()
    }
    await verifyProjectWorkspace(page, context, api, options, nativeProject, nativeOptions, project, code, name)
    await release('ONLINE')
    await row.getByRole('button', { name: '查看 DAG' }).click()
    const graph = page.getByRole('dialog', { name: '工作流 DAG' })
    await graph.getByText('工作流已上线，请在列表下线后再编辑。', { exact: true }).waitFor()
    assert.equal(await graph.getByRole('button', { name: '保存工作流' }).count(), 0)
    await graph.getByRole('button', { name: '关闭', exact: true }).last().click()

    await row.getByRole('button', { name: '定时', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '工作流定时' })
    const time = days => new Date(Date.now() + days * 86400_000).toISOString().slice(0, 16)
    await dialog.getByLabel('开始时间').fill(time(2))
    await dialog.getByLabel('结束时间').fill(time(10))
    await dialog.getByLabel('时区', { exact: true }).fill('Asia/Shanghai')
    await dialog.getByLabel('Quartz Cron').fill('0 0 2 * * ?')
    const preview = await clickAndRead(resource + '/schedule/preview', 'POST',
      dialog.getByRole('button', { name: '预览触发时间' }))
    assert(preview.length > 0, '原生 Cron 预览未返回触发时间')
    await dialog.getByText('后续触发时间', { exact: true }).waitFor()
    const saved = await clickAndRead(resource + '/schedule', 'PUT', dialog.getByRole('button', { name: '保存定时' }))
    assert.equal(saved.releaseState, 'OFFLINE')
    await dialog.getByLabel('Quartz Cron').fill('0 30 2 * * ?')
    const updated = await clickAndRead(resource + '/schedule', 'PUT', dialog.getByRole('button', { name: '保存定时' }))
    assert.equal(updated.id, saved.id)
    assert.equal(updated.crontab, '0 30 2 * * ?')
    await dialog.getByRole('button', { name: '关闭', exact: true }).last().click()
    await row.getByRole('button', { name: '定时上线', exact: true }).click()
    await clickAndRead(`${resource}/schedule/${saved.id}/release`, 'POST',
      page.getByRole('dialog', { name: '定时上线' }).getByRole('button', { name: '确认', exact: true }))
    await row.getByRole('button', { name: '定时下线', exact: true }).waitFor()
    await page.getByRole('tab', { name: '工作流定时', exact: true }).click()
    const schedulePanel = page.getByRole('tabpanel', { name: '工作流定时', exact: true })
    const scheduleRow = schedulePanel.getByRole('row').filter({ has: page.getByText(name, { exact: true }) })
    await scheduleRow.getByText('0 30 2 * * ?', { exact: true }).waitFor()
    for (const column of ['工作流名称', 'Worker 分组', '租户', '环境名称', '创建时间', '更新时间']) {
      await schedulePanel.getByRole('columnheader', { name: column, exact: true }).waitFor()
    }
    await scheduleRow.getByRole('button', { name: '编辑定时', exact: true }).click()
    await dialog.getByText('已上线', { exact: true }).waitFor()
    assert.equal(await dialog.getByLabel('Quartz Cron').isDisabled(), true)
    await dialog.getByRole('button', { name: '关闭', exact: true }).last().click()
    await scheduleRow.getByRole('button', { name: '定时下线', exact: true }).click()
    await clickAndRead(`${resource}/schedule/${saved.id}/release`, 'POST',
      page.getByRole('button', { name: '确认定时下线', exact: true }))
    const batchSchedule = await openBatchDelete(schedulePanel, page, '工作流定时', [scheduleRow])
    await confirmBatchDelete(batchSchedule.dialog, batchSchedule.confirm)
    await scheduleRow.waitFor({ state: 'detached' })
    await workflowTab.click()

    await row.getByRole('button', { name: '运行', exact: true }).click()
    const instances = await clickAndRead(resource + '/run', 'POST', page.getByRole('button', { name: '提交运行', exact: true }))
    assert(Number.isInteger(instances[0]) && instances[0] > 0)
    let state
    for (let attempt = 0; attempt < 35; attempt++) {
      const response = await context.request.get(`${nativeProject}/workflow-instances/${instances[0]}`, nativeOptions)
      const result = await response.json()
      assert.equal(result.code, 0, '原生实例读取失败')
      state = result.data.workflowInstance?.state ?? result.data.state
      if (['SUCCESS', 'FAILURE', 'STOP'].includes(state)) break
      await new Promise(resolve => setTimeout(resolve, 1500))
    }
    assert.equal(state, 'SUCCESS', '手动运行的验收实例未成功结束')
    await row.getByRole('button', { name: '查看实例', exact: true }).click()
    const instancePanel = page.getByRole('tabpanel', { name: '工作流实例', exact: true })
    const instanceId = instances[0]
    const instanceResource = `${api}/projects/${project}/workflow-instances/${instanceId}`
    const instanceRow = instancePanel.getByRole('row').filter({ has: page.getByText(String(instanceId), { exact: true }) })
    await instanceRow.getByText('手动运行', { exact: true }).waitFor()
    await instanceRow.getByRole('button', { name: '查看任务实例', exact: true }).click()
    const taskPanel = page.getByRole('tabpanel', { name: '任务实例', exact: true })
    const taskRow = taskPanel.getByRole('row').filter({ hasText: 'lifecycle-shell' })
    await taskRow.getByText('成功', { exact: true }).waitFor()
    for (const column of ['执行用户', '节点类型', '提交时间', '运行时长', '重试次数', '空跑标识', '主机']) {
      await taskPanel.getByRole('columnheader', { name: column, exact: true }).waitFor()
    }
    await taskRow.getByRole('button', { name: '查看日志' }).click()
    const taskLog = page.getByRole('dialog', { name: '任务运行日志' })
    await taskLog.locator('pre').filter({ hasText: 'portal-lifecycle-ok' }).waitFor()
    const download = page.waitForEvent('download')
    await taskLog.getByRole('button', { name: '下载当前页' }).click()
    assert.match((await download).suggestedFilename(), /^task-\d+-0\.log$/)
    await taskLog.locator('.el-dialog__headerbtn').click()
    await page.getByRole('tab', { name: '工作流实例', exact: true }).click()
    console.log('任务实例联动、字段、运行日志和日志下载通过')
    for (const column of ['状态', '运行类型', '调度时间', '开始时间', '结束时间', '运行时长', '运行次数',
      '容错标识', '空跑标识', '执行用户', '主机']) {
      await instancePanel.getByRole('columnheader', { name: column, exact: true }).waitFor()
    }
    const nativeInstanceUrl = `${nativeProject}/workflow-instances/${instanceId}`
    async function readInstance() {
      const result = await (await context.request.get(nativeInstanceUrl, nativeOptions)).json()
      assert.equal(result.code, 0)
      return result.data.workflowInstance ?? result.data
    }
    async function awaitInstanceState(expected, command) {
      let detail
      for (let attempt = 0; attempt < 35; attempt++) {
        detail = await readInstance()
        if (expected.includes(detail.state) && (!command || detail.commandType === command)) {
          await instancePanel.getByRole('button', { name: '刷新实例', exact: true }).click()
          return detail
        }
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      assert.fail(`实例状态 ${detail.state} 与预期 ${expected.join('/')} 不符`)
    }
    const instanceGraph = page.getByRole('dialog', { name: '工作流实例 DAG' })
    async function editInstance(script) {
      await instanceRow.getByRole('button', { name: '编辑实例', exact: true }).click()
      await instanceGraph.getByLabel('Shell 脚本').fill(script)
      await clickAndRead(instanceResource + '/dag', 'PUT', instanceGraph.getByRole('button', { name: '保存实例' }))
    }
    async function controlInstance(label) {
      await instanceRow.getByRole('button', { name: label, exact: true }).click()
      await clickAndRead(instanceResource + '/control', 'POST', page.getByRole('button', { name: `确认${label}`, exact: true }))
    }
    await editInstance('exit 3')
    const originalDefinition = await (await context.request.get(`${nativeProject}/workflow-definition/${code}`, nativeOptions)).json()
    const taskParams = originalDefinition.data.taskDefinitionList[0].taskParams
    assert.equal((typeof taskParams === 'string' ? JSON.parse(taskParams) : taskParams).rawScript,
      "printf '%s\\n' 'portal-lifecycle-ok'", '实例编辑改动了发布定义')
    await controlInstance('重跑')
    await awaitInstanceState(['FAILURE'], 'REPEAT_RUNNING')
    await editInstance('sleep 12')
    await controlInstance('重跑失败任务')
    await awaitInstanceState(['RUNNING_EXECUTION'])
    await controlInstance('暂停')
    // A running Shell task can finish successfully after the native pause request.
    await awaitInstanceState(['READY_PAUSE', 'PAUSE'])
    const afterPause = await awaitInstanceState(['PAUSE', 'SUCCESS'])
    if (afterPause.state === 'PAUSE') {
      await controlInstance('恢复')
      await awaitInstanceState(['SUCCESS'])
    }
    await editInstance('sleep 30')
    await controlInstance('重跑')
    await awaitInstanceState(['RUNNING_EXECUTION'])
    await controlInstance('停止')
    await awaitInstanceState(['STOP'])
    await controlInstance('恢复')
    await awaitInstanceState(['RUNNING_EXECUTION'])
    await controlInstance('停止')
    await awaitInstanceState(['STOP'])
    await instanceRow.getByRole('button', { name: '查看任务实例', exact: true }).click()
    const stoppedTask = taskRow.filter({ has: page.locator('.el-tag').getByText('已终止', { exact: true }) }).first()
    const stoppedTaskId = await stoppedTask.getByRole('cell').first().innerText()
    assert.match(stoppedTaskId, /^\d+$/)
    const selectedTask = taskRow.filter({ has: page.getByRole('cell', { name: stoppedTaskId, exact: true }).first() })
    const [forceResponse] = await Promise.all([
      responseFor(`${api}/projects/${project}/task-instances/${stoppedTaskId}/force-success`, 'POST'),
      (async () => {
        await selectedTask.getByRole('button', { name: '强制成功', exact: true }).click()
        await page.getByRole('button', { name: '确认强制成功', exact: true }).click()
      })()
    ])
    const forceResult = await forceResponse.json()
    assert.equal(forceResult.code, 200, forceResult.msg)
    await selectedTask.locator('.el-tag').getByText('强制成功', { exact: true }).waitFor()
    await page.getByRole('tab', { name: '工作流实例', exact: true }).click()
    console.log('已终止的任务实例强制成功通过')
    const batchInstance = await openBatchDelete(instancePanel, page, '工作流实例', [instanceRow])
    await confirmBatchDelete(batchInstance.dialog, batchInstance.confirm)
    await instanceRow.waitFor({ state: 'detached' })
    await workflowTab.click()
    const blocked = await (await context.request.delete(resource, { ...options, data: { name } })).json()
    assert.equal(blocked.code, 409, '上线定义必须禁止删除')
    await release('OFFLINE')
    await row.getByRole('button', { name: '编辑 DAG' }).click()
    await graph.getByRole('button', { name: '保存工作流' }).waitFor()
    await graph.getByRole('button', { name: '关闭', exact: true }).last().click()
    const batchWorkflow = await openBatchDelete(page.getByRole('tabpanel', { name: '工作流定义', exact: true }), page, '工作流', [row])
    await confirmBatchDelete(batchWorkflow.dialog, batchWorkflow.confirm)
    await row.waitFor({ state: 'detached' })
    code = undefined
    console.log('门户工作流复制、实例筛选与编辑、重跑、失败重跑、暂停、恢复、停止、定时管理和删除通过')
  } finally {
    if (code) {
      const native = `${nativeProject}/workflow-definition/${code}`
      await context.request.post(native + '/release', { ...nativeOptions, form: { releaseState: 'OFFLINE' } })
      const response = await context.request.delete(native, nativeOptions)
      assert(response.status() === 204 || (response.ok() && (await response.json()).code === 0), '无法清理临时流程')
    }
  }
}

async function verifySchedulerSession(page, context, portal, origin, throughUi, verifyWrite, verifyLog, verifyResource, runFixture,
  verifyLifecycle) {
  const token = (await context.cookies(portal)).find(cookie => cookie.name === 'Admin-Token')?.value
  assert(token, '缺少门户会话')
  const api = `${portal}/prod-api/system/portal/dolphinscheduler`
  const options = { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 }
  const projects = async () => (await context.request.get(`${api}/projects`, options)).json()
  assert.equal((await projects()).code, 428, '请使用只有 nativeUserId 的验收绑定')

  let ticket
  if (throughUi) {
    const transitionVisibility = []
    await page.exposeFunction('recordSchedulerTransition', visible => transitionVisibility.push(visible))
    await page.addInitScript(schedulerOrigin => {
      if (location.origin !== schedulerOrigin || !location.pathname.startsWith('/dolphinscheduler/ui/')) return
      addEventListener('DOMContentLoaded', () => {
        if (sessionStorage.getItem('data-portal:scheduler-api-ticket')) {
          window.recordSchedulerTransition(getComputedStyle(document.documentElement).visibility)
        }
      }, { once: true })
    }, origin)
    const sessionRequired = page.getByText('DolphinScheduler 会话尚未建立', { exact: true })
    const [exchange] = await Promise.all([
      page.waitForRequest(request => request.url() === new URL('/portal/api-exchange', origin).href &&
        request.method() === 'POST'),
      page.waitForResponse(async response => {
        if (new URL(response.url()).pathname !== new URL(`${api}/projects`).pathname || !response.ok()) return false
        return (await response.json()).code === 200
      }),
      page.goto(new URL(menuUrl('scheduler-projects'), portal).href, { waitUntil: 'domcontentloaded' })
    ])
    ticket = new URLSearchParams(exchange.postData()).get('ticket')
    await page.waitForURL(new URL(menuUrl('scheduler-projects'), portal).href)
    await page.getByRole('table').first().waitFor()
    await sessionRequired.waitFor({ state: 'hidden' })
    assert(transitionVisibility.length && transitionVisibility.every(value => value === 'hidden'),
      '工作流鉴权中转不应显示原生调度页面')
    const nativeLink = page.getByRole('link', { name: '原生工作台' })
    assert.equal(await nativeLink.getAttribute('href'), new URL('/portal/native', origin).href)
  } else {
    const response = await context.request.post(`${api}/session-ticket`, options)
    const issued = await response.json()
    assert.equal(issued.code, 200, '会话票据签发失败')
    const issuedUrl = new URL(issued.data.url)
    assert.equal(issuedUrl.origin, origin, '票据必须指向已配置的组件源')
    assert.equal(issuedUrl.pathname, '/portal/api-connect', '票据路径不匹配')
    ticket = issuedUrl.hash.slice(1)
    await page.goto(issuedUrl.href, { waitUntil: 'domcontentloaded' }).catch(error => {
      if (!String(error.message).includes('ERR_ABORTED')) throw error
    })
    await page.waitForURL(url => url.origin === portal && url.pathname === '/component-session-return.html')
    assert.equal(new URL(page.url()).searchParams.get('status'), 'ready', '会话交换失败')
  }
  assert(ticket, '未观察到会话票据')
  assert.equal((await projects()).code, 200, '交换后应以原生身份读取项目')

  if (verifyWrite) {
    const name = `portal-verify-${Date.now()}`
    const data = { name, description: 'Portal form encoding: a & b + c' }
    const session = (await context.cookies(origin)).find(cookie => cookie.name === 'sessionId')
    assert(session, '缺少原生会话，无法安全清理测试项目')
    const nativeOptions = { headers: { sessionId: session.value }, timeout: 15000 }
    const filtered = async () => (await context.request.get(`${api}/projects`, {
      ...options, params: { searchVal: name }
    })).json()
    const before = await filtered()
    assert(before.code === 200 && before.data.total === 0, '验收项目名称已被使用')
    let code
    let datasourceId
    const workflowName = `workflow-${name}`
    const script = "printf '%s\\n' 'portal workflow'"
    const findWorkflow = async () => {
      const result = await (await context.request.get(`${api}/projects/${code}/workflows`, {
        ...options, params: { searchVal: workflowName }
      })).json()
      assert.equal(result.code, 200, '无法查询验收工作流')
      return result.data.totalList.find(row => row.name === workflowName)
    }
    try {
      let created
      if (throughUi) {
        await page.getByRole('button', { name: '新建项目' }).click()
        const dialog = page.getByRole('dialog', { name: '新建项目' })
        await dialog.getByLabel('项目名称').fill(name)
        await dialog.getByLabel('描述').fill(data.description)
        const [response] = await Promise.all([
          page.waitForResponse(response => response.url() === `${api}/projects` && response.request().method() === 'POST'),
          dialog.getByRole('button', { name: '保存项目' }).click()
        ])
        created = await response.json()
      } else {
        created = await (await context.request.post(`${api}/projects`, { ...options, data })).json()
      }
      if (typeof created.data?.code === 'string' && /^[1-9][0-9]{0,18}$/.test(created.data.code)) {
        code = created.data.code
      }
      assert(created.code === 200 && code, `门户项目创建失败（业务码 ${created.code}）`)
      const listed = await filtered()
      assert(listed.code === 200 && listed.data.totalList.some(row =>
        row.code === code && row.name === name && row.description === data.description),
      '门户未精确回读新建项目及其描述')
      const duplicate = await (await context.request.post(`${api}/projects`, { ...options, data })).json()
      assert.equal(duplicate.code, 409, '重复项目名称应返回业务码 409')
      console.log(`DolphinScheduler 项目创建、精确编码回读与重名拒绝通过（项目 ${code}）`)
      if (throughUi) {
        const datasourceName = `dag-sql-${name}`
        const datasource = await (await context.request.post(`${origin}/dolphinscheduler/datasources`, {
          ...nativeOptions, data: { type: 'MYSQL', name: datasourceName, host: 'mysql', port: 3306,
            ...(runFixture?.datasource ?? { database: 'ry-cloud', userName: 'dag-validation' }) }
        })).json()
        datasourceId = datasource.data?.id
        assert(datasource.code === 0 && Number.isInteger(datasourceId), '无法创建 SQL 参数验收数据源')
        await page.getByRole('button', { name: '返回项目列表' }).click()
        await page.getByPlaceholder('搜索项目名称').fill(name)
        await page.getByRole('button', { name: '查询', exact: true }).click()
        const project = page.getByRole('row').filter({ hasText: name })
        await project.getByRole('button', { name: '进入' }).click()
        await page.getByRole('tab', { name: '工作流定义' }).waitFor()
        await page.getByRole('button', { name: '新建工作流' }).click()
        const dialog = page.getByRole('dialog', { name: '新建工作流' })
        const catalogResponse = await (await context.request.get(`${api}/dag/task-types`, options)).json()
        assert.equal(catalogResponse.code, 200)
        const nativeTypes = readFileSync(new URL(
          '../components/dolphinscheduler/dolphinscheduler-ui/src/views/projects/task/constants/task-type.ts',
          import.meta.url), 'utf8')
        const expectedTypes = [...nativeTypes.matchAll(/^\s+\| '([A-Z0-9_]+)'/gm)].map(match => match[1]).sort()
        assert.deepEqual(catalogResponse.data.map(item => item.type).sort(), expectedTypes)
        const typePicker = dialog.getByRole('combobox', { name: '节点类型' })
        async function chooseTaskType(type) {
          const item = catalogResponse.data.find(option => option.type === type)
          const label = item.type === item.label ? item.type : `${item.label} · ${item.type}`
          await typePicker.press('ArrowDown')
          await typePicker.fill(type)
          await page.getByRole('option').filter({ has: page.getByText(label, { exact: true }) }).click()
        }
        async function addTask(type) {
          await chooseTaskType(type)
          await dialog.getByRole('button', { name: '添加节点', exact: true }).click()
        }
        await dialog.getByLabel('工作流名称').fill(workflowName)
        await dialog.getByLabel('Shell 任务名称').fill('print-message')
        await dialog.getByLabel('Shell 脚本').fill(script)
        await addTask('SHELL')
        await dialog.getByLabel('Shell 任务名称').fill('finish-message')
        await dialog.getByLabel('Shell 脚本').fill('echo finished')
        const start = dialog.getByRole('button', { name: 'SHELL print-message' })
        const finish = dialog.getByRole('button', { name: 'SHELL finish-message' })
        const bounds = await finish.boundingBox()
        await page.mouse.move(bounds.x + 40, bounds.y + 20)
        await page.mouse.down()
        await page.mouse.move(bounds.x + 76, bounds.y + 52, { steps: 5 })
        await page.mouse.up()
        await start.click()
        await dialog.getByRole('button', { name: '从选中节点连线' }).click()
        await finish.click()
        await dialog.getByRole('button', { name: '从选中节点连线' }).click()
        await start.click()
        await dialog.getByText('这条依赖会形成环路').waitFor()
        const draftLine = dialog.getByRole('button', { name: '连线 print-message → finish-message' })
        await draftLine.press('Delete')
        await draftLine.waitFor({ state: 'detached' })
        await dialog.getByRole('button', { name: '从选中节点连线' }).click()
        await finish.click()
        await addTask('PYTHON')
        await dialog.getByLabel('Python 脚本').fill('print("validated")')
        await addTask('HTTP')
        const httpUrl = runFixture ? 'http://portal/' : 'https://example.com/status'
        await dialog.getByLabel('请求 URL').fill(httpUrl)
        await addTask('SEATUNNEL')
        const seaConfig = 'env { parallelism = 1 }\nsource { FakeSource { row.num = 1 } }\nsink { Console {} }'
        await dialog.getByLabel('SeaTunnel 内联配置').fill(seaConfig)
        await addTask('SQL')
        await dialog.getByLabel('数据库类型').press('ArrowDown')
        await page.getByRole('option', { name: 'MYSQL', exact: true }).click()
        await dialog.getByLabel('数据源', { exact: true }).press('ArrowDown')
        await page.getByRole('option', { name: datasourceName, exact: true }).click()
        const sql = runFixture ? 'SELECT value FROM probe' : 'SELECT 1'
        await dialog.getByLabel('SQL 语句').fill(sql)
        await chooseTaskType('SWITCH')
        await dialog.getByText('此类型请在原生项目工作台配置', { exact: true }).waitFor()
        assert.equal(await dialog.getByRole('link', { name: '在原生设计器中配置' }).count(), 0)
        if (!runFixture) {
          await addTask('SPARK')
          await dialog.getByLabel('原生任务参数（JSON）').fill('{"programType":"SQL","rawScript":"SELECT 2"}')
        }
        const createDagUrl = `${api}/projects/${code}/workflows/dag`
        const [response] = await Promise.all([
          page.waitForResponse(response => response.url() === createDagUrl &&
            response.request().method() === 'POST'),
          dialog.getByRole('button', { name: '保存工作流' }).click()
        ])
        const workflow = await response.json()
        assert.equal(workflow.code, 200, workflow.msg)
        const submitted = response.request().postDataJSON()
        const expectedTaskCount = runFixture ? 6 : 7
        assert.equal(submitted.nodes.length, expectedTaskCount)
        assert.equal(submitted.edges.length, 1)
        const finishPosition = submitted.nodes.find(node => node.name === 'finish-message')
        assert.deepEqual([finishPosition.x, finishPosition.y], [256, 60], '拖动位置未提交')
        const cycle = await (await context.request.post(createDagUrl, {
          ...options, data: { ...submitted, edges: [...submitted.edges,
            { source: submitted.edges[0].target, target: submitted.edges[0].source }] }
        })).json()
        assert.equal(cycle.code, 400, '适配 API 必须拒绝环路')
        assert.match(cycle.msg, /环路/)
        await page.getByRole('row').filter({ hasText: workflowName }).getByText('下线', { exact: true }).waitFor()
        assert.equal((await findWorkflow()).code, workflow.data.code)
        const projectLink = page.getByRole('link', { name: '原生项目工作台' })
        assert.equal(await projectLink.getAttribute('href'), `${origin}/dolphinscheduler/ui/projects/${code}/workflow-definition`)
        const nativeDagUrl = `${origin}/dolphinscheduler/projects/${code}/workflow-definition/${workflow.data.code}`
        const readNativeDag = async () => JSON.parse(
          await (await context.request.get(nativeDagUrl, nativeOptions)).text(),
          (key, value, info) => ['code', 'preTaskCode', 'postTaskCode', 'taskCode'].includes(key) &&
            typeof value === 'number' ? info.source : value)
        const nativeDag = await readNativeDag()
        assert.equal(nativeDag.code, '0', '原生 API 无法读取新建工作流')
        assert.equal(nativeDag.data.workflowDefinition.code, workflow.data.code)
        assert.equal(nativeDag.data.taskDefinitionList.length, expectedTaskCount)
        const task = nativeDag.data.taskDefinitionList.find(task => task.name === 'print-message')
        const downstream = nativeDag.data.taskDefinitionList.find(task => task.name === 'finish-message')
        assert.equal(task.taskType, 'SHELL')
        const taskParams = typeof task.taskParams === 'string' ? JSON.parse(task.taskParams) : task.taskParams
        assert.equal(taskParams.rawScript, script)
        const relations = nativeDag.data.workflowTaskRelationList
        assert.equal(relations.length, expectedTaskCount)
        assert(relations.some(edge => edge.preTaskCode === '0' && edge.postTaskCode === task.code))
        assert(relations.some(edge => edge.preTaskCode === task.code && edge.postTaskCode === downstream.code))
        function paramsOf(type) {
          const task = nativeDag.data.taskDefinitionList.find(task => task.taskType === type)
          return typeof task.taskParams === 'string' ? JSON.parse(task.taskParams) : task.taskParams
        }
        assert.equal(paramsOf('PYTHON').rawScript, 'print("validated")')
        assert.equal(paramsOf('HTTP').url, httpUrl)
        assert.equal(paramsOf('HTTP').httpMethod, 'GET')
        assert.equal(paramsOf('SQL').datasource, datasourceId)
        assert.equal(paramsOf('SQL').sql, sql)
        assert.equal(paramsOf('SEATUNNEL').rawScript, seaConfig)
        assert.equal(paramsOf('SEATUNNEL').startupScript, 'seatunnel.sh')
        if (!runFixture) {
          assert.equal(paramsOf('SPARK').programType, 'SQL')
          assert.equal(paramsOf('SPARK').rawScript, 'SELECT 2')
        }
        const locationField = nativeDag.data.workflowDefinition.locations
        const locations = typeof locationField === 'string' ? JSON.parse(locationField) : locationField
        const location = locations.find(location => String(location.taskCode) === downstream.code)
        assert.deepEqual([location.x, location.y], [finishPosition.x, finishPosition.y])
        const globals = JSON.stringify([{ prop: 'scope', direct: 'IN', type: 'VARCHAR', value: 'native' }])
        const nativeEdit = await (await context.request.put(nativeDagUrl, {
          ...nativeOptions,
          form: { name: workflowName, description: 'edited in native API', globalParams: globals,
            locations: JSON.stringify(locations), taskDefinitionJson: JSON.stringify(nativeDag.data.taskDefinitionList),
            taskRelationJson: JSON.stringify(nativeDag.data.workflowTaskRelationList) }
        })).json()
        assert.equal(nativeEdit.code, 0, '原生工作流更新失败')
        const dagUrl = `${api}/projects/${code}/workflows/${workflow.data.code}/dag`
        const persisted = await (await context.request.get(dagUrl, options)).json()
        assert.equal(persisted.code, 200)
        assert.equal(persisted.data.editable, true)
        assert.equal(persisted.data.description, 'edited in native API')
        const row = page.getByRole('row').filter({ hasText: workflowName })
        await row.getByRole('button', { name: '编辑 DAG' }).click()
        const editor = page.getByRole('dialog', { name: '工作流 DAG' })
        if (!runFixture) {
          const line = editor.getByRole('button', { name: '连线 print-message → finish-message' })
          await line.click()
          await editor.getByRole('button', { name: '删除连线', exact: true }).click()
          await line.waitFor({ state: 'detached' })
        }
        await editor.getByRole('button', { name: 'SHELL finish-message' }).click()
        if (runFixture) await editor.getByText('上游依赖').waitFor()
        assert.equal(await editor.getByLabel('Shell 脚本').inputValue(), 'echo finished')
        await editor.getByLabel('Shell 脚本').fill('echo updated')
        const [updateResponse] = await Promise.all([
          page.waitForResponse(response => response.url() === dagUrl && response.request().method() === 'PUT'),
          editor.getByRole('button', { name: '保存工作流' }).click()
        ])
        const updated = await updateResponse.json()
        assert.equal(updated.code, 200, updated.msg)
        const updatedNative = await readNativeDag()
        const updatedTask = updatedNative.data.taskDefinitionList.find(task => task.code === downstream.code)
        const updatedParams = typeof updatedTask.taskParams === 'string' ? JSON.parse(updatedTask.taskParams) : updatedTask.taskParams
        assert.equal(updatedParams.rawScript, 'echo updated')
        if (!runFixture) {
          assert.equal(updatedNative.data.taskDefinitionList.length, expectedTaskCount, '删除连线不应删除节点')
          const edges = updatedNative.data.workflowTaskRelationList
          assert(!edges.some(edge => edge.preTaskCode === task.code && edge.postTaskCode === downstream.code))
          assert(edges.some(edge => edge.preTaskCode === '0' && edge.postTaskCode === downstream.code))
          const spark = updatedNative.data.taskDefinitionList.find(task => task.taskType === 'SPARK')
          const params = typeof spark.taskParams === 'string' ? JSON.parse(spark.taskParams) : spark.taskParams
          assert.equal(params.rawScript, 'SELECT 2', '编辑连线时应保留原生 JSON 参数')
          console.log('完整节点目录、Spark JSON 参数和删除连线保存通过')
        }
        const savedGlobals = updatedNative.data.workflowDefinition.globalParams
        assert.deepEqual(typeof savedGlobals === 'string' ? JSON.parse(savedGlobals) : savedGlobals, JSON.parse(globals))
        const stale = await (await context.request.put(dagUrl, { ...options, data: updateResponse.request().postDataJSON() })).json()
        assert.equal(stale.code, 409, '应拒绝旧版本更新')
        const duplicateWorkflow = await (await context.request.post(`${api}/projects/${code}/workflows`, {
          ...options, data: { name: workflowName, taskName: 'print-message', script }
        })).json()
        assert.equal(duplicateWorkflow.code, 409, '重复工作流名称应返回业务码 409')
        await row.getByText(workflowName, { exact: true }).waitFor()
        assert.equal(await row.getByRole('link', { name: workflowName, exact: true }).count(), 0)
        assert.equal(await page.getByRole('link', { name: '原生 DAG 设计器' }).count(), 0)
        console.log('浏览器拖动、连线、环路校验、创建更新与原生 DAG 双向回读通过')
        if (runFixture) await verifyDagWorker(context, api, options, origin, nativeOptions, code, workflow.data.code)
        if (verifyLifecycle) {
          await verifyWorkflowLifecycle(page, context, api, options, origin, nativeOptions, code, name)
          await verifyProjectBatchDelete(page, context, api, options, origin, nativeOptions, name, code)
        }
      }
      if (verifyLog) await verifySchedulerTaskLog(context, api, options, origin, nativeOptions, code)
      if (verifyResource) await verifySchedulerResource(context, api, options, origin, nativeOptions)
    } finally {
      if (!code) {
        const listed = await filtered()
        const candidate = listed.data?.totalList?.find(row => row.name === name)?.code
        if (typeof candidate === 'string' && /^[1-9][0-9]{0,18}$/.test(candidate)) code = candidate
      }
      if (code) {
        if (throughUi) {
          const workflow = await findWorkflow()
          if (workflow) {
            assert.match(workflow.code, /^[1-9][0-9]{0,18}$/)
            const deleted = await context.request.delete(
              `${origin}/dolphinscheduler/projects/${code}/workflow-definition/${workflow.code}`, nativeOptions)
            assert(deleted.status() === 204 || (deleted.ok() && (await deleted.json()).code === 0),
              `无法清理验收工作流 ${workflow.code}`)
          }
        }
        const deleted = await context.request.delete(`${origin}/dolphinscheduler/projects/${code}`, nativeOptions)
        assert(deleted.status() === 204 || (deleted.ok() && (await deleted.json()).code === 0),
          `无法清理验收项目 ${code}`)
      }
      if (Number.isInteger(datasourceId)) {
        const deleted = await context.request.delete(`${origin}/dolphinscheduler/datasources/${datasourceId}`, nativeOptions)
        assert(deleted.status() === 204 || (deleted.ok() && (await deleted.json()).code === 0),
          '无法清理 SQL 参数验收数据源')
      }
    }
  }

  const replay = await context.request.post(new URL('/portal/api-exchange', origin).href, {
    form: { ticket }, timeout: 15000
  })
  assert.equal(replay.status(), 401, '已使用的票据必须被拒绝')
  const pending = await (await context.request.post(`${api}/session-ticket`, options)).json()
  assert.equal(pending.code, 200, '撤销前的票据签发失败')
  const pendingUrl = new URL(pending.data.url)
  assert(pendingUrl.origin === origin && pendingUrl.pathname === '/portal/api-connect' &&
    /^#[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pendingUrl.hash), '撤销前未取得有效的调度器票据')
  const revoked = await context.request.post(`${api}/session-revoke`, options)
  assert.equal(revoked.status(), 204, '撤销适配器会话失败')
  assert.equal((await projects()).code, 428, '撤销后应要求重新连接')
  const expired = await context.request.post(new URL('/portal/api-exchange', origin).href, {
    form: { ticket: pendingUrl.hash.slice(1) }, timeout: 15000
  })
  assert.equal(expired.status(), 401, '撤销前未使用的票据也必须被拒绝')
  assert.equal((await projects()).code, 428, '旧票据交换不得恢复已撤销的会话')
  if (throughUi) {
    const path = new URL(menuUrl('scheduler-projects'), portal).href
    const exchangeUrl = new URL('/portal/api-exchange', origin).href
    let attempts = 0
    const failExchange = route => {
      attempts++
      return route.fulfill({ status: 503 })
    }
    await page.route(exchangeUrl, failExchange)
    try {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await page.getByText('DolphinScheduler 身份验证失败', { exact: true }).waitFor()
      await page.getByRole('button', { name: '连接调度服务', exact: true }).waitFor()
      assert.equal(attempts, 1, '自动连接失败后应停止自动重试')
    } finally {
      await page.unroute(exchangeUrl, failExchange)
    }
    await Promise.all([
      page.waitForResponse(async response => {
        if (new URL(response.url()).pathname !== new URL(`${api}/projects`).pathname || !response.ok()) return false
        return (await response.json()).code === 200
      }),
      page.getByRole('button', { name: '连接调度服务', exact: true }).click()
    ])
    assert.equal((await context.request.post(`${api}/session-revoke`, options)).status(), 204)
    console.log('首次进入自动连接、失败后停止跳转及手动重试通过')
  }
  if (throughUi) {
    const popupPromise = page.waitForEvent('popup')
    await page.getByRole('link', { name: '原生工作台' }).click()
    const popup = await popupPromise
    try {
      await popup.waitForURL(url => url.origin === origin &&
        ['/dolphinscheduler/ui/home', '/dolphinscheduler/ui/projects/list'].includes(url.pathname))
      await popup.locator('.tab-horizontal').waitFor({ state: 'attached' })
      console.log('DolphinScheduler 原生工作台回退入口通过')
    } finally {
      await popup.close()
    }
  }
  console.log('DolphinScheduler 逐用户 OIDC 会话交换、票据重放拒绝与未使用票据撤销通过')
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
  const roleFixture = args.includes('--scheduler-roles') && !args.includes('--files')
    ? readSchedulerRoleFixture()
    : undefined
  checkProxyFiles(compose, scopes)
  const origins = componentOrigins(compose, scopes)
  for (const workspace of scopes) {
    curl(origins[workspace] + '/portal/embed-check.js')
    if (workspace === 'scheduler') curl(origins[workspace] + '/portal/project-check.js')
    if (workspace === 'metadata') curl(origins[workspace] + '/portal/embedded-mode.js')
  }
  if (args.includes('--files')) return
  const schedulerSession = args.includes('--scheduler-session')
  const verifyRun = args.includes('--scheduler-run')
  const verifyLifecycle = args.includes('--scheduler-lifecycle')
  assert(!verifyLifecycle || (schedulerSession && args.includes('--scheduler-ui')),
    '--scheduler-lifecycle 需要 --scheduler-session 和 --scheduler-ui')
  assert(!verifyRun || (schedulerSession && args.includes('--scheduler-ui')),
    '--scheduler-run 需要 --scheduler-session 和 --scheduler-ui')
  assert(schedulerSession || !['--scheduler-ui', '--scheduler-write', '--scheduler-log', '--scheduler-resource']
    .some(flag => args.includes(flag)), '调度器界面、写入、日志及资源验收参数需要 --scheduler-session')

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
    if (roleFixture) {
      assert(origin, '当前验收范围不包含 DolphinScheduler')
      await verifySchedulerRoles(browser, portal, origin, realmFile, roleFixture)
      return
    }
    await authenticate(page, portal, realmFile)
    console.log('门户统一登录通过')
    if (schedulerSession) {
      assert(origin, '当前验收范围不包含 DolphinScheduler')
      const verifyLog = args.includes('--scheduler-log')
      const verifyResource = args.includes('--scheduler-resource')
      const fixture = verifyRun ? prepareSchedulerSqlFixture(compose) : undefined
      try {
        await verifySchedulerSession(page, context, portal, origin, args.includes('--scheduler-ui'),
          verifyLifecycle || verifyRun || verifyLog || verifyResource || args.includes('--scheduler-write'), verifyLog,
          verifyResource, fixture, verifyLifecycle)
      } finally {
        fixture?.cleanup()
      }
      return
    }
    if (args.includes('--scheduler-readonly')) {
      assert(origin, '当前验收范围不包含 DolphinScheduler')
      const adapter = args.includes('--scheduler-adapter')
      const expectForbidden = args.includes('--scheduler-expect-forbidden')
      assert(adapter || !expectForbidden, '--scheduler-expect-forbidden 需要 --scheduler-adapter')
      await verifySchedulerReadOnly(page, context, portal, origin, adapter, expectForbidden)
      return
    }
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
