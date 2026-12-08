(() => {
  const { portalOrigin, workspace } = document.currentScript?.dataset || {}
  if (!portalOrigin || window.parent === window) return

  const checks = {
    scheduler: [
      ['主导航', '.n-layout-header:has(.tab-horizontal)', 'display', 'none'],
      ['内容区域', '.n-layout-header:has(.tab-horizontal) + .n-layout', 'top', '0px']
    ],
    seatunnel: [
      ['页头', '.ant-pro-layout .ant-pro-layout-container > .ant-layout-header', 'display', 'none'],
      ['侧栏', '.ant-pro-layout .ant-layout-has-sider > aside.ant-pro-sider', 'display', 'none'],
      ['侧栏占位', '.ant-pro-layout .ant-layout-has-sider > div:has(+ aside.ant-pro-sider)', 'display', 'none'],
      ['内容区域', '.ant-pro-layout .ant-pro-layout-container', 'paddingInlineStart', '0px']
    ],
    doris: [
      ['主导航', '.ant-layout-header:has(> .userSet)', 'display', 'none'],
      ['内容区域', '.ant-layout-content.site-layout', 'marginTop', '0px']
    ],
    metadata: [
      ['AI 导航', '.ask-sidebar[data-testid="ask-sidebar"]', 'display', 'none'],
      ['传统导航', 'aside.app-sidebar', 'display', 'none', true],
      ['导航开关', '.app-navbar-header [data-testid="sidebar-toggle"]', 'display', 'none', true],
      ['侧边工具', '.app-navbar-header .nav-bar-side-items', 'display', 'none', true]
    ],
    superset: [
      ['主导航', 'header.top:has([data-test="navbar-top"])', 'display', 'none']
    ]
  }[workspace]
  if (!checks) return

  const deadline = Date.now() + 12000
  const report = () => {
    const missing = checks.flatMap(([name, selector, property, value, optional]) => {
      const nodes = [...document.querySelectorAll(selector)]
      return (!nodes.length ? !optional : nodes.some(node => getComputedStyle(node)[property] !== value)) ? [name] : []
    })
    if (missing.length && Date.now() < deadline) {
      setTimeout(report, 250)
      return
    }
    window.parent.postMessage({ type: 'data-portal:embed-check', missing }, portalOrigin)
  }
  report()
})()
