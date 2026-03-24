// DOM Elements
const navButtons = document.querySelectorAll('.nav-btn');
const sections = document.querySelectorAll('.section');
const searchInput = document.querySelector('.search-bar input');
// Admin elements (lazy queries inside initAdmin)
let subjectsStore = [];
// Progresso automático por leitura de capítulos
let subjectProgressStore = {};

// Carrega disciplinas do backend, com fallback ao localStorage
async function loadSubjects() {
    try {
        const resp = await fetch('/api/subjects', { headers: { 'Accept': 'application/json' } });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const data = await resp.json();
        if (Array.isArray(data)) {
            subjectsStore = data.map(s => ({
                title: s.title || '',
                description: s.description || '',
                icon: s.icon || '',
                sectionId: s.sectionId || undefined,
                progress: 0
            }));
            return;
        }
    } catch (e) {
        try {
            const raw = localStorage.getItem('subjectsStore');
            subjectsStore = raw ? JSON.parse(raw) : [];
        } catch(err) {
            console.warn('Falha ao carregar subjectsStore (fallback), iniciando vazio', err);
            subjectsStore = [];
        }
    }
}

function saveSubjects() {
    try {
        localStorage.setItem('subjectsStore', JSON.stringify(subjectsStore));
    } catch(_) { /* noop */ }
}

// Persistência do progresso automático
function loadSubjectProgress() {
    try {
        const raw = localStorage.getItem('subjectProgressStore');
        subjectProgressStore = raw ? JSON.parse(raw) : {};
    } catch(e) {
        console.warn('Falha ao carregar subjectProgressStore, iniciando vazio', e);
        subjectProgressStore = {};
    }
}

function saveSubjectProgress() {
    localStorage.setItem('subjectProgressStore', JSON.stringify(subjectProgressStore));
}

function defaultSubjectsIfEmpty() {
    if (subjectsStore.length === 0) {
        subjectsStore = [
            { title: 'Lei 8080/90', description: 'Lei Orgânica da Saúde - SUS', icon: 'fas fa-balance-scale', progress: 0, sectionId: 'lei8080' },
            { title: 'Saúde Pública', description: 'Princípios e diretrizes do SUS', icon: 'fas fa-heartbeat', progress: 0 },
            { title: 'Atenção Básica', description: 'Estratégia Saúde da Família', icon: 'fas fa-home', progress: 0 },
            { title: 'Vigilância em Saúde', description: 'Epidemiologia e prevenção', icon: 'fas fa-shield-alt', progress: 0 },
            { title: 'Trabalho em Equipe', description: 'Comunicação e liderança', icon: 'fas fa-users', progress: 0 },
        ];
    }
}

// Utilidades de cálculo de progresso
function getSectionChapters(sectionId) {
    const sectionEl = document.getElementById(sectionId);
    if (!sectionEl) return [];
    return Array.from(sectionEl.querySelectorAll('.law-chapter'));
}

function calculateSubjectProgress(subject) {
    // Se tiver sectionId e capítulos, usar progresso automático
    if (subject && subject.sectionId) {
        const chapters = getSectionChapters(subject.sectionId);
        if (chapters.length > 0) {
            const read = new Set((subjectProgressStore[subject.sectionId]?.read) || []);
            const pct = Math.round((read.size / chapters.length) * 100);
            return Math.max(0, Math.min(100, pct));
        }
    }
    // Fallback: usar o campo legacy progress se não houver capítulos/section
    return Math.max(0, Math.min(100, subject?.progress || 0));
}

function renderSubjectsGrid() {
    const grid = document.querySelector('#disciplinas .subjects-grid');
    if (!grid) return;
    grid.innerHTML = '';
    subjectsStore.forEach(sub => {
        const card = document.createElement('div');
        card.className = 'subject-card';
        // Se houver sectionId, expor via data-section para navegação genérica
        if (sub.sectionId) {
            card.setAttribute('data-section', sub.sectionId);
        }
        const progressPct = calculateSubjectProgress(sub);
        card.innerHTML = `
            <div class="subject-icon">
                <i class="${sub.icon || 'fas fa-book'}"></i>
            </div>
            <div class="subject-info">
                <h3>${sub.title}</h3>
                <p>${sub.description || ''}</p>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${progressPct}%"></div>
                </div>
                <span class="progress-text">${progressPct}% concluído</span>
            </div>
        `;
        grid.appendChild(card);
    });
    // Reaplicar listeners após renderização
    initSubjectCards();
}

function initAdmin() {
    const form = document.getElementById('admin-add-subject');
    const list = document.getElementById('admin-subjects-list');
    if (!form || !list) return;

    // Dashboard metrics
    const totalDisciplinasEl = document.getElementById('admin-total-disciplinas');
    const comSecaoEl = document.getElementById('admin-com-secao');
    const capitulosLidosEl = document.getElementById('admin-capitulos-lidos');
    const progressoMedioEl = document.getElementById('admin-progresso-medio');
    const adminDisciplinasSection = document.getElementById('admin-disciplinas-section');
    const adminQuestoesSection = document.getElementById('admin-questoes-section');
    const btnGerenciarDisciplinas = document.getElementById('admin-btn-gerenciar-disciplinas');
    const btnGerenciarQuestoes = document.getElementById('admin-btn-gerenciar-questoes');

    const computeMetrics = () => {
        const totalDisciplinas = subjectsStore.length;
        const comSecao = subjectsStore.filter(s => !!s.sectionId).length;
        let totalCapitulosLidos = 0;
        let somaProgresso = 0;
        let countComCapitulos = 0;
        subjectsStore.forEach(sub => {
            const pct = calculateSubjectProgress(sub);
            somaProgresso += pct;
            if (sub.sectionId) {
                const read = (subjectProgressStore[sub.sectionId] && subjectProgressStore[sub.sectionId].read) ? subjectProgressStore[sub.sectionId].read.length : 0;
                totalCapitulosLidos += read;
                countComCapitulos += 1;
            }
        });
        const progressoMedio = totalDisciplinas > 0 ? Math.round(somaProgresso / totalDisciplinas) : 0;
        if (totalDisciplinasEl) totalDisciplinasEl.textContent = String(totalDisciplinas);
        if (comSecaoEl) comSecaoEl.textContent = String(comSecao);
        if (capitulosLidosEl) capitulosLidosEl.textContent = String(totalCapitulosLidos);
        if (progressoMedioEl) progressoMedioEl.textContent = `${progressoMedio}%`;
    };

    // Quick actions
    if (btnGerenciarDisciplinas && adminDisciplinasSection) {
        btnGerenciarDisciplinas.addEventListener('click', () => {
            adminDisciplinasSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }
    if (btnGerenciarQuestoes && adminQuestoesSection) {
        btnGerenciarQuestoes.addEventListener('click', () => {
            adminQuestoesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    // Render in admin list
    const renderAdminList = () => {
        list.innerHTML = '';
        subjectsStore.forEach((sub, idx) => {
            const card = document.createElement('div');
            card.className = 'subject-card';
            const progressPct = calculateSubjectProgress(sub);
            card.innerHTML = `
                <div class="subject-icon">
                    <i class="${sub.icon || 'fas fa-book'}"></i>
                </div>
                <div class="subject-info">
                    <h3>${sub.title}</h3>
                    <p>${sub.description || ''}</p>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${progressPct}%"></div>
                    </div>
                    <span class="progress-text">${progressPct}% concluído</span>
                </div>
                <div class="admin-actions" style="margin-top: .75rem; display:flex; gap:.5rem;">
                    <button class="btn-secondary" data-action="edit" data-idx="${idx}">Editar</button>
                    <button class="btn-secondary" data-action="delete" data-idx="${idx}">Remover</button>
                </div>
            `;
            list.appendChild(card);
        });
        computeMetrics();
    };

    // Submit handler
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = document.getElementById('subjectTitle').value.trim();
        const description = document.getElementById('subjectDescription').value.trim();
        const icon = document.getElementById('subjectIcon').value.trim();
        const sectionIdInput = document.getElementById('subjectSectionId');
        const sectionId = sectionIdInput ? sectionIdInput.value.trim() : '';
        if (!title) return;
        // Progresso inicial é 0; será calculado automaticamente quando houver capítulos.
        const progress = 0;
        subjectsStore.push({ title, description, icon, progress, sectionId: sectionId || undefined });
        saveSubjects();
        renderSubjectsGrid();
        renderAdminList();
        form.reset();
    });

    // Edit/Delete handler
    list.addEventListener('click', (e) => {
        const deleteBtn = e.target.closest('button[data-action="delete"]');
        const editBtn = e.target.closest('button[data-action="edit"]');
        if (deleteBtn) {
            const idx = parseInt(deleteBtn.dataset.idx, 10);
            if (!isNaN(idx)) {
                subjectsStore.splice(idx, 1);
                saveSubjects();
                renderSubjectsGrid();
                renderAdminList();
            }
            return;
        }
        if (editBtn) {
            const idx = parseInt(editBtn.dataset.idx, 10);
            if (!isNaN(idx)) {
                openEditModal(idx);
            }
        }
    });

    // Initial render
    renderAdminList();
    computeMetrics();

    // Modal de edição
    function openEditModal(idx) {
        const modal = document.getElementById('admin-edit-modal');
        if (!modal) return;
        const closeButtons = modal.querySelectorAll('.close-modal');

        const sub = subjectsStore[idx];
        if (!sub) return;

        const titleInput = document.getElementById('editSubjectTitle');
        const descInput = document.getElementById('editSubjectDescription');
        const iconInput = document.getElementById('editSubjectIcon');
        const sectionInput = document.getElementById('editSubjectSectionId');
        const saveBtn = document.getElementById('saveSubjectEdit');

        titleInput.value = sub.title || '';
        descInput.value = sub.description || '';
        iconInput.value = sub.icon || '';
        sectionInput.value = sub.sectionId || '';

        const closeModal = () => { modal.style.display = 'none'; };
        closeButtons.forEach(btn => btn.addEventListener('click', closeModal));
        modal.addEventListener('click', (ev) => {
            if (ev.target === modal) closeModal();
        });

        saveBtn.onclick = () => {
            const newTitle = titleInput.value.trim();
            const newDesc = descInput.value.trim();
            const newIcon = iconInput.value.trim();
            const newSectionId = sectionInput.value.trim();
            if (!newTitle) return;
            subjectsStore[idx] = {
                ...subjectsStore[idx],
                title: newTitle,
                description: newDesc,
                icon: newIcon,
                sectionId: newSectionId || undefined,
            };
            saveSubjects();
            renderSubjectsGrid();
            renderAdminList();
            closeModal();
        };

        modal.style.display = 'flex';
    }
}

// Navigation functionality
function initNavigation() {
    navButtons.forEach(button => {
        button.addEventListener('click', function() {
            const targetSection = this.getAttribute('data-section');
            
            // Remove active class from all buttons and sections
            navButtons.forEach(btn => btn.classList.remove('active'));
            sections.forEach(section => section.classList.remove('active'));
            
            // Add active class to clicked button and corresponding section
            this.classList.add('active');
            document.getElementById(targetSection).classList.add('active');
            
            // Update page title
            updatePageTitle(targetSection);

            // Sync URL hash for deep-linking/back navigation
            try { location.hash = targetSection; } catch (e) { /* noop */ }
        });
    });
}

// Update page title based on active section
function updatePageTitle(section) {
    const titles = {
        dashboard: 'Início - Caderno do ACS',
        disciplinas: 'Disciplinas - Caderno do ACS',
        questoes: 'Questões - Caderno do ACS',
        lei8080: 'Lei 8080/90 - Caderno do ACS',
        perfil: 'Perfil - Caderno do ACS',
        admin: 'Perfil - Caderno do ACS'
    };
    
    document.title = titles[section] || 'Caderno do ACS';
}

// Atualiza estatísticas exibidas na página de Perfil
function updateProfileStats() {
    const totalEl = document.getElementById('perfil-respondidas');
    const taxaEl = document.getElementById('perfil-taxaacerto');
    const capEl = document.getElementById('perfil-capitulos-lidos');
    const progEl = document.getElementById('perfil-progresso-medio');
    if (!totalEl && !taxaEl && !capEl && !progEl) return;

    const all = loadQaStatsAll();
    const totals = { total: 0, correct: 0 };
    if (all.avulsas) {
        totals.total += all.avulsas.total || 0;
        totals.correct += all.avulsas.correct || 0;
    }
    if (totalEl) totalEl.textContent = String(totals.total);
    const rate = totals.total > 0 ? Math.round((totals.correct / totals.total) * 100) : 0;
    if (taxaEl) taxaEl.textContent = `${rate}%`;

    // Métricas de estudo (capítulos lidos e progresso médio)
    let totalCapLidos = 0;
    let somaProgresso = 0;
    let countDisciplinas = 0;
    subjectsStore.forEach(sub => {
        const pct = calculateSubjectProgress(sub);
        somaProgresso += pct;
        countDisciplinas += 1;
        if (sub.sectionId) {
            const read = (subjectProgressStore[sub.sectionId] && subjectProgressStore[sub.sectionId].read)
                ? subjectProgressStore[sub.sectionId].read.length
                : 0;
            totalCapLidos += read;
        }
    });
    const progMedio = countDisciplinas > 0 ? Math.round(somaProgresso / countDisciplinas) : 0;
    if (capEl) capEl.textContent = String(totalCapLidos);
    if (progEl) progEl.textContent = `${progMedio}%`;
}

// Search functionality
function initSearch() {
    if (searchInput) {
        searchInput.addEventListener('input', function() {
            const searchTerm = this.value.toLowerCase();
            // Add search logic here if needed
            console.log('Searching for:', searchTerm);
        });
    }
}

// Animate statistics
function animateStats() {
    const stats = document.querySelectorAll('.stat-number');
    stats.forEach(stat => {
        const target = parseInt(stat.textContent);
        let current = 0;
        const increment = target / 50;
        
        const timer = setInterval(() => {
            current += increment;
            if (current >= target) {
                current = target;
                clearInterval(timer);
            }
            stat.textContent = Math.floor(current);
        }, 20);
    });
}

// === Estatísticas de respostas (localStorage) ===
function loadQaStatsAll() {
    const av = localStorage.getItem('qaStats_avulsas');
    let avulsas = null;
    try { avulsas = av ? JSON.parse(av) : null; } catch { avulsas = null; }
// Futuro: somar outras modalidades (simulado, por disciplina) usando chaves distintas
    return { avulsas };
}

function updateDashboardStatsFromStorage() {
    const all = loadQaStatsAll();
    const totals = {
        total: 0,
        correct: 0,
        wrong: 0
    };
    if (all.avulsas) {
        totals.total += all.avulsas.total || 0;
        totals.correct += all.avulsas.correct || 0;
        totals.wrong += all.avulsas.wrong || 0;
    }
    const totalEl = document.getElementById('stat-respondidas');
    const taxaEl = document.getElementById('stat-taxaacerto');
    if (totalEl) totalEl.textContent = String(totals.total);
    const rate = totals.total > 0 ? Math.round((totals.correct / totals.total) * 100) : 0;
    if (taxaEl) taxaEl.textContent = `${rate}%`;
}

function renderRecentResults() {
    renderRecentResultsIn('recent-results');
    renderRecentResultsIn('perfil-recent-results');
}

function renderRecentResultsIn(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const all = loadQaStatsAll();
    const items = [];
    if (all.avulsas && Array.isArray(all.avulsas.recent)) {
        all.avulsas.recent.slice(0, 5).forEach(r => {
            items.push({
                date: new Date(r.at),
                subject: 'Questões Avulsas',
                ok: r.ok
            });
        });
    }
    container.innerHTML = '';
    if (items.length === 0) {
        container.innerHTML = '<div class="quiz-result"><span class="quiz-subject">Sem resultados ainda</span><span class="quiz-score">—</span></div>';
        return;
    }
    items.forEach(it => {
        const div = document.createElement('div');
        div.className = 'quiz-result';
        const dd = String(it.date.getDate()).padStart(2,'0');
        const mm = String(it.date.getMonth()+1).padStart(2,'0');
        const hh = String(it.date.getHours()).padStart(2,'0');
        const min = String(it.date.getMinutes()).padStart(2,'0');
        const badgeClass = it.ok ? 'success' : 'good';
        div.innerHTML = `<span class="quiz-date">${dd}/${mm} ${hh}:${min}</span><span class="quiz-subject">${it.subject}</span><span class="quiz-score ${badgeClass}">${it.ok ? '✓' : '✗'}</span>`;
        container.appendChild(div);
    });
}

// Add click functionality to subject cards
function initSubjectCards() {
    console.log('=== INICIANDO initSubjectCards ===');
    const subjectCards = document.querySelectorAll('.subject-card');
    console.log('Found subject cards:', subjectCards.length);
    
    // Log each card found
    subjectCards.forEach((card, index) => {
        const title = card.querySelector('h3') ? card.querySelector('h3').textContent : 'No title';
        console.log(`Card ${index}: ${title}`);
        
        // Add visual indicator that the card is clickable
        card.style.cursor = 'pointer';
        
        card.addEventListener('click', function(event) {
            console.log('=== CARD CLICKED ===');
            console.log('Event:', event);
            console.log('Target:', event.target);
            console.log('Current target:', event.currentTarget);

            const subjectTitle = this.querySelector('h3') ? this.querySelector('h3').textContent : '(sem título)';
            const targetSection = this.getAttribute('data-section');
            console.log('Clicked on:', subjectTitle, '| data-section:', targetSection);

            if (targetSection) {
                console.log(`=== NAVEGANDO PARA SEÇÃO: ${targetSection} ===`);
                // Desativar todas as seções
                document.querySelectorAll('.section').forEach(section => {
                    section.classList.remove('active');
                });
                // Ativar a seção alvo, se existir
                const targetEl = document.getElementById(targetSection);
                if (targetEl) {
                    targetEl.classList.add('active');
                    console.log(`Seção '${targetSection}' ativada.`);
                    // Iniciar observer de leitura para capítulos desta seção
                    initChapterReadObserver(targetSection);
                } else {
                    console.warn(`Seção '${targetSection}' não encontrada no DOM.`);
                }
                // Atualizar navegação visual, se existir botão correspondente
                document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
                const relatedNavBtn = document.querySelector(`.nav-btn[data-section="${targetSection}"]`);
                if (relatedNavBtn) {
                    relatedNavBtn.classList.add('active');
                }
                updatePageTitle(targetSection);
                console.log('=== NAVEGAÇÃO CONCLUÍDA (genérica) ===');
                return;
            }

            // Fallback: caso não haja data-section, manter comportamento existente para Lei 8080
            if (subjectTitle === 'Lei 8080/90') {
                console.log('=== NAVEGANDO PARA LEI 8080 (fallback) ===');
                document.querySelectorAll('.section').forEach(section => section.classList.remove('active'));
                const lei8080Section = document.getElementById('lei8080');
                if (lei8080Section) {
                    lei8080Section.classList.add('active');
                    initChapterReadObserver('lei8080');
                } else {
                    console.error('Lei 8080 section not found in DOM');
                }
                document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
                updatePageTitle('lei8080');
                console.log('=== NAVEGAÇÃO CONCLUÍDA (fallback) ===');
            } else {
                console.log('Card clicado sem data-section e sem regra específica:', subjectTitle);
            }
        });
        
        console.log(`Event listener added to card ${index}: ${title}`);
    });
    
    console.log('=== initSubjectCards CONCLUÍDO ===');
}

// Observer para marcar capítulos como lidos e atualizar progresso
function initChapterReadObserver(sectionId) {
    const sectionEl = document.getElementById(sectionId);
    if (!sectionEl) return;
    const chapters = sectionEl.querySelectorAll('.law-chapter');
    if (!chapters || chapters.length === 0) return;

    if (!subjectProgressStore[sectionId]) {
        subjectProgressStore[sectionId] = { read: [] };
    }

    const readSet = new Set(subjectProgressStore[sectionId].read);

    const observer = new IntersectionObserver((entries) => {
        let updated = false;
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const el = entry.target;
                const idx = el.dataset.chapterIndex || el.getAttribute('data-chapter-index');
                const chapterIndex = idx ? parseInt(idx, 10) : Array.from(chapters).indexOf(el);
                if (!isNaN(chapterIndex) && !readSet.has(chapterIndex)) {
                    readSet.add(chapterIndex);
                    subjectProgressStore[sectionId].read = Array.from(readSet);
                    updated = true;
                    // Feedback visual opcional
                    el.classList.add('study-focus');
                    setTimeout(() => el.classList.remove('study-focus'), 1200);
                }
            }
        });
        if (updated) {
            saveSubjectProgress();
            renderSubjectsGrid();
        }
    }, { threshold: 0.6 });

    chapters.forEach((ch, i) => {
        ch.dataset.chapterIndex = String(i);
        observer.observe(ch);
    });
}

// Placeholder functions for dashboard functionality
function initAddPatient() {
    // Placeholder for add patient functionality
    console.log('Add patient functionality initialized');
}

function initScheduleVisit() {
    // Placeholder for schedule visit functionality
    console.log('Schedule visit functionality initialized');
}

function initGenerateReport() {
    // Placeholder for generate report functionality
    console.log('Generate report functionality initialized');
}

// Handler para iniciar estudos na Lei 8080
function initStudyButton() {
    const startBtn = document.querySelector('#lei8080 .law-actions .btn-primary');
    if (!startBtn) return;

    startBtn.addEventListener('click', () => {
        const firstChapter = document.querySelector('#lei8080 .law-chapter');
        if (!firstChapter) {
            console.warn('Nenhum capítulo encontrado na Lei 8080.');
            return;
        }

        // Garante que a seção Lei 8080 esteja ativa
        document.querySelectorAll('.section').forEach(section => section.classList.remove('active'));
        document.getElementById('lei8080').classList.add('active');

        // Rola suavemente até o primeiro capítulo e destaca
        firstChapter.scrollIntoView({ behavior: 'smooth', block: 'start' });
        firstChapter.classList.add('study-focus');
        setTimeout(() => firstChapter.classList.remove('study-focus'), 2500);
        // Ativar observer de leitura para lei8080
        initChapterReadObserver('lei8080');
    });
}

// Inicialização
document.addEventListener('DOMContentLoaded', async function() {
    await loadSubjects();
    loadSubjectProgress();
    defaultSubjectsIfEmpty();
    renderSubjectsGrid();
    initNavigation();
    initSearch();
    initSubjectCards();
    initAddPatient();
    initScheduleVisit();
    initGenerateReport();
    initStudyButton();
    initAdmin();
    
    // Animate stats on dashboard load
    setTimeout(animateStats, 500);

    // Atualiza dashboard, perfil e últimos resultados com base no localStorage
    updateDashboardStatsFromStorage();
    updateProfileStats();
    renderRecentResults();

    // Ativar seção inicial baseada na hash da URL (ex.: #questoes)
    (function activateInitialSectionFromHash(){
        const initialSection = (location.hash || '').replace('#','').trim();
        if (!initialSection) return;
        const targetEl = document.getElementById(initialSection);
        if (!targetEl) return;
        // Alterna visibilidade das seções
        document.querySelectorAll('.section').forEach(sec => sec.classList.remove('active'));
        targetEl.classList.add('active');
        // Atualiza navegação visual
        document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
        const navBtn = document.querySelector(`.nav-btn[data-section="${initialSection}"]`);
        if (navBtn) navBtn.classList.add('active');
        // Atualiza título da página
        updatePageTitle(initialSection);
        // Inicializações específicas por seção
        if (initialSection === 'lei8080') {
            initChapterReadObserver('lei8080');
        }
    })();
});

// Function to go back to disciplinas section
function goBackToDisciplinas() {
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById('disciplinas').classList.add('active');
    
    // Update navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector('[data-section="disciplinas"]').classList.add('active');
    
    updatePageTitle('disciplinas');
}

// Add CSS for modals and notifications
const additionalStyles = `
    .modal-overlay {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 1000;
    }
    
    .modal {
        background: white;
        border-radius: 15px;
        width: 90%;
        max-width: 500px;
        max-height: 90vh;
        overflow-y: auto;
    }
    
    .modal-header {
        padding: 1.5rem;
        border-bottom: 1px solid #eee;
        display: flex;
        justify-content: space-between;
        align-items: center;
    }
    
    .modal-header h3 {
        color: #2c3e50;
        margin: 0;
    }
    
    .close-modal {
        background: none;
        border: none;
        font-size: 1.5rem;
        cursor: pointer;
        color: #7f8c8d;
    }
    
    .modal-body {
        padding: 1.5rem;
    }
    
    .form-group {
        margin-bottom: 1rem;
    }
    
    .form-group label {
        display: block;
        margin-bottom: 0.5rem;
        color: #2c3e50;
        font-weight: 500;
    }
    
    .form-group input,
    .form-group select {
        width: 100%;
        padding: 0.8rem;
        border: 2px solid #e9ecef;
        border-radius: 8px;
        font-size: 1rem;
    }
    
    .form-group input:focus,
    .form-group select:focus {
        outline: none;
        border-color: #3498db;
    }
    
    .form-actions {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
        margin-top: 2rem;
    }
    
    .btn-secondary {
        background: #95a5a6;
        color: white;
        border: none;
        padding: 0.8rem 1.5rem;
        border-radius: 8px;
        cursor: pointer;
        transition: background 0.3s ease;
    }
    
    .btn-secondary:hover {
        background: #7f8c8d;
    }
    
    .notification {
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 1rem 1.5rem;
        border-radius: 8px;
        color: white;
        font-weight: 500;
        transform: translateX(100%);
        transition: transform 0.3s ease;
        z-index: 1001;
    }
    
    .notification.show {
        transform: translateX(0);
    }
    
    .notification.success {
        background: #27ae60;
    }
    
    .notification.info {
        background: #3498db;
    }
    
    .notification.error {
        background: #e74c3c;
    }
`;

// Add the additional styles to the page
const styleSheet = document.createElement('style');
styleSheet.textContent = additionalStyles;
document.head.appendChild(styleSheet);
