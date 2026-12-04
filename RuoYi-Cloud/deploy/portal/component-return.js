(() => {
  const callback = new URL(location.href)
  const { portalOrigin, complete } = document.currentScript?.dataset || {}
  if (!portalOrigin || sessionStorage.getItem('data-portal-popup') !== 'pending') return

  function returnToPortal() {
    sessionStorage.removeItem('data-portal-popup')
    const destination = new URL('/component-session-return.html', portalOrigin)
    destination.searchParams.set('origin', callback.origin)
    location.replace(destination.href)
  }

  if (complete === 'true') {
    returnToPortal()
    return
  }

  // The native login page sets its own session and navigates after loading the user.
  const timeout = Date.now() + 30000
  const interval = setInterval(() => {
    const loginComplete = location.pathname !== callback.pathname && !/\/(login|signin|signup)\/?$/.test(location.pathname)
    if (loginComplete || Date.now() >= timeout) clearInterval(interval)
    if (loginComplete) returnToPortal()
  }, 250)
})()
