-- Supabase Schema for Caderno do ACS
-- Execute this SQL in your Supabase SQL Editor

-- Create subjects table
CREATE TABLE IF NOT EXISTS subjects (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  sectionid TEXT,
  contenthtml TEXT,
  updatedat BIGINT
);

-- Create questions table
CREATE TABLE IF NOT EXISTS questions (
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

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_subjects_sectionid ON subjects(sectionid);
CREATE INDEX IF NOT EXISTS idx_questions_assuntoid ON questions(assuntoid);
CREATE INDEX IF NOT EXISTS idx_questions_cargo ON questions(cargo);
CREATE INDEX IF NOT EXISTS idx_questions_disciplinasectionid ON questions(disciplinasectionid);

-- Enable Row Level Security (RLS) - optional but recommended
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;

-- Create policies for public access (adjust as needed for your security requirements)
CREATE POLICY "Allow public read access on subjects"
  ON subjects FOR SELECT USING (true);

CREATE POLICY "Allow public read access on questions"
  ON questions FOR SELECT USING (true);

-- Optional: Create a function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updatedat = EXTRACT(EPOCH FROM NOW()) * 1000;
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers to automatically update updated_at
DROP TRIGGER IF EXISTS update_subjects_updated_at ON subjects;
CREATE TRIGGER update_subjects_updated_at BEFORE UPDATE ON subjects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_questions_updated_at ON questions;
CREATE TRIGGER update_questions_updated_at BEFORE UPDATE ON questions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
