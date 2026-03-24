require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são necessários');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function confirmUserEmail(email) {
  try {
    console.log(`Confirmando email para: ${email}`);
    
    // Usar a função admin para atualizar o usuário
    const { data, error } = await supabase.auth.admin.updateUserById(
      await getUserIdByEmail(email),
      { email_confirm: true }
    );

    if (error) {
      console.error('Erro ao confirmar email:', error);
    } else {
      console.log(`✅ Email confirmado com sucesso para: ${email}`);
    }

  } catch (err) {
    console.error('Erro:', err);
  }
}

async function getUserIdByEmail(email) {
  try {
    // Listar usuários para encontrar o ID
    const { data, error } = await supabase.auth.admin.listUsers();
    
    if (error) {
      console.error('Erro ao listar usuários:', error);
      return null;
    }
    
    const user = data.users.find(u => u.email === email);
    return user ? user.id : null;
    
  } catch (err) {
    console.error('Erro ao buscar usuário:', err);
    return null;
  }
}

// Executar
confirmUserEmail('marcelon2018@gmail.com');