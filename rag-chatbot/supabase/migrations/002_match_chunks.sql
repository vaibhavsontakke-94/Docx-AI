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
