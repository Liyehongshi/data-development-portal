import http from 'node:http'
import https from 'node:https'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const configPath = process.env.OPENCODE_GO_CONFIG
  || join(homedir(), '.qat', 'opencode-go.json')
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const upstreamBase = new URL(config.baseUrl || 'https://opencode.ai/zen/go/v1')
const listenPort = Number(config.port || 11435)
const sessionId = config.sessionId || `qat-${randomUUID()}`

if (!config.apiKey) {
  console.error(`Missing apiKey in ${configPath}`)
  process.exit(1)
}

const server = http.createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ status: 'ok' }))
    return
  }

  const suffix = request.url.startsWith('/v1/')
    ? request.url.slice(3)
    : request.url.startsWith('/')
      ? request.url
      : `/${request.url}`
  const upstreamUrl = new URL(
    `${upstreamBase.pathname.replace(/\/$/, '')}${suffix}`,
    upstreamBase.origin
  )
  const headers = {
    ...request.headers,
    authorization: `Bearer ${config.apiKey}`,
    accept: request.headers.accept || 'application/json',
    'user-agent': config.userAgent || 'qat-cli/0.3.22',
    'x-opencode-session': sessionId
  }
  delete headers.host

  const upstream = https.request(upstreamUrl, {
    method: request.method,
    headers
  }, upstreamResponse => {
    response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers)
    upstreamResponse.pipe(response)
  })

  upstream.on('error', error => {
    if (!response.headersSent) {
      response.writeHead(502, { 'content-type': 'application/json' })
    }
    response.end(JSON.stringify({
      error: 'opencode_proxy_error',
      message: error.message
    }))
  })
  request.pipe(upstream)
})

server.listen(listenPort, '127.0.0.1', () => {
  console.log(`OpenCode Go proxy listening on http://127.0.0.1:${listenPort}/v1`)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
