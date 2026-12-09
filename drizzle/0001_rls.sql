-- RLS on every table with NO policies: anon/authenticated roles get nothing via PostgREST.
-- The app connects as the postgres role (bypasses RLS) through server routes only; ownership is enforced in code.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'projects','bots','prompt_versions','policy_docs','facts','scenarios','runs','jobs',
    'transcripts','judgments','human_labels','harden_candidates','api_keys','audit_log',
    'cost_ledger','llm_cache','rate_limits'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    END IF;
  END LOOP;
END $$;
