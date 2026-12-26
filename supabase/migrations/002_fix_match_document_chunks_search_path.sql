-- Fix pgvector cosine distance operator lookup on Supabase (extensions schema)
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  query_embedding vector(768),
  match_count integer DEFAULT 8,
  filter_user_id uuid DEFAULT NULL,
  filter_document_id uuid DEFAULT NULL,
  similarity_threshold double precision DEFAULT 0.20
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  document_title text,
  file_name text,
  page_number integer,
  chunk_index integer,
  content text,
  similarity double precision
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  effective_user_id uuid;
BEGIN
  -- Enforce authenticated ownership: if invoked under a user JWT, auth.uid() MUST match filter_user_id
  IF auth.uid() IS NOT NULL THEN
    IF filter_user_id IS NOT NULL AND filter_user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Unauthorized: cannot query documents owned by another user';
    END IF;
    effective_user_id := auth.uid();
  ELSE
    -- When invoked by the trusted backend service role, filter_user_id is mandatory
    IF filter_user_id IS NULL THEN
      RAISE EXCEPTION 'filter_user_id is required';
    END IF;
    effective_user_id := filter_user_id;
  END IF;

  RETURN QUERY
  SELECT
    dc.id,
    dc.document_id,
    d.title AS document_title,
    d.file_name,
    dc.page_number,
    dc.chunk_index,
    dc.content,
    1 - (dc.embedding <=> query_embedding) AS similarity
  FROM public.document_chunks dc
  INNER JOIN public.documents d
    ON d.id = dc.document_id
  WHERE dc.user_id = effective_user_id
    AND d.user_id = effective_user_id
    AND d.status = 'ready'
    AND (filter_document_id IS NULL OR dc.document_id = filter_document_id)
    AND (1 - (dc.embedding <=> query_embedding)) >= similarity_threshold
  ORDER BY dc.embedding <=> query_embedding ASC
  LIMIT GREATEST(1, LEAST(match_count, 30));
END;
$$;
