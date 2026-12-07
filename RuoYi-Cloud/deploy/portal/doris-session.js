async function openDoris() {
  try {
    const response = await fetch('/portal/session/account', { cache: 'no-store', credentials: 'same-origin' })
    const account = response.headers.get('X-Doris-Account')
    if (!response.ok || !account) throw new Error('Doris session unavailable')
    // The native UI uses this label to select its signed-in layout. The proxy validates the HttpOnly session cookies.
    localStorage.setItem('username', account)
    location.replace('/home')
  } catch {
    document.getElementById('status').textContent = 'Doris 会话暂时不可用，请在门户重试。'
  }
}

void openDoris()
