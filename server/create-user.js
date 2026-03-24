require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios no .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function createUser() {
  const email = 'marcelon2018@gmail.com';
  const password = '33778982';

  // 1) Cria o usuário no Auth
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // já confirma o e-mail
  });

  if (authError) {
    console.error('Erro ao criar usuário no Auth:', authError.message);
    return;
  }

  console.log('✅ Usuário criado no Auth:', authData.user.id, authData.user.email);

  // 2) (Opcional) insere um registro na tabela users se você tiver uma
  // Caso não tenha a tabela, pode remover este bloco
  const { error: dbError } = await supabase.from('users').upsert(
    { id: authData.user.id, email, role: 'admin' },
    { onConflict: 'id' }
  );

  if (dbError) {
    console.warn('⚠️  Não foi possível inserir na tabela users (talvez não exista):', dbError.message);
  } else {
    console.log('✅ Registro inserido/atualizado na tabela users');
  }

  console.log('\n🎉 Usuário criado com sucesso!');
  console.log('Email:', email);
  console.log('Senha:', password);
  console.log('ID:', authData.user.id);
}

createUser().catch((err) => {
  console.error('Erro inesperado:', err);
  process.exit(1);
});