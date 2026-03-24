-- Seed inicial para Supabase (subjects e questions)
-- Execute após criar as tabelas com supabase_schema.sql

-- Subjects
INSERT INTO subjects (title, description, icon, sectionid, contenthtml, updatedat)
VALUES
  ('Agente Comunitário de Saúde', 'Conteúdos base do ACS', '🩺', 'acs', '<p>Introdução ao ACS</p>', EXTRACT(EPOCH FROM NOW()) * 1000),
  ('Agente de Combate às Endemias', 'Conteúdos base do ACE', '🦟', 'ace', '<p>Introdução ao ACE</p>', EXTRACT(EPOCH FROM NOW()) * 1000);

-- Questions
INSERT INTO questions (
  cargo,
  disciplinasectionid,
  assuntoid,
  assuntotitulo,
  pergunta,
  gabaritoexplicacao,
  alternativas,
  corretaindex,
  images,
  createdat,
  updatedat
) VALUES (
  'todos',
  'acs',
  (SELECT id FROM subjects WHERE sectionid = 'acs' ORDER BY id LIMIT 1),
  'Introdução ao ACS',
  'Qual a principal atribuição do ACS?',
  'Promover integração entre equipe de saúde e comunidade',
  '["Visitas domiciliares","Campanhas de vacinação","Gestão de hospitais","Fiscalização de farmácias"]'::jsonb,
  0,
  '[]'::jsonb,
  EXTRACT(EPOCH FROM NOW()) * 1000,
  EXTRACT(EPOCH FROM NOW()) * 1000
);
