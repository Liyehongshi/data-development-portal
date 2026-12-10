import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = fileURLToPath(new URL('./', import.meta.url))
const envFile = join(dev, '.state/runtime.env')
const manifestFile = join(dev, 'images/seatunnel-connectors.txt')

if (!existsSync(envFile)) {
  throw new Error(`缺少 ${envFile}，请先运行 node dev/local.mjs up`)
}

const compose = [
  'compose',
  '--env-file', envFile,
  '-f', join(dev, 'compose.yml'),
  '-f', join(dev, 'compose.components.yml')
]

function docker(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  return result.stdout.trim()
}

const container = docker([...compose, 'ps', '-q', 'seatunnel'])
if (!container) throw new Error('SeaTunnel Engine 容器未启动')

const required = readFileSync(manifestFile, 'utf8')
  .split(/\r?\n/)
  .map(value => value.trim())
  .filter(Boolean)
const files = docker(['exec', container, 'sh', '-lc',
  'find connectors -maxdepth 1 -type f -printf "%f\\n"'])
  .split(/\r?\n/)
  .filter(Boolean)
const missing = required.filter(name =>
  !files.some(file => file === name || file.startsWith(`${name}-`) || file === `${name}.jar`)
)

if (missing.length) {
  throw new Error(`缺少连接器：${missing.join(', ')}`)
}

console.log(`SeaTunnel 连接器检查通过：${required.length}/${required.length}`)
