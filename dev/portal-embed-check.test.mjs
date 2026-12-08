import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../RuoYi-Cloud/deploy/portal/component-embed-check.js', import.meta.url), 'utf8')
const origin = 'http://127.0.0.1:15173'
const header = '.n-layout-header:has(.tab-horizontal)'

function inspect(styles, embedded = true) {
  let time = 0
  const reports = []
  const window = { parent: { postMessage: (data, target) => reports.push(JSON.parse(JSON.stringify({ data, target }))) } }
  if (!embedded) window.parent = window
  runInNewContext(script, {
    window,
    document: {
      currentScript: { dataset: { workspace: 'scheduler', portalOrigin: origin } },
      querySelectorAll: selector => styles[selector] ? [styles[selector]] : []
    },
    getComputedStyle: style => style,
    Date: { now: () => time },
    setTimeout: (callback, delay) => { time += delay; callback() }
  })
  return { reports, time }
}

test('checks rendered styles in the workbench and leaves native navigation alone', () => {
  const styles = { [header]: { display: 'none' }, [header + ' + .n-layout']: { top: '0px' } }
  assert.deepEqual(inspect(styles), {
    reports: [{ data: { type: 'data-portal:embed-check', missing: [] }, target: origin }],
    time: 0
  })
  assert.deepEqual(inspect(styles, false).reports, [])
})

test('reports a changed DOM and a CSS rule that stopped applying', () => {
  const { reports, time } = inspect({ [header]: { display: 'flex' } })
  assert.equal(time, 12000)
  assert.deepEqual(reports, [{
    data: { type: 'data-portal:embed-check', missing: ['主导航', '内容区域'] },
    target: origin
  }])
})
