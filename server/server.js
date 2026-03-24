require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const isServerless = !!process.env.VERCEL || process.env.IS_SERVERLESS === '1';
const PORT = process.env.PORT || 3001;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim()).filter(Boolean);
const DISABLE_AUTH = process.env.DISABLE_AUTH === '1';

app.use(cors({
  origin: function(origin, cb){
    if (!origin) return cb(null, true);
    const ok = /^http:\/\/localhost:3001$/.test(origin) || /^http:\/\/127\.0\.0\.1:3001$/.test(origin);
    cb(ok ? null : new Error('Not allowed by CORS'), ok);
  },
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));

// Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env file');
  if (!isServerless && !DISABLE_AUTH) {
    process.exit(1);
  }
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Helpers
function nowTs(){ return Date.now(); }
function safeJsonParse(str, fallback){
  try { return JSON.parse(str); } catch { return fallback; }
}
function parseCookies(header){
  const out = {};
  if (!header) return out;
  header.split(';').forEach(p => {
    const i = p.indexOf('=');
    const k = p.slice(0, i).trim();
    const v = i >= 0 ? decodeURIComponent(p.slice(i+1).trim()) : '';
    if (k) out[k] = v;
  });
  return out;
}
function buildCsp(nonce){
  const connects = ["'self'"];
  if (supabaseUrl) connects.push(supabaseUrl);
  const parts = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net 'nonce-" + nonce + "'",
    "style-src 'self' https://cdnjs.cloudflare.com 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' https://cdnjs.cloudflare.com",
    "connect-src " + connects.join(' '),
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'"
  ];
  return parts.join('; ');
}
function securityHeaders(req, res, next){
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals.cspNonce = nonce;
  res.setHeader('Content-Security-Policy', buildCsp(nonce));
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
}
app.use(securityHeaders);
const limiterStore = new Map();
function rateLimit(windowMs, max){
  return function(req, res, next){
    const now = Date.now();
    const key = (req.ip || 'ip') + '|' + (req.path || '');
    const rec = limiterStore.get(key) || { reset: now + windowMs, count: 0 };
    if (now > rec.reset){
      rec.reset = now + windowMs;
      rec.count = 0;
    }
    rec.count += 1;
    limiterStore.set(key, rec);
    if (rec.count > max){
      res.status(429).json({ error: 'rate_limited' });
      return;
    }
    next();
  };
}
function sanitizeHtmlBasic(s){
  if (!s || typeof s !== 'string') return '';
  let x = s.replace(/<\s*script[\s\S]*?>[\s\S]*?<\s*\/\s*script\s*>/gi, '');
  x = x.replace(/javascript:/gi, '');
  return x;
}
function addNonceToScripts(html, nonce){
  if (typeof html !== 'string') return html;
  return html.replace(/<script\b(?![^>]*nonce=)([^>]*)>/gi, function(_, attrs){
    const trimmed = (attrs || '').trim();
    const space = trimmed.length ? ' ' : '';
    return `<script${space}${trimmed} nonce="${nonce}">`;
  });
}
function sendHtmlWithNonce(res, filePath){
  try {
    const nonce = res.locals.cspNonce || '';
    const html = fs.readFileSync(filePath, 'utf8');
    const out = addNonceToScripts(html, nonce);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(out);
  } catch (e) {
    res.status(404).send('Not Found');
  }
}
// Canonical host redirect (evita confusão entre localhost e 127.0.0.1)
// Evita redirecionar chamadas da API ou métodos não-GET, que quebrariam POST/PUT/DELETE
app.use((req, res, next) => {
  const host = (req.headers.host || '').toLowerCase();
  const isApi = (req.path || '').startsWith('/api/');
  if (host.startsWith('127.0.0.1:3001') && !isApi && req.method === 'GET') {
    return res.redirect(302, 'http://localhost:3001' + req.url);
  }
  next();
});
const subjectsRepo = require('./repos/subjectsRepo')
const questionsRepo = require('./repos/questionsRepo')
const newsRepo = require('./repos/newsRepo')

// Health
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.get('/api/diag/db', async (req, res) => {
  try {
    const { backend } = require('./db')
    const data = await subjectsRepo.findAll({})
    res.json({ backend, reachable: true, sampleCount: data.length })
  } catch (e) {
    const { backend } = require('./db')
    res.status(500).json({ backend, reachable: false, error: String(e.message || e) })
  }
})

// Public client config (for frontend to init Supabase)
app.get('/api/public-config', (req, res) => {
  res.json({ supabaseUrl, supabaseAnonKey: SUPABASE_ANON_KEY, disableAuth: DISABLE_AUTH });
});

// Auth helpers
async function getUserFromRequest(req) {
  if (DISABLE_AUTH) return { id: 'dev', email: 'dev@local' };
  try {
    const auth = req.headers.authorization || '';
    const tokenHeader = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    let token = tokenHeader;
    if (!token) {
      const cookies = parseCookies(req.headers.cookie || '');
      token = cookies['sb-access-token'] || null;
    }
    if (!token) return null;
    const { data, error } = await supabase.auth.getUser(token);
    if (error) return null;
    return data?.user || null;
  } catch (e) {
    return null;
  }
}

// Login com email/senha
app.post('/api/auth/login', rateLimit(5 * 60 * 1000, 20), async (req, res) => {
  try {
    const { email, password } = req.body;
    console.log('Tentando login com email:', email);
    if (!email || !password) {
      return res.status(400).json({ error: 'missing_credentials' });
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      console.log('Erro no login:', error);
      return res.status(401).json({ error: 'invalid_credentials', message: error.message });
    }
    console.log('Login bem-sucedido para:', email);
    const access = data.session.access_token;
    const refresh = data.session.refresh_token;
    const secure = false;
    res.cookie('sb-access-token', access, { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 6 * 60 * 60 * 1000 });
    res.cookie('sb-refresh-token', refresh, { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({
      user: { id: data.user.id, email: data.user.email, role: isAdminEmail(data.user.email) ? 'admin' : 'user' },
      access_token: access,
      refresh_token: refresh
    });
  } catch (err) {
    console.log('Erro no servidor:', err);
    res.status(500).json({ error: 'server_error', details: err.message });
  }
});

function isAdminEmail(email) {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

async function requireAuth(req, res, next) {
  if (DISABLE_AUTH) {
    req.user = { id: 'dev', email: 'dev@local' };
    return next();
  }
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  req.user = user;
  next();
}

async function requireAdmin(req, res, next) {
  if (DISABLE_AUTH) {
    req.user = { id: 'dev', email: 'dev@local' };
    return next();
  }
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  const email = (user.email || '').toLowerCase();
  if (!isAdminEmail(email)) return res.status(403).json({ error: 'forbidden' });
  req.user = user;
  next();
}

// Current user info
app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = req.user;
  const email = (user.email || '').toLowerCase();
  const role = isAdminEmail(email) ? 'admin' : 'user';
  res.json({ id: user.id, email, role });
});
app.post('/api/auth/logout', (req, res) => {
  const secure = false;
  res.cookie('sb-access-token', '', { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 0 });
  res.cookie('sb-refresh-token', '', { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 0 });
  res.json({ ok: true });
});

// Subjects
app.get('/api/subjects', async (req, res) => {
  try {
    const { sectionId, title } = req.query
    const data = await subjectsRepo.findAll({ sectionId, title })
    res.json(data.map(r => ({
      id: r.id,
      title: r.title || '',
      description: r.description || '',
      icon: r.icon || '',
      sectionId: r.sectionid || '',
      contentHtml: r.contenthtml || '',
      updatedAt: r.updatedat || null,
    })))
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.post('/api/subjects', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    let { title, description = '', icon = '', sectionId = '', contentHtml = '' } = req.body || {}
    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'invalid_payload', message: 'title é obrigatório' })
    }
    title = String(title)
    description = String(description)
    icon = String(icon)
    sectionId = String(sectionId)
    contentHtml = sanitizeHtmlBasic(String(contentHtml))
    const data = await subjectsRepo.create({ title, description, icon, sectionId, contentHtml })
    res.status(201).json({
      id: data.id,
      title: data.title,
      description: data.description,
      icon: data.icon,
      sectionId: data.sectionid,
      contentHtml: data.contenthtml,
      updatedAt: data.updatedat
    })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.put('/api/subjects/:id', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) return res.status(400).json({ error: 'invalid_id' })
    let { title, description = '', icon = '', sectionId = '', contentHtml = '' } = req.body || {}
    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'invalid_payload', message: 'title é obrigatório' })
    }
    title = String(title)
    description = String(description)
    icon = String(icon)
    sectionId = String(sectionId)
    contentHtml = sanitizeHtmlBasic(String(contentHtml))
    const data = await subjectsRepo.update(id, { title, description, icon, sectionId, contentHtml })
    if (!data) return res.status(404).json({ error: 'not_found' })
    res.json({
      id: data.id,
      title: data.title,
      description: data.description,
      icon: data.icon,
      sectionId: data.sectionid,
      contentHtml: data.contenthtml,
      updatedAt: data.updatedat
    })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.delete('/api/subjects/:id', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) return res.status(400).json({ error: 'invalid_id' })
    await subjectsRepo.remove(id)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

// Questions
app.get('/api/questions', rateLimit(5 * 60 * 1000, 200), async (req, res) => {
  try {
    const { assuntoId, cargo, disciplinaSectionId, pergunta } = req.query
    const data = await questionsRepo.findAll({ assuntoId, cargo, disciplinaSectionId, pergunta })
    const user = await getUserFromRequest(req)
    const authed = !!user
    res.json(data.map(r => ({
      id: r.id,
      cargo: r.cargo || 'todos',
      disciplinaSectionId: r.disciplinasectionid || '',
      assuntoId: r.assuntoid || null,
      assuntoTitulo: r.assuntotitulo || '',
      pergunta: r.pergunta || '',
      gabaritoExplicacao: authed ? (r.gabaritoexplicacao || '') : '',
      alternativas: authed ? (r.alternativas || []) : [],
      corretaIndex: authed && r.corretaindex != null ? Number(r.corretaindex) : null,
      images: r.images || [],
      createdAt: r.createdat || null,
      updatedAt: r.updatedat || null,
    })))
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.post('/api/questions', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    let {
      cargo = 'todos',
      disciplinaSectionId = '',
      assuntoId = null,
      assuntoTitulo = '',
      pergunta,
      gabaritoExplicacao = '',
      alternativas = [],
      corretaIndex = null,
      images = []
    } = req.body || {}
    if (!pergunta || typeof pergunta !== 'string') {
      return res.status(400).json({ error: 'invalid_payload', message: 'pergunta é obrigatória' })
    }
    cargo = String(cargo)
    disciplinaSectionId = String(disciplinaSectionId)
    assuntoTitulo = String(assuntoTitulo)
    pergunta = String(pergunta)
    gabaritoExplicacao = String(gabaritoExplicacao)
    const data = await questionsRepo.create({
      cargo, disciplinaSectionId, assuntoId, assuntoTitulo, pergunta, gabaritoExplicacao, alternativas, corretaIndex, images
    })
    res.status(201).json({
      id: data.id,
      cargo: data.cargo,
      disciplinaSectionId: data.disciplinasectionid,
      assuntoId: data.assuntoid,
      assuntoTitulo: data.assuntotitulo,
      pergunta: data.pergunta,
      gabaritoExplicacao: data.gabaritoexplicacao,
      alternativas: data.alternativas,
      corretaIndex: data.corretaindex,
      images: data.images,
      createdAt: data.createdat,
      updatedAt: data.updatedat
    })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.put('/api/questions/:id', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) return res.status(400).json({ error: 'invalid_id' })
    let {
      cargo = 'todos',
      disciplinaSectionId = '',
      assuntoId = null,
      assuntoTitulo = '',
      pergunta,
      gabaritoExplicacao = '',
      alternativas = [],
      corretaIndex = null,
      images = []
    } = req.body || {}
    if (!pergunta || typeof pergunta !== 'string') {
      return res.status(400).json({ error: 'invalid_payload', message: 'pergunta é obrigatória' })
    }
    cargo = String(cargo)
    disciplinaSectionId = String(disciplinaSectionId)
    assuntoTitulo = String(assuntoTitulo)
    pergunta = String(pergunta)
    gabaritoExplicacao = String(gabaritoExplicacao)
    const data = await questionsRepo.update(id, {
      cargo, disciplinaSectionId, assuntoId, assuntoTitulo, pergunta, gabaritoExplicacao, alternativas, corretaIndex, images
    })
    if (!data) return res.status(404).json({ error: 'not_found' })
    res.json({
      id: data.id,
      cargo: data.cargo,
      disciplinaSectionId: data.disciplinasectionid,
      assuntoId: data.assuntoid,
      assuntoTitulo: data.assuntotitulo,
      pergunta: data.pergunta,
      gabaritoExplicacao: data.gabaritoexplicacao,
      alternativas: data.alternativas,
      corretaIndex: data.corretaindex,
      images: data.images,
      updatedAt: data.updatedat
    })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.delete('/api/questions/:id', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) return res.status(400).json({ error: 'invalid_id' })
    await questionsRepo.remove(id)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

// News (público: GET; admin: POST/PUT/DELETE)
app.get('/api/news', rateLimit(5 * 60 * 1000, 300), async (req, res) => {
  try {
    const { title } = req.query
    const data = await newsRepo.findAll({ title })
    res.json(data.map(r => ({
      id: r.id,
      title: r.title || '',
      description: r.description || '',
      icon: r.icon || 'fas fa-newspaper',
      contentHtml: r.contenthtml || '',
      createdAt: r.createdat || null,
      updatedAt: r.updatedat || null,
    })))
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.post('/api/news', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    let { title, description = '', icon = 'fas fa-newspaper', contentHtml = '' } = req.body || {}
    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'invalid_payload', message: 'title é obrigatório' })
    }
    title = String(title)
    description = String(description)
    icon = String(icon)
    contentHtml = sanitizeHtmlBasic(String(contentHtml))
    const data = await newsRepo.create({ title, description, icon, contentHtml })
    res.status(201).json({
      id: data.id,
      title: data.title,
      description: data.description,
      icon: data.icon,
      contentHtml: data.contenthtml,
      createdAt: data.createdat,
      updatedAt: data.updatedat,
    })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.put('/api/news/:id', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) return res.status(400).json({ error: 'invalid_id' })
    let { title, description = '', icon = 'fas fa-newspaper', contentHtml = '' } = req.body || {}
    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'invalid_payload', message: 'title é obrigatório' })
    }
    title = String(title)
    description = String(description)
    icon = String(icon)
    contentHtml = sanitizeHtmlBasic(String(contentHtml))
    const data = await newsRepo.update(id, { title, description, icon, contentHtml })
    if (!data) return res.status(404).json({ error: 'not_found' })
    res.json({
      id: data.id,
      title: data.title,
      description: data.description,
      icon: data.icon,
      contentHtml: data.contenthtml,
      updatedAt: data.updatedat
    })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

app.delete('/api/news/:id', requireAdmin, rateLimit(5 * 60 * 1000, 100), async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) return res.status(400).json({ error: 'invalid_id' })
    await newsRepo.remove(id)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

// Users (admin only: create)
app.post('/api/admin/users', requireAdmin, rateLimit(5 * 60 * 1000, 50), async (req, res) => {
  try {
    let { email, password = '' } = req.body || {}
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'invalid_payload', message: 'email é obrigatório' })
    }
    email = String(email).trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'invalid_email' })
    }
    if (typeof password !== 'string') password = ''
    password = String(password)
    const createOpts = { email, email_confirm: true }
    if (password) createOpts.password = password
    const { data, error } = await supabase.auth.admin.createUser(createOpts)
    if (error) {
      return res.status(400).json({ error: 'create_failed', message: error.message })
    }
    const u = data.user
    res.status(201).json({
      id: u.id,
      email: u.email,
      isAdmin: isAdminEmail(u.email),
      createdAt: u.created_at || null
    })
  } catch (err) {
    res.status(500).json({ error: 'server_error', details: err.message })
  }
})

// Static frontend integration + HTML nonce injection
const PUBLIC_ROOT = path.join(__dirname, '..');
// HTML handlers with nonce
app.get('/', (req, res) => {
  sendHtmlWithNonce(res, path.join(PUBLIC_ROOT, 'index.html'));
});
app.get('/app.html', async (req, res) => {
  const user = await getUserFromRequest(req);
  if (!user) return res.redirect('/login.html');
  sendHtmlWithNonce(res, path.join(PUBLIC_ROOT, 'app.html'));
});
app.get('/questoes-avulsas.html', async (req, res) => {
  const user = await getUserFromRequest(req);
  if (!user) return res.redirect('/login.html');
  sendHtmlWithNonce(res, path.join(PUBLIC_ROOT, 'questoes-avulsas.html'));
});
app.get('/admin', async (req, res) => {
  const user = await getUserFromRequest(req);
  if (!user) return res.redirect('/login.html');
  const email = (user.email || '').toLowerCase();
  if (!isAdminEmail(email)) return res.redirect('/login.html?err=not_admin');
  sendHtmlWithNonce(res, path.join(PUBLIC_ROOT, 'admin', 'index.html'));
});
app.get(/^\/admin\/.*\.html$/i, async (req, res) => {
  const user = await getUserFromRequest(req);
  if (!user) return res.redirect('/login.html');
  const email = (user.email || '').toLowerCase();
  if (!isAdminEmail(email)) return res.redirect('/login.html?err=not_admin');
  const localPath = req.path.replace(/^\//, '');
  sendHtmlWithNonce(res, path.join(PUBLIC_ROOT, localPath));
});
app.get(/.*\.html$/i, (req, res, next) => {
  const localPath = req.path.replace(/^\//, '');
  return sendHtmlWithNonce(res, path.join(PUBLIC_ROOT, localPath));
});
// Static for assets (css, js, images)
app.use(express.static(PUBLIC_ROOT));

if (!isServerless) {
  app.listen(PORT, () => {
    console.log(`API server listening on http://127.0.0.1:${PORT}`);
  });
}

// Seed: garante notícia de Arcoverde-PE
;(async function seedNews() {
  try {
    const exists = await newsRepo.findByTitle('%Arcoverde%ACE%')
    if (!exists) {
      await newsRepo.create({
        title: 'Arcoverde-PE abre concurso para ACE (16 vagas)',
        description: 'Concurso com 16 vagas para ACE. Nível médio, 40h semanais, remuneração de R$ 3.036,00.',
        icon: 'fas fa-bullhorn',
        contentHtml: `
          <p>Concurso com <strong>16 vagas</strong> para Agente de Combate às Endemias em Arcoverde-PE.</p>
          <p>Inscrições: <strong>24/10/2025 a 24/11/2025</strong> • Prova: <strong>04/01/2026</strong></p>
          <p>Jornada de <strong>40h</strong> e remuneração de <strong>R$ 3.036,00</strong>.</p>
        `.trim()
      })
      console.log('Seed: notícia Arcoverde-PE criada')
    }
  } catch (e) {
    console.log('Seed news falhou (prosseguindo):', String(e.message || e))
  }
})()
module.exports = app;
