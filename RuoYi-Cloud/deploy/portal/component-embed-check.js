(() => {
  const { portalOrigin, workspace } = document.currentScript?.dataset || {}
  if (!portalOrigin || window.parent === window) return

  const checks = {
    scheduler: [
      ['左侧导航', '.tab-horizontal .n-menu', 'flexDirection', 'column'],
      ['品牌', '.tab-horizontal > :first-child', 'display', 'none'],
      ['设置区', '.n-layout-header .tab-horizontal > :last-child', 'flexDirection', 'column']
    ],
    seatunnel: [
      ['左侧导航', 'aside.ant-pro-sider', 'display', 'none', false, true],
      ['重复页头', '.ant-pro-layout .ant-pro-layout-container > .ant-layout-header', 'display', 'none', true],
      ['品牌', '.ant-pro-layout .ant-pro-sider-logo', 'display', 'none', true]
    ],
    doris: [
      ['左侧导航', '.ant-layout-header:has(> .userSet) > .ant-menu', 'flexDirection', 'column'],
      ['品牌', '.ant-layout-header:has(> .userSet) > :first-child', 'display', 'none']
    ],
    metadata: [
      ['AI 左侧导航', '.ask-sidebar[data-testid="ask-sidebar"]', 'display', 'none', false, true],
      ['AI 品牌', '.ask-sidebar .ask-main-panel__header-brand, .ask-sidebar .ask-rail__header-top > :not(.ask-rail__expand-btn), .ask-sidebar [data-testid="ask-logo-btn"]', 'display', 'none', true],
      ['侧栏品牌', '#openmetadata_logo, aside.app-sidebar > .logo-container', 'display', 'none', true],
      ['模式切换', '[data-testid="app-mode-switcher-trigger"], [data-testid="app-mode-switcher-card"]', 'display', 'none', true]
    ],
    superset: [
      ['左侧导航', 'header.top [data-test="navbar-top"]', 'flexDirection', 'column'],
      ['品牌', 'header.top .navbar-brand', 'display', 'none', true]
    ]
  }[workspace]
  if (!checks) return

  const deadline = Date.now() + 12000
  const report = () => {
    const missing = checks.flatMap(([name, selector, property, value, optional, inverted]) => {
      const nodes = [...document.querySelectorAll(selector)]
      const invalid = node => (getComputedStyle(node)[property] === value) === Boolean(inverted)
      return (!nodes.length ? !optional : nodes.some(invalid)) ? [name] : []
    })
    if (missing.length && Date.now() < deadline) {
      setTimeout(report, 250)
      return
    }
    window.parent.postMessage({ type: 'data-portal:embed-check', missing }, portalOrigin)
  }
  report()
})()
