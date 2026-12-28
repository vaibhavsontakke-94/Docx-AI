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
