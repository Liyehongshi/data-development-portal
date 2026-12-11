import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const dataPath = join(root, 'docs', 'components', 'dolphinscheduler', 'audit-data.json')
const data = JSON.parse(readFileSync(dataPath, 'utf8'))
const runAudit = promisify(execFile)

function isolatedOutput(t) {
  const directory = mkdtempSync(join(tmpdir(), 'ds-audit-'))
  t.after(() => rmSync(directory, { recursive: true }))
  return directory
}

test('audit data keeps the locked DolphinScheduler source manifest', () => {
  assert.equal(data.version, '3.4.3')
  assert.equal(data.manifestCommit, 'a190201acffa03d199d4ca216288734a6513de3d')
  assert.equal(data.controllers.length, 35)
  assert.equal(data.endpoints.length, 238)
})

test('controller paths are normalized and unique per method', () => {
  assert.equal(data.duplicatePaths.length, 0)
  assert.equal(data.endpoints.some(endpoint => endpoint.path.includes('//')), false)
  assert.equal(data.endpoints.some(endpoint => endpoint.path.endsWith('/') && endpoint.path !== '/'), false)
})

test('runtime OpenAPI remains a separate evidence state', () => {
  assert.equal(data.openApi?.info?.version, '3.4.3')
  assert.equal(data.matchedOpenApi, 238)
  assert.equal(data.sourceOnly.length, 0)
  assert.equal(data.openApiOnly.length, 0)
  assert.deepEqual(data.endpoints.filter(endpoint => endpoint.runtimeBusinessVerified)
    .map(endpoint => `${endpoint.httpMethod} ${endpoint.path}`).sort(), ['GET /oidc-providers', 'GET /projects'])
})

test('Long schema fields are explicitly recorded for string transport', () => {
  assert.ok(data.longSchemas.length > 0)
  assert.ok(data.longSchemas.every(field => field.format === 'int64'))
  assert.ok(data.longSchemas.some(field => /Code/i.test(field.property) || /Code/i.test(field.schema)))
})

test('UI service mapping is explicit and unmatched calls remain visible', () => {
  assert.equal(data.serviceFunctions.length, 222)
  assert.equal(data.matchedServiceFunctions, 219)
  assert.equal(data.unmatchedServiceFunctions.length, 3)
  assert.deepEqual(
    data.unmatchedServiceFunctions.map(item => item.name).sort(),
    ['grantResource', 'queryDynamicTaskResource', 'save']
  )
  assert.deepEqual(data.unmatchedServiceFunctions.filter(item => item.usedInViews.length).map(item => item.name),
    ['queryDynamicTaskResource'])
  const timing = data.routes.find(route => route.path.endsWith('/timing/:definitionCode'))
  assert.ok(timing.relatedServiceFunctions.some(item => item.name === 'queryScheduleListPaging'))
  assert.ok(timing.actionEvidence.length)
  assert.equal(data.routes.length, 53)
  assert.ok(data.routes.some(route => route.path === '/datasource' && route.viewFile))
  assert.ok(data.routes.some(route => route.path === '/ui-setting' && route.viewFile))
  assert.deepEqual(data.routes.find(route => route.path === '/security/user-manage').auth, ['ADMIN_USER'])
})

test('review-sensitive contracts are represented explicitly', () => {
  const oidc = data.endpoints.find(endpoint => endpoint.path === '/oidc-providers')
  assert.equal(oidc.requiresSession, false)
  assert.equal(oidc.publicApi, true)
  for (const path of ['/login', '/oauth2-provider']) {
    assert.equal(data.endpoints.find(endpoint => endpoint.path === path).requiresSession, false)
  }

  const switchWorkflow = data.endpoints.find(endpoint => endpoint.javaMethod === 'switchWorkflowDefinitionVersion')
  const switchTask = data.endpoints.find(endpoint => endpoint.javaMethod === 'switchTaskDefinitionVersion')
  assert.equal(switchWorkflow.sideEffect, true)
  assert.equal(switchTask.sideEffect, true)

  const createFile = data.endpoints.find(endpoint => endpoint.javaMethod === 'createFile')
  assert.equal(createFile.contentType, 'multipart/form-data')
  assert.equal(createFile.contentTypeConflict, true)

  const batchActivate = data.endpoints.find(endpoint => endpoint.javaMethod === 'batchActivateUser')
  assert.equal(batchActivate.requestBody.sourceShape, 'List<String>')
  assert.equal(batchActivate.requestBody.shapeMismatch, true)

  const locations = data.endpoints
    .find(endpoint => endpoint.javaMethod === 'createWorkflowDefinition')
    .contractParameters.find(parameter => parameter.name === 'locations')
  assert.equal(locations.requiredMismatch, true)
  assert.equal(locations.required, false)
  assert.equal(locations.openApiParameter.required, true)

  const deleteCode = data.endpoints
    .find(endpoint => endpoint.javaMethod === 'deleteWorkflowDefinitionByCode')
    .contractParameters.find(parameter => parameter.name === 'code')
  assert.equal(deleteCode.type, 'long')
  assert.equal(deleteCode.format, 'int64')
  assert.equal(deleteCode.openApiParameter.schema.format, 'int32')
  const createWorkflow = data.endpoints.find(endpoint => endpoint.javaMethod === 'createWorkflowDefinition')
  assert.ok(createWorkflow.serviceImplementations.some(item => item.checks.some(check =>
    check.source.includes('checkHasProjectWritePermissionThrowException'))))
  assert.equal(data.endpoints.find(endpoint => endpoint.javaMethod === 'previewSchedule').sideEffect, false)

  const aliyun = data.taskPlugins.find(plugin => plugin.taskType === 'ALIYUNSERVERLESSSPARK')
  assert.equal(
    aliyun.parameterFiles[0].fields.find(field => field.name === 'datasource').wireName,
    'datasource'
  )
  assert.equal(
    aliyun.parameterFiles[0].fields.find(field => field.wireName === 'isProduction').type,
    'boolean'
  )
})

test('offline mode does not require OpenAPI and does not write generated docs', t => {
  const directory = isolatedOutput(t)
  const output = execFileSync(process.execPath, [join(here, 'dolphinscheduler-audit.mjs'), '--offline'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, DS_AUDIT_OUTPUT_DIR: directory }
  })
  const result = JSON.parse(output)
  assert.equal(result.controllers, 35)
  assert.equal(result.sourceEndpoints, 238)
  assert.equal(result.openApiOperations, 0)
  assert.deepEqual(readdirSync(directory), [])
})

test('unexpected OpenAPI failure aborts before generated files are replaced', t => {
  const directory = isolatedOutput(t)
  assert.throws(() => execFileSync(process.execPath, [join(here, 'dolphinscheduler-audit.mjs')], {
    cwd: root,
    encoding: 'utf8',
    stdio: 'pipe',
    env: {
      ...process.env,
      DS_AUDIT_OUTPUT_DIR: directory,
      DS_OPENAPI_URL: 'http://127.0.0.1:1/v3/api-docs'
    }
  }), error => error.status !== 0 && /OpenAPI unavailable:/.test(error.stderr))
  assert.deepEqual(readdirSync(directory), [])
})

test('fresh generation cross-checks the captured OpenAPI and rejects invalid documents', async t => {
  const directory = isolatedOutput(t)
  let document = { info: { version: data.version } }
  const server = createServer((_, response) => {
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify(document))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const args = [join(here, 'dolphinscheduler-audit.mjs')]
  const options = {
    cwd: root,
    env: {
      ...process.env,
      DS_AUDIT_OUTPUT_DIR: directory,
      DS_OPENAPI_URL: `http://127.0.0.1:${server.address().port}/v3/api-docs?token=fixture-secret`
    }
  }
  await assert.rejects(runAudit(process.execPath, args, options), /Expected an OpenAPI 3 document/)
  assert.deepEqual(readdirSync(directory), [])

  document = data.openApi
  await runAudit(process.execPath, args, options)
  const generated = JSON.parse(readFileSync(join(directory, 'audit-data.json'), 'utf8'))
  assert.deepEqual(generated, data)
  assert.doesNotMatch(readFileSync(join(directory, 'VERSION.md'), 'utf8'), /fixture-secret/)
})
