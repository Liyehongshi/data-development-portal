import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = dirname(fileURLToPath(import.meta.url))
const root = resolve(dev, '..')
const component = join(root, 'components', 'dolphinscheduler')
const apiRoot = join(component, 'dolphinscheduler-api', 'src', 'main', 'java',
  'org', 'apache', 'dolphinscheduler', 'api')
const controllerRoot = join(apiRoot, 'controller')
const uiRoot = join(component, 'dolphinscheduler-ui', 'src')
const docsRoot = resolve(process.env.DS_AUDIT_OUTPUT_DIR || join(root, 'docs', 'components', 'dolphinscheduler'))
const openApiUrl = new URL(process.env.DS_OPENAPI_URL
  || 'http://127.0.0.1:11246/dolphinscheduler/v3/api-docs')
const runtime = !process.argv.includes('--offline')
const checkOnly = !runtime || process.argv.includes('--check')
const verifiedReads = new Set(['GET /projects', 'GET /oidc-providers'])

const status = {
  SOURCE_VERIFIED: 'SOURCE_VERIFIED',
  UI_VERIFIED: 'UI_VERIFIED',
  RUNTIME_VERIFIED: 'RUNTIME_VERIFIED',
  UNSUPPORTED: 'UNSUPPORTED',
  DEPRECATED: 'DEPRECATED',
  BLOCKED: 'BLOCKED'
}

function walk(directory, predicate = () => true) {
  if (!existsSync(directory)) return []
  const result = []
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) result.push(...walk(path, predicate))
    else if (predicate(path)) result.push(path)
  }
  return result
}

function posix(path) {
  return path.replaceAll('\\', '/')
}

function normalizePath(path) {
  if (!path) return ''
  const value = `/${String(path).replaceAll('\\', '/')}`
    .replace(/\/+/g, '/')
    .replace(/\/$/, '')
  return value === '/' ? '/' : value
}

function joinPaths(...parts) {
  return normalizePath(parts.filter(Boolean).join('/')) || '/'
}

function relativePath(path) {
  return posix(relative(root, path))
}

function lineNumber(source, index) {
  return source.slice(0, index).split(/\r?\n/).length
}

function lineTexts(source) {
  return source.split(/\r?\n/)
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function annotationString(line) {
  const value = line.match(/(?:value|path)\s*=\s*"([^"]*)"/)
  if (value) return value[1]
  const direct = line.match(/\(\s*"([^"]*)"/)
  return direct?.[1] || ''
}

function mappingInfo(line) {
  const direct = line.match(/@(Get|Post|Put|Delete|Patch)Mapping\b(.*)$/)
  if (direct) {
    return {
      method: direct[1].toUpperCase(),
      path: annotationString(direct[2] || '')
    }
  }
  const request = line.match(/@RequestMapping\b(.*)$/)
  if (request) {
    const method = request[1].match(/RequestMethod\.(GET|POST|PUT|DELETE|PATCH)/i)?.[1]
    if (!method) return null
    return {
      method: method.toUpperCase(),
      path: annotationString(request[1])
    }
  }
  return null
}

function pathMatches(pattern, path) {
  if (pattern.endsWith('/**') && path === pattern.slice(0, -3)) return true
  const expression = `^${escapeRegExp(pattern)
    .replaceAll('\\*\\*', '.*')
    .replaceAll('\\*', '[^/]+')}$`
  return new RegExp(expression).test(path)
}

function isPublicApiPath(path) {
  // Mirrors AppConfiguration.loginInterceptor() exclusions in the locked source.
  return [
    '/login/**',
    '/users/register',
    '/swagger-resources/**',
    '/webjars/**',
    '/v3/api-docs/**',
    '/api-docs/**',
    '/swagger-ui.html',
    '/doc.html',
    '/swagger-ui/**',
    '/*.html',
    '/ui/**',
    '/error',
    '/oauth2-provider',
    '/redirect/login/oauth2',
    '/cookies',
    '/oidc-providers',
    '/oauth2/authorization/**',
    '/login/oauth2/code/**'
  ].some(pattern => pathMatches(pattern, path))
}

function splitTopLevel(value, delimiter = ',') {
  const parts = []
  let current = ''
  let round = 0
  let square = 0
  let angle = 0
  let quote = ''
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    const previous = value[index - 1]
    if (quote) {
      current += character
      if (character === quote && previous !== '\\') quote = ''
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      current += character
      continue
    }
    if (character === '(') round += 1
    if (character === ')') round -= 1
    if (character === '[') square += 1
    if (character === ']') square -= 1
    if (character === '<') angle += 1
    if (character === '>') angle -= 1
    if (character === delimiter && round === 0 && square === 0 && angle === 0) {
      parts.push(current.trim())
      current = ''
      continue
    }
    current += character
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

function stripAnnotations(value) {
  let result = ''
  let index = 0
  while (index < value.length) {
    if (value[index] !== '@') {
      result += value[index]
      index += 1
      continue
    }
    const name = value.slice(index + 1).match(/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/)
    if (!name) {
      result += value[index]
      index += 1
      continue
    }
    let cursor = index + 1 + name[0].length
    while (/\s/.test(value[cursor] || '')) cursor += 1
    if (value[cursor] === '(') {
      let depth = 1
      let quote = ''
      cursor += 1
      while (cursor < value.length && depth > 0) {
        const character = value[cursor]
        if (quote) {
          if (character === quote && value[cursor - 1] !== '\\') quote = ''
        } else if (character === '"' || character === "'") {
          quote = character
        } else if (character === '(') {
          depth += 1
        } else if (character === ')') {
          depth -= 1
        }
        cursor += 1
      }
    }
    index = cursor
  }
  return result
}

function annotationContents(value, name) {
  const marker = `@${name}`
  const results = []
  let index = value.indexOf(marker)
  while (index >= 0) {
    let cursor = index + marker.length
    while (/\s/.test(value[cursor] || '')) cursor += 1
    let content = ''
    if (value[cursor] === '(') {
      let depth = 1
      let quote = ''
      const start = cursor + 1
      cursor += 1
      while (cursor < value.length && depth > 0) {
        const character = value[cursor]
        if (quote) {
          if (character === quote && value[cursor - 1] !== '\\') quote = ''
        } else if (character === '"' || character === "'") {
          quote = character
        } else if (character === '(') {
          depth += 1
        } else if (character === ')') {
          depth -= 1
          if (depth === 0) {
            content = value.slice(start, cursor)
            break
          }
        }
        cursor += 1
      }
      cursor += 1
    }
    results.push({ name, content, start: index, end: cursor })
    index = value.indexOf(marker, cursor)
  }
  return results
}

function parseParameter(raw) {
  const springAnnotationNames = [
    'RequestParam',
    'PathVariable',
    'RequestBody',
    'RequestPart',
    'RequestHeader',
    'RequestAttribute',
    'CookieValue',
    'ModelAttribute'
  ]
  const springAnnotation = springAnnotationNames
    .flatMap(name => annotationContents(raw, name).map(item => ({ ...item, type: name })))
    .sort((left, right) => left.start - right.start)[0]
  const clean = stripAnnotations(raw).trim()
  const name = clean.match(/([A-Za-z_$][\w$]*)\s*$/)?.[1] || ''
  const type = clean
    .replace(new RegExp(`${name}\\s*$`), '')
    .replace(/\bfinal\b/g, '')
    .trim() || 'unknown'
  const isFile = /MultipartFile|Part\b/.test(type)
  const annotationName = springAnnotation?.type || ''
  const annotationText = springAnnotation?.content || ''
  const quotedName = annotationText.match(/(?:value|name)\s*=\s*["']([^"']+)["']/)?.[1]
    || annotationText.match(/^\s*["']([^"']+)["']/)?.[1]
  const defaultValue = annotationText.match(/defaultValue\s*=\s*("([^"]*)"|'([^']*)'|([^,)]+))/)
  const defaultText = defaultValue
    ? defaultValue[2] ?? defaultValue[3] ?? defaultValue[4]?.trim() ?? null
    : null
  let location = ''
  if (isFile) location = 'part'
  else if (annotationName === 'PathVariable') location = 'path'
  else if (annotationName === 'RequestBody') location = 'body'
  else if (annotationName === 'RequestPart') location = 'part'
  else if (annotationName === 'RequestHeader') location = 'header'
  else if (annotationName === 'RequestAttribute') location = 'attribute'
  else if (annotationName === 'CookieValue') location = 'cookie'
  else if (annotationName === 'RequestParam') location = 'query/form'
  else if (annotationName === 'ModelAttribute') location = 'form'
  else if (/HttpServletResponse|HttpServletRequest/.test(type)) location = 'response'
  return {
    name,
    sourceName: name,
    type,
    location,
    required: defaultText === null && !/required\s*=\s*false/.test(annotationText),
    defaultValue: defaultText,
    requestName: quotedName || name,
    annotation: annotationName,
    annotationText,
    internal: ['attribute', 'cookie', 'response'].includes(location)
  }
}

function signatureBlock(lines, start, limit = 80) {
  const parts = []
  let depth = 0
  let started = false
  for (let index = start; index < lines.length && index < start + limit; index += 1) {
    const line = lines[index]
    parts.push(line)
    for (const character of line) {
      if (character === '(') {
        depth += 1
        started = true
      } else if (character === ')') {
        depth -= 1
      }
    }
    if (started && depth === 0) {
      return { text: parts.join('\n'), start, end: index }
    }
  }
  return { text: parts.join('\n'), start, end: start }
}

function methodEnd(lines, start) {
  let depth = 0
  let started = false
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if (character === '{') {
        depth += 1
        started = true
      } else if (character === '}') {
        depth -= 1
      }
    }
    if (started && depth === 0) return index
  }
  return start
}

function parseController(file) {
  const source = readFileSync(file, 'utf8')
  const lines = lineTexts(source)
  const className = source.match(/\bclass\s+([A-Za-z_$][\w$]*)/)?.[1] || basename(file, '.java')
  const classDeclaration = source.match(/\bclass\s+[A-Za-z_$][\w$]*/)
  const classLine = classDeclaration
    ? lineNumber(source, classDeclaration.index)
    : 1
  let classPath = ''
  for (let index = 0; index < classLine - 1; index += 1) {
    if (/@RequestMapping\b/.test(lines[index])) classPath = annotationString(lines[index])
  }
  const normalizedClassPath = classPath ? normalizePath(classPath) : ''
  const constants = {}
  for (const match of source.matchAll(/(?:static\s+final|final\s+static)\s+[A-Za-z_$][\w$<>?,. ]*\s+([A-Z][A-Z0-9_]*)\s*=\s*("([^"]*)"|'([^']*)'|(-?\d+))\s*;/g)) {
    constants[match[1]] = match[3] ?? match[4] ?? match[5]
  }
  const endpoints = []
  const injectedServices = new Map([...source.matchAll(/\b(?:private|protected)\s+(?:final\s+)?(\w+)\s+(\w+Service)\s*;/g)]
    .map(([, type, variable]) => [variable, type]))
  for (let index = classLine; index < lines.length; index += 1) {
    const mapping = mappingInfo(lines[index])
    if (!mapping) continue
    const annotationStart = index
    let methodLine = -1
    for (let scan = index; scan < Math.min(lines.length, index + 80); scan += 1) {
      if (/\bpublic\s+/.test(lines[scan]) && lines[scan].includes('(')) {
        methodLine = scan
        break
      }
    }
    if (methodLine < 0) continue
    const signature = signatureBlock(lines, methodLine)
    const publicIndex = signature.text.indexOf('public ')
    const methodName = signature.text.slice(publicIndex).match(/public\s+[\s\S]*?\s+([A-Za-z_$][\w$]*)\s*\(/)?.[1] || ''
    if (!methodName || methodName === 'class') continue
    const beforeMethod = signature.text.slice(0, signature.text.indexOf(methodName))
    const responseType = beforeMethod
      .replace(/^[\s\S]*?public\s+/, '')
      .replace(/\s+$/, '')
      .trim()
    const open = signature.text.indexOf('(')
    const close = signature.text.lastIndexOf(')')
    const parametersText = open >= 0 && close > open
      ? signature.text.slice(open + 1, close)
      : ''
    const end = methodEnd(lines, signature.end)
    const annotations = lines.slice(annotationStart, methodLine).join('\n')
    const body = lines.slice(signature.end, end + 1).join('\n')
    const serviceCalls = [...body.matchAll(/\b([A-Za-z_$][\w$]*Service)\.([A-Za-z_$][\w$]*)\s*\(/g)]
      .map(match => `${match[1]}.${match[2]}`)
    const permission = ['PreAuthorize', 'ApiAccess']
      .flatMap(name => annotationContents(annotations, name))
      .map(item => `${item.name}:${item.content}`.replace(/\s+/g, ' ').trim())
      .join(' | ')
    const apiException = annotationContents(annotations, 'ApiException')
      .map(item => item.content).join(' | ').replace(/\s+/g, ' ').trim()
    const responseStatus = annotationContents(annotations, 'ResponseStatus')
      .map(item => item.content).join(' | ').replace(/\s+/g, ' ').trim()
    const operatorLog = annotationContents(annotations, 'OperatorLog')
      .map(item => item.content).join(' | ').replace(/\s+/g, ' ').trim()
    const deprecated = /@Deprecated\b/.test(annotations)
    const parameters = splitTopLevel(parametersText).map(parseParameter).map(parameter => ({
      ...parameter,
      defaultValue: constants[parameter.defaultValue] ?? parameter.defaultValue
    }))
    const fullPath = joinPaths(normalizedClassPath, mapping.path)
    const contentTypes = new Set()
    if (parameters.some(item => item.location === 'body')) contentTypes.add('application/json')
    if (parameters.some(item => item.location === 'part' || /MultipartFile/.test(item.type))) {
      contentTypes.add('multipart/form-data')
    }
    if (!contentTypes.size && mapping.method !== 'GET'
      && parameters.some(item => item.location === 'query/form' || item.location === 'form')) {
      contentTypes.add('application/x-www-form-urlencoded')
    }
    const sideEffectServices = serviceCalls.filter(call =>
      /\.(create|insert|update|delete|remove|release|online|offline|execute|trigger|start|stop|pause|force|save|grant|revoke|activate|copy|move|upload|switch)/i.test(call)
    )
    const postRead = className === 'SchedulerController' && methodName === 'previewSchedule'
    const requiresSession = !isPublicApiPath(fullPath)
    endpoints.push({
      controller: className,
      file: relativePath(file),
      line: annotationStart + 1,
      javaMethod: methodName,
      httpMethod: mapping.method,
      path: fullPath,
      parameters,
      contentType: [...contentTypes].join(', ') || 'query',
      responseType,
      responseStatus,
      businessError: apiException,
      permission,
      operatorLog,
      deprecated,
      serviceCalls,
      serviceTypes: Object.fromEntries(serviceCalls.map(call => call.split('.')[0])
        .filter(variable => injectedServices.has(variable)).map(variable => [variable, injectedServices.get(variable)])),
      sideEffect: (mapping.method !== 'GET' && !postRead) || sideEffectServices.length > 0,
      sideEffectReason: [
        mapping.method !== 'GET' && !postRead ? '按写操作管理' : '',
        ...sideEffectServices.map(item => `Service ${item}`)
      ].filter(Boolean).join('; '),
      requiresSession,
      publicApi: !requiresSession
    })
    index = Math.max(index, end)
  }
  return {
    className,
    file: relativePath(file),
    classPath: normalizedClassPath,
    endpoints
  }
}

function resolveServiceImplementations(endpoints) {
  const services = new Map(walk(join(apiRoot, 'service'), file => /Service(?:Impl)?\.java$/.test(file))
    .map(file => [basename(file, '.java').toLowerCase(), { file: relativePath(file), lines: lineTexts(readFileSync(file, 'utf8')) }]))
  for (const endpoint of endpoints) {
    endpoint.serviceImplementations = endpoint.serviceCalls.flatMap(call => {
      const [variable, method] = call.split('.')
      const type = endpoint.serviceTypes[variable]?.toLowerCase()
      if (!type) return []
      const implementation = services.get(`${type}impl`) || services.get(type)
      const declaration = new RegExp(`^\\s*(?:public|protected)\\s+.+\\b${escapeRegExp(method)}\\s*\\(`)
      if (!implementation) return []
      return implementation.lines.flatMap((line, index) => {
        if (!declaration.test(line)) return []
        const end = methodEnd(implementation.lines, signatureBlock(implementation.lines, index).end)
        const methodLines = implementation.lines.slice(index, end + 1)
        const checks = methodLines.flatMap((text, offset) => /check(?:ProjectAndAuth|HasProject\w*Permission|Permission)|has(?:Global|Resource)Permission|canOperatorPermissions|\bis(?:Not)?Admin\(|userOwnedResourceIdsAcquisition|\w+DtoValidator\.validate\(/.test(text)
          ? [{ line: index + offset + 1, source: text.trim() }] : [])
        return [{ call, file: implementation.file, line: index + 1, checks }]
      })
    })
  }
}

function parseService(file) {
  const source = readFileSync(file, 'utf8')
  const functions = []
  const starts = [...source.matchAll(/export\s+function\s+([A-Za-z_$][\w$]*)\s*\(/g)]
  for (let index = 0; index < starts.length; index += 1) {
    const match = starts[index]
    const end = starts[index + 1]?.index ?? source.length
    const block = source.slice(match.index, end)
    const axiosMatch = block.match(/\baxios(?:\.request)?(?:\s*<[^>]+>)?\s*\(/)
    const axiosIndex = axiosMatch?.index ?? -1
    if (axiosIndex < 0) continue
    const requestBlock = block.slice(axiosIndex)
    const method = requestBlock.match(/method\s*:\s*['"](\w+)['"]/)?.[1]?.toUpperCase() || ''
    const url = requestBlock.match(/url\s*:\s*([`'"])([\s\S]*?)\1/)?.[2] || ''
    const hasData = /(?:^|\n)[ \t]*data[ \t]*(?=[: ,}\r\n])/.test(requestBlock)
    const hasParams = /(?:^|\n)[ \t]*params[ \t]*(?=[: ,}\r\n])/.test(requestBlock)
    functions.push({
      module: posix(relative(join(uiRoot, 'service', 'modules'), file)).replace(/\\/g, '/'),
      name: match[1],
      method,
      url,
      requestShape: hasData ? 'body' : hasParams ? 'query' : 'none',
      file: relativePath(file),
      line: lineNumber(source, match.index)
    })
  }
  return functions
}

function parseRoutes(file) {
  const source = readFileSync(file, 'utf8')
  const routes = []
  const paths = [...source.matchAll(/^([ \t]*)path:[ \t]*['"`]([^'"`]*)['"`]/gm)]
  const parents = []
  for (const [index, match] of paths.entries()) {
    const indent = match[1].length
    while (parents.length && parents.at(-1).indent >= indent) parents.pop()
    const parent = parents.at(-1)?.route
    const detail = source.slice(match.index + match[0].length, paths[index + 1]?.index)
      .split(/^\s*(?:children:\s*\[|\},?\s*$)/m)[0]
    const routePath = match[2].startsWith('/') ? match[2] : joinPaths(parent?.path || '', match[2])
    const name = detail.match(/^\s*name:\s*['"`]([^'"`]+)['"`]/m)?.[1] || ''
    const auth = detail.match(/\bauth:\s*\[([^\]]*)\]/)?.[1] || ''
    const title = detail.match(/title:\s*['"`]([^'"`]+)['"`]/)?.[1] || ''
    const route = {
      path: routePath,
      name,
      component: detail.match(/components\[['"`]([^'"`]+)['"`]\]/)?.[1]
        || detail.match(/component:\s*([^,\r\n]+)/)?.[1]?.trim()
        || '',
      title,
      auth: [...auth.matchAll(/['"]([^'"]+)['"]/g)].map(([, role]) => role),
      activeMenu: detail.match(/activeMenu:\s*['"]([^'"]+)['"]/)?.[1] || '',
      routeFile: relativePath(file),
      line: lineNumber(source, match.index)
    }
    routes.push(route)
    parents.push({ indent, route })
  }
  return routes
}

function canonicalPath(path) {
  return normalizePath(String(path || '/'))
    .replace(/\{([^}]+)\}/g, '{$1}')
    || '/'
}

function templatePath(path) {
  return normalizePath(String(path || '')
    .replace(/\$\{[^}]+\}/g, '{}'))
    .replace(/\{[^}]+\}/g, '{}')
}

function schemaText(schema, components = {}) {
  if (!schema) return '-'
  if (schema.$ref) {
    const name = schema.$ref.split('/').at(-1)
    return name
  }
  if (schema.type === 'array') return `array<${schemaText(schema.items, components)}>`
  const parts = [schema.type || 'object']
  if (schema.format) parts.push(schema.format)
  if (schema.enum?.length) parts.push(`enum=${schema.enum.join('|')}`)
  if (schema.default !== undefined) parts.push(`default=${JSON.stringify(schema.default)}`)
  return parts.join(' ')
}

function resolveSchema(schema, components) {
  return schema?.$ref ? components[schema.$ref.split('/').at(-1)] : schema
}

function publishedExample(mediaType, components) {
  if (!mediaType) return null
  if (Object.hasOwn(mediaType, 'example')) return mediaType.example
  const named = Object.values(mediaType.examples || {}).find(example => Object.hasOwn(example, 'value'))
  return named ? named.value : resolveSchema(mediaType.schema, components)?.example ?? null
}

function responseContract(operation, components = {}) {
  return Object.entries(operation?.responses || {}).map(([status, response]) => {
    const content = response.content || {}
    const contentTypes = Object.keys(content)
    const schema = contentTypes.length
      ? content[contentTypes[0]].schema
      : null
    return {
      status,
      description: response.description || '',
      contentTypes,
      schema: schemaText(schema, components),
      example: publishedExample(content[contentTypes[0]], components)
    }
  })
}

function normalizeParameterLocation(location) {
  if (location === 'query/form') return 'query'
  if (location === 'response' || location === 'attribute' || location === 'cookie') return location
  return location || 'query'
}

function expectedOpenApiType(sourceType) {
  const type = String(sourceType || '').replace(/<.*>/, '').trim().toLowerCase()
  if (['long', 'java.lang.long'].includes(type)) return { type: 'integer', format: 'int64' }
  if (['int', 'integer', 'java.lang.integer'].includes(type)) return { type: 'integer', format: 'int32' }
  if (type === 'string') return { type: 'string', format: '' }
  if (type === 'boolean') return { type: 'boolean', format: '' }
  if (type.startsWith('list') || type.endsWith('[]')) return { type: 'array', format: '' }
  if (type === 'multipartfile') return { type: 'string', format: 'binary' }
  return null
}

function typeConflict(source, match) {
  const expected = expectedOpenApiType(source.type)
  if (!expected || !match?.schema?.type) return false
  if (expected.type !== match.schema.type) return true
  if (expected.format && match.schema.format && expected.format !== match.schema.format) return true
  return false
}

function mergeEndpointContract(endpoint, operation, components = {}) {
  if (!operation) {
    endpoint.contractParameters = endpoint.parameters
    endpoint.requestBody = null
    endpoint.responseContracts = []
    return endpoint
  }
  // Some Springfox/OpenAPI documents also emit a body field in `parameters`
  // without an `in` location. The actual wire contract is requestBody below.
  const apiParameters = (operation.parameters || []).filter(parameter => parameter.in)
  const allApiParameters = [...apiParameters]
  const sourceParameters = endpoint.parameters || []
  const merged = []
  for (const source of sourceParameters) {
    const sourceLocation = normalizeParameterLocation(source.location)
    const match = allApiParameters.find(parameter =>
      parameter.in === sourceLocation
      && [source.sourceName, source.requestName].filter(Boolean).includes(parameter.name)
    ) || allApiParameters.find(parameter =>
      parameter.in === sourceLocation && source.internal && parameter.name === source.sourceName
    )
    if (match) {
      allApiParameters.splice(allApiParameters.indexOf(match), 1)
    }
    merged.push({
      ...source,
      name: source.requestName || source.sourceName,
      format: expectedOpenApiType(source.type)?.format || '',
      enum: match?.schema?.enum || [],
      description: match?.description || '',
      example: match?.example ?? match?.schema?.example ?? null,
      wireName: source.requestName || source.sourceName,
      sourceName: source.sourceName,
      sourceType: source.type,
      mismatch: Boolean(match && match.name !== source.sourceName),
      typeMismatch: Boolean(match && typeConflict(source, match)),
      requiredMismatch: Boolean(match && Boolean(match.required) !== Boolean(source.required)),
      openApi: Boolean(match),
      openApiParameter: match || null
    })
  }
  for (const parameter of allApiParameters) {
    merged.push({
      name: parameter.name,
      sourceName: '',
      location: parameter.in,
      type: parameter.schema?.type || 'unknown',
      format: parameter.schema?.format || '',
      required: Boolean(parameter.required),
      defaultValue: parameter.schema?.default ?? null,
      enum: parameter.schema?.enum || [],
      description: parameter.description || '',
      example: parameter.example ?? parameter.schema?.example ?? null,
      wireName: parameter.name,
      sourceType: '',
      mismatch: true,
      openApi: true,
      openApiParameter: parameter,
      internal: false
    })
  }
  const requestBodyContent = operation.requestBody?.content || {}
  const sourceBodyTypes = sourceParameters
    .filter(item => item.location === 'body')
    .map(item => item.type)
  const sourceHasMultipart = sourceParameters.some(item =>
    item.location === 'part' || /MultipartFile/.test(item.type)
  )
  const openApiBodySchema = Object.values(requestBodyContent)[0]?.schema
  const openApiBodyType = schemaText(openApiBodySchema, components)
  endpoint.requestBody = operation.requestBody ? {
    required: sourceParameters.find(item => item.location === 'body')?.required
      ?? Boolean(operation.requestBody.required),
    openApiRequired: Boolean(operation.requestBody.required),
    contentTypes: Object.keys(requestBodyContent),
    schemas: Object.fromEntries(Object.entries(requestBodyContent).map(([contentType, value]) => [
      contentType,
      schemaText(value.schema, components)
    ])),
    example: publishedExample(Object.values(requestBodyContent)[0], components),
    sourceTypes: sourceBodyTypes,
    sourceShape: sourceBodyTypes.join(', ') || '',
    openApiShape: openApiBodyType,
    shapeMismatch: sourceBodyTypes.some(type => expectedOpenApiType(type)?.type === 'array')
      && resolveSchema(openApiBodySchema, components)?.type !== 'array',
    contentTypeConflict: sourceHasMultipart && Object.keys(requestBodyContent).includes('application/json')
  } : null
  endpoint.contractParameters = merged
  endpoint.responseContracts = responseContract(operation, components)
  const contentTypes = new Set(String(endpoint.contentType || '').split(',').map(item => item.trim()).filter(Boolean))
  for (const contentType of Object.keys(requestBodyContent)) contentTypes.add(contentType)
  endpoint.openApiContentTypes = Object.keys(requestBodyContent)
  if (sourceHasMultipart) {
    contentTypes.delete('application/json')
    contentTypes.add('multipart/form-data')
  }
  if (!contentTypes.size && endpoint.httpMethod !== 'GET'
    && endpoint.parameters.some(item => ['query/form', 'form'].includes(item.location))) {
    contentTypes.add('application/x-www-form-urlencoded')
  }
  endpoint.contentType = [...contentTypes].join(', ') || 'query'
  endpoint.contentTypeConflict = Boolean(sourceHasMultipart
    && endpoint.openApiContentTypes.includes('application/json'))
  endpoint.openApiOperationId = operation.operationId || ''
  endpoint.openApiSummary = operation.summary || ''
  return endpoint
}

function parameterSummary(parameter) {
  const flags = [
    parameter.location,
    parameter.name,
    parameter.type,
    parameter.format && parameter.format !== 'undefined' ? parameter.format : '',
    parameter.required ? 'required' : 'optional',
    parameter.defaultValue !== null && parameter.defaultValue !== undefined
      ? `default=${parameter.defaultValue}`
      : '',
    parameter.enum?.length ? `enum=${parameter.enum.join('|')}` : '',
    parameter.mismatch ? `source=${parameter.sourceName}` : '',
    parameter.typeMismatch ? `OpenAPI=${schemaText(parameter.openApiParameter?.schema)}` : '',
    parameter.requiredMismatch ? `OpenAPI=${parameter.openApiParameter.required ? 'required' : 'optional'}` : '',
    !parameter.sourceName && parameter.openApi ? 'OpenAPI-only' : ''
  ].filter(Boolean)
  return flags.join(':')
}

function openApiExample(parameter) {
  if (parameter.example === null || parameter.example === undefined) return '-'
  try {
    return JSON.stringify(parameter.example)
  } catch {
    return String(parameter.example)
  }
}

async function loadOpenApi() {
  if (!runtime) return null
  try {
    const response = await fetch(openApiUrl, { signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.json()
  } catch (error) {
    throw new Error(
      `OpenAPI unavailable: ${error.message}. Use --offline --check for source-only verification.`
    )
  }
}

function openApiOperations(document) {
  if (!document?.paths) return []
  const result = []
  for (const [path, pathItem] of Object.entries(document.paths)) {
    for (const method of ['get', 'post', 'put', 'delete', 'patch', 'head', 'options']) {
      if (!pathItem[method]) continue
      const operation = pathItem[method]
      result.push({
        method: method.toUpperCase(),
        path: canonicalPath(path),
        operationId: operation.operationId || '',
        summary: operation.summary || '',
        tags: operation.tags || [],
        parameters: [...new Map([...(pathItem.parameters || []), ...(operation.parameters || [])]
          .map(parameter => [parameter.$ref || `${parameter.in}:${parameter.name}`, parameter])).values()],
        requestBody: operation.requestBody,
        responses: operation.responses || {}
      })
    }
  }
  return result
}

function markdownTable(headers, rows) {
  const escape = value => String(value ?? '')
    .replaceAll('|', '\\|')
    .replaceAll('\n', '\u0000')
    .replaceAll('<br>', '\u0000')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\u0000', '<br>')
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map(row => `| ${row.map(escape).join(' | ')} |`)
  ].join('\n')
}

function buildViewComponentMap() {
  const result = new Map()
  for (const file of walk(join(uiRoot, 'views'), file => extname(file) === '.tsx')) {
    const relativeView = posix(relative(join(uiRoot, 'views'), file)).replace(/\.tsx$/, '')
    const normalized = /\/index$/i.test(relativeView)
      ? relativeView.replace(/\/index$/i, '')
      : relativeView
    result.set(normalized.replaceAll('/', '-'), file)
  }
  return result
}

function parseParameterFiles(directory, exactFile = '') {
  const files = exactFile
    ? [exactFile]
    : walk(directory, file =>
      extname(file) === '.java'
      && /src[\\/]main[\\/]/.test(file)
      && /Parameters\.java$/.test(file)
    )
  return files.map(file => {
    const source = readFileSync(file, 'utf8')
    const lines = lineTexts(source)
    const fields = []
    let classDepth = 0
    for (const [index, line] of lines.entries()) {
      const depthBefore = classDepth
      classDepth += (line.match(/\{/g) || []).length
      classDepth -= (line.match(/\}/g) || []).length
      const match = depthBefore === 1
        ? line.match(/^\s*(?:(?:private|protected|public)\s+)?(?!static\b)(?:final\s+)?([A-Za-z_$][\w$<>[\], ?.]*)\s+([A-Za-z_$][\w$]*)\s*(?:=.*)?;/)
        : null
      if (!match) continue
      let wireName = match[2]
      for (let previous = index - 1; previous >= 0; previous -= 1) {
        if (!lines[previous].trim()) continue
        const annotation = lines[previous].match(/@JsonProperty\s*\(\s*["']([^"']+)["']\s*\)/)
        if (annotation) wireName = annotation[1]
        break
      }
      fields.push({
        name: match[2],
        wireName,
        type: match[1].trim(),
        line: index + 1
      })
    }
    return {
      file: relativePath(file),
      className: source.match(/\bclass\s+([A-Za-z_$][\w$]*)/)?.[1] || basename(file, '.java'),
      extendsClass: source.match(/\bclass\s+[A-Za-z_$][\w$]*\s+extends\s+([A-Za-z_$][\w$]*)/)?.[1] || '',
      fields
    }
  })
}

function parseTaskPlugins() {
  const taskPluginRoot = join(component, 'dolphinscheduler-task-plugin')
  const modules = readdirSync(taskPluginRoot)
    .filter(name => statSync(join(taskPluginRoot, name)).isDirectory())
    .filter(name => !['dolphinscheduler-task-api', 'dolphinscheduler-task-all'].includes(name))
    .map(name => {
      const directory = join(taskPluginRoot, name)
      const javaFiles = walk(directory, file => extname(file) === '.java')
      let taskType = ''
      const channelFactoryFiles = javaFiles.filter(file => /TaskChannelFactory\.java$/.test(file))
      for (const file of [...channelFactoryFiles, ...javaFiles]) {
        const source = readFileSync(file, 'utf8')
        taskType = source.match(/TASK_TYPE\s*=\s*"([^"]+)"/)?.[1]
          || source.match(/TASK_TYPE\s*=\s*[^;]*?"([^"]+)"/)?.[1]
          || (channelFactoryFiles.includes(file) ? source.match(/NAME\s*=\s*"([^"]+)"/)?.[1] : '')
          || ''
        if (taskType) break
      }
      const type = taskType || name.replace('dolphinscheduler-task-', '').toUpperCase().replaceAll('-', '_')
      const slug = type.toLowerCase().replaceAll('_', '-')
      const taskViewFiles = walk(join(uiRoot, 'views', 'projects', 'task', 'components', 'node', 'tasks'), file =>
        extname(file) === '.ts'
      )
      const taskTypeForm = taskViewFiles.find(file =>
        new RegExp(`taskType\\s*:\\s*['"]${type}['"]`).test(readFileSync(file, 'utf8'))
      )
      const formFile = [
        join(uiRoot, 'views', 'projects', 'task', 'components', 'node', 'tasks', `use-${slug}.ts`),
        join(uiRoot, 'views', 'projects', 'task', 'components', 'node', 'tasks', `use-${slug.replaceAll('-', '')}.ts`)
      ].find(candidate => existsSync(candidate)) || taskTypeForm
      return {
        module: name,
        taskType: type,
        fileCount: javaFiles.length,
        parameterFiles: parseParameterFiles(directory),
        nativeForm: formFile ? relativePath(formFile) : '',
        runtimeStatus: '源码存在，运行未验证'
      }
    })

  const taskApiRoot = join(taskPluginRoot, 'dolphinscheduler-task-api')
  const specialTaskTypes = [
    ['SQL', 'SqlParameters.java'],
    ['SUB_WORKFLOW', 'SubWorkflowParameters.java'],
    ['SWITCH', 'SwitchParameters.java'],
    ['DEPENDENT', 'DependentParameters.java'],
    ['CONDITIONS', 'ConditionsParameters.java']
  ].map(([taskType, fileName]) => {
    const parameterFile = walk(taskApiRoot, file => basename(file) === fileName)[0]
    const formFile = walk(join(uiRoot, 'views', 'projects', 'task', 'components', 'node', 'tasks'), file =>
      extname(file) === '.ts'
      && (
        basename(file) === `use-${taskType.toLowerCase().replaceAll('_', '-')}.ts`
        || new RegExp(`taskType\\s*:\\s*['"]${taskType}['"]`).test(readFileSync(file, 'utf8'))
      )
    )[0]
    return {
      module: 'dolphinscheduler-task-api',
      taskType,
      fileCount: parameterFile ? 1 : 0,
      parameterFiles: parameterFile ? parseParameterFiles(dirname(parameterFile), parameterFile) : [],
      nativeForm: formFile ? relativePath(formFile) : '',
      runtimeStatus: '源码存在，运行未验证'
    }
  })
  for (const task of specialTaskTypes) {
    const plugin = modules.find(item => item.taskType === task.taskType)
    if (!plugin) {
      modules.push(task)
      continue
    }
    plugin.parameterFiles.push(...task.parameterFiles)
    plugin.nativeForm ||= task.nativeForm
  }
  return modules.sort((left, right) => left.taskType.localeCompare(right.taskType))
}

function routeMetadata(route) {
  const path = route.path || ''
  const metadata = {
    priority: 'P1',
    actions: [],
    apiScope: [],
    target: '待后续 Change',
    current: '原生页面存在，自研待实现'
  }
  if (path === '/projects/list' || path === '/projects') {
    Object.assign(metadata, {
      priority: 'P0',
      actions: ['分页查询', '搜索', '新建项目', '编辑项目', '删除项目', '授权用户'],
      apiScope: ['ProjectController'],
      target: '/data-development/scheduler/projects'
    })
  } else if (path.endsWith('/workflow-definition')) {
    Object.assign(metadata, {
      priority: 'P0',
      actions: ['分页查询', '搜索', '创建', '编辑', '删除', '批量操作', '复制/移动', '上线/下线', '版本历史', '查看 DAG'],
      apiScope: ['WorkflowDefinitionController', 'ExecutorController'],
      target: '/data-development/scheduler/workflows'
    })
  } else if (path.includes('/workflow/relation')) {
    Object.assign(metadata, {
      priority: 'P1',
      actions: ['查看依赖关系', '工作流关系图'],
      apiScope: ['WorkflowLineageController'],
      target: '/data-development/scheduler/lineage'
    })
  } else if (path.includes('/workflow/timings') || path.includes('/workflow-definition/timing/')) {
    Object.assign(metadata, {
      priority: 'P0',
      actions: ['查询调度', '创建调度', '编辑调度', '预览 Cron', '上线', '下线', '删除调度'],
      apiScope: ['SchedulerController'],
      target: '/data-development/scheduler/schedules'
    })
  } else if (path.includes('/workflow-definition/tree/')) {
    Object.assign(metadata, {
      actions: ['查看工作流历史运行树'],
      apiScope: ['WorkflowDefinitionController'],
      target: '/data-development/scheduler/workflows'
    })
  } else if (path.includes('/workflow/instances')) {
    Object.assign(metadata, {
      priority: 'P0',
      actions: ['查询实例', '筛选状态', '查看 DAG', '查看变量', '重跑', '恢复', '暂停', '停止', '删除', '甘特图'],
      apiScope: ['WorkflowInstanceController', 'ExecutorController'],
      target: '/data-development/scheduler/instances'
    })
  } else if (path.includes('/task/instances')) {
    Object.assign(metadata, {
      priority: 'P0',
      actions: ['查询任务实例', '筛选任务类型/状态', '查看详情', '强制成功', '停止', '查看日志'],
      apiScope: ['TaskInstanceController', 'LoggerController'],
      target: '/data-development/scheduler/task-instances'
    })
  } else if (path.includes('/workflow/definitions')) {
    Object.assign(metadata, {
      priority: 'P0',
      actions: ['DAG 编辑', '任务配置', '全局参数', '保存', '校验', '上线', '运行', '导入/导出'],
      apiScope: ['WorkflowDefinitionController', 'TaskDefinitionController', 'ExecutorController'],
      target: '/data-development/scheduler/workflow-editor'
    })
  } else if (path.startsWith('/resource')) {
    Object.assign(metadata, {
      priority: 'P1',
      actions: ['目录浏览', '上传', '下载', '预览', '编辑文本', '重命名', '删除', '任务组配置'],
      apiScope: ['ResourcesController', 'TaskGroupController'],
      target: '/data-development/scheduler/resources'
    })
  } else if (path.startsWith('/datasource')) {
    Object.assign(metadata, {
      priority: 'P1',
      actions: ['数据源列表', '新增', '编辑', '删除', '连接测试', '查看库表字段', '用户授权'],
      apiScope: ['DataSourceController', 'UsersController'],
      target: '/data-development/scheduler/datasources'
    })
  } else if (path.startsWith('/monitor')) {
    Object.assign(metadata, {
      priority: 'P2',
      actions: ['Master/Worker/Alert/DB 状态', '统计查询', '审计日志'],
      apiScope: ['MonitorController', 'AuditLogController'],
      target: '/data-development/scheduler/monitor'
    })
  } else if (path.startsWith('/security')) {
    Object.assign(metadata, {
      priority: 'P1',
      actions: ['用户管理', '租户管理', 'Worker Group', '队列', '环境', '集群', 'Token', '告警组/实例', 'Namespace'],
      apiScope: ['UsersController', 'TenantController', 'WorkerGroupController', 'QueueController', 'EnvironmentController', 'ClusterController', 'AccessTokenController', 'AlertGroupController', 'AlertPluginInstanceController', 'K8sNamespaceController'],
      target: '/data-development/scheduler/security'
    })
  } else if (path === '/login' || path === '/password' || path === '/profile') {
    Object.assign(metadata, {
      priority: 'P2',
      actions: ['登录/密码/用户信息由统一身份处理'],
      apiScope: ['LoginController', 'UsersController'],
      target: '保留若依/Keycloak 认证入口'
    })
  }
  return metadata
}

function routeArea(route) {
  const path = route.path || ''
  if (path.startsWith('/projects')) return '项目与工作流'
  if (path.startsWith('/resource')) return '资源中心'
  if (path.startsWith('/datasource')) return '数据源'
  if (path.startsWith('/monitor')) return '监控'
  if (path.startsWith('/security')) return '安全与告警'
  if (path.startsWith('/ui-setting')) return '界面设置'
  return '基础页面'
}

function generateMarkdown(data, directory) {
  const targetPageByController = {
    ProjectController: '/data-development/scheduler/projects',
    ProjectParameterController: '/data-development/scheduler/projects/:projectCode/parameters',
    ProjectPreferenceController: '/data-development/scheduler/projects/:projectCode/preferences',
    ProjectWorkerGroupController: '/data-development/scheduler/projects/:projectCode/worker-groups',
    WorkflowDefinitionController: '/data-development/scheduler/workflows',
    WorkflowInstanceController: '/data-development/scheduler/instances',
    WorkflowLineageController: '/data-development/scheduler/lineage',
    ExecutorController: '/data-development/scheduler/execution',
    TaskDefinitionController: '/data-development/scheduler/task-definitions',
    TaskInstanceController: '/data-development/scheduler/task-instances',
    SchedulerController: '/data-development/scheduler/schedules',
    ResourcesController: '/data-development/scheduler/resources',
    DataSourceController: '/data-development/scheduler/datasources',
    UsersController: '/data-development/scheduler/security/users',
    AccessTokenController: '/data-development/scheduler/security/tokens',
    AlertGroupController: '/data-development/scheduler/alerts/groups',
    AlertPluginInstanceController: '/data-development/scheduler/alerts/instances',
    WorkerGroupController: '/data-development/scheduler/security/worker-groups',
    TenantController: '/data-development/scheduler/security/tenants',
    EnvironmentController: '/data-development/scheduler/security/environments',
    ClusterController: '/data-development/scheduler/security/clusters',
    QueueController: '/data-development/scheduler/security/queues',
    K8sNamespaceController: '/data-development/scheduler/security/namespaces',
    TaskGroupController: '/data-development/scheduler/task-groups',
    MonitorController: '/data-development/scheduler/monitor',
    AuditLogController: '/data-development/scheduler/monitor/audit',
    LoggerController: '/data-development/scheduler/task-instances/:id/logs'
  }
  const endpointRows = data.endpoints.map(endpoint => {
    const externalParameters = (endpoint.contractParameters || endpoint.parameters)
      .filter(item => !item.internal)
    const internalParameters = (endpoint.contractParameters || endpoint.parameters)
      .filter(item => item.internal)
    const nativeCalls = endpoint.nativeUiCalls || []
    const responseExamples = (endpoint.responseContracts || [])
      .filter(item => item.example !== null && item.example !== undefined)
      .map(item => `${item.status}: ${JSON.stringify(item.example)}`)
    const businessError = [
      endpoint.businessError || '-',
      ...(endpoint.businessErrorCodes || []).map(item => `${item.name}=${item.code}`)
    ].join('<br>')
    const contentTypeText = endpoint.contentTypeConflict
      ? `${endpoint.contentType}<br>raw OpenAPI=${endpoint.openApiContentTypes.join(', ')}（源码 MultipartFile 需要 multipart/form-data）`
      : endpoint.contentType
    const classification = endpoint.deprecated
      ? 'D'
      : nativeCalls.some(call => call.usedInViews.length)
        ? 'A'
        : 'B'
    return [
      classification,
      endpoint.openApiSummary || endpoint.openApiOperationId || endpoint.javaMethod,
      `${endpoint.controller}.${endpoint.javaMethod}`,
      `${endpoint.file}:${endpoint.line}`,
      `${endpoint.httpMethod} ${endpoint.path}`,
      contentTypeText,
      externalParameters.map(parameterSummary).join('<br>') || '-',
      internalParameters.map(item => `${item.location}:${item.sourceName}:${item.sourceType}`).join('<br>') || '-',
      endpoint.requestBody
        ? `${endpoint.requestBody.required ? 'required' : 'optional'}<br>${Object.entries(endpoint.requestBody.schemas).map(([key, value]) => `${key}: ${value}`).join('<br>')}${endpoint.requestBody.example !== null && endpoint.requestBody.example !== undefined ? `<br>example=${JSON.stringify(endpoint.requestBody.example)}` : ''}${endpoint.requestBody.sourceShape ? `<br>source=${endpoint.requestBody.sourceShape}` : ''}${endpoint.requestBody.shapeMismatch ? '<br>shape-mismatch' : ''}`
        : '-',
      [endpoint.responseType, ...(endpoint.responseContracts || []).map(item => `${item.status}: ${item.schema}`)].filter(Boolean).join('<br>'),
      responseExamples.join('<br>') || '-（OpenAPI 未提供示例）',
      businessError,
      endpoint.requiresSession
        ? '需登录；原生 UI 使用 sessionId/HttpSession'
        : '公开/认证流程接口',
      [endpoint.permission, ...endpoint.serviceImplementations.flatMap(item => item.checks.map(check =>
        `${item.file}:${check.line} ${check.source}`))].filter(Boolean).join('<br>') || '未提取到直接权限检查，需追踪委托调用',
      endpoint.path.includes('{projectCode}')
        ? 'projectCode 项目资源归属'
        : '无项目路径；按 Service 校验全局资源',
      nativeCalls.length
        ? nativeCalls.map(item => `${item.name} (${item.file}:${item.line})${item.usedInViews.length ? '' : '，调用页待确认'}`).join('<br>')
        : '-',
      endpoint.serviceCalls.length ? endpoint.serviceCalls.map(call => {
        const evidence = endpoint.serviceImplementations.filter(item => item.call === call)
        return evidence.length ? `${call} (${evidence.map(item => `${item.file}:${item.line}`).join(', ')})` : `${call}（待确认实现）`
      }).join('<br>') : '未提取到直接 Service 调用',
      endpoint.sideEffect ? '有副作用或按写操作管理' : '读取',
      endpoint.runtimeOpenApiMatched ? 'OpenAPI Method/Path matched' : 'OpenAPI missing',
      endpoint.runtimeBusinessVerified ? 'RUNTIME_VERIFIED（见运行验证记录）' : '待真实运行验证',
      targetPageByController[endpoint.controller] || '待后续 Change'
    ]
  })
  writeFileSync(join(directory, 'API-INVENTORY.md'), `# DolphinScheduler API 契约清单\n\n` +
    `- 版本：${data.version}\n` +
    `- 源码 Commit（版本清单）：${data.manifestCommit}\n` +
    `- OpenAPI：${data.openApi ? `${data.openApi.info.title} ${data.openApi.info.version}` : '运行环境不可用'}\n` +
    `- 生成命令：\`node dev/dolphinscheduler-audit.mjs\`\n\n` +
    `## 统计\n\n` +
    markdownTable(['指标', '数量'], [
      ['Controller', data.controllers.length],
      ['源码接口', data.endpoints.length],
      ['OpenAPI Path', data.openApiPathCount],
      ['OpenAPI Operation', data.openApiOperationCount],
      ['源码与 OpenAPI 匹配', data.matchedOpenApi],
      ['源码未在 OpenAPI 出现', data.sourceOnly.length],
      ['OpenAPI 未在源码找到', data.openApiOnly.length],
      ['原生 UI Service 函数', data.serviceFunctions.length],
      ['已映射到 Controller 的 Service 函数', data.matchedServiceFunctions],
      ['未映射到 Controller 的 Service 函数', data.unmatchedServiceFunctions.length],
      ['已找到 UI 调用位置的 Controller 接口', data.endpoints.filter(item => item.nativeUiCalls?.some(call => call.usedInViews.length)).length],
      ['尚无直接 UI 调用证据的 Controller 接口', data.endpoints.filter(item => !item.nativeUiCalls?.some(call => call.usedInViews.length)).length],
      ['原生 UI 路由', data.routes.length],
      ['任务插件/逻辑任务', data.taskPlugins.length],
      ['源码/OpenAPI 参数差异', data.parameterMismatches.length]
    ]) + '\n\n' +
    `## 状态说明\n\n` +
    `- \`SOURCE_VERIFIED\`：已从 Controller 源码提取 Mapping 和参数。\n` +
    `- \`UI_VERIFIED\`：原生 UI service 和页面调用已确认。\n` +
    `- \`RUNTIME_VERIFIED\`：真实运行接口已调用并验证业务结果。\n` +
    `- \`DEPRECATED\`：源码标记废弃。\n` +
    `- \`UNSUPPORTED\`：锁定版本不支持。\n` +
    `- \`BLOCKED\`：存在明确技术阻断。\n\n` +
    `### 分类\n\n` +
    `- A：源码存在且已找到原生 UI Service 调用。\n` +
    `- B：源码存在，但未找到明确的原生 UI Service 调用。\n` +
    `- C：前端 Service 调用未找到对应后端 Operation，见 \`UI-SERVICE-INVENTORY.md\`。\n` +
    `- D：源码标记废弃。\n` +
    `- E：锁定版本不支持，当前清单不虚构此类能力。\n\n` +
    `> OpenAPI matched 表示运行文档与源码的方法和路径一致。\`RUNTIME_VERIFIED\` 记录已执行的只读请求，覆盖范围见 [运行验证记录](./RUNTIME-VERIFICATION.md)。\n\n` +
    `## 字段约束\n\n` +
    `- 参数名、Java 类型、必填性和默认值来自 Spring 源码绑定。OpenAPI 的完整参数 Schema 和差异单独保存在 JSON 中。仅 OpenAPI 声明的字段标为 \`OpenAPI-only\`。\n` +
    `- 项目中 Java \`Long\` 编码在后续 BFF 和 TypeScript 契约中必须使用字符串；OpenAPI 的 \`int64\` 只是 Java 类型信息，不得据此转换为 JavaScript Number。\n` +
    `- 原生分页见 \`api/utils/PageInfo.java\`。\`Result.data\` 内含 \`totalList\`、\`total\`、\`pageSize\`、\`currentPage\`、\`totalPage\`，通用成功码为 \`0\`。对仅声明泛型 \`Result\` 的 Operation，应沿 Service 核对 \`data\` 的具体模型。\n` +
    `- 运行 OpenAPI 未提供示例时，本清单不生成伪造示例。\n\n` +
    `## 全量接口\n\n` +
    markdownTable([
      '分类', '功能', 'Controller.Java 方法', '源码', 'Method/Path', 'Content-Type',
      '请求参数（wire/类型/必填/默认/枚举）', '会话/内部参数', 'RequestBody', '响应',
      '响应示例（仅 OpenAPI）', '业务错误', '认证', '权限', '工作空间', '原生 UI 调用', '后端实现',
      '副作用', 'OpenAPI', '真实业务验证', '自研页面'
    ], endpointRows) + '\n', 'utf8')

  const controllerRows = data.controllers.map(controller => [
    controller.className,
    controller.file,
    controller.endpoints.length,
    controller.endpoints.filter(item => item.runtimeOpenApiMatched).length,
    controller.endpoints.filter(item => item.deprecated).length,
    controller.endpoints.filter(item => item.nativeUiCalls?.some(call => call.usedInViews.length)).length,
    controller.endpoints.filter(item => item.sideEffect).length
  ])
  writeFileSync(join(directory, 'CONTROLLER-COVERAGE.md'), `# DolphinScheduler Controller 覆盖矩阵\n\n` +
    markdownTable(['Controller', '源码文件', '接口数', 'OpenAPI 匹配', '废弃', '原生 UI 调用', '有副作用'], controllerRows) +
    '\n\n## 源码存在但 OpenAPI 未出现\n\n' +
    markdownTable(['Method', 'Path', 'Controller'], data.sourceOnly.map(item => [
      item.method, item.path, item.controller
    ])) +
    '\n\n## OpenAPI 存在但源码未找到\n\n' +
    markdownTable(['Method', 'Path', 'Operation ID'], data.openApiOnly.map(item => [
      item.method, item.path, item.operationId
    ])) + '\n', 'utf8')

  const serviceRows = data.serviceFunctions.map(item => [
    item.matchedEndpoints.length ? (item.usedInViews.length ? 'A' : 'B') : item.usedInViews.length ? 'BLOCKED' : 'D',
    item.module,
    item.name,
    item.method,
    item.url,
    `${item.file}:${item.line}`,
    item.matchedEndpoints.length ? item.matchedEndpoints.map(endpoint => `${endpoint.controller}.${endpoint.javaMethod}`).join('<br>') : 'UNMATCHED',
    item.usedInViews.length,
    item.usedInViews.join('<br>') || '-'
  ])
  writeFileSync(join(directory, 'UI-SERVICE-INVENTORY.md'), `# DolphinScheduler 原生 UI Service 清单\n\n` +
    `> 本清单按 Service 模块、导入符号及静态引用匹配。动态 URL 和间接调用需人工复核。未映射项的源码结论见契约差异。\n\n` +
    markdownTable([
      '分类', 'Module', 'Function', 'Method', 'URL', 'Source', 'Controller Operation', 'View references', 'Referenced pages'
    ], serviceRows) + '\n', 'utf8')

  const mismatchRows = data.parameterMismatches.map(item => [
    `${item.method} ${item.path}`,
    item.controller,
    item.parameter,
    item.location,
    item.sourceName,
    item.wireName,
    item.openApi ? 'OpenAPI 已确认' : '仅源码',
    item.note
  ])
  writeFileSync(join(directory, 'CONTRACT-MISMATCHES.md'), `# DolphinScheduler 源码与 OpenAPI 契约差异\n\n` +
    `本文件只记录可复核差异，不把解析失败自动当作产品缺陷。\n\n` +
    markdownTable([
      'Operation', 'Controller', '参数', '位置', '源码名', 'Wire 名', '证据', '说明'
    ], mismatchRows) +
    '\n\n## 未映射的 UI Service\n\n' +
    markdownTable(['Module', 'Function', 'Method', 'URL', '源码'], data.unmatchedServiceFunctions.map(item => [
      item.module, item.name, item.method || '-', item.url || '-', `${item.file}:${item.line}`
    ])) +
    '\n\n- `queryDynamicTaskResource` 由动态 DAG 表单实际调用，URL 来自任务类型返回的 `task.json` 路径。它没有固定 Controller Operation，需验证部署静态资源及路径范围。\n' +
    '- `task-definition.save` 声明了 `POST /projects/{projectCode}/task-definition`。锁定版本的 TaskDefinitionController 没有根路径 POST，原生页面在工作流保存时提交任务定义。全局未找到对该函数的调用。\n' +
    '- `users.grantResource` 声明了 `POST /users/grant-file`。锁定 Controller 和 OpenAPI 均未提供此路径，全局未找到对该函数的调用。\n' +
    '\n\n## Multipart 与 OpenAPI 差异\n\n' +
    markdownTable(['Operation', 'Controller', '有效 Content-Type', '原始 OpenAPI', '原因'], data.contentTypeMismatches.map(item => [
      `${item.method} ${item.path}`,
      item.controller,
      item.effective,
      item.rawOpenApi,
      item.reason
    ])) +
    '\n\n## RequestBody 形状差异\n\n' +
    markdownTable(['Operation', 'Controller', '源码形状', 'OpenAPI 形状'], data.requestBodyMismatches.map(item => [
      `${item.method} ${item.path}`,
      item.controller,
      item.sourceShape,
      item.openApiShape
    ])) +
    '\n\n## OpenAPI-only Operations\n\n' +
    markdownTable(['Method', 'Path', 'Operation ID'], data.openApiOnly.map(item => [
      item.method, item.path, item.operationId
    ])) + '\n', 'utf8')

  const featureRows = data.routes.map(route => {
    const metadata = routeMetadata(route)
    const seenOperations = [...new Set((route.relatedServiceFunctions || []).flatMap(service => service.matchedEndpoints))]
    const apiScope = [...new Set(seenOperations.map(endpoint => endpoint.controller))]
    return [
      routeArea(route),
      route.title || route.name,
      route.path,
      route.component || '-',
      route.viewFile || '-',
      metadata.actions.join('；') || '-',
      (apiScope.length ? apiScope : metadata.apiScope).join('<br>') || '-',
      route.relatedServiceFunctions?.length
        ? route.relatedServiceFunctions.map(item => item.name).join('<br>')
        : '-',
      metadata.priority,
      route.auth.length ? route.auth.join(', ') : '无路由角色限制',
      route.path === '/projects/list' ? '若依提供独立只读查询，运行阻断' : route.viewFile ? metadata.current : '原生布局入口',
      metadata.target,
      route.path === '/projects/list' ? '原生项目只读通过，门户上游 401' : '待后续 Change'
    ]
  })
  const interactionSections = data.routes.filter(route => route.actionEvidence?.length).map(route =>
    `### ${route.path}\n\n` + markdownTable(['源码位置', '原生事件或容器'], route.actionEvidence.map(item => [
      `${item.file}:${item.line}`, item.source
    ])))
  writeFileSync(join(directory, 'FEATURE-MATRIX.md'), `# DolphinScheduler 原生功能覆盖矩阵\n\n` +
    `本矩阵覆盖锁定源码中的 ${data.routes.length} 个路由。相关 UI Service 沿页面的静态导入关系提取。主要操作按功能域汇总，弹窗、抽屉和条件操作的具体绑定仍需逐页复核。\n\n` +
    `> 大编码兼容阻断：原生工作流详情/创建页当前使用 \`Number(route.params.projectCode)\` 和 \`Number(route.params.code)\`。超过 JavaScript 安全整数范围的项目/工作流不能在原生页面完成无损往返，必须修复原生路由传参或将该验收项标记为 \`BLOCKED\`。\n\n` +
    markdownTable([
      '菜单/功能域', '页面标题', '原生路由', '原生组件', '页面源码', '主要操作', 'API 范围',
      '相关 UI Service', '优先级', '原生路由角色', '当前状态', '若依目标路由', '验收状态'
    ], featureRows) + '\n\n## 原生交互源码索引\n\n' +
    '索引列出页面及其专有子组件中可静态定位的点击、确认、菜单选择、表单字段、弹窗和抽屉。运行时可见条件及共享组件内的行为仍需结合调用页复核。\n\n' +
    interactionSections.join('\n\n') + '\n', 'utf8')

  const taskPluginRows = data.taskPlugins.map(plugin => [
    plugin.taskType,
    plugin.module,
    plugin.parameterFiles.map(file => `${file.className}${file.extendsClass ? ` extends ${file.extendsClass}` : ''}`).join('<br>') || '-',
    plugin.parameterFiles.flatMap(file => file.fields.map(field => `${field.wireName}:${field.type}`)).join('<br>') || '-',
    plugin.nativeForm || '-',
    plugin.runtimeStatus
  ])
  writeFileSync(join(directory, 'TASK-PLUGIN-INVENTORY.md'), `# DolphinScheduler 任务插件与逻辑任务清单\n\n` +
    `公共字段来自任务参数基类：\`localParams\`（局部参数）和 \`varPool\`（变量池）。下列字段由实际源码参数类提取；运行可用性没有通过真实 Worker 任务验证时不得标记为可用。\n\n` +
    markdownTable([
      'taskType', '源码模块', '参数类', '源码字段（wire:type）', '原生表单入口', '运行状态'
    ], taskPluginRows) + '\n', 'utf8')

  writeFileSync(join(directory, 'AUDIT-SUMMARY.md'), `# DolphinScheduler ${data.version} 审计摘要\n\n` +
    markdownTable(['指标', '结果'], [
      ['Controller', data.controllers.length],
      ['源码 HTTP Operation', data.endpoints.length],
      ['OpenAPI HTTP Operation', data.openApiOperationCount],
      ['Method/Path 匹配', `${data.matchedOpenApi}/${data.endpoints.length}`],
      ['原生 UI Service 函数', data.serviceFunctions.length],
      ['UI Service 已映射', data.matchedServiceFunctions],
      ['UI Service 未映射', data.unmatchedServiceFunctions.length],
      ['原生路由', data.routes.length],
      ['任务插件/逻辑任务', data.taskPlugins.length],
      ['参数契约差异', data.parameterMismatches.length],
      ['真实只读调用验证', data.endpoints.filter(endpoint => endpoint.runtimeBusinessVerified).length]
    ]) +
    '\n\n## 结论\n\n' +
    '- 当前完成源码接口、运行 OpenAPI Method/Path 和原生 UI 静态关系审计。\n' +
    '- 当前未证明 238 个接口均已完成鉴权业务调用；后续 Change 必须使用专用测试项目逐项升级状态。\n' +
    '- 自研前端尚未实现，不能把本审计结果视为 DolphinScheduler 功能迁移完成。\n', 'utf8')
}

async function main() {
  const manifest = JSON.parse(readFileSync(join(root, 'components', 'versions.json'), 'utf8')).dolphinscheduler
  const pom = readFileSync(join(component, 'pom.xml'), 'utf8')
  const pomVersion = pom.replace(/<parent>[\s\S]*?<\/parent>/, '').match(/<version>([^<]+)<\/version>/)?.[1]
  assert.equal(pomVersion, manifest.tag, 'DolphinScheduler POM version differs from component lock')
  assert.ok(existsSync(controllerRoot), `Controller directory not found: ${controllerRoot}`)
  const controllers = walk(controllerRoot, file => extname(file) === '.java')
    .map(parseController)
    .sort((left, right) => left.className.localeCompare(right.className))
  const endpoints = controllers.flatMap(controller => controller.endpoints)
  resolveServiceImplementations(endpoints)
  const statusFile = join(apiRoot, 'enums', 'Status.java')
  const statusCodes = new Map()
  if (existsSync(statusFile)) {
    for (const match of readFileSync(statusFile, 'utf8').matchAll(/^\s*([A-Z][A-Z0-9_]+)\((\d+),/gm)) {
      statusCodes.set(match[1], Number(match[2]))
    }
  }
  for (const endpoint of endpoints) {
    const names = (endpoint.businessError || '')
      .split(/[,\s|]+/)
      .map(item => item.replace(/^Status\./, ''))
      .filter(Boolean)
    endpoint.businessErrorCodes = names
      .map(name => ({ name, code: statusCodes.get(name) ?? null }))
      .filter(item => item.code !== null)
  }

  const serviceFiles = walk(join(uiRoot, 'service', 'modules'), file => basename(file) === 'index.ts')
  const serviceFunctions = serviceFiles.flatMap(parseService)
  const uiConsumerFiles = ['views', 'components', 'store', 'hooks', 'utils'].flatMap(directory =>
    walk(join(uiRoot, directory), file => ['.vue', '.ts', '.tsx'].includes(extname(file))))
  const byServiceImport = new Map(serviceFunctions.map(item => [`${item.module.replace(/\/index\.ts$/, '')}/${item.name}`, item]))
  for (const service of serviceFunctions) service.usedInViews = []
  const uiSources = new Map(uiConsumerFiles.map(file => [relativePath(file), readFileSync(file, 'utf8')]))
  for (const [file, source] of uiSources) {
    const body = source.replace(/import\s*\{[^}]+}\s*from\s*['"][^'"]+['"]/g, '')
    for (const [, names, modulePath] of source.matchAll(/import\s*\{([^}]+)}\s*from\s*['"]@\/service\/modules\/([^'"]+)['"]/g)) {
      const module = modulePath.replace(/\/index(?:\.ts)?$/, '')
      for (const entry of names.split(',')) {
        const [name, localName = name] = entry.trim().split(/\s+as\s+/)
        const service = byServiceImport.get(`${module}/${name}`)
        if (service && new RegExp(`\\b${escapeRegExp(localName)}\\s*(?:\\(|[,}])`).test(body)) {
          if (!service.usedInViews.includes(file)) service.usedInViews.push(file)
        }
      }
    }
  }

  const routeFiles = walk(join(uiRoot, 'router'), file => extname(file) === '.ts')
  const routes = routeFiles.flatMap(parseRoutes)
  const viewComponentMap = buildViewComponentMap()
  for (const route of routes) {
    const component = route.component || ''
    route.viewFile = viewComponentMap.has(component)
      ? relativePath(viewComponentMap.get(component))
      : ''
  }
  const uiDependencies = new Map()
  for (const [file, source] of uiSources) {
    const imports = [...source.matchAll(/\b(?:from\s*|import\s*\(\s*)['"]((?:@\/|\.{1,2}\/)[^'"]+)['"]/g)]
    uiDependencies.set(file, imports.map(([, specifier]) => {
      const path = specifier.startsWith('@/') ? join(uiRoot, specifier.slice(2)) : join(root, dirname(file), specifier)
      return [path, ...['ts', 'tsx', 'vue'].flatMap(extension => [`${path}.${extension}`, join(path, `index.${extension}`)])]
        .map(relativePath).find(candidate => uiSources.has(candidate))
    }).filter(Boolean))
  }

  const taskPlugins = parseTaskPlugins()

  const openApi = await loadOpenApi()
  const operations = openApiOperations(openApi)
  if (runtime) {
    assert.match(openApi?.openapi || '', /^3\./, 'Expected an OpenAPI 3 document')
    assert.equal(openApi.info?.version, manifest.tag, 'Running DolphinScheduler version differs from component lock')
    assert.ok(operations.length, 'The running OpenAPI document has no HTTP operations')
  }
  const runtimeMap = new Map(operations.map(item => [`${item.method} ${canonicalPath(item.path)}`, item]))
  const components = openApi?.components?.schemas || {}
  const sourceKeys = new Set()
  for (const endpoint of endpoints) {
    const key = `${endpoint.httpMethod} ${canonicalPath(endpoint.path)}`
    sourceKeys.add(key)
    const operation = runtimeMap.get(key)
    endpoint.runtimeOpenApiMatched = Boolean(operation)
    endpoint.runtimeBusinessVerified = Boolean(operation && verifiedReads.has(key)
      && manifest.commit === 'a190201acffa03d199d4ca216288734a6513de3d')
    mergeEndpointContract(endpoint, operation, components)
  }
  const sourceOnly = endpoints
    .filter(endpoint => !endpoint.runtimeOpenApiMatched)
    .map(endpoint => ({
      method: endpoint.httpMethod,
      path: endpoint.path,
      controller: endpoint.controller
    }))
  const openApiOnly = operations.filter(item => !sourceKeys.has(`${item.method} ${canonicalPath(item.path)}`))
  if (runtime) {
    assert.ok(!sourceOnly.length && !openApiOnly.length && runtimeMap.size === operations.length,
      `OpenAPI operation mismatch: ${sourceOnly.length} source-only, ${openApiOnly.length} OpenAPI-only, ${operations.length - runtimeMap.size} duplicate`)
  }
  const endpointByTemplate = new Map()
  for (const endpoint of endpoints) {
    const key = `${endpoint.httpMethod} ${templatePath(endpoint.path)}`
    if (!endpointByTemplate.has(key)) endpointByTemplate.set(key, [])
    endpointByTemplate.get(key).push(endpoint)
  }
  for (const service of serviceFunctions) {
    const key = `${service.method} ${templatePath(service.url)}`
    service.matchedEndpoints = service.method
      ? (endpointByTemplate.get(key) || [])
      : []
    for (const endpoint of service.matchedEndpoints) {
      endpoint.nativeUiCalls = endpoint.nativeUiCalls || []
      endpoint.nativeUiCalls.push({
        module: service.module,
        name: service.name,
        method: service.method,
        url: service.url,
        file: service.file,
        line: service.line,
        usedInViews: service.usedInViews
      })
    }
  }
  const matchedServiceFunctions = serviceFunctions.filter(item => item.matchedEndpoints.length > 0)
  const unmatchedServiceFunctions = serviceFunctions.filter(item => item.matchedEndpoints.length === 0)
  for (const route of routes) {
    if (!route.viewFile) {
      route.relatedServiceFunctions = []
      continue
    }
    const reachable = new Set([route.viewFile])
    for (const file of reachable) {
      for (const dependency of uiDependencies.get(file) || []) reachable.add(dependency)
    }
    route.relatedServiceFunctions = serviceFunctions.filter(service =>
      service.usedInViews.some(view => reachable.has(view))
    )
    const ownDirectory = `${posix(dirname(route.viewFile))}/`
    route.actionEvidence = [...reachable].filter(file => file.startsWith(ownDirectory)).flatMap(file => {
      const lines = lineTexts(uiSources.get(file) || '')
      return lines.flatMap((line, index) => /\bon(?:Click|PositiveClick|Confirm|Submit|Select)\s*[:=]|<[\w.]*?(?:Modal|Drawer|Dialog|NFormItem)\b/.test(line)
        ? [{ file, line: index + 1, source: line.trim() }] : [])
    })
  }
  const parameterMismatches = []
  for (const endpoint of endpoints) {
    for (const parameter of endpoint.contractParameters || []) {
      if (parameter.internal) continue
      const nameMismatch = Boolean(parameter.mismatch)
      const changedType = Boolean(parameter.typeMismatch)
      const changedRequired = Boolean(parameter.requiredMismatch)
      if (!nameMismatch && !changedType && !changedRequired && parameter.sourceName) continue
      const reasons = []
      if (nameMismatch && parameter.sourceName) {
        reasons.push('源码 Java 参数名与运行 OpenAPI wire name 不同')
      }
      if (changedType) {
        reasons.push(`源码类型 ${parameter.sourceType} 与 OpenAPI ${schemaText(parameter.openApiParameter.schema)} 不同`)
      }
      if (changedRequired) {
        reasons.push('源码 required 与 OpenAPI required 不同')
      }
      if (!parameter.sourceName) {
        reasons.unshift('运行 OpenAPI 存在源码解析未覆盖的外部参数')
      }
      parameterMismatches.push({
        method: endpoint.httpMethod,
        path: endpoint.path,
        controller: `${endpoint.controller}.${endpoint.javaMethod}`,
        parameter: parameter.name,
        location: parameter.location,
        sourceName: parameter.sourceName || '-',
        wireName: parameter.wireName || parameter.name,
        openApi: parameter.openApi,
        note: reasons.join('; ')
      })
    }
  }
  const duplicatePaths = [...new Set(endpoints
    .map(endpoint => `${endpoint.httpMethod} ${endpoint.path}`)
    .filter((key, index, all) => all.indexOf(key) !== index))]
  const contentTypeMismatches = endpoints
    .filter(endpoint => endpoint.contentTypeConflict)
    .map(endpoint => ({
      method: endpoint.httpMethod,
      path: endpoint.path,
      controller: `${endpoint.controller}.${endpoint.javaMethod}`,
      effective: endpoint.contentType,
      rawOpenApi: endpoint.openApiContentTypes.join(', '),
      reason: '源码 MultipartFile/RequestPart 需要 multipart/form-data'
    }))
  const requestBodyMismatches = endpoints
    .filter(endpoint => endpoint.requestBody?.shapeMismatch)
    .map(endpoint => ({
      method: endpoint.httpMethod,
      path: endpoint.path,
      controller: `${endpoint.controller}.${endpoint.javaMethod}`,
      sourceShape: endpoint.requestBody.sourceShape,
      openApiShape: endpoint.requestBody.openApiShape
    }))
  const longSchemas = Object.entries(components).flatMap(([schemaName, schema]) =>
    Object.entries(schema?.properties || {})
      .filter(([, property]) => property.format === 'int64')
      .map(([propertyName]) => ({
        schema: schemaName,
        property: propertyName,
        format: 'int64'
      }))
  )

  const data = {
    version: manifest.tag,
    manifestCommit: manifest.commit,
    rootCommit: '3a55971799f0aada838cbc886468986ed8c30995',
    openApi,
    openApiPathCount: openApi ? Object.keys(openApi.paths || {}).length : 0,
    openApiOperationCount: operations.length,
    matchedOpenApi: endpoints.filter(endpoint => endpoint.runtimeOpenApiMatched).length,
    controllers,
    endpoints,
    serviceFunctions,
    matchedServiceFunctions: matchedServiceFunctions.length,
    unmatchedServiceFunctions,
    routes,
    taskPlugins,
    sourceOnly,
    openApiOnly,
    parameterMismatches,
    contentTypeMismatches,
    requestBodyMismatches,
    duplicatePaths,
    longSchemas
  }

  if (!checkOnly) {
    mkdirSync(docsRoot, { recursive: true })
    const staging = mkdtempSync(join(docsRoot, '.audit-stage-'))
    try {
      generateMarkdown(data, staging)
      writeFileSync(join(staging, 'audit-data.json'), `${JSON.stringify(data, null, 2)}\n`, 'utf8')
      writeFileSync(join(staging, 'VERSION.md'), `# DolphinScheduler 版本锁定\n\n` +
        `- 上游仓库：${manifest.repository}\n` +
        `- 锁定版本：${manifest.tag}\n` +
        `- 版本清单 Commit：${manifest.commit}\n` +
        `- 门户审计基线 Commit：${data.rootCommit}\n` +
        `- 源码目录：components/dolphinscheduler\n` +
        `- 源码目录嵌套 \`.git\`：${existsSync(join(component, '.git')) ? '存在' : '不存在，Commit 追溯依赖 components/versions.json'}\n` +
        `- 源码根 POM 版本：${pomVersion}（已核对）\n` +
        `- 运行 OpenAPI：${openApi?.info?.title || '不可用'} ${openApi?.info?.version || ''}\n` +
        `- OpenAPI 地址：${openApiUrl.origin}${openApiUrl.pathname}\n` +
        `- 任务插件/逻辑任务：${taskPlugins.length}\n` +
        `- 已执行真实只读调用：${endpoints.filter(endpoint => endpoint.runtimeBusinessVerified).length}，详见运行验证记录\n` +
        `- Long/int64 Schema 字段：${longSchemas.length}\n`, 'utf8')
      for (const file of readdirSync(staging)) renameSync(join(staging, file), join(docsRoot, file))
    } finally {
      for (const file of readdirSync(staging)) rmSync(join(staging, file))
      rmSync(staging, { recursive: true })
    }
  }

  console.log(JSON.stringify({
    controllers: controllers.length,
    sourceEndpoints: endpoints.length,
    openApiOperations: operations.length,
    matchedOpenApi: data.matchedOpenApi,
    sourceOnly: sourceOnly.length,
    openApiOnly: openApiOnly.length,
    serviceFunctions: serviceFunctions.length,
    matchedServiceFunctions: matchedServiceFunctions.length,
    unmatchedServiceFunctions: unmatchedServiceFunctions.length,
    parameterMismatches: parameterMismatches.length,
    duplicatePaths: duplicatePaths.length,
    routes: routes.length,
    taskPlugins: taskPlugins.length,
    longSchemas: longSchemas.length
  }, null, 2))
}

await main()
