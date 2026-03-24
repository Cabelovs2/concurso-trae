require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const path = require('path');

const app = express();
const isServerless = !!process.env.VERCEL || process.env.IS_SERVERLESS === '1';
const PORT = process.env.PORT || 3001;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim()).filter(Boolean);

// Configuração CORS mais permissiva
app.use(cors({
  origin: ['http://localhost:3001', 'http://127.0.0.1:3001'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '2mb' }));

// Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env file');
  if (!isServerless) {
    process.exit(1);
  }
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Helpers
function nowTs(){ return Date.now(); }
function safeJsonParse(str, fallback){
  try { return JSON.parse(str); } catch { return fallback; }
}

// Health
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Public client config (for frontend to init Supabase)
app.get('/api/public-config', (req, res) => {
  res.json({ supabaseUrl, supabaseAnonKey: SUPABASE_ANON_KEY });
});

// Auth helpers
async function getUserFromRequest(req) {
  try {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    if (!token) return null;
    const { data, error } = await supabase.auth.getUser(token);
    if (error) return null;
    return data?.user || null;
  } catch (e) {
    return null;
  }
}

function isAdminEmail(email) {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

// Login com email/senha
app.post('/api/auth/login', async (req, res) => {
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
    res.json({
      user: { id: data.user.id, email: data.user.email, role: isAdminEmail(data.user.email) ? 'admin' : 'user' },
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    });
  } catch (err) {
    console.log('Erro no servidor:', err);
    res.status(500).json({ error: 'server_error', details: err.message });
  }
});

async function requireAuth(req, res, next) {
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  req.user = user;
  next();
}

async function requireAdmin(req, res, next) {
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

// Static frontend integration
const PUBLIC_ROOT = path.join(__dirname, '..');
// Serve all static files from project root (index.html, admin/*, styles.css, etc.)
app.use(express.static(PUBLIC_ROOT));
// Explicit routes for convenience
app.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_ROOT, 'index.html'));
});
app.get('/admin', (req, res) => {
  res.sendFile(path.join(PUBLIC_ROOT, 'admin', 'index.html'));
});

if (!isServerless) {
  app.listen(PORT, () => {
    console.log(`API server listening on http://localhost:${PORT}`);
  });
}

module.exports = app;