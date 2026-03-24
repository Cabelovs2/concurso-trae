const { backend, supabase, sqlite } = require('../db')

function nowTs() { return Date.now() }
function toJson(value) {
  if (value == null) return '[]'
  if (Array.isArray(value)) return JSON.stringify(value)
  return JSON.stringify(value)
}
function parseJsonText(text) {
  try { return JSON.parse(text || '[]') } catch { return [] }
}

async function findAll(filters) {
  if (backend === 'supabase') {
    let query = supabase.from('questions').select('*')
    if (filters.assuntoId) query = query.eq('assuntoid', Number(filters.assuntoId))
    if (filters.cargo) query = query.eq('cargo', filters.cargo)
    if (filters.disciplinaSectionId) query = query.eq('disciplinasectionid', filters.disciplinaSectionId)
    if (filters.pergunta) query = query.ilike('pergunta', `%${filters.pergunta}%`)
    const { data, error } = await query.order('id', { ascending: true })
    if (error) throw new Error(error.message)
    return data
  } else {
    const where = []
    const params = []
    if (filters.assuntoId) { where.push('assuntoid = ?'); params.push(Number(filters.assuntoId)) }
    if (filters.cargo) { where.push('cargo = ?'); params.push(filters.cargo) }
    if (filters.disciplinaSectionId) { where.push('disciplinasectionid = ?'); params.push(filters.disciplinaSectionId) }
    if (filters.pergunta) { where.push('LOWER(pergunta) LIKE ?'); params.push(`%${String(filters.pergunta).toLowerCase()}%`) }
    const sql = `SELECT * FROM questions ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id ASC`
    return new Promise((resolve, reject) => {
      sqlite.all(sql, params, (err, rows) => {
        if (err) return reject(err)
        const out = rows.map(r => ({
          ...r,
          alternativas: parseJsonText(r.alternativas),
          images: parseJsonText(r.images),
        }))
        resolve(out)
      })
    })
  }
}

async function create(payload) {
  const createdAt = nowTs()
  const updatedAt = createdAt
  if (backend === 'supabase') {
    const { data, error } = await supabase
      .from('questions')
      .insert([{
        cargo: payload.cargo || 'todos',
        disciplinasectionid: payload.disciplinaSectionId || '',
        assuntoid: payload.assuntoId || null,
        assuntotitulo: payload.assuntoTitulo || '',
        pergunta: payload.pergunta,
        gabaritoexplicacao: payload.gabaritoExplicacao || '',
        alternativas: payload.alternativas || [],
        corretaindex: payload.corretaIndex != null ? payload.corretaIndex : null,
        images: payload.images || [],
        createdat: createdAt,
        updatedat: updatedAt
      }])
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  } else {
    const sql = `INSERT INTO questions (
      cargo, disciplinasectionid, assuntoid, assuntotitulo, pergunta, gabaritoexplicacao,
      alternativas, corretaindex, images, createdat, updatedat
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    const params = [
      payload.cargo || 'todos',
      payload.disciplinaSectionId || '',
      payload.assuntoId || null,
      payload.assuntoTitulo || '',
      payload.pergunta,
      payload.gabaritoExplicacao || '',
      toJson(payload.alternativas || []),
      payload.corretaIndex != null ? payload.corretaIndex : null,
      toJson(payload.images || []),
      createdAt,
      updatedAt
    ]
    return new Promise((resolve, reject) => {
      sqlite.run(sql, params, function (err) {
        if (err) return reject(err)
        const id = this.lastID
        sqlite.get(`SELECT * FROM questions WHERE id = ?`, [id], (err2, row) => {
          if (err2) return reject(err2)
          resolve({
            ...row,
            alternativas: parseJsonText(row.alternativas),
            images: parseJsonText(row.images),
          })
        })
      })
    })
  }
}

async function update(id, payload) {
  const updatedAt = nowTs()
  if (backend === 'supabase') {
    const { data, error } = await supabase
      .from('questions')
      .update({
        cargo: payload.cargo || 'todos',
        disciplinasectionid: payload.disciplinaSectionId || '',
        assuntoid: payload.assuntoId || null,
        assuntotitulo: payload.assuntoTitulo || '',
        pergunta: payload.pergunta,
        gabaritoexplicacao: payload.gabaritoExplicacao || '',
        alternativas: payload.alternativas || [],
        corretaindex: payload.corretaIndex != null ? payload.corretaIndex : null,
        images: payload.images || [],
        updatedat: updatedAt
      })
      .eq('id', id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  } else {
    const sql = `UPDATE questions SET
      cargo = ?, disciplinasectionid = ?, assuntoid = ?, assuntotitulo = ?, pergunta = ?, gabaritoexplicacao = ?,
      alternativas = ?, corretaindex = ?, images = ?, updatedat = ?
      WHERE id = ?`
    const params = [
      payload.cargo || 'todos',
      payload.disciplinaSectionId || '',
      payload.assuntoId || null,
      payload.assuntoTitulo || '',
      payload.pergunta,
      payload.gabaritoExplicacao || '',
      toJson(payload.alternativas || []),
      payload.corretaIndex != null ? payload.corretaIndex : null,
      toJson(payload.images || []),
      updatedAt,
      id
    ]
    return new Promise((resolve, reject) => {
      sqlite.run(sql, params, function (err) {
        if (err) return reject(err)
        sqlite.get(`SELECT * FROM questions WHERE id = ?`, [id], (err2, row) => {
          if (err2) return reject(err2)
          if (!row) return resolve(null)
          resolve({
            ...row,
            alternativas: parseJsonText(row.alternativas),
            images: parseJsonText(row.images),
          })
        })
      })
    })
  }
}

async function remove(id) {
  if (backend === 'supabase') {
    const { error } = await supabase.from('questions').delete().eq('id', id)
    if (error) throw new Error(error.message)
    return true
  } else {
    return new Promise((resolve, reject) => {
      sqlite.run(`DELETE FROM questions WHERE id = ?`, [id], function (err) {
        if (err) return reject(err)
        resolve(true)
      })
    })
  }
}

module.exports = { findAll, create, update, remove }
