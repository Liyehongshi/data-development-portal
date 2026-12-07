(() => {
  const params = new URLSearchParams(location.search)
  const key = 'data-portal:component-pending'
  try {
    const pending = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (!pending || pending.origin !== params.get('origin') || pending.expiresAt <= Date.now() ||
        typeof pending.path !== 'string' || !/^\/(?![\\/])/.test(pending.path) ||
        new URL(pending.path, location.origin).origin !== location.origin) return
    sessionStorage.removeItem(key)
    sessionStorage.setItem('data-portal:component-returned',
      JSON.stringify({ ...pending, status: params.get('status') }))
    location.replace(pending.path)
  } catch {
    sessionStorage.removeItem(key)
  }
})()
