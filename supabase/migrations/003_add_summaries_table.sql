-- =============================================================================
-- Campus Copilot: Persistent AI-Generated Summaries Table & RLS Policies
-- Target: Supabase PostgreSQL
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  document_title text NOT NULL DEFAULT '',
  title text NOT NULL,
  topic text NOT NULL DEFAULT '',
  pages_referenced integer[] NOT NULL DEFAULT '{}'::integer[],
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Indexes for user-scoped listing and document foreign-key lookups
CREATE INDEX IF NOT EXISTS idx_summaries_user_created
  ON public.summaries (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_summaries_document_id
  ON public.summaries (document_id);

-- Row Level Security (RLS)
ALTER TABLE public.summaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summaries_select_own" ON public.summaries;
CREATE POLICY "summaries_select_own"
  ON public.summaries FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "summaries_insert_own" ON public.summaries;
CREATE POLICY "summaries_insert_own"
  ON public.summaries FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND (
      document_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = document_id AND d.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "summaries_delete_own" ON public.summaries;
CREATE POLICY "summaries_delete_own"
  ON public.summaries FOR DELETE
  USING (auth.uid() = user_id);
