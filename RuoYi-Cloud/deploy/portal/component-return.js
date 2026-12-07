(() => {
  const { portalOrigin, portalEntry, complete, failed, requireSession } = document.currentScript?.dataset || {}
  if (!portalOrigin) return
  const pendingKey = 'data-portal-native-login'
  const callback = new URL(location.href)
  const loginPage = url => /\/(login|signin|signup)\/?$/.test(url.pathname) ||
    /^#\/(login|signin|signup)(?:[/?]|$)/.test(url.hash)

  function watchLogin(onLogin) {
    const observer = new MutationObserver(check)
    function check() {
      if (requireSession !== 'true' && !loginPage(new URL(location.href))) return
      observer.disconnect()
      document.documentElement.style.visibility = 'hidden'
      onLogin()
    }
    observer.observe(document.documentElement, { childList: true, subtree: true })
    check()
  }

  if (window.parent !== window) {
    watchLogin(() => window.parent.postMessage('data-portal:session-required', portalOrigin))
    return
  }

  if (sessionStorage.getItem(pendingKey) !== 'pending') {
    if (portalEntry) watchLogin(() => location.replace(new URL(portalEntry, portalOrigin).href))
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
