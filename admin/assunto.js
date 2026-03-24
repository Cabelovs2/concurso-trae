(function(){
  const STORAGE_KEY_SUBJECTS = 'subjectsStore';
  const API_BASE = 'http://127.0.0.1:3001/api';

  function qs(id){ return document.getElementById(id); }

  function loadDisciplinas(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SUBJECTS);
      return raw ? JSON.parse(raw) : [];
    } catch(e){
      console.warn('Falha ao carregar subjectsStore', e);
      return [];
    }
  }
  function saveDisciplinas(list){
    localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(list));
  }

  // Lê params: ?idx=NUMBER para edição
  const params = new URLSearchParams(window.location.search);
  const editIdx = params.has('idx') ? Number(params.get('idx')) : null;
  const disciplinas = loadDisciplinas();

  // Preenche formulário se for edição
  if (editIdx !== null && !Number.isNaN(editIdx) && disciplinas[editIdx]){
    const m = disciplinas[editIdx];
    qs('assuntoHeading').textContent = 'Editar Assunto';
    qs('assuntoTitulo').value = m.title || '';
    qs('assuntoDescricao').value = m.description || '';
    qs('assuntoSectionId').value = m.sectionId || '';
    // progresso removido
  }

  const form = qs('assuntoForm');
  // Inicializa editor Quill para conteúdo detalhado
  let quill;
  const quillContainer = document.getElementById('assuntoConteudo');
  const expandBtn = document.getElementById('editorExpandBtn');
  const editorBlock = document.querySelector('.rich-editor-block');
  if (quillContainer) {
    // Attributors de estilo para aceitar valores livres (px/pt/hex) na colagem
    try {
      const FontStyle = Quill.import('attributors/style/font');
      const ColorStyle = Quill.import('attributors/style/color');
      const BackgroundStyle = Quill.import('attributors/style/background');
      const AlignStyle = Quill.import('attributors/style/align');
      Quill.register(FontStyle, true);
      Quill.register(ColorStyle, true);
      Quill.register(BackgroundStyle, true);
      Quill.register(AlignStyle, true);
      // Não registrar Size whitelist do Quill; usamos Style livre acima
    } catch(_){}
    // Attributors customizados para aplicar cor de fundo e da borda esquerda em blocos (ex.: blockquote)
    try {
      const Parchment = Quill.import('parchment');
      const HighlightBg = new Parchment.Attributor.Style('highlight-bg', 'background-color', { scope: Parchment.Scope.BLOCK });
      const HighlightBorder = new Parchment.Attributor.Style('highlight-border', 'border-left-color', { scope: Parchment.Scope.BLOCK });
      Quill.register(HighlightBg, true);
      Quill.register(HighlightBorder, true);
      // Attributor de tamanho inline sem whitelist para aceitar valores como '13pt'
      const SizeFree = new Parchment.Attributor.Style('size', 'font-size', { scope: Parchment.Scope.INLINE });
      Quill.register(SizeFree, true);
    } catch(_){}
    // Habilita plugin de redimensionamento de imagem, se disponível
    (function(){
      const ImageResizeModule = (window.ImageResize && window.ImageResize.default) ? window.ImageResize.default : window.ImageResize;
      if (ImageResizeModule) {
        Quill.register('modules/imageResize', ImageResizeModule);
      }
    })();
    quill = new Quill('#assuntoConteudo', {
      theme: 'snow',
      placeholder: 'Digite aqui o conteúdo com negrito, listas, links...',
      modules: {
        toolbar: {
          container: [
            [{ header: [1, 2, 3, false] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ color: [] }, { background: [] }],
            [{ align: [] }],
            [{ list: 'ordered' }, { list: 'bullet' }],
            ['blockquote', 'code-block', 'destaque'],
            ['size-decrease', 'size-increase'],
            ['link', 'image'],
            ['clean']
          ],
          handlers: {
            destaque: function() {
              try {
                const range = quill.getSelection();
                if (!range) {
                  quill.focus();
                }
                const fmt = quill.getFormat(range || undefined);
                const isOn = !!(fmt && fmt.blockquote);
                quill.format('blockquote', !isOn);
                // Ao ativar, aplica a cor escolhida; ao desativar, limpa
                const colorPicker = document.querySelector('.ql-toolbar select.ql-destaque-color');
                const chosen = (colorPicker && colorPicker.value) ? colorPicker.value : '#f3f4f6';
                const borderMap = {
                  '#f3f4f6': '#9ca3af',
                  '#fef3c7': '#f59e0b',
                  '#dbeafe': '#3b82f6',
                  '#dcfce7': '#22c55e',
                  '#ffe4e6': '#fb7185'
                };
                const borderColor = borderMap[chosen] || chosen;
                if (!isOn) {
                  quill.format('highlight-bg', chosen);
                  quill.format('highlight-border', borderColor);
                } else {
                  quill.format('highlight-bg', false);
                  quill.format('highlight-border', false);
                }
              } catch(_){
                // fallback simples
                quill.format('blockquote', true);
              }
            },
            'size-increase': function() {
              const range = quill.getSelection(true); // foca e obtém seleção/cursor
              const fmt = quill.getFormat(range || undefined);
              const curr = fmt.size || '12pt';
              const next = stepFontSize(curr, +1);
              quill.format('size', next);
            },
            'size-decrease': function() {
              const range = quill.getSelection(true); // foca e obtém seleção/cursor
              const fmt = quill.getFormat(range || undefined);
              const curr = fmt.size || '12pt';
              const next = stepFontSize(curr, -1);
              quill.format('size', next);
            }
          }
        },
        imageResize: {
          // estilos discretos compatíveis com tema escuro
          displayStyles: {
            backgroundColor: 'rgba(255,255,255,0.06)',
            border: '1px solid #283446',
            color: '#e5e7eb'
          },
          // Habilita módulos do plugin
          modules: [ 'Resize', 'DisplaySize', 'Toolbar' ]
        }
      }
    });

    // === Autosave: persiste rascunho enquanto digita ===
    const DRAFT_KEY = (editIdx !== null && !Number.isNaN(editIdx))
      ? `draft_assunto_${editIdx}`
      : 'draft_assunto_new';

    function readDraft(){
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch(_) { return null; }
    }
    function writeDraft(){
      try {
        const iconGrid = document.getElementById('iconGrid');
        const payload = {
          title: qs('assuntoTitulo')?.value || '',
          description: qs('assuntoDescricao')?.value || '',
          sectionId: qs('assuntoSectionId')?.value || '',
          icon: iconGrid ? (iconGrid.dataset.selectedIcon || '') : '',
          contentHtml: quill ? (quill.root.innerHTML || '') : '',
          updatedAt: Date.now()
        };
        localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
      } catch(_) {}
    }
    function restoreDraft(){
      const d = readDraft();
      if (!d) return;
      try {
        if (d.title) qs('assuntoTitulo').value = d.title;
        if (d.description) qs('assuntoDescricao').value = d.description;
        if (d.sectionId) qs('assuntoSectionId').value = d.sectionId;
        // Restaura ícone selecionado
        if (typeof d.icon === 'string' && d.icon) {
          renderIconGrid(d.icon);
          const grid = document.getElementById('iconGrid');
          if (grid) grid.dataset.selectedIcon = d.icon;
        }
        if (d.contentHtml && quill) {
          quill.root.innerHTML = d.contentHtml;
        }
      } catch(_) {}
    }
    // Restaurar na carga inicial
    restoreDraft();
    // Salvar ao digitar/alterar (debounce simples)
    let draftTimer = null;
    function scheduleDraft(){
      if (draftTimer) clearTimeout(draftTimer);
      draftTimer = setTimeout(writeDraft, 300);
    }
    ['assuntoTitulo','assuntoDescricao','assuntoSectionId'].forEach(id => {
      const el = qs(id);
      if (el) el.addEventListener('input', scheduleDraft);
    });
    // Ícone (via grade)
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (t && (t.closest && t.closest('#iconGrid li'))) {
        scheduleDraft();
      }
    });
    // Conteúdo rico
    quill.on('text-change', scheduleDraft);

    // Salva antes de fechar a página
    window.addEventListener('beforeunload', writeDraft);

    // Garantir área de texto ampla mesmo vazia: min-height via estilo inline
    try {
      const containerEl = document.getElementById('assuntoConteudo');
      if (containerEl) {
        containerEl.style.minHeight = '520px';
        containerEl.style.height = '520px';
        const innerEl = containerEl.querySelector('.ql-editor');
        if (innerEl) {
          innerEl.style.minHeight = '520px';
          innerEl.style.height = '100%';
        }
      }
    } catch(_) {}

    // Ajusta o rótulo e ícone do botão customizado 'Destaque'
    setTimeout(() => {
      const btn = document.querySelector('.ql-toolbar button.ql-destaque');
      if (btn) {
        btn.innerHTML = '<i class="fas fa-highlighter"></i>';
        btn.setAttribute('title', 'Aplicar destaque (citação estilizada)');
        btn.setAttribute('aria-label', 'Destaque');
      }
      // Ícones dos botões de fonte
      const inc = document.querySelector('.ql-toolbar button.ql-size-increase');
      const dec = document.querySelector('.ql-toolbar button.ql-size-decrease');
      if (inc) { inc.innerHTML = 'A+'; inc.setAttribute('title', 'Aumentar fonte'); }
      if (dec) { dec.innerHTML = 'A-'; dec.setAttribute('title', 'Diminuir fonte'); }
      const toolbarEl = document.querySelector('.ql-toolbar');
      // Dropdown de tamanho de fonte em pt
      if (toolbarEl && !toolbarEl.querySelector('select.ql-font-size')) {
        const sizeSelect = document.createElement('select');
        sizeSelect.className = 'ql-font-size';
        sizeSelect.title = 'Tamanho da fonte (pt)';
        const sizes = ['10pt','12pt','14pt','16pt','18pt','24pt','32pt'];
        sizes.forEach(val => {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = val;
          sizeSelect.appendChild(opt);
        });
        const target = inc && inc.parentElement ? inc.parentElement : toolbarEl;
        target.appendChild(sizeSelect);
        sizeSelect.addEventListener('change', () => {
          const range = quill.getSelection(true);
          const val = sizeSelect.value;
          // aplica no cursor/seleção atual
          quill.format('size', val);
        });
      }
      // Adiciona seletor de cor ao lado do botão Destaque
      if (toolbarEl && !toolbarEl.querySelector('select.ql-destaque-color')) {
        const select = document.createElement('select');
        select.className = 'ql-destaque-color';
        select.title = 'Cor de fundo do destaque';
        const options = [
          { label: 'Cinza', value: '#f3f4f6' },
          { label: 'Amarelo', value: '#fef3c7' },
          { label: 'Azul', value: '#dbeafe' },
          { label: 'Verde', value: '#dcfce7' },
          { label: 'Rosa', value: '#ffe4e6' }
        ];
        options.forEach(({ label, value }) => {
          const opt = document.createElement('option');
          opt.value = value;
          opt.textContent = label;
          select.appendChild(opt);
        });
        // insere próximo ao botão destaque
        if (btn && btn.parentElement) {
          btn.parentElement.appendChild(select);
        } else {
          toolbarEl.appendChild(select);
        }
        // Handler: altera cor do destaque ativo
        select.addEventListener('change', () => {
          const range = quill.getSelection();
          if (!range) return;
          const fmt = quill.getFormat(range);
          if (fmt && fmt.blockquote) {
            const c = select.value;
            const borderMap = {
              '#f3f4f6': '#9ca3af',
              '#fef3c7': '#f59e0b',
              '#dbeafe': '#3b82f6',
              '#dcfce7': '#22c55e',
              '#ffe4e6': '#fb7185'
            };
            const borderColor = borderMap[c] || c;
            quill.format('highlight-bg', c);
            quill.format('highlight-border', borderColor);
          }
        });
      }
    }, 0);

    // Intercepta paste para usar HTML da área de transferência
    quill.root.addEventListener('paste', (e) => {
      const html = e.clipboardData && e.clipboardData.getData('text/html');
      if (html) {
        e.preventDefault();
        const range = quill.getSelection(true);
        quill.clipboard.dangerouslyPasteHTML(range.index, html);
      }
    });

    // Matchers para preservar estilos comuns do Word
    function applyAttrs(delta, attrs){
      if (!attrs || !Object.keys(attrs).length) return delta;
      delta.ops.forEach(op => {
        op.attributes = Object.assign({}, op.attributes || {}, attrs);
      });
      return delta;
    }
    quill.clipboard.addMatcher('SPAN', (node, delta) => {
      const s = node.style || {};
      const attrs = {};
      if (s.fontSize) attrs.size = s.fontSize; // ex.: 12pt, 14px
      if (s.color) attrs.color = s.color; // ex.: rgb(), #hex
      if (s.backgroundColor) attrs.background = s.backgroundColor;
      if (s.textAlign) attrs.align = s.textAlign; // left, center, right, justify
      return applyAttrs(delta, attrs);
    });
    quill.clipboard.addMatcher('FONT', (node, delta) => {
      const attrs = {};
      if (node.color) attrs.color = node.color;
      if (node.face) attrs.font = node.face;
      if (node.size) {
        const sizeMap = { '1':'8pt','2':'10pt','3':'12pt','4':'14pt','5':'18pt','6':'24pt','7':'32pt' };
        attrs.size = sizeMap[node.size] || node.size;
      }
      return applyAttrs(delta, attrs);
    });
    quill.clipboard.addMatcher('P', (node, delta) => {
      const s = node.style || {};
      const attrs = {};
      if (s.textAlign) attrs.align = s.textAlign;
      return applyAttrs(delta, attrs);
    });
  }

  // Redimensionamento horizontal por arraste
  (function(){
    const wrapper = document.querySelector('.rich-editor-wrapper');
    const handle = wrapper ? wrapper.querySelector('.editor-resize-handle') : null;
    const grip = wrapper ? wrapper.querySelector('.editor-resize-grip') : null;
    const editor = document.getElementById('assuntoConteudo');
    if (!editor || (!handle && !grip)) return;

    // Ocultar o grip quando o editor estiver em foco
    const quillContainer = editor && editor.parentElement ? editor.parentElement : null;
    const focusTargets = [editor, quillContainer, wrapper].filter(Boolean);
    focusTargets.forEach(el => {
      el.addEventListener('focusin', () => {
        wrapper && wrapper.classList.add('is-focused');
      });
      el.addEventListener('focusout', () => {
        // Pequeno delay para evitar flicker ao mover foco dentro do wrapper
        setTimeout(() => {
          if (!wrapper.contains(document.activeElement)) {
            wrapper && wrapper.classList.remove('is-focused');
          }
        }, 0);
      });
    });

    let dragging = false;
    let startX = 0;
    let startWidth = 0;

    function onPointerDown(e){
      dragging = true;
      startX = (e.touches ? e.touches[0].clientX : e.clientX);
      startWidth = editor.offsetWidth;
      document.body.classList.add('resizing-editor');
      e.preventDefault();
    }
    function onPointerMove(e){
      if (!dragging) return;
      const x = (e.touches ? e.touches[0].clientX : e.clientX);
      const delta = x - startX;
      const containerMax = Math.min(window.innerWidth - 40, 1200);
      const newWidth = Math.min(Math.max(startWidth + delta, 360), containerMax);
      editor.style.width = newWidth + 'px';
    }
    function onPointerUp(){
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('resizing-editor');
    }

    [handle, grip].forEach(el => {
      if (!el) return;
      el.addEventListener('mousedown', onPointerDown);
      el.addEventListener('touchstart', onPointerDown, { passive: false });
    });
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('touchmove', onPointerMove, { passive: false });
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('touchend', onPointerUp);
  })();

  // Toggle de tela cheia
  if (expandBtn && editorBlock) {
    let isFullscreen = false;
    function enterFullscreen() {
      editorBlock.classList.add('editor-fullscreen');
      if (editorBlock.requestFullscreen) {
        editorBlock.requestFullscreen().catch(()=>{});
      }
      expandBtn.textContent = 'Reduzir editor';
      isFullscreen = true;
    }
    function exitFullscreen() {
      editorBlock.classList.remove('editor-fullscreen');
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(()=>{});
      }
      expandBtn.textContent = 'Expandir editor';
      isFullscreen = false;
    }
    expandBtn.addEventListener('click', () => {
      if (!isFullscreen) enterFullscreen(); else exitFullscreen();
    });
    // Sincronizar caso usuário saia de fullscreen por tecla ESC
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && isFullscreen) {
        exitFullscreen();
      }
    });
  }
  // Icones comuns para facilitar seleção
  const commonIcons = [
    'fas fa-book', 'fas fa-gavel', 'fas fa-heart', 'fas fa-stethoscope',
    'fas fa-hospital', 'fas fa-user-nurse', 'fas fa-clipboard-list',
    'fas fa-balance-scale', 'fas fa-shield-alt', 'fas fa-users',
    'fas fa-map', 'fas fa-syringe'
  ];

  function renderIconGrid(selected) {
    const grid = document.getElementById('iconGrid');
    if (!grid) return;
    grid.innerHTML = '';
    commonIcons.forEach((cls) => {
      const li = document.createElement('li');
      li.innerHTML = `<i class="${cls}"></i>`;
      if (selected && selected === cls) li.classList.add('active');
      li.addEventListener('click', () => {
        document.querySelectorAll('#iconGrid li').forEach(el => el.classList.remove('active'));
        li.classList.add('active');
        grid.dataset.selectedIcon = cls;
      });
      grid.appendChild(li);
    });
  }

  // Define ícone inicial na edição
  const initialIcon = (editIdx !== null && disciplinas[editIdx] && disciplinas[editIdx].icon) ? disciplinas[editIdx].icon : '';
  renderIconGrid(initialIcon);

  // Se edição, carrega conteúdo detalhado no editor
  if (quill && editIdx !== null && disciplinas[editIdx] && disciplinas[editIdx].contentHtml) {
    quill.root.innerHTML = disciplinas[editIdx].contentHtml;
  }

  // Hidratar dados da API se houver ID
  async function hydrateAssuntoFromAPIIfEditing() {
    if (editIdx !== null && !Number.isNaN(editIdx) && disciplinas[editIdx]) {
      try {
        const resp = await fetch(`${API_BASE}/subjects`);
        if (!resp.ok) return;
        const all = await resp.json();
        const local = disciplinas[editIdx];
        const match = Array.isArray(all)
          ? all.find(s => (local.id != null && s.id === local.id) || (local.title && s.title === local.title))
          : null;
        if (!match) return;
        qs('assuntoHeading').textContent = 'Editar Assunto';
        qs('assuntoTitulo').value = match.title || '';
        qs('assuntoDescricao').value = match.description || '';
        qs('assuntoSectionId').value = match.sectionId || '';
        renderIconGrid(match.icon || initialIcon || '');
        if (quill && match.contentHtml) quill.root.innerHTML = match.contentHtml;
        disciplinas[editIdx] = match;
        saveDisciplinas(disciplinas);
      } catch (e) {
        console.warn('Falha ao carregar assunto da API', e);
      }
    }
  }
  hydrateAssuntoFromAPIIfEditing();

  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const title = qs('assuntoTitulo').value.trim();
    const description = qs('assuntoDescricao').value.trim();
    const iconGrid = document.getElementById('iconGrid');
    const icon = iconGrid ? (iconGrid.dataset.selectedIcon || '').trim() : '';
    const sectionId = qs('assuntoSectionId').value.trim();
    const contentHtml = quill ? quill.root.innerHTML.trim() : '';
    // progresso removido
    if(!title){ alert('Informe o título da disciplina.'); return; }
    if(!icon){ alert('Selecione um ícone na grade.'); return; }

    const payload = { title, description, icon, sectionId: sectionId||undefined, contentHtml };

    try {
      if (editIdx !== null && !Number.isNaN(editIdx) && disciplinas[editIdx]){
        const existing = disciplinas[editIdx];
        if (existing.id != null) {
          const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
          const resp = await fetch(`${API_BASE}/subjects/${existing.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify(payload),
          });
          if (!resp.ok) throw new Error(`Erro ao atualizar assunto (${resp.status})`);
          const updated = await resp.json();
          disciplinas[editIdx] = updated;
        } else {
          const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
          const resp = await fetch(`${API_BASE}/subjects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify(payload),
          });
          if (!resp.ok) throw new Error(`Erro ao criar assunto (${resp.status})`);
          const created = await resp.json();
          disciplinas[editIdx] = created;
        }
      } else {
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
        const resp = await fetch(`${API_BASE}/subjects`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify(payload),
        });
        if (!resp.ok) throw new Error(`Erro ao criar assunto (${resp.status})`);
        const created = await resp.json();
        disciplinas.push(created);
      }
    } catch (err) {
      console.warn('Falha na persistência via API, usando localStorage', err);
      if (editIdx !== null && !Number.isNaN(editIdx) && disciplinas[editIdx]){
        disciplinas[editIdx] = { ...disciplinas[editIdx], ...payload };
      } else {
        disciplinas.push(payload);
      }
    }

    saveDisciplinas(disciplinas);
    // Limpa rascunho salvo automaticamente ao concluir
    try {
      const DRAFT_KEY_SUBMIT = (editIdx !== null && !Number.isNaN(editIdx))
        ? `draft_assunto_${editIdx}`
        : 'draft_assunto_new';
      localStorage.removeItem(DRAFT_KEY_SUBMIT);
    } catch(_){ }
    // Redireciona de volta para admin
    window.location.href = './index.html#conteudo';
  });
})();

// Helper: muda tamanho de fonte em passos de 1pt, limitado entre 8pt e 48pt
function stepFontSize(curr, delta){
  // aceita formatos como '12pt', '14px' ou valores predefinidos do Quill
  let n;
  if (typeof curr === 'string' && curr.endsWith('pt')) {
    n = parseFloat(curr);
  } else if (typeof curr === 'string' && curr.endsWith('px')) {
    n = parseFloat(curr) * 0.75; // 1pt ≈ 1.333px
  } else {
    const map = { 'small': 10, 'normal': 12, 'large': 18, 'huge': 32 };
    n = map[curr] || 12;
  }
  n = Math.max(8, Math.min(48, n + delta));
  return n + 'pt';
}
