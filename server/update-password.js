require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')
const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const args = process.argv.slice(2)
let email = ''
let newPassword = ''
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--email' && args[i+1]) email = String(args[i+1] || '').toLowerCase()
  if (a === '--password' && args[i+1]) newPassword = String(args[i+1] || '')
}
if (!supabaseUrl || !supabaseServiceKey) { console.error('Faltam variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }
if (!email || !newPassword) { console.error('Forneça --email e --password'); process.exit(1) }
const supabase = createClient(supabaseUrl, supabaseServiceKey)
;(async () => {
  try {
    let page = 1, perPage = 200, target = null
    while (true) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage })
      if (error) throw error
      const arr = (data && Array.isArray(data.users)) ? data.users : []
      target = arr.find(u => String(u.email || '').toLowerCase() === email) || null
      if (target) break
      if (!data || !data.nextPage) break
      page = data.nextPage
    }
    if (target) {
      const { error: upErr } = await supabase.auth.admin.updateUserById(target.id, { password: newPassword })
      if (upErr) throw upErr
      console.log('updated', email)
    } else {
      const { error: createErr } = await supabase.auth.admin.createUser({ email, password: newPassword, email_confirm: true })
      if (createErr) throw createErr
      console.log('created', email)
    }
    process.exit(0)
  } catch (e) {
    console.error('error', e.message || e)
    process.exit(1)
  }
})()
