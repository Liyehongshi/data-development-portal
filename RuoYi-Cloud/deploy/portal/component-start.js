const loginPath = document.currentScript?.dataset.loginPath
const callbackPath = document.currentScript?.dataset.callbackPath
if (window.parent === window && loginPath && /^\/(?![\\/])/.test(loginPath)) {
  if (document.currentScript?.dataset.schedulerApi === 'true') {
    const ticket = location.hash.slice(1)
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ticket)) {
      throw new Error('Invalid DolphinScheduler session ticket')
    }
    sessionStorage.setItem('data-portal:scheduler-api-ticket', ticket)
  } else if (document.currentScript?.dataset.schedulerNative === 'true') {
    sessionStorage.setItem('data-portal:scheduler-native', 'true')
  } else {
    sessionStorage.setItem('data-portal-native-login', 'pending')
  }
  const url = new URL(loginPath, location.origin)
  if (callbackPath) url.searchParams.set('redirectUri', new URL(callbackPath, location.origin).href)
  location.replace(url.href)
}
