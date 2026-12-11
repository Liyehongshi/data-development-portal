const { loginPath, callbackPath, schedulerApi, schedulerNative, schedulerTransition } = document.currentScript?.dataset || {}
const schedulerTicket = 'data-portal:scheduler-api-ticket'
const nativeMode = 'data-portal:scheduler-native'
if (window.parent === window && schedulerTransition === 'true') {
  if (sessionStorage.getItem(schedulerTicket) && sessionStorage.getItem(nativeMode) !== 'true') {
    document.documentElement.style.visibility = 'hidden'
  }
} else if (window.parent === window && loginPath && /^\/(?![\\/])/.test(loginPath)) {
  if (schedulerApi === 'true') {
    const ticket = location.hash.slice(1)
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ticket)) {
      throw new Error('Invalid DolphinScheduler session ticket')
    }
    sessionStorage.removeItem(nativeMode)
    sessionStorage.setItem(schedulerTicket, ticket)
  } else if (schedulerNative === 'true') {
    sessionStorage.removeItem(schedulerTicket)
    sessionStorage.setItem(nativeMode, 'true')
  } else {
    sessionStorage.setItem('data-portal-native-login', 'pending')
  }
  const url = new URL(loginPath, location.origin)
  if (callbackPath) url.searchParams.set('redirectUri', new URL(callbackPath, location.origin).href)
  location.replace(url.href)
}
