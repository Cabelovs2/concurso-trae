# Plano: Autenticação, Papéis (admin/estudante) e Proteção de Rotas

## Objetivo
- Exigir login para acessar o app de estudo (aluno) e o painel administrativo (admin).
- Separar papéis de acesso: admin e estudante.
- Proteger rotas de páginas e dados sensíveis (alternativas/gabarito) com verificação de sessão e papel.

## Contexto Atual (diagnóstico)
- Backend: Node/Express em [server/server.js](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/server/server.js) com Supabase Auth.
  - Endpoints prontos: `/api/auth/login`, `/api/auth/me`, `requireAuth`, `requireAdmin`.
  - ADMIN_EMAILS já lido via `.env` (ex.: `ADMIN_EMAILS=marcelon2018@gmail.com`).
- Frontend: páginas estáticas em HTML/JS.
  - Login em [login.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/login.html).
  - Área admin com guarda em [admin/auth.js](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/admin/auth.js).
  - App do estudante em [app.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/app.html) e prática em [questoes-avulsas.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/questoes-avulsas.html).
  - Hoje, o app do estudante não força login; e `questoes-avulsas.html` não envia Authorization nas chamadas a `/api/questions`.

## Decisões de Arquitetura
- Manter Supabase como provedor de autenticação. Sessão gerenciada no browser com `@supabase/supabase-js`.
- Papéis por email: admins definidos por `ADMIN_EMAILS` no `.env`; demais usuários são estudantes.
- Proteção de páginas estáticas pelo lado do cliente (guardas JS) + proteção de APIs no servidor (já existente).
- Pós-login com redirecionamento baseado no papel: admin → `/admin/index.html`; estudante → `/app.html`.

## Fluxo de Autenticação
1) Usuário acessa [login.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/login.html) e entra (email/senha ou Google).
2) Armazenamos a sessão no Supabase (access/refresh tokens). 
3) Chamamos `/api/auth/me` para obter o papel e redirecionamos:
   - role=admin → `/admin/index.html`
   - role=user → `/app.html`
4) Logout: limpar sessão Supabase + tokens locais e redirecionar para `/login.html`.

## Proteção de Rotas (Páginas)
- Criar um “núcleo” de autenticação reutilizável no front, por exemplo `auth-core.js`, carregado cedo nas páginas protegidas:
  - Inicializa Supabase usando `/api/public-config`.
  - Expõe `window.__getAuthHeaders__()` que retorna `{ Authorization: 'Bearer <token>' }` quando logado.
  - Implementa `requireRole('user' | 'admin')` que verifica sessão e papel via `/api/auth/me`:
    - Se não logado → redireciona para `/login.html` (com `?next=` opcional).
    - Se papel incompatível → redireciona para `/login.html?err=not_allowed`.
- Aplicação:
  - Estudante: incluir `auth-core.js` em [app.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/app.html) e [questoes-avulsas.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/questoes-avulsas.html) com `requireRole('user')`.
  - Admin: manter [admin/auth.js](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/admin/auth.js) (pode ser ajustado para reutilizar `auth-core.js` depois).

## Proteção de Dados (APIs)
- Já implementada no servidor:
  - Endpoints de escrita exigem `requireAdmin`.
  - GET de questões retorna alternativas/gabarito somente se autenticado.
- Ajustes no front:
  - Atualizar chamadas a `/api/questions` em páginas do aluno para incluir `Authorization` via `__getAuthHeaders__()` — assim alternativas e gabarito aparecem apenas para logados.

## Entregáveis (fase de execução)
1) Criar `auth-core.js` (bootstrap Supabase + helpers de sessão e headers).
2) Atualizar [login.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/login.html) para redirecionar por papel após login usando `/api/auth/me`.
3) Incluir `auth-core.js` em [app.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/app.html) e [questoes-avulsas.html](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/questoes-avulsas.html) e exigir `requireRole('user')` na carga.
4) Alterar fetchs de dados sensíveis (ex.: `/api/questions`) para usarem `Authorization`.
5) Adicionar botão “Sair” no app do estudante (similar ao do admin) que encerra a sessão Supabase e limpa tokens.
6) Pequenos ajustes de UX: mensagem amigável se acesso negado; manter `?next=` para retornar à página após login.

## Usuários de Teste
- Admin: qualquer email listado em `ADMIN_EMAILS` no `.env`.
- Estudante: qualquer usuário com email fora da lista de admins.
- Criação de contas (duas opções):
  - Dashboard do Supabase.
  - Script local: [server/create-user.js](file:///c:/Users/Marcelo/Documents/concurso%20trae/concurso%20trae/server/create-user.js) (editar email/senha e executar em ambiente com `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`).
- Variáveis necessárias no `.env` do servidor:
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY` (para o front via `/api/public-config`), `SUPABASE_SERVICE_ROLE_KEY` (para verificação no backend), `ADMIN_EMAILS`.
  - Opcional de desenvolvimento: `DISABLE_AUTH=1` para liberar o fluxo enquanto ajustamos telas.

## Testes (checklist)
- Login com estudante redireciona para `/app.html` e conteúdos sensíveis aparecem.
- Estudante ao abrir `/admin/index.html` é redirecionado ao login com `err=not_admin`.
- Admin acessa `/admin/index.html` normalmente.
- Acesso a `/app.html` ou `/questoes-avulsas.html` sem sessão redireciona para `/login.html?next=...`.
- `GET /api/questions` sem Authorization oculta alternativas/gabarito; com Authorization exibe.

## Riscos e Próximos Passos
- Como as páginas são estáticas, a proteção de rota é client-side (suficiente neste escopo). Futuro: migrar para sessão via cookie HTTP-only se quisermos bloquear `/admin` também no servidor.
- Unificar `admin/auth.js` e `auth-core.js` depois para reduzir duplicação.

---

Pronto para executar. Após sua confirmação, implemento os entregáveis acima e valido com os cenários de teste.
