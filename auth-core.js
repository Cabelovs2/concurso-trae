;(function(){
  let cfg = null
  let supabase = null
  let disableAuth = false

  async function init() {
    try {
      const r = await fetch('/api/public-config')
      cfg = await r.json()
      disableAuth = !!(cfg && cfg.disableAuth)
      if (!disableAuth) {
        const ctor = (window.supabase && window.supabase.createClient) ? window.supabase.createClient : null
        if (!ctor || !cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return
        supabase = ctor(cfg.supabaseUrl, cfg.supabaseAnonKey)
        window.__SUPABASE__ = supabase
        await ensureSession()
      }
    } catch(_){}
  }

  async function ensureSession() {
    if (!supabase) return
    let { data: { session } } = await supabase.auth.getSession()
    if (session) return
    const at = localStorage.getItem('sb-access-token')
    const rt = localStorage.getItem('sb-refresh-token')
    if (at && rt) {
      await supabase.auth.setSession({ access_token: at, refresh_token: rt })
    }
  }

  async function getAuthHeaders() {
    if (disableAuth) return {}
    if (!supabase) return {}
    const { data: { session } } = await supabase.auth.getSession()
    if (!session || !session.access_token) return {}
    return { Authorization: `Bearer ${session.access_token}` }
  }

  async function getMe() {
    if (disableAuth) return { id: 'dev', email: 'dev@local', role: 'admin' }
    const h = await getAuthHeaders()
    if (!h.Authorization) return null
    const r = await fetch('/api/auth/me', { headers: h })
    if (!r.ok) return null
    return await r.json()
  }

  async function requireRole(role) {
    if (disableAuth) return
    if (!supabase) {
      location.href = '/login.html'
      return
    }
    await ensureSession()
    const me = await getMe()
    if (!me) {
      const next = encodeURIComponent(location.pathname + location.search + location.hash)
      location.href = '/login.html?next=' + next
      return
    }
    if (role === 'admin' && me.role !== 'admin') {
      location.href = '/login.html?err=not_admin'
      return
    }
  }

  async function logout() {
    try {
      if (supabase) await supabase.auth.signOut()
    } catch(_){}
    try { localStorage.removeItem('sb-access-token') } catch(_){}
    try { localStorage.removeItem('sb-refresh-token') } catch(_){}
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
    } catch(_){}
  }

  window.__getAuthHeaders__ = getAuthHeaders
  window.__requireRole__ = requireRole
  window.__logout__ = logout

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})(); 
