const origin = new URLSearchParams(location.search).get('origin')
if (origin && /^https?:\/\//.test(origin)) {
  const channel = new BroadcastChannel('data-portal:component-session')
  channel.postMessage(origin)
  channel.close()
  window.close()
}
