const { createClient } = require('@supabase/supabase-js')
const path = require('path')
const fs = require('fs')
const sqlite3 = require('sqlite3')

const USE_SQLITE = process.env.USE_SQLITE === '1'

function createSupabase() {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  return createClient(supabaseUrl, supabaseServiceKey)
}

function createSqlite() {
  const dbPath = path.join(__dirname, 'data', 'app.db')
  const dir = path.dirname(dbPath)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  const db = new sqlite3.Database(dbPath)
  db.serialize(() => {
    db.run('PRAGMA journal_mode=WAL')
    db.run(`CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      icon TEXT,
      sectionid TEXT,
      contenthtml TEXT,
      updatedat INTEGER
    )`)
    db.run('CREATE INDEX IF NOT EXISTS idx_subjects_sectionid ON subjects(sectionid)')
    db.run(`CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cargo TEXT,
      disciplinasectionid TEXT,
      assuntoid INTEGER,
      assuntotitulo TEXT,
      pergunta TEXT NOT NULL,
      gabaritoexplicacao TEXT,
      alternativas TEXT,
      corretaindex INTEGER,
      images TEXT,
      createdat INTEGER,
      updatedat INTEGER,
      FOREIGN KEY (assuntoid) REFERENCES subjects(id) ON DELETE SET NULL
    )`)
    db.run('CREATE INDEX IF NOT EXISTS idx_questions_assuntoid ON questions(assuntoid)')
    db.run('CREATE INDEX IF NOT EXISTS idx_questions_cargo ON questions(cargo)')
    db.run('CREATE INDEX IF NOT EXISTS idx_questions_disciplinasectionid ON questions(disciplinasectionid)')
    db.run(`CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      icon TEXT,
      contenthtml TEXT,
      createdat INTEGER,
      updatedat INTEGER
    )`)
    db.run('CREATE INDEX IF NOT EXISTS idx_news_title ON news(title)')
  })
  return db
}

const backend = USE_SQLITE ? 'sqlite' : 'supabase'
const supabase = backend === 'supabase' ? createSupabase() : null
const sqlite = backend === 'sqlite' ? createSqlite() : null

module.exports = { backend, supabase, sqlite } 
