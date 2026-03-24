// Admin auth guard: inicializa Supabase e garante sessão com papel admin
(function(){
  async function init() {
    try {
      // Carrega config pública do servidor
      const resp = await fetch('/api/public-config');
      const cfg = await resp.json();
      if (cfg && cfg.disableAuth) {
        window.__CURRENT_USER__ = { id: 'dev', email: 'dev@local', role: 'admin' };
        window.__getAuthHeaders__ = async function(){ return {}; };
        window.__logout__ = async function(){
          try { localStorage.removeItem('sb-access-token'); } catch(_){}
          try { localStorage.removeItem('sb-refresh-token'); } catch(_){}
          window.location.replace('/login.html?from=logout');
        };
        return;
      }
      if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
        console.error('Config pública inválida. Configure SUPABASE_URL e SUPABASE_ANON_KEY no servidor.');
        window.location.href = '/login.html';
        return;
      }
      // Supabase
      const { createClient } = window.supabase || {};
      if (!createClient) {
        console.error('Supabase SDK não carregado.');
        window.location.href = '/login.html';
        return;
      }
      const supabase = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      window.__SUPABASE__ = supabase;
      window.__getAuthHeaders__ = async function(){
        const { data: { session } } = await supabase.auth.getSession();
        if (!session || !session.access_token) return {};
        return { Authorization: `Bearer ${session.access_token}` };
      };
      window.__logout__ = async function(){
        try { await supabase.auth.signOut(); } catch(_){}
        try { localStorage.removeItem('sb-access-token'); } catch(_){}
        try { localStorage.removeItem('sb-refresh-token'); } catch(_){}
        try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }) } catch(_){}
        window.location.replace('/login.html?from=logout');
      };

      // Verifica sessão
      let { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        const at = localStorage.getItem('sb-access-token');
        const rt = localStorage.getItem('sb-refresh-token');
        if (at && rt) {
          await supabase.auth.setSession({ access_token: at, refresh_token: rt });
          ({ data: { session } } = await supabase.auth.getSession());
        }
      }
      if (!session) {
        window.location.href = '/login.html';
        return;
      }

      // Valida papel via servidor
      const meResp = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${session.access_token}` }
      });
      if (!meResp.ok) {
        window.location.href = '/login.html?err=unauth';
        return;
      }
      const me = await meResp.json();
      window.__CURRENT_USER__ = me;
      if (!me || me.role !== 'admin') {
        window.location.href = '/login.html?err=not_admin';
        return;
      }
    } catch (e) {
      console.error('Falha de autenticação:', e);
      window.location.href = '/login.html';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
