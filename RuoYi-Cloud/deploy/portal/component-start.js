const loginPath = document.currentScript?.dataset.loginPath
const callbackPath = document.currentScript?.dataset.callbackPath
if (window.parent === window && loginPath && /^\/(?![\\/])/.test(loginPath)) {
  sessionStorage.setItem('data-portal-native-login', 'pending')
  const url = new URL(loginPath, location.origin)
  if (callbackPath) url.searchParams.set('redirectUri', new URL(callbackPath, location.origin).href)
  location.replace(url.href)
}
