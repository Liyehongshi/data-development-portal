(() => {
  const { portalOrigin, portalEntry, complete, failed, requireSession, trackProject, workspace } = document.currentScript?.dataset || {}
  if (!portalOrigin) return
  const pendingKey = 'data-portal-native-login'
  const callback = new URL(location.href)
  const loginPage = url => /\/(login|signin|signup)\/?$/.test(url.pathname) ||
    /^#\/(login|signin|signup)(?:[/?]|$)/.test(url.hash)

  if (workspace === 'scheduler' && window.parent === window &&
      sessionStorage.getItem('data-portal:scheduler-native') === 'true') return

  const schedulerTicketKey = 'data-portal:scheduler-api-ticket'
  const schedulerTicket = workspace === 'scheduler' && window.parent === window
    ? sessionStorage.getItem(schedulerTicketKey) : null
  if (schedulerTicket) {
    const deadline = Date.now() + 30000
    const interval = setInterval(async () => {
      const current = new URL(location.href)
      const fragmentParams = new URLSearchParams(current.hash.split('?')[1] || '')
      const failure = current.searchParams.has('error') || fragmentParams.has('error')
      const complete = !loginPage(current) && !current.searchParams.has('sessionId') &&
        document.cookie.split('; ').some(cookie => cookie.startsWith('sessionId='))
      if (!failure && !complete && Date.now() < deadline) return
      clearInterval(interval)
      sessionStorage.removeItem(schedulerTicketKey)
      let ready = false
      if (complete && !failure) {
        try {
          const response = await fetch('/portal/api-exchange', {
            method: 'POST',
            body: new URLSearchParams({ ticket: schedulerTicket }),
            redirect: 'error',
            signal: AbortSignal.timeout(20000)
          })
          ready = response.status === 204
        } catch {
          ready = false
        }
      }
      const destination = new URL('/component-session-return.html', portalOrigin)
      destination.searchParams.set('origin', location.origin)
      destination.searchParams.set('status', ready ? 'ready' : 'failed')
      location.replace(destination.href)
    }, 250)
    return
  }

  function componentEntry(path) {
    path = path.replace(/\/$/, '')
    const project = workspace === 'scheduler' && /^\/dolphinscheduler\/ui\/projects\/([1-9][0-9]{0,18})(?:\/|$)/.exec(path)?.[1]
    const instance = project && /\/workflow\/instances\/([1-9][0-9]{0,18})$/.exec(path)?.[1]
    if (instance) path = path.slice(0, -instance.length - 1)
    const route = globalThis.portalTargetRoutes?.find(entry => {
      if (entry.workspace !== workspace) return false
      const native = entry.native.replace('{project}', project || '')
      return workspace === 'doris' ? native.toLowerCase() === path.toLowerCase() : native === path
    })
    if (!route) return
    const destination = new URL(route.portal, portalOrigin)
    if (project) destination.searchParams.set('project', project)
    if (instance && (instance.length < 19 || instance <= '9223372036854775807')) destination.searchParams.set('instance', instance)
    return destination.href
  }

  function watchLogin(onLogin, onChange) {
    const observer = new MutationObserver(check)
    function check() {
      onChange?.()
      if (requireSession !== 'true' && !loginPage(new URL(location.href))) return
      observer.disconnect()
      document.documentElement.style.visibility = 'hidden'
      onLogin()
    }
    observer.observe(document.documentElement, { childList: true, subtree: true })
    check()
  }

  if (window.parent !== window) {
    let lastProject
    const sendProject = trackProject === 'true' ? () => {
      const project = /^\/dolphinscheduler\/ui\/projects\/(\d{1,19})(?:\/|$)/.exec(location.pathname)?.[1]
      if (project && project !== lastProject) {
        lastProject = project
        window.parent.postMessage({ type: 'data-portal:scheduler-project', project }, portalOrigin)
      }
    } : undefined
    watchLogin(() => window.parent.postMessage('data-portal:session-required', portalOrigin), sendProject)
    return
  }

  if (sessionStorage.getItem(pendingKey) !== 'pending') {
    if (portalEntry) {
      let destination = new URL(portalEntry, portalOrigin).href
      const documentUrl = performance.getEntriesByType('navigation')[0]?.name
      if (documentUrl) destination = componentEntry(new URL(documentUrl).pathname) || destination
      const next = workspace === 'superset' ? callback.searchParams.get('next') : null
      if (next?.startsWith('/') && !next.startsWith('//')) {
        const previous = new URL(next, callback.origin)
        if (previous.origin === callback.origin) destination = componentEntry(previous.pathname) || destination
      }
      watchLogin(() => location.replace(destination), () => {
        destination = componentEntry(location.pathname) || destination
      })
    }
    return
  }

  function returnToPortal(status) {
    sessionStorage.removeItem(pendingKey)
    const destination = new URL('/component-session-return.html', portalOrigin)
    destination.searchParams.set('origin', callback.origin)
    destination.searchParams.set('status', status)
    location.replace(destination.href)
  }

  if (complete === 'true') {
    returnToPortal('ready')
    return
  }
  if (failed === 'true' || callback.searchParams.has('error') ||
      new URLSearchParams(callback.hash.split('?')[1] || '').has('error')) {
    returnToPortal('failed')
    return
  }
  // Let the native callback save its session before restoring the portal route.
  document.documentElement.style.visibility = 'hidden'
  const timeout = Date.now() + 30000
  const interval = setInterval(() => {
    const current = new URL(location.href)
    const loginComplete = current.pathname !== callback.pathname && !loginPage(current)
    if (loginComplete || Date.now() >= timeout) {
      clearInterval(interval)
      returnToPortal(loginComplete ? 'ready' : 'failed')
    }
  }, 250)
})()
