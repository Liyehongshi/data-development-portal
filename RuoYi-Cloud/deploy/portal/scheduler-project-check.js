(() => {
  const portalOrigin = document.currentScript?.dataset.portalOrigin
  const project = new URLSearchParams(location.search).get('project')
  if (!portalOrigin || window.parent === window || !project || !/^\d{1,19}$/.test(project)) return

  const report = status => window.parent.postMessage({ type: 'data-portal:project-check', project, status }, portalOrigin)
  const sessionId = document.cookie.match(/(?:^|;\s*)sessionId=([^;]+)/)?.[1]
  if (!sessionId) {
    window.parent.postMessage('data-portal:session-required', portalOrigin)
    return
  }

  fetch(`/dolphinscheduler/projects/${project}`, {
    headers: { sessionId: decodeURIComponent(sessionId) },
    cache: 'no-store',
    signal: AbortSignal.timeout(7000)
  }).then(async response => {
    if (response.status === 401) {
      window.parent.postMessage('data-portal:session-required', portalOrigin)
    } else if (response.status === 403 || response.status === 404) {
      report('unavailable')
    } else if (response.ok) {
      const result = await response.json()
      report(result.code === 0 && result.data ? 'ready' : 'unavailable')
    } else {
      report('error')
    }
  }).catch(() => report('error'))
})()
