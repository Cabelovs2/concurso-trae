const { backend, supabase, sqlite } = require('../db')

function nowTs() { return Date.now() }

async function findAll(filters) {
  if (backend === 'supabase') {
    let query = supabase.from('subjects').select('*')
    if (filters.sectionId) query = query.eq('sectionid', filters.sectionId)
    if (filters.title) query = query.ilike('title', `%${filters.title}%`)
    const { data, error } = await query.order('id', { ascending: true })
    if (error) throw new Error(error.message)
    return data
  } else {
    const where = []
    const params = []
    if (filters.sectionId) { where.push('sectionid = ?'); params.push(filters.sectionId) }
    if (filters.title) { where.push('LOWER(title) LIKE ?'); params.push(`%${String(filters.title).toLowerCase()}%`) }
    const sql = `SELECT * FROM subjects ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id ASC`
    return new Promise((resolve, reject) => {
      sqlite.all(sql, params, (err, rows) => {
        if (err) return reject(err)
        resolve(rows)
      })
    })
  }
}

async function create(payload) {
  const updatedAt = nowTs()
  if (backend === 'supabase') {
    const { data, error } = await supabase
      .from('subjects')
      .insert([{ title: payload.title, description: payload.description || '', icon: payload.icon || '', sectionid: payload.sectionId || '', contenthtml: payload.contentHtml || '', updatedat: updatedAt }])
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  } else {
    const sql = `INSERT INTO subjects (title, description, icon, sectionid, contenthtml, updatedat) VALUES (?, ?, ?, ?, ?, ?)`
    const params = [payload.title, payload.description || '', payload.icon || '', payload.sectionId || '', payload.contentHtml || '', updatedAt]
    return new Promise((resolve, reject) => {
      sqlite.run(sql, params, function (err) {
        if (err) return reject(err)
        const id = this.lastID
        sqlite.get(`SELECT * FROM subjects WHERE id = ?`, [id], (err2, row) => {
          if (err2) return reject(err2)
          resolve(row)
        })
      })
    })
  }
}

async function update(id, payload) {
  const updatedAt = nowTs()
  if (backend === 'supabase') {
    const { data, error } = await supabase
      .from('subjects')
      .update({ title: payload.title, description: payload.description || '', icon: payload.icon || '', sectionid: payload.sectionId || '', contenthtml: payload.contentHtml || '', updatedat: updatedAt })
      .eq('id', id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  } else {
    const sql = `UPDATE subjects SET title = ?, description = ?, icon = ?, sectionid = ?, contenthtml = ?, updatedat = ? WHERE id = ?`
    const params = [payload.title, payload.description || '', payload.icon || '', payload.sectionId || '', payload.contentHtml || '', updatedAt, id]
    return new Promise((resolve, reject) => {
      sqlite.run(sql, params, function (err) {
        if (err) return reject(err)
        sqlite.get(`SELECT * FROM subjects WHERE id = ?`, [id], (err2, row) => {
          if (err2) return reject(err2)
          resolve(row || null)
        })
      })
    })
  }
}

async function remove(id) {
  if (backend === 'supabase') {
    const { error } = await supabase.from('subjects').delete().eq('id', id)
    if (error) throw new Error(error.message)
    return true
  } else {
    return new Promise((resolve, reject) => {
      sqlite.run(`DELETE FROM subjects WHERE id = ?`, [id], function (err) {
        if (err) return reject(err)
        resolve(true)
      })
    })
  }
}

module.exports = { findAll, create, update, remove }
