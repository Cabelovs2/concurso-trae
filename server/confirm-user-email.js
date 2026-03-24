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
    console.log(`Buscando usuário com email: ${email}`);
    
    // Buscar o usuário pelo email
    const { data: users, error: searchError } = await supabase
      .from('auth.users')
      .select('id, email, email_confirmed_at')
      .eq('email', email)
      .single();

    if (searchError || !users) {
      console.error('Usuário não encontrado:', searchError?.message || 'Nenhum usuário encontrado');
      return;
    }

    console.log('Usuário encontrado:', users);

    // Atualizar para confirmar o email
    const { data, error } = await supabase
      .from('auth.users')
      .update({ email_confirmed_at: new Date().toISOString() })
      .eq('id', users.id);

    if (error) {
      console.error('Erro ao confirmar email:', error);
    } else {
      console.log(`✅ Email confirmado com sucesso para: ${email}`);
    }

  } catch (err) {
    console.error('Erro:', err);
  }
}

// Executar para o email específico
confirmUserEmail('marcelon2018@gmail.com');