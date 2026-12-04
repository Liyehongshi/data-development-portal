const loginPath = document.currentScript?.dataset.loginPath
const callbackPath = document.currentScript?.dataset.callbackPath
if (loginPath && /^\/(?![\\/])/.test(loginPath)) {
  sessionStorage.setItem('data-portal-popup', 'pending')
  const url = new URL(loginPath, location.origin)
  if (callbackPath) url.searchParams.set('redirectUri', new URL(callbackPath, location.origin).href)
  location.replace(url.href)
}
