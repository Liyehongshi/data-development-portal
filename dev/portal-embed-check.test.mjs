import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../RuoYi-Cloud/deploy/portal/component-embed-check.js', import.meta.url), 'utf8')
const origin = 'http://127.0.0.1:15173'
const navigation = '.tab-horizontal .n-menu'
const brand = '.tab-horizontal > :first-child'
const settings = '.n-layout-header .tab-horizontal > :last-child'

function inspect(styles, { embedded = true, workspace = 'scheduler' } = {}) {
  let time = 0
  const reports = []
  const window = { parent: { postMessage: (data, target) => reports.push(JSON.parse(JSON.stringify({ data, target }))) } }
  if (!embedded) window.parent = window
  runInNewContext(script, {
    window,
    document: {
      currentScript: { dataset: { workspace, portalOrigin: origin } },
      querySelectorAll: selector => selector.split(', ').flatMap(part => styles[part] ? [styles[part]] : [])
    },
    getComputedStyle: style => style,
    Date: { now: () => time },
    setTimeout: (callback, delay) => { time += delay; callback() }
  })
  return { reports, time }
}

test('checks rendered styles in the workbench and leaves native navigation alone', () => {
  const styles = {
    [navigation]: { flexDirection: 'column' },
    [brand]: { display: 'none' },
    [settings]: { flexDirection: 'column' }
  }
  assert.deepEqual(inspect(styles), {
    reports: [{ data: { type: 'data-portal:embed-check', missing: [] }, target: origin }],
    time: 0
  })
  assert.deepEqual(inspect(styles, { embedded: false }).reports, [])
})

test('reports visible OpenMetadata branding in each sidebar variant', () => {
  const sidebar = { '.ask-sidebar[data-testid="ask-sidebar"]': { display: 'block' } }
  const variants = [
    ['.ask-sidebar .ask-main-panel__header-brand', 'AI 品牌'],
    ['.ask-sidebar .ask-rail__header-top > :not(.ask-rail__expand-btn)', 'AI 品牌'],
    ['#openmetadata_logo', '侧栏品牌']
  ]
  for (const [selector, name] of variants) {
    const visible = inspect({ ...sidebar, [selector]: { display: 'block' } }, { workspace: 'metadata' })
    assert.deepEqual(visible.reports[0].data.missing, [name])
    const hidden = inspect({ ...sidebar, [selector]: { display: 'none' } }, { workspace: 'metadata' })
    assert.deepEqual(hidden.reports[0].data.missing, [])
  }
})

test('reports either visible OpenMetadata mode-switching control', () => {
  for (const id of ['app-mode-switcher-trigger', 'app-mode-switcher-card']) {
    const selector = `[data-testid="${id}"]`
    const { reports } = inspect({
      '.ask-sidebar[data-testid="ask-sidebar"]': { display: 'block' },
      [selector]: { display: 'block' }
    }, { workspace: 'metadata' })
    assert.deepEqual(reports[0].data.missing, ['模式切换'])
  }
})

test('reports a changed DOM and a CSS rule that stopped applying', () => {
  const { reports, time } = inspect({
    [navigation]: { flexDirection: 'row' },
    [settings]: { flexDirection: 'row' }
  })
  assert.equal(time, 12000)
  assert.deepEqual(reports, [{
    data: { type: 'data-portal:embed-check', missing: ['左侧导航', '品牌', '设置区'] },
    target: origin
  }])
})
