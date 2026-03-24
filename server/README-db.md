# Banco de Dados (Supabase Postgres)

## Visão geral
- O app usa Supabase (Postgres) via `@supabase/supabase-js` no servidor Node.
- As rotas em `server/server.js` esperam colunas em minúsculas (ex.: `sectionid`, `contenthtml`).
- O arquivo `supabase_schema.sql` define o esquema com nomes de colunas alinhados ao código.

## Como criar o banco
1. Abra seu projeto no Supabase e entre em SQL Editor.
2. Copie e execute o conteúdo de `server/supabase_schema.sql`.
3. Opcional: execute `server/supabase_seed.sql` para dados de exemplo.

## Variáveis de ambiente
Configure em `.env`:
- `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (chave de serviço).
- `SUPABASE_ANON_KEY` (para o frontend).
- `ADMIN_EMAILS` com e-mails separados por vírgula.
- Em desenvolvimento, `DISABLE_AUTH=1` permite testar sem login.

## Políticas de segurança
- RLS habilitada com política de leitura pública.
- Escritas são feitas pelo servidor usando a service role (bypassa RLS).
  Ajuste políticas conforme necessidade se houver operações no frontend.

## Tabelas
- `subjects`: títulos, conteúdo HTML e metadados.
- `questions`: questões com alternativas (JSON), índice da correta e vínculos.

## Índices
- Índices adicionados para `sectionid`, `assuntoid`, `cargo` e `disciplinasectionid`.

## Dicas
- Use JSONB para `alternativas` e `images`.
- `updatedat`/`createdat` guardam timestamp em milissegundos para compatibilidade com o app.
