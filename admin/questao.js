(function(){
  const STORAGE_KEY_QUESTIONS = 'questionsStore';

  function qs(id){ return document.getElementById(id); }

  function loadQuestoes(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY_QUESTIONS);
      return raw ? JSON.parse(raw) : [];
    } catch(e){
      console.warn('Falha ao carregar questionsStore', e);
      return [];
    }
  }
  function saveQuestoes(list){
    localStorage.setItem(STORAGE_KEY_QUESTIONS, JSON.stringify(list));
  }

  const params = new URLSearchParams(window.location.search);
  const editIdx = params.has('idx') ? Number(params.get('idx')) : null;
  const questoes = loadQuestoes();
  let images = [];

  const imgInput = qs('questaoImagesInput');
  const imgPreview = qs('questaoImagesPreview');
  const toggleImagesBtn = qs('toggleImagesBtn');
  const altsList = qs('alternativasList');
  const addAltBtn = qs('addAltBtn');
  const altCorretaSelect = qs('altCorretaSelect');
  const cargoSelect = qs('questaoCargoSelect');
  const disciplinaSelect = qs('questaoDisciplinaSelect');
  const assuntoSelect = qs('questaoAssuntoSelect');

  // --- Disciplinas e Assuntos (subjectsStore) ---
  const STORAGE_KEY_SUBJECTS = 'subjectsStore';
  const API_BASE = 'http://127.0.0.1:3001/api';

  function loadSubjects(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SUBJECTS);
      return raw ? JSON.parse(raw) : [];
    } catch(e){
      console.warn('Falha ao carregar subjectsStore', e);
      return [];
    }
  }
  function saveSubjects(list){
    localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(list));
  }

  let subjects = loadSubjects();
  async function hydrateSubjectsFromAPI(){
    if (Array.isArray(subjects) && subjects.length > 0) return;
    try {
      const resp = await fetch(`${API_BASE}/subjects`);
      if (resp.ok) {
        const list = await resp.json();
        if (Array.isArray(list)) {
          subjects = list;
          saveSubjects(subjects);
          renderDisciplinaOptions();
          renderAssuntoOptions(disciplinaSelect ? disciplinaSelect.value : '');
        }
      }
    } catch(e){ console.warn('Falha ao hidratar subjects da API', e); }
  }

  function uniqueSections(list){
    const set = new Set();
    list.forEach(m => { if (m && typeof m.sectionId === 'string' && m.sectionId) set.add(m.sectionId); });
    return Array.from(set);
  }
  function renderDisciplinaOptions(){
    if (!disciplinaSelect) return;
    disciplinaSelect.innerHTML = '<option value="">Selecione a disciplina</option>';
    const sections = uniqueSections(subjects);
    sections.forEach(sec => {
      const opt = document.createElement('option');
      opt.value = sec;
      opt.textContent = sec;
      disciplinaSelect.appendChild(opt);
    });
  }
  function renderAssuntoOptions(selectedSection){
    if (!assuntoSelect) return;
    assuntoSelect.innerHTML = '<option value="">Selecione o assunto</option>';
    const filtered = subjects.filter(m => (selectedSection ? m.sectionId === selectedSection : true));
    filtered.forEach((m, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = m.title || m.nome || `Assunto ${idx+1}`;
      // Facilita futura resolução por id
      opt.dataset.subjectId = m.id != null ? String(m.id) : '';
      assuntoSelect.appendChild(opt);
    });
    assuntoSelect.disabled = filtered.length === 0;
  }
  function initDisciplinaAssunto(){
    renderDisciplinaOptions();
    renderAssuntoOptions(disciplinaSelect ? disciplinaSelect.value : '');
    if (disciplinaSelect){
      disciplinaSelect.addEventListener('change', ()=>{
        renderAssuntoOptions(disciplinaSelect.value || '');
      });
    }
  }

  // Mapeia índice -> letra (A, B, C, ... AA, AB, ...)
  function letterFromIndex(i){
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (i < alphabet.length) return alphabet[i];
    let n = i;
    let result = '';
    while (n >= 0){
      result = alphabet[n % 26] + result;
      n = Math.floor(n / 26) - 1;
    }
    return result;
  }

  function refreshAltLabels(){
    if (!altsList) return;
    const items = altsList.querySelectorAll('.alt-item');
    items.forEach((item, idx)=>{
      const L = letterFromIndex(idx);
      const labelEl = item.querySelector('.alt-label');
      if (labelEl) labelEl.textContent = L;
      const inputEl = item.querySelector('input[type="text"]');
      if (inputEl) inputEl.placeholder = `Alternativa ${L}`;
    });
  }

  function syncCorretaOptions(preselectIndex = null){
    if (!altCorretaSelect || !altsList) return;
    const items = altsList.querySelectorAll('.alt-item');
    const count = items.length;
    const prev = preselectIndex !== null && preselectIndex !== undefined
      ? preselectIndex
      : (altCorretaSelect.value !== '' ? Number(altCorretaSelect.value) : null);
    altCorretaSelect.innerHTML = '';
    if (count === 0){
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '—';
      altCorretaSelect.appendChild(opt);
      altCorretaSelect.value = '';
      altCorretaSelect.disabled = true;
      return;
    }
    for (let i = 0; i < count; i++){
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = letterFromIndex(i);
      altCorretaSelect.appendChild(opt);
    }
    altCorretaSelect.disabled = false;
    if (prev !== null && prev >= 0 && prev < count){
      altCorretaSelect.value = String(prev);
    } else {
      altCorretaSelect.value = '0';
    }
  }

  function addAltInput(value=''){
    if(!altsList) return;
    const div = document.createElement('div');
    div.className = 'alt-item';
    const label = document.createElement('span');
    label.className = 'alt-label';
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value || '';
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-alt';
    removeBtn.textContent = 'Remover';
    div.appendChild(label);
    div.appendChild(input);
    div.appendChild(removeBtn);
    altsList.appendChild(div);
    refreshAltLabels();
    syncCorretaOptions();
  }

  if (addAltBtn && altsList){
    addAltBtn.addEventListener('click', ()=> addAltInput(''));
    // Delegação para remover alternativa e atualizar letras e seletor
    altsList.addEventListener('click', (e)=>{
      const btn = e.target.closest('.remove-alt');
      if (!btn) return;
      const prevSel = altCorretaSelect && altCorretaSelect.value !== '' ? Number(altCorretaSelect.value) : null;
      const item = btn.closest('.alt-item');
      if (!item) return;
      item.remove();
      // Se todas foram removidas, mantém ao menos um campo
      const remaining = altsList.querySelectorAll('.alt-item').length;
      if (remaining === 0) addAltInput('');
      refreshAltLabels();
      syncCorretaOptions(prevSel);
    });
    // Garante que o primeiro item tenha rótulo correto (caso vindo do HTML)
    refreshAltLabels();
    syncCorretaOptions();
  }

  function renderImages(){
    if(!imgPreview) return;
    imgPreview.innerHTML = '';
    images.forEach((src, i)=>{
      const li = document.createElement('li');
      li.innerHTML = `<img src="${src}" alt="Imagem da questão" />\n        <button type="button" class="remove-image" data-index="${i}">Remover</button>`;
      imgPreview.appendChild(li);
    });
  }

  if (imgInput){
    imgInput.addEventListener('change', (e)=>{
      const files = Array.from(e.target.files || []);
      if(!files.length) return;
      files.forEach(file=>{
        if(!file.type || !file.type.startsWith('image/')) return;
        const reader = new FileReader();
        reader.onload = () => {
          images.push(String(reader.result));
          renderImages();
        };
        reader.readAsDataURL(file);
      });
      // limpa o input para permitir reenvio do mesmo arquivo se precisar
      e.target.value = '';
    });
  }

  if (imgPreview){
    imgPreview.addEventListener('click', (e)=>{
      const btn = e.target.closest('.remove-image');
      if(!btn) return;
      const idx = Number(btn.dataset.index);
      if(Number.isNaN(idx)) return;
      images.splice(idx,1);
      renderImages();
    });
  }

  if (toggleImagesBtn && imgPreview){
    toggleImagesBtn.addEventListener('click', ()=>{
      const isHidden = imgPreview.style.display === 'none';
      imgPreview.style.display = isHidden ? '' : 'none';
      toggleImagesBtn.textContent = isHidden ? 'Ocultar imagens' : 'Mostrar imagens';
      toggleImagesBtn.setAttribute('aria-expanded', String(isHidden));
    });
    // inicia visível
    imgPreview.style.display = '';
  }

  // Preenche formulário se for edição
  async function hydrateQuestaoFromAPIIfEditing(){
    if (editIdx !== null && !Number.isNaN(editIdx) && questoes[editIdx] && questoes[editIdx].id != null){
      try {
        const resp = await fetch(`${API_BASE}/questions`);
        if (!resp.ok) return;
        const all = await resp.json();
        const id = questoes[editIdx].id;
        const match = Array.isArray(all) ? all.find(q => q && q.id === id) : null;
        if (!match) return;
        questoes[editIdx] = match;
        saveQuestoes(questoes);
      } catch(e){ console.warn('Falha ao carregar questão da API', e); }
    }
  }

  function prefillEditing(){
    if (editIdx !== null && !Number.isNaN(editIdx) && questoes[editIdx]){
      const q = questoes[editIdx];
      qs('questaoHeading').textContent = 'Editar Questão';
      // Inicializa e preenche Disciplina/Assunto
      initDisciplinaAssunto();
      // Preenche cargo
      if (cargoSelect){
        cargoSelect.value = q.cargo || 'todos';
      }
      if (disciplinaSelect){
        const sec = (q.disciplinaSectionId || q.disciplina || '');
        if (sec){
          disciplinaSelect.value = sec;
        }
        renderAssuntoOptions(disciplinaSelect.value || '');
      }
      if (assuntoSelect){
        const selectedSection = disciplinaSelect ? disciplinaSelect.value : '';
        const filtered = subjects.filter(m => (selectedSection ? m.sectionId === selectedSection : true));
        let idxToSelect = null;
        if (q.subject_id != null){
          idxToSelect = filtered.findIndex(m => m && m.id === q.subject_id);
        }
        if (idxToSelect === null || idxToSelect < 0){
          if (typeof q.assuntoIndex === 'number') idxToSelect = q.assuntoIndex;
        }
        const count = assuntoSelect.options.length;
        if (idxToSelect !== null && idxToSelect >= 0 && idxToSelect < count){
          assuntoSelect.value = String(idxToSelect);
        }
      }
      const ta = qs('questaoEnunciado');
      if (ta) {
        if (q.pergunta) ta.value = q.pergunta;
        else if (q.perguntaHtml) {
          const div = document.createElement('div');
          div.innerHTML = q.perguntaHtml;
          ta.value = div.textContent || div.innerText || '';
        }
      }
      // Explicação do gabarito
      const gab = qs('questaoGabaritoExplicacao');
      if (gab) {
        gab.value = q.gabaritoExplicacao || '';
      }
      // Carrega alternativas existentes
      if (Array.isArray(q.alternativas)) {
        const a = q.alternativas;
        const f = (i) => (typeof a[i] === 'string' ? a[i] : '');
        if (qs('questaoAltA')) qs('questaoAltA').value = f(0);
        if (qs('questaoAltB')) qs('questaoAltB').value = f(1);
        if (qs('questaoAltC')) qs('questaoAltC').value = f(2);
        if (qs('questaoAltD')) qs('questaoAltD').value = f(3);
      }
      // Carrega imagens existentes
      if (Array.isArray(q.images) && q.images.length){
        images = q.images.slice(0);
        renderImages();
      }
      // Carrega alternativas dinâmicas
      if (altsList){
        altsList.innerHTML = '';
        if (Array.isArray(q.alternativas) && q.alternativas.length){
          q.alternativas.forEach(val => addAltInput(val || ''));
        } else {
          addAltInput('');
        }
        refreshAltLabels();
        const pre = (q.alternativaCorretaIndex != null) ? Number(q.alternativaCorretaIndex) : (q.corretaIndex != null ? Number(q.corretaIndex) : null);
        syncCorretaOptions(pre);
      }
    }
  }

  await hydrateSubjectsFromAPI();
  await hydrateQuestaoFromAPIIfEditing();
  prefillEditing();

  const form = qs('questaoForm');
  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const cargo = cargoSelect ? (cargoSelect.value || 'todos') : 'todos';
    const disciplina = disciplinaSelect ? (disciplinaSelect.value || '').trim() : '';
    const assuntoIndex = assuntoSelect && !assuntoSelect.disabled && assuntoSelect.value !== ''
      ? Number(assuntoSelect.value)
      : null;
    const selectedSection = disciplinaSelect ? disciplinaSelect.value : '';
    const filteredSubjects = subjects.filter(m => (selectedSection ? m.sectionId === selectedSection : true));
    const selectedSubject = (assuntoIndex !== null) ? filteredSubjects[assuntoIndex] : null;
    const assuntoTitulo = selectedSubject ? (selectedSubject.title || selectedSubject.nome || '') : '';
    const pergunta = qs('questaoEnunciado').value.trim();
    const gabaritoExplicacao = (qs('questaoGabaritoExplicacao') ? qs('questaoGabaritoExplicacao').value : '').trim();
    let alternativas = [];
    if (altsList){
      const inputs = altsList.querySelectorAll('input[type="text"]');
      alternativas = Array.from(inputs)
        .map(inp => (inp.value || '').trim())
        .filter(v => v.length > 0);
    }
    let alternativaCorretaIndex = null;
    if (altCorretaSelect && !altCorretaSelect.disabled){
      const val = altCorretaSelect.value;
      if (val !== ''){
        const idx = Number(val);
        if (!Number.isNaN(idx) && idx >= 0 && idx < alternativas.length){
          alternativaCorretaIndex = idx;
        }
      }
    }
    if(!pergunta){ alert('Preencha a pergunta.'); return; }

    const payload = {
      cargo,
      disciplina,
      disciplinaSectionId: disciplina,
      assuntoIndex,
      assuntoTitulo,
      pergunta,
      gabaritoExplicacao,
      images,
      alternativas,
      corretaIndex: alternativaCorretaIndex,
      assuntoId: selectedSubject && selectedSubject.id != null ? selectedSubject.id : null,
    };

    try {
      if (editIdx !== null && !Number.isNaN(editIdx) && questoes[editIdx] && questoes[editIdx].id != null){
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
        const resp = await fetch(`${API_BASE}/questions/${questoes[editIdx].id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify(payload),
        });
        if (!resp.ok) throw new Error(`Erro ao atualizar questão (${resp.status})`);
        const updated = await resp.json();
        questoes[editIdx] = updated;
      } else {
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {};
        const resp = await fetch(`${API_BASE}/questions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify(payload),
        });
        if (!resp.ok) throw new Error(`Erro ao criar questão (${resp.status})`);
        const created = await resp.json();
        if (editIdx !== null && !Number.isNaN(editIdx) && questoes[editIdx]) {
          questoes[editIdx] = created;
        } else {
          questoes.push(created);
        }
      }
    } catch (err) {
      console.warn('Falha na persistência via API, usando localStorage', err);
      if (editIdx !== null && !Number.isNaN(editIdx) && questoes[editIdx]){
        questoes[editIdx] = { ...questoes[editIdx], ...payload };
      } else {
        questoes.push(payload);
      }
    }

    saveQuestoes(questoes);
    // Volta ao painel conteúdo com aba Questões ativa
    window.location.href = '/admin/index.html?tab=questoes#conteudo';
  });

  // Inicializa selects na criação (quando não é edição)
  if (!(editIdx !== null && !Number.isNaN(editIdx) && questoes[editIdx])){
    initDisciplinaAssunto();
    hydrateSubjectsFromAPI();
  }
})();
