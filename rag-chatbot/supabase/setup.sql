-- Combined idempotent setup (equivalent to running 001, 002, 003 in order).
-- Paste into Supabase SQL Editor for project swldqofbmlfvshmyquic and Run.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_uid TEXT NOT NULL DEFAULT 'default-user',
  filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  size INTEGER,
  status TEXT NOT NULL DEFAULT 'processing',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  embedding vector(1536),
  token_count INTEGER,
  position INTEGER,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx
  ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS documents_owner_uid_idx ON documents (owner_uid);
CREATE INDEX IF NOT EXISTS document_chunks_document_id_idx ON document_chunks (document_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'chunks')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'document_chunks') THEN
    ALTER TABLE public.chunks RENAME TO document_chunks;
  END IF;
END $$;

DO $$
DECLARE
  col_type TEXT;
BEGIN
  SELECT data_type INTO col_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'documents' AND column_name = 'owner_uid';

  IF col_type = 'uuid' THEN
    ALTER TABLE public.documents
      ALTER COLUMN owner_uid TYPE TEXT USING owner_uid::TEXT,
      ALTER COLUMN owner_uid SET DEFAULT 'default-user';
  END IF;
END $$;

ALTER TABLE public.documents
  ALTER COLUMN status SET DEFAULT 'processing';

CREATE TABLE IF NOT EXISTS chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_uid TEXT NOT NULL DEFAULT 'default-user',
  title TEXT NOT NULL DEFAULT 'New Chat',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS chat_sessions_owner_uid_idx ON chat_sessions (owner_uid, updated_at DESC);
CREATE INDEX IF NOT EXISTS chat_messages_session_id_idx ON chat_messages (session_id, created_at ASC);

CREATE OR REPLACE FUNCTION match_document_chunks(
  p_query_embedding vector(1536),
  p_match_count INTEGER DEFAULT 5,
  p_document_id UUID DEFAULT NULL,
  p_owner_uid TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  content TEXT,
  similarity DOUBLE PRECISION,
  filename TEXT,
  "position" INTEGER,
  metadata JSONB
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.document_id,
    c.content,
    (1 - (c.embedding <=> p_query_embedding))::DOUBLE PRECISION AS similarity,
    d.filename,
    c."position",
    c.metadata
  FROM document_chunks c
  JOIN documents d ON c.document_id = d.id
  WHERE (p_document_id IS NULL OR c.document_id = p_document_id)
    AND (p_owner_uid IS NULL OR d.owner_uid = p_owner_uid)
  ORDER BY c.embedding <=> p_query_embedding
  LIMIT GREATEST(p_match_count, 1);
END;
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('documents', 'documents', false, 52428800)
ON CONFLICT (id) DO NOTHING;
