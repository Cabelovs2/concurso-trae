(function () {
  const API_BASE = '/api';
  const navLinks = document.querySelectorAll('.admin-nav a');
  const views = document.querySelectorAll('.view');
  const subBtns = () => document.querySelectorAll('.content-subnav .sub-btn');
  const contentViews = () => document.querySelectorAll('.content-view');

  navLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const view = link.dataset.view;
      navLinks.forEach((l) => l.classList.remove('active'));
      link.classList.add('active');
      views.forEach((v) => {
        v.classList.toggle('visible', v.id === `view-${view}`);
      });
    });
  });

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        const supabase = window.__SUPABASE__;
        if (supabase && supabase.auth) {
          await supabase.auth.signOut();
        }
      } catch (e) {
        console.warn('Falha ao realizar signOut', e);
      }
      window.location.href = '/login.html';
    });
  }

  // Sub navegação de Conteúdo (Disciplinas / Questões)
  function initContentSubnav() {
    subBtns().forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const sub = btn.dataset.subview;
        subBtns().forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        contentViews().forEach((cv) => {
          cv.classList.toggle('visible', cv.id === `sub-${sub}`);
        });
      });
    });
  }

  // Sincronização com localStorage do app
  const STORAGE_KEY_SUBJECTS = 'subjectsStore';
  const state = {
    disciplinas: [],
    questoes: [],
    noticias: [],
  };
  // Expor referência para evitar erros de escopo em handlers externos
  window.__ADMIN_STATE__ = state;

  async function loadDisciplinas() {
    try {
      const resp = await fetch(`${API_BASE}/subjects`);
      const rows = await resp.json();
      state.disciplinas = Array.isArray(rows) ? rows : [];
    } catch (e) {
      console.warn('Falha ao carregar subjects da API, usando localStorage', e);
      try {
        const raw = localStorage.getItem(STORAGE_KEY_SUBJECTS);
        state.disciplinas = raw ? JSON.parse(raw) : [];
      } catch (_) {
        state.disciplinas = [];
      }
    }
  }

  function saveDisciplinas() {}

  function renderDisciplinas() {
    const ul = document.getElementById('listaDisciplinas');
    if (!ul) return;
    ul.innerHTML = '';
    state.disciplinas.forEach((m, idx) => {
      const li = document.createElement('li');
      const icon = m.icon || 'fas fa-book';
      const sectionId = m.sectionId ? `<span class="meta">[${m.sectionId}]</span>` : '';
      // Prévia de conteúdo rico
      const preview = (m.contentHtml || '').replace(/<[^>]+>/g, '').slice(0, 160);
      li.innerHTML = `<div><i class="${icon}"></i> <strong>${m.title || m.nome}</strong> <span class="meta">${m.description || m.descricao || ''}</span> ${sectionId}</div>` +
        (preview ? `<div class="content-preview">${preview}...</div>` : '') +
        `<div class="actions">`+
        `<button class="btn" data-edit-disciplina="${idx}">Editar</button>`+
        `<button class="btn" data-del-disciplina="${idx}">Remover</button>`+
        `</div>`;
      ul.appendChild(li);
    });
  }

  function renderQuestoes() {
    const ul = document.getElementById('listaQuestoes');
    if (!ul) return;
    ul.innerHTML = '';
    state.questoes.forEach((q, idx) => {
      const li = document.createElement('li');
      const enunciado = q.perguntaHtml ? q.perguntaHtml : `<strong>${q.pergunta || ''}</strong>`;
      const metaParts = [q.disciplina || ''];
      if (q.assuntoTitulo) metaParts.push(q.assuntoTitulo);
      if (q.cargo) metaParts.push(q.cargo);
      const metaText = metaParts.filter(Boolean).join(' · ');
      const hasImgs = Array.isArray(q.images) && q.images.length > 0;
      li.innerHTML = `<div class="questao-enunciado">${enunciado} <span class="meta">(${metaText})</span></div>` +
        `<div class="actions">`+
        (hasImgs ? `<button class="btn" data-toggle-questao-imagens="${idx}">Mostrar imagens</button>` : '')+
        `<a class="btn" href="/questoes-avulsas.html?idx=${idx}" target="_blank">Ver pública</a>`+
        `<button class="btn" data-edit-questao="${idx}">Editar</button>`+
        `<button class="btn" data-del-questao="${idx}">Remover</button>`+
        `</div>`+
        (hasImgs ? `<div id="questao-imagens-${idx}" class="questao-imagens" style="display:none; flex-basis:100%; width:100%; margin-top:8px;">${q.images.map(src => `<img src="${src}" alt="Imagem da questão" style="max-height:120px; border-radius:6px; border:1px solid #283446; margin-right:8px;">`).join('')}</div>` : '');
      ul.appendChild(li);
    });
  }

  function initForms() {
    // Botão para abrir a página de Assunto
    const abrir = document.getElementById('abrirAssuntoBtn');
    if (abrir) {
      abrir.addEventListener('click', (e) => {
        // Navega para a página de assunto para criar novo
        // Sem impedir padrão; apenas garantimos render posterior
      });
    }

    // Botão Abrir Questão já navega via href

    // Delegação para botões de remoção
    document.addEventListener('click', (e) => {
      const S = window.__ADMIN_STATE__ || state;
      const target = e.target;
      if (target && target.matches('button[data-del-disciplina]')) {
        const idx = Number(target.getAttribute('data-del-disciplina'));
        deleteDisciplina(idx);
      }
      if (target && target.matches('button[data-edit-disciplina]')) {
        const idx = Number(target.getAttribute('data-edit-disciplina'));
        // Abre página dedicada de assunto com índice para edição
        window.location.href = `/admin/assunto.html?idx=${idx}`;
      }
      if (target && target.matches('button[data-del-questao]')) {
        const idx = Number(target.getAttribute('data-del-questao'));
        deleteQuestao(idx);
      }
      if (target && target.matches('button[data-edit-questao]')) {
        const idx = Number(target.getAttribute('data-edit-questao'));
        window.location.href = `/admin/questao.html?idx=${idx}`;
      }
      if (target && target.matches('button[data-toggle-questao-imagens]')) {
        const idx = Number(target.getAttribute('data-toggle-questao-imagens'));
        const ctn = document.getElementById(`questao-imagens-${idx}`);
        if (!ctn) return;
        const isHidden = ctn.style.display === 'none';
        ctn.style.display = isHidden ? '' : 'none';
        target.textContent = isHidden ? 'Ocultar imagens' : 'Mostrar imagens';
      }
      if (target && target.matches('button[data-del-noticia]')) {
        const idx = Number(target.getAttribute('data-del-noticia'));
        deleteNoticia(idx);
      }
      if (target && target.matches('button[data-edit-noticia]')) {
        const idx = Number(target.getAttribute('data-edit-noticia'));
        window.location.href = `/admin/noticia.html?idx=${idx}`;
      }
    });
  }

  // Inicializa quando a view Conteúdo estiver ativa
  async function maybeInitContent() {
    const conteudoVisible = document.getElementById('view-conteudo')?.classList.contains('visible');
    if (conteudoVisible) {
      initContentSubnav();
      await loadDisciplinas();
      await loadQuestoes();
      await loadNoticias();
      initForms();
      renderDisciplinas();
      renderQuestoes();
      renderNoticias();

      // Seleciona aba inicial via parâmetro ?tab=questoes
      try {
        const params = new URLSearchParams(window.location.search);
        const initialTab = params.get('tab');
        if (initialTab) {
          const btn = document.querySelector(`.content-subnav .sub-btn[data-subview="${initialTab}"]`);
          if (btn) btn.click();
        }
      } catch(e) {}
    }
  }

  // Verifica inicialização ao trocar de view
  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      setTimeout(maybeInitContent, 0);
    });
  });
  // E na carga inicial
  // Se vier de assunto.html com hash #conteudo, certifique subview disciplinas
  if (location.hash === '#conteudo') {
    const linkConteudo = document.querySelector('[data-view="conteudo"]');
    if (linkConteudo) linkConteudo.click();
  }
  maybeInitContent();
})();

  const STORAGE_KEY_QUESTIONS = 'questionsStore';
  const STORAGE_KEY_NEWS = 'newsStore';
  
  async function loadQuestoes() {
    const S = window.__ADMIN_STATE__ || (typeof state !== 'undefined' ? state : { questoes: [] });
    try {
      const resp = await fetch(`${API_BASE}/questions`);
      const rows = await resp.json();
      S.questoes = Array.isArray(rows) ? rows : [];
    } catch (e) {
      console.warn('Falha ao carregar questions da API, usando localStorage', e);
      try {
        const raw = localStorage.getItem(STORAGE_KEY_QUESTIONS);
        S.questoes = raw ? JSON.parse(raw) : [];
      } catch (_) {
        S.questoes = [];
      }
    }
  }

  function saveQuestoes() {
    const S = window.__ADMIN_STATE__ || (typeof state !== 'undefined' ? state : { questoes: [] });
    // Intencionalmente vazio; persistência ocorre via API
  }

  async function deleteDisciplina(idx) {
    const S = window.__ADMIN_STATE__ || state;
    try {
      const item = S.disciplinas[idx];
      if (item && item.id != null) {
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
        await fetch(`${API_BASE}/subjects/${item.id}`, { method: 'DELETE', headers: authHeaders });
      }
    } catch (e) {
      console.warn('Falha ao remover assunto na API', e);
    }
    await loadDisciplinas();
    renderDisciplinas();
  }

  async function deleteQuestao(idx) {
    const S = window.__ADMIN_STATE__ || state;
    try {
      const item = S.questoes[idx];
      if (item && item.id != null) {
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
        await fetch(`${API_BASE}/questions/${item.id}`, { method: 'DELETE', headers: authHeaders });
      }
    } catch (e) {
      console.warn('Falha ao remover questão na API', e);
    }
    await loadQuestoes();
    renderQuestoes();
  }

  async function loadNoticias() {
    const S = window.__ADMIN_STATE__ || (typeof state !== 'undefined' ? state : { noticias: [] });
    try {
      const resp = await fetch(`${API_BASE}/news`);
      const rows = await resp.json();
      S.noticias = Array.isArray(rows) ? rows : [];
      // Migração: empurra itens do localStorage que não existem na API (match por título)
      try {
        const rawLocal = localStorage.getItem(STORAGE_KEY_NEWS);
        const localItems = rawLocal ? JSON.parse(rawLocal) : [];
        const titlesApi = new Set(S.noticias.map(n => String(n.title || '').toLowerCase()));
        const toPush = localItems.filter(n => {
          const t = String(n.title || '').toLowerCase();
          return t && !titlesApi.has(t);
        });
        if (toPush.length) {
          const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
          for (const n of toPush) {
            try {
              await fetch(`${API_BASE}/news`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders },
                body: JSON.stringify({ title: n.title, description: n.description || '', icon: n.icon || 'fas fa-newspaper', contentHtml: n.contentHtml || '' })
              });
            } catch (_) {}
          }
          // Recarrega da API após migração
          const resp2 = await fetch(`${API_BASE}/news`);
          const rows2 = await resp2.json();
          S.noticias = Array.isArray(rows2) ? rows2 : S.noticias;
        }
      } catch (_) {}
      localStorage.setItem(STORAGE_KEY_NEWS, JSON.stringify(S.noticias));
    } catch (e) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_NEWS);
        S.noticias = raw ? JSON.parse(raw) : [];
      } catch (_) {
        S.noticias = [];
      }
    }
  }

  function renderNoticias() {
    const S = window.__ADMIN_STATE__ || (typeof state !== 'undefined' ? state : { noticias: [] });
    const ul = document.getElementById('listaNoticias');
    if (!ul) return;
    ul.innerHTML = '';
    S.noticias.forEach((n, idx) => {
      const li = document.createElement('li');
      const icon = n.icon || 'fas fa-newspaper';
      const preview = (n.contentHtml || '').replace(/<[^>]+>/g, '').slice(0, 160);
      li.innerHTML = `<div><i class="${icon}"></i> <strong>${n.title || ''}</strong> <span class="meta">${n.description || ''}</span></div>` +
        (preview ? `<div class="content-preview">${preview}...</div>` : '') +
        `<div class="actions">`+
        `<button class="btn" data-edit-noticia="${idx}">Editar</button>`+
        `<button class="btn" data-del-noticia="${idx}">Remover</button>`+
        `</div>`;
      ul.appendChild(li);
    });
  }

  async function deleteNoticia(idx) {
    const S = window.__ADMIN_STATE__ || (typeof state !== 'undefined' ? state : { noticias: [] });
    try {
      const item = S.noticias[idx];
      if (item && item.id != null) {
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
        await fetch(`${API_BASE}/news/${item.id}`, { method: 'DELETE', headers: authHeaders });
      }
    } catch (e) {}
    await loadNoticias();
    renderNoticias();
  }

  // Usuários: criação simples via Supabase Admin
  (function initUsuarios() {
    const btn = document.getElementById('criarUsuarioBtn');
    const emailInput = document.getElementById('novoUsuarioEmail');
    const passInput = document.getElementById('novoUsuarioSenha');
    const msgEl = document.getElementById('novoUsuarioMsg');
    if (!btn || !emailInput || !passInput) return;
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const email = String(emailInput.value || '').trim().toLowerCase();
      const password = String(passInput.value || '');
      msgEl.textContent = '';
      if (!email) {
        msgEl.textContent = 'Informe um email válido';
        return;
      }
      try {
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
        const r = await fetch(`${API_BASE}/admin/users`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ email, password })
        });
        if (!r.ok) {
          const err = await r.json().catch(() => ({}));
          msgEl.textContent = `Falha: ${err.message || r.status}`;
          return;
        }
        const data = await r.json();
        msgEl.textContent = `Criado: ${data.email} (id: ${data.id})`;
        emailInput.value = '';
        passInput.value = '';
      } catch (e) {
        msgEl.textContent = 'Erro de rede';
      }
    });
  })();
