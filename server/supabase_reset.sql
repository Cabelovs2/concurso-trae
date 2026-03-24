-- Reset total do schema
DROP TABLE IF EXISTS questions;
DROP TABLE IF EXISTS subjects;

-- Recriar tabelas
CREATE TABLE subjects (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  sectionid TEXT,
  contenthtml TEXT,
  updatedat BIGINT
);

CREATE TABLE questions (
  id BIGSERIAL PRIMARY KEY,
  cargo TEXT,
  disciplinasectionid TEXT,
  assuntoid BIGINT,
  assuntotitulo TEXT,
  pergunta TEXT NOT NULL,
  gabaritoexplicacao TEXT,
  alternativas JSONB,
  corretaindex INTEGER,
  images JSONB,
  createdat BIGINT,
  updatedat BIGINT,
  FOREIGN KEY (assuntoid) REFERENCES subjects(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_subjects_sectionid ON subjects(sectionid);
CREATE INDEX IF NOT EXISTS idx_questions_assuntoid ON questions(assuntoid);
CREATE INDEX IF NOT EXISTS idx_questions_cargo ON questions(cargo);
CREATE INDEX IF NOT EXISTS idx_questions_disciplinasectionid ON questions(disciplinasectionid);

ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access on subjects"
  ON subjects FOR SELECT USING (true);

CREATE POLICY "Allow public read access on questions"
  ON questions FOR SELECT USING (true);
