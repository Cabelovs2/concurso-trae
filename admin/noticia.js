;(function(){
  const STORAGE_KEY_NEWS = 'newsStore'
  const API_BASE = 'http://127.0.0.1:3001/api'
  function qs(id){ return document.getElementById(id) }
  function readStore(){
    try{ const raw = localStorage.getItem(STORAGE_KEY_NEWS); return raw ? JSON.parse(raw) : [] }catch(_){ return [] }
  }
  function writeStore(rows){ localStorage.setItem(STORAGE_KEY_NEWS, JSON.stringify(rows||[])) }
  const params = new URLSearchParams(window.location.search)
  const editIdx = params.has('idx') ? Number(params.get('idx')) : null
  const noticias = readStore()
  if (editIdx !== null && !Number.isNaN(editIdx) && noticias[editIdx]){
    const m = noticias[editIdx]
    qs('noticiaHeading').textContent = 'Editar Notícia'
    qs('noticiaTitulo').value = m.title || ''
    qs('noticiaDescricao').value = m.description || ''
  }
  const form = qs('noticiaForm')
  let quill
  const quillContainer = document.getElementById('noticiaConteudo')
  const expandBtn = document.getElementById('editorExpandBtn')
  const editorBlock = document.querySelector('.rich-editor-block')
  if (quillContainer) {
    try {
      const FontStyle = Quill.import('attributors/style/font')
      const ColorStyle = Quill.import('attributors/style/color')
      const BackgroundStyle = Quill.import('attributors/style/background')
      const AlignStyle = Quill.import('attributors/style/align')
      Quill.register(FontStyle, true)
      Quill.register(ColorStyle, true)
      Quill.register(BackgroundStyle, true)
      Quill.register(AlignStyle, true)
    } catch(_) {}
    try {
      const Parchment = Quill.import('parchment')
      const HighlightBg = new Parchment.Attributor.Style('highlight-bg', 'background-color', { scope: Parchment.Scope.BLOCK })
      const HighlightBorder = new Parchment.Attributor.Style('highlight-border', 'border-left-color', { scope: Parchment.Scope.BLOCK })
      Quill.register(HighlightBg, true)
      Quill.register(HighlightBorder, true)
      const SizeFree = new Parchment.Attributor.Style('size', 'font-size', { scope: Parchment.Scope.INLINE })
      Quill.register(SizeFree, true)
    } catch(_) {}
    ;(function(){
      const ImageResizeModule = (window.ImageResize && window.ImageResize.default) ? window.ImageResize.default : window.ImageResize
      if (ImageResizeModule) Quill.register('modules/imageResize', ImageResizeModule)
    })()
    quill = new Quill('#noticiaConteudo', {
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
                const range = quill.getSelection()
                if (!range) quill.focus()
                const fmt = quill.getFormat(range || undefined)
                const isOn = !!(fmt && fmt.blockquote)
                quill.format('blockquote', !isOn)
                const colorPicker = document.querySelector('.ql-toolbar select.ql-destaque-color')
                const chosen = (colorPicker && colorPicker.value) ? colorPicker.value : '#f3f4f6'
                const borderMap = { '#f3f4f6': '#9ca3af', '#fef3c7': '#f59e0b', '#dbeafe': '#3b82f6', '#dcfce7': '#22c55e', '#ffe4e6': '#fb7185' }
                const borderColor = borderMap[chosen] || chosen
                if (!isOn) {
                  quill.format('highlight-bg', chosen)
                  quill.format('highlight-border', borderColor)
                } else {
                  quill.format('highlight-bg', false)
                  quill.format('highlight-border', false)
                }
              } catch(_){ quill.format('blockquote', true) }
            },
            'size-increase': function() {
              const range = quill.getSelection(true)
              const fmt = quill.getFormat(range || undefined)
              const curr = fmt.size || '12pt'
              const next = stepFontSize(curr, +1)
              quill.format('size', next)
            },
            'size-decrease': function() {
              const range = quill.getSelection(true)
              const fmt = quill.getFormat(range || undefined)
              const curr = fmt.size || '12pt'
              const next = stepFontSize(curr, -1)
              quill.format('size', next)
            }
          }
        },
        imageResize: {
          displayStyles: { backgroundColor: 'rgba(255,255,255,0.06)', border: '1px solid #283446', color: '#e5e7eb' },
          modules: [ 'Resize', 'DisplaySize', 'Toolbar' ]
        }
      }
    })
    const DRAFT_KEY = (editIdx !== null && !Number.isNaN(editIdx)) ? `draft_noticia_${editIdx}` : 'draft_noticia_new'
    function readDraft(){
      try{ const raw = localStorage.getItem(DRAFT_KEY); return raw ? JSON.parse(raw) : null }catch(_){ return null }
    }
    function writeDraft(){
      try{
        const iconGrid = document.getElementById('iconGrid')
        const payload = {
          title: qs('noticiaTitulo')?.value || '',
          description: qs('noticiaDescricao')?.value || '',
          icon: iconGrid ? (iconGrid.dataset.selectedIcon || '') : '',
          contentHtml: quill ? (quill.root.innerHTML || '') : '',
          updatedAt: Date.now()
        }
        localStorage.setItem(DRAFT_KEY, JSON.stringify(payload))
      } catch(_) {}
    }
    function restoreDraft(){
      const d = readDraft()
      if (!d) return
      try {
        if (d.title) qs('noticiaTitulo').value = d.title
        if (d.description) qs('noticiaDescricao').value = d.description
        if (typeof d.icon === 'string' && d.icon) {
          renderIconGrid(d.icon)
          const grid = document.getElementById('iconGrid')
          if (grid) grid.dataset.selectedIcon = d.icon
        }
        if (d.contentHtml && quill) quill.root.innerHTML = d.contentHtml
      } catch(_) {}
    }
    restoreDraft()
    let draftTimer = null
    function scheduleDraft(){ if (draftTimer) clearTimeout(draftTimer); draftTimer = setTimeout(writeDraft, 300) }
    ;['noticiaTitulo','noticiaDescricao'].forEach(id => { const el = qs(id); if (el) el.addEventListener('input', scheduleDraft) })
    document.addEventListener('click', (e) => { const t = e.target; if (t && (t.closest && t.closest('#iconGrid li'))) scheduleDraft() })
    quill.on('text-change', scheduleDraft)
    window.addEventListener('beforeunload', writeDraft)
    try {
      const containerEl = document.getElementById('noticiaConteudo')
      if (containerEl) {
        containerEl.style.minHeight = '520px'
        containerEl.style.height = '520px'
        const innerEl = containerEl.querySelector('.ql-editor')
        if (innerEl) { innerEl.style.minHeight = '520px'; innerEl.style.height = '100%' }
      }
    } catch(_) {}
    setTimeout(() => {
      const btn = document.querySelector('.ql-toolbar button.ql-destaque')
      if (btn) {
        btn.innerHTML = '<i class="fas fa-highlighter"></i>'
        btn.setAttribute('title', 'Aplicar destaque')
        btn.setAttribute('aria-label', 'Destaque')
      }
      const inc = document.querySelector('.ql-toolbar button.ql-size-increase')
      const dec = document.querySelector('.ql-toolbar button.ql-size-decrease')
      if (inc) { inc.innerHTML = 'A+'; inc.setAttribute('title', 'Aumentar fonte') }
      if (dec) { dec.innerHTML = 'A-'; dec.setAttribute('title', 'Diminuir fonte') }
      const toolbarEl = document.querySelector('.ql-toolbar')
      if (toolbarEl && !toolbarEl.querySelector('select.ql-font-size')) {
        const sizeSelect = document.createElement('select')
        sizeSelect.className = 'ql-font-size'
        sizeSelect.title = 'Tamanho da fonte (pt)'
        ;['10pt','12pt','14pt','16pt','18pt','24pt','32pt'].forEach(val => { const opt = document.createElement('option'); opt.value = val; opt.textContent = val; sizeSelect.appendChild(opt) })
        const target = inc && inc.parentElement ? inc.parentElement : toolbarEl
        target.appendChild(sizeSelect)
        sizeSelect.addEventListener('change', () => { const range = quill.getSelection(true); const val = sizeSelect.value; quill.format('size', val) })
      }
      if (toolbarEl && !toolbarEl.querySelector('select.ql-destaque-color')) {
        const select = document.createElement('select')
        select.className = 'ql-destaque-color'
        select.title = 'Cor de fundo do destaque'
        ;[
          { label: 'Cinza', value: '#f3f4f6' },
          { label: 'Amarelo', value: '#fef3c7' },
          { label: 'Azul', value: '#dbeafe' },
          { label: 'Verde', value: '#dcfce7' },
          { label: 'Rosa', value: '#ffe4e6' }
        ].forEach(({ label, value }) => { const opt = document.createElement('option'); opt.value = value; opt.textContent = label; select.appendChild(opt) })
        const btnEl = document.querySelector('.ql-toolbar button.ql-destaque')
        if (btnEl && btnEl.parentElement) btnEl.parentElement.appendChild(select); else toolbarEl.appendChild(select)
        select.addEventListener('change', () => {
          const range = quill.getSelection()
          if (!range) return
          const fmt = quill.getFormat(range)
          if (fmt && fmt.blockquote) {
            const c = select.value
            const borderMap = { '#f3f4f6': '#9ca3af', '#fef3c7': '#f59e0b', '#dbeafe': '#3b82f6', '#dcfce7': '#22c55e', '#ffe4e6': '#fb7185' }
            const borderColor = borderMap[c] || c
            quill.format('highlight-bg', c)
            quill.format('highlight-border', borderColor)
          }
        })
      }
    }, 0)
    quill.root.addEventListener('paste', (e) => {
      const html = e.clipboardData && e.clipboardData.getData('text/html')
      if (html) { e.preventDefault(); const range = quill.getSelection(true); quill.clipboard.dangerouslyPasteHTML(range.index, html) }
    })
    function applyAttrs(delta, attrs){
      if (!attrs || !Object.keys(attrs).length) return delta
      delta.ops.forEach(op => { op.attributes = Object.assign({}, op.attributes || {}, attrs) })
      return delta
    }
    quill.clipboard.addMatcher('SPAN', (node, delta) => {
      const s = node.style || {}
      const attrs = {}
      if (s.fontSize) attrs.size = s.fontSize
      if (s.color) attrs.color = s.color
      if (s.backgroundColor) attrs.background = s.backgroundColor
      if (s.textAlign) attrs.align = s.textAlign
      return applyAttrs(delta, attrs)
    })
    quill.clipboard.addMatcher('FONT', (node, delta) => {
      const attrs = {}
      if (node.color) attrs.color = node.color
      if (node.face) attrs.font = node.face
      if (node.size) {
        const sizeMap = { '1':'8pt','2':'10pt','3':'12pt','4':'14pt','5':'18pt','6':'24pt','7':'32pt' }
        attrs.size = sizeMap[node.size] || node.size
      }
      return applyAttrs(delta, attrs)
    })
    quill.clipboard.addMatcher('P', (node, delta) => {
      const s = node.style || {}
      const attrs = {}
      if (s.textAlign) attrs.align = s.textAlign
      return applyAttrs(delta, attrs)
    })
  }
  ;(function(){
    const wrapper = document.querySelector('.rich-editor-wrapper')
    const handle = wrapper ? wrapper.querySelector('.editor-resize-handle') : null
    const grip = wrapper ? wrapper.querySelector('.editor-resize-grip') : null
    const editor = document.getElementById('noticiaConteudo')
    if (!editor || (!handle && !grip)) return
    const quillContainer = editor && editor.parentElement ? editor.parentElement : null
    const focusTargets = [editor, quillContainer, wrapper].filter(Boolean)
    focusTargets.forEach(el => {
      el.addEventListener('focusin', () => { wrapper && wrapper.classList.add('is-focused') })
      el.addEventListener('focusout', () => { setTimeout(() => { if (!wrapper.contains(document.activeElement)) { wrapper && wrapper.classList.remove('is-focused') } }, 0) })
    })
    let dragging = false
    let startX = 0
    let startWidth = 0
    function onPointerDown(e){
      dragging = true
      startX = (e.touches ? e.touches[0].clientX : e.clientX)
      startWidth = editor.offsetWidth
      document.body.classList.add('resizing-editor')
      e.preventDefault()
    }
    function onPointerMove(e){
      if (!dragging) return
      const x = (e.touches ? e.touches[0].clientX : e.clientX)
      const delta = x - startX
      const containerMax = Math.min(window.innerWidth - 40, 1200)
      const newWidth = Math.min(Math.max(startWidth + delta, 360), containerMax)
      editor.style.width = newWidth + 'px'
    }
    function onPointerUp(){
      if (!dragging) return
      dragging = false
      document.body.classList.remove('resizing-editor')
    }
    ;[handle, grip].forEach(el => { if (!el) return; el.addEventListener('mousedown', onPointerDown); el.addEventListener('touchstart', onPointerDown, { passive: false }) })
    window.addEventListener('mousemove', onPointerMove)
    window.addEventListener('touchmove', onPointerMove, { passive: false })
    window.addEventListener('mouseup', onPointerUp)
    window.addEventListener('touchend', onPointerUp)
  })()
  if (expandBtn && editorBlock) {
    let isFullscreen = false
    function enterFullscreen() {
      editorBlock.classList.add('editor-fullscreen')
      if (editorBlock.requestFullscreen) { editorBlock.requestFullscreen().catch(()=>{}) }
      expandBtn.textContent = 'Reduzir editor'
      isFullscreen = true
    }
    function exitFullscreen() {
      editorBlock.classList.remove('editor-fullscreen')
      if (document.fullscreenElement && document.exitFullscreen) { document.exitFullscreen().catch(()=>{}) }
      expandBtn.textContent = 'Expandir editor'
      isFullscreen = false
    }
    expandBtn.addEventListener('click', () => { if (!isFullscreen) enterFullscreen(); else exitFullscreen() })
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && isFullscreen) { exitFullscreen() } })
  }
  const commonIcons = [
    'fas fa-newspaper','fas fa-bullhorn','fas fa-calendar','fas fa-info-circle',
    'fas fa-book','fas fa-users','fas fa-map','fas fa-bell'
  ]
  function renderIconGrid(selected) {
    const grid = document.getElementById('iconGrid')
    if (!grid) return
    grid.innerHTML = ''
    commonIcons.forEach((cls) => {
      const li = document.createElement('li')
      li.innerHTML = `<i class="${cls}"></i>`
      if (selected && selected === cls) li.classList.add('active')
      li.addEventListener('click', () => {
        document.querySelectorAll('#iconGrid li').forEach(el => el.classList.remove('active'))
        li.classList.add('active')
        grid.dataset.selectedIcon = cls
      })
      grid.appendChild(li)
    })
  }
  const initialIcon = (editIdx !== null && noticias[editIdx] && noticias[editIdx].icon) ? noticias[editIdx].icon : ''
  renderIconGrid(initialIcon)
  if (quill && editIdx !== null && noticias[editIdx] && noticias[editIdx].contentHtml) { quill.root.innerHTML = noticias[editIdx].contentHtml }
  async function hydrateNoticiaFromAPIIfEditing() {
    if (editIdx !== null && !Number.isNaN(editIdx) && noticias[editIdx] && noticias[editIdx].id != null) {
      try {
        const resp = await fetch(`${API_BASE}/news/${noticias[editIdx].id}`)
        if (resp.ok) {
          const m = await resp.json()
          qs('noticiaHeading').textContent = 'Editar Notícia'
          qs('noticiaTitulo').value = m.title || ''
          qs('noticiaDescricao').value = m.description || ''
          renderIconGrid(m.icon || initialIcon || '')
          if (quill && m.contentHtml) quill.root.innerHTML = m.contentHtml
          noticias[editIdx] = m
          writeStore(noticias)
        }
      } catch(_) {}
    }
  }
  hydrateNoticiaFromAPIIfEditing()
  form.addEventListener('submit', async (e)=>{
    e.preventDefault()
    const title = qs('noticiaTitulo').value.trim()
    const description = qs('noticiaDescricao').value.trim()
    const iconGrid = document.getElementById('iconGrid')
    const icon = iconGrid ? (iconGrid.dataset.selectedIcon || '').trim() : ''
    const contentHtml = quill ? quill.root.innerHTML.trim() : ''
    if(!title){ alert('Informe o título da notícia.'); return }
    if(!icon){ alert('Selecione um ícone na grade.'); return }
    const payload = { title, description, icon, contentHtml }
    try {
      if (editIdx !== null && !Number.isNaN(editIdx) && noticias[editIdx]){
        const existing = noticias[editIdx]
        if (existing.id != null) {
          const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {}
          const resp = await fetch(`${API_BASE}/news/${existing.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify(payload) })
          if (!resp.ok) throw new Error(`Erro ao atualizar notícia (${resp.status})`)
          const updated = await resp.json()
          noticias[editIdx] = updated
        } else {
          const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {}
          const resp = await fetch(`${API_BASE}/news`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify(payload) })
          if (!resp.ok) throw new Error(`Erro ao criar notícia (${resp.status})`)
          const created = await resp.json()
          noticias[editIdx] = created
        }
      } else {
        const authHeaders = (typeof window.__getAuthHeaders__ === 'function') ? (await window.__getAuthHeaders__()) : {}
        const resp = await fetch(`${API_BASE}/news`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify(payload) })
        if (!resp.ok) throw new Error(`Erro ao criar notícia (${resp.status})`)
        const created = await resp.json()
        noticias.push(created)
      }
    } catch (_) {
      if (editIdx !== null && !Number.isNaN(editIdx) && noticias[editIdx]) {
        noticias[editIdx] = { ...noticias[editIdx], ...payload }
      } else {
        noticias.push({ id: crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), ...payload })
      }
    }
    writeStore(noticias)
    try {
      const DRAFT_KEY_SUBMIT = (editIdx !== null && !Number.isNaN(editIdx)) ? `draft_noticia_${editIdx}` : 'draft_noticia_new'
      localStorage.removeItem(DRAFT_KEY_SUBMIT)
    } catch(_){}
    window.location.href = './index.html?tab=noticias#conteudo'
  })
})()

function stepFontSize(curr, delta){
  let n
  if (typeof curr === 'string' && curr.endsWith('pt')) {
    n = parseFloat(curr)
  } else if (typeof curr === 'string' && curr.endsWith('px')) {
    n = parseFloat(curr) * 0.75
  } else {
    const map = { 'small': 10, 'normal': 12, 'large': 18, 'huge': 32 }
    n = map[curr] || 12
  }
  n = Math.max(8, Math.min(48, n + delta))
  return n + 'pt'
}
