const { backend, supabase, sqlite } = require('../db')

function nowTs() { return Date.now() }

async function findAll(filters) {
  if (backend === 'supabase') {
    let query = supabase.from('news').select('*')
    if (filters.title) query = query.ilike('title', `%${filters.title}%`)
    const { data, error } = await query.order('id', { ascending: true })
    if (error) throw new Error(error.message)
    return data
  } else {
    const where = []
    const params = []
    if (filters.title) { where.push('LOWER(title) LIKE ?'); params.push(`%${String(filters.title).toLowerCase()}%`) }
    const sql = `SELECT * FROM news ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id ASC`
    return new Promise((resolve, reject) => {
      sqlite.all(sql, params, (err, rows) => {
        if (err) return reject(err)
        resolve(rows)
      })
    })
  }
}

async function findByTitle(title) {
  if (!title) return null
  if (backend === 'supabase') {
    const { data, error } = await supabase.from('news').select('*').ilike('title', title).limit(1).maybeSingle()
    if (error && error.code !== 'PGRST116') throw new Error(error.message)
    return data || null
  } else {
    return new Promise((resolve, reject) => {
      sqlite.get(`SELECT * FROM news WHERE LOWER(title) = ?`, [String(title).toLowerCase()], (err, row) => {
        if (err) return reject(err)
        resolve(row || null)
      })
    })
  }
}

async function create(payload) {
  const createdAt = nowTs()
  const updatedAt = createdAt
  if (backend === 'supabase') {
    const { data, error } = await supabase
      .from('news')
      .insert([{
        title: payload.title,
        description: payload.description || '',
        icon: payload.icon || 'fas fa-newspaper',
        contenthtml: payload.contentHtml || '',
        createdat: createdAt,
        updatedat: updatedAt
      }])
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  } else {
    const sql = `INSERT INTO news (title, description, icon, contenthtml, createdat, updatedat) VALUES (?, ?, ?, ?, ?, ?)`
    const params = [payload.title, payload.description || '', payload.icon || 'fas fa-newspaper', payload.contentHtml || '', createdAt, updatedAt]
    return new Promise((resolve, reject) => {
      sqlite.run(sql, params, function (err) {
        if (err) return reject(err)
        const id = this.lastID
        sqlite.get(`SELECT * FROM news WHERE id = ?`, [id], (err2, row) => {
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
      .from('news')
      .update({
        title: payload.title,
        description: payload.description || '',
        icon: payload.icon || 'fas fa-newspaper',
        contenthtml: payload.contentHtml || '',
        updatedat: updatedAt
      })
      .eq('id', id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  } else {
    const sql = `UPDATE news SET title = ?, description = ?, icon = ?, contenthtml = ?, updatedat = ? WHERE id = ?`
    const params = [payload.title, payload.description || '', payload.icon || 'fas fa-newspaper', payload.contentHtml || '', updatedAt, id]
    return new Promise((resolve, reject) => {
      sqlite.run(sql, params, function (err) {
        if (err) return reject(err)
        sqlite.get(`SELECT * FROM news WHERE id = ?`, [id], (err2, row) => {
          if (err2) return reject(err2)
          resolve(row || null)
        })
      })
    })
  }
}

async function remove(id) {
  if (backend === 'supabase') {
    const { error } = await supabase.from('news').delete().eq('id', id)
    if (error) throw new Error(error.message)
    return true
  } else {
    return new Promise((resolve, reject) => {
      sqlite.run(`DELETE FROM news WHERE id = ?`, [id], function (err) {
        if (err) return reject(err)
        resolve(true)
      })
    })
  }
}

module.exports = { findAll, findByTitle, create, update, remove }
