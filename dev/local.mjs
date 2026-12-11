import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { syncCatalog } from './portal-catalog.mjs'
import { checkProxyFiles, componentOrigins, verifyPortal } from './portal-verify.mjs'

const dev = fileURLToPath(new URL('./', import.meta.url))
const stateDir = join(dev, '.state')
const envFile = join(stateDir, 'runtime.env')
const realmFile = join(stateDir, 'realm.json')
const overrides = join(dev, '.env.local')
const portalOrigin = 'http://127.0.0.1:15173'
const action = process.argv[2] ?? 'up'
const dataWorkspaces = ['scheduler', 'seatunnel', 'doris']
const dataMode = action === 'up-data' || action === 'verify-data'
const normalized = action === 'up-data' ? 'up' : action === 'verify-data' ? 'verify' : action
const useComponents = normalized !== 'up-core'
const scopes = dataMode ? dataWorkspaces : undefined
const dataServices = [
  'scheduler', 'scheduler-proxy',
  'seatunnel', 'seatunnel-web-init', 'seatunnel-web-api', 'seatunnel-web',
  'doris-fe', 'doris-be', 'doris-portal-init', 'doris-proxy',
  'auth', 'gateway', 'portal',
]

function prepare() {
  mkdirSync(stateDir, { recursive: true })
  if (!existsSync(envFile)) {
    const secret = () => randomBytes(24).toString('hex')
    const local = {
      DEV_MYSQL_PASSWORD: secret(), DEV_NACOS_TOKEN: randomBytes(48).toString('base64'),
      DEV_NACOS_IDENTITY: secret(), DEV_PORTAL_OIDC_SECRET: secret(),
      DEV_SCHEDULER_OIDC_SECRET: secret(), DEV_METADATA_OIDC_SECRET: secret(),
      DEV_SUPERSET_OIDC_SECRET: secret(), DEV_INITIAL_PASSWORD: secret(),
      DEV_IDENTITY_SUBJECT: randomUUID(), DEV_SUPERSET_SECRET: secret(),
      DEV_SEATUNNEL_WEB_DB_PASSWORD: secret(), DEV_SEATUNNEL_WEB_SERVICE_KEY: secret(),
      DEV_DORIS_PORTAL_PASSWORD: secret(), DEV_DORIS_PORTAL_SERVICE_KEY: secret(),
    }
    writeFileSync(envFile, Object.entries(local).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { flag: 'wx' })
  }
  const local = Object.fromEntries(readFileSync(envFile, 'utf8').trim().split(/\r?\n/).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]))
  for (const [name, purpose] of Object.entries({
    DEV_SEATUNNEL_WEB_DB_PASSWORD: 'seatunnel-web database',
    DEV_SEATUNNEL_WEB_SERVICE_KEY: 'seatunnel-web portal session',
    DEV_DORIS_PORTAL_PASSWORD: 'doris portal database account',
    DEV_DORIS_PORTAL_SERVICE_KEY: 'doris portal proxy',
    DEV_DORIS_QUERY_PASSWORD: 'doris workbench read-only account',
    DEV_SCHEDULER_SESSION_SERVICE_KEY: 'dolphinscheduler portal session',
    DEV_SCHEDULER_DB_PASSWORD: 'dolphinscheduler metadata database',
  })) {
    if (!local[name]) {
      const secret = createHmac('sha256', local.DEV_MYSQL_PASSWORD).update(purpose).digest('hex')
      appendFileSync(envFile, `\n${name}=${secret}\n`)
      local[name] = secret
    }
  }
  if (!existsSync(realmFile)) {
    const client = (clientId, secret, redirectUri) => ({
      clientId, secret, enabled: true, protocol: 'openid-connect', publicClient: false,
      standardFlowEnabled: true, directAccessGrantsEnabled: false, redirectUris: [redirectUri],
    })
    const portal = client('ruoyi-portal', local.DEV_PORTAL_OIDC_SECRET, `${portalOrigin}/prod-api/auth/login/oauth2/code/portal`)
    portal.attributes = { 'post.logout.redirect.uris': `${portalOrigin}/login` }
    const superset = client('superset-workspace', local.DEV_SUPERSET_OIDC_SECRET, 'http://127.0.0.1:18089/oauth-authorized/keycloak')
    superset.attributes = { 'pkce.code.challenge.method': 'S256' }
    superset.protocolMappers = [{ name: 'workbench-groups', protocol: 'openid-connect', protocolMapper: 'oidc-group-membership-mapper', config: {
      'claim.name': 'groups', 'full.path': 'false', 'userinfo.token.claim': 'true', 'id.token.claim': 'true',
    } }]
    const realm = {
      realm: 'portal-dev', enabled: true, sslRequired: 'none', registrationAllowed: false,
      groups: [{ name: 'portal-superset-admins' }],
      clients: [portal, superset,
        client('dolphinscheduler', local.DEV_SCHEDULER_OIDC_SECRET, 'http://127.0.0.1:11246/dolphinscheduler/login/oauth2/code/portal'),
        client('openmetadata', local.DEV_METADATA_OIDC_SECRET, 'http://127.0.0.1:18586/callback'),
      ],
      users: [{ id: local.DEV_IDENTITY_SUBJECT, username: 'admin', enabled: true, firstName: 'Portal', lastName: 'Admin',
        email: 'portal-admin@example.test', emailVerified: true, groups: ['/portal-superset-admins'],
        credentials: [{ type: 'password', value: local.DEV_INITIAL_PASSWORD, temporary: false }],
      }],
    }
    writeFileSync(realmFile, JSON.stringify(realm, null, 2) + '\n', { flag: 'wx' })
  }
}

if (!['up', 'up-data', 'up-core', 'ps', 'down', 'check', 'verify', 'verify-data'].includes(action)) {
  throw new Error('Use up, up-data, up-core, ps, down, check, verify or verify-data')
}

if (['up', 'up-data', 'up-core', 'check', 'verify', 'verify-data'].includes(action)) syncCatalog()
prepare()
const compose = ['compose', '--env-file', envFile]
if (existsSync(overrides)) compose.push('--env-file', overrides)
compose.push('-f', join(dev, 'compose.yml'))
if (useComponents) compose.push('-f', join(dev, 'compose.components.yml'))

if (normalized === 'verify') {
  await verifyPortal({ compose, portal: portalOrigin, realmFile, args: process.argv.slice(3), scopes })
  process.exit(0)
}

if (normalized === 'up' || normalized === 'up-core') {
  if (useComponents) {
    componentOrigins(compose, scopes)
    const defaultSeatunnelImage = 'data-development-portal/seatunnel-dev:3.1.0'
    const image = spawnSync('docker', [...compose, 'config', '--images', 'seatunnel'], { encoding: 'utf8' })
    if (image.error) throw image.error
    if (image.status !== 0) throw new Error(image.stderr)
    if (image.stdout.trim() === defaultSeatunnelImage) {
      const path = join(dev, 'images')
      const build = spawnSync('docker', ['build', '--file', join(path, 'seatunnel.Dockerfile'), '--tag', defaultSeatunnelImage, path], { stdio: 'inherit' })
      if (build.error) throw build.error
      if (build.status !== 0) process.exit(build.status ?? 1)
    }
  }
  console.log(`Portal: ${portalOrigin}`)
  console.log(`Local account: admin. Its password is DEV_INITIAL_PASSWORD in ${envFile}`)
  compose.push('up', '--build', '-d', '--wait', '--wait-timeout', '900')
  if (dataMode) compose.push(...dataServices)
} else if (normalized === 'check') {
  componentOrigins(compose, scopes)
  compose.push('config', '--quiet')
} else {
  compose.push(normalized)
}
const result = spawnSync('docker', compose, { stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
if (normalized === 'up' && result.status === 0) {
  // Re-read the command prefix without the Compose up arguments.
  checkProxyFiles(compose.slice(0, compose.indexOf('up')), scopes)
}
