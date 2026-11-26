-- 1. Caller check helper
CREATE OR REPLACE FUNCTION public._caller_is_admin_or_service()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(auth.role(), 'service_role') = 'service_role'
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
$$;
REVOKE ALL ON FUNCTION public._caller_is_admin_or_service() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._caller_is_admin_or_service() TO authenticated, service_role;

-- 2. Guard supplier maintenance functions
DO $$
DECLARE fn text; def text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['purge_supplier_non_critical','check_supplier_dependencies','force_delete_supplier_complete','safe_delete_supplier'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname=fn;
    IF position('_caller_is_admin_or_service' in def) = 0 THEN
      def := regexp_replace(def, E'\\nBEGIN\\n',
        E'\nBEGIN\n  IF NOT public._caller_is_admin_or_service() THEN\n    RAISE EXCEPTION ''not_authorized'' USING ERRCODE = ''42501'';\n  END IF;\n');
      EXECUTE def;
    END IF;
  END LOOP;
END $$;

-- 3. Role checks only answer about the caller (or for trusted server contexts)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_user_id = auth.uid() OR coalesce(auth.role(), 'service_role') = 'service_role')
     AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin')
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM anon;

-- 4. Cryptographically secure magic codes
CREATE OR REPLACE FUNCTION public.generate_magic_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  code TEXT; exists_code BOOLEAN;
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea; i INTEGER;
BEGIN
  LOOP
    b := extensions.gen_random_bytes(16);
    code := '';
    FOR i IN 0..15 LOOP
      code := code || substr(chars, (get_byte(b, i) % 32) + 1, 1);
    END LOOP;
    SELECT EXISTS(SELECT 1 FROM public.supplier_magic_codes WHERE magic_code = code AND expires_at > now()) INTO exists_code;
    EXIT WHEN NOT exists_code;
  END LOOP;
  RETURN code;
END;
$$;

-- 5. Old codes stop showing reassigned work
DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_functiondef('public.get_assistances_for_code(text)'::regprocedure) INTO def;
  def := replace(def,
    'WHERE (a.assigned_supplier_id = code_record.supplier_id OR a.id = code_record.assistance_id)',
    'WHERE (a.assigned_supplier_id = code_record.supplier_id OR (a.id = code_record.assistance_id AND a.assigned_supplier_id IS NULL AND EXISTS (SELECT 1 FROM public.quotations q WHERE q.assistance_id = a.id AND q.supplier_id = code_record.supplier_id)))');
  EXECUTE def;
END $$;

-- 6. Scheduler secret (private) + verifier for edge functions
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS private.cron_config (id int PRIMARY KEY DEFAULT 1, secret text NOT NULL);
REVOKE ALL ON private.cron_config FROM PUBLIC, anon, authenticated;
INSERT INTO private.cron_config (id, secret)
  VALUES (1, encode(extensions.gen_random_bytes(32), 'hex')) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.verify_cron_secret(p_secret text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_secret IS NOT NULL AND EXISTS (SELECT 1 FROM private.cron_config WHERE secret = p_secret)
$$;
REVOKE ALL ON FUNCTION public.verify_cron_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_cron_secret(text) TO service_role;

-- 7. Scheduled jobs send the scheduler secret
DO $$
DECLARE r record; anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptcGl0bnBtcGxlbWZvenZ0YmFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM1Mjg2MjIsImV4cCI6MjA2OTEwNDYyMn0.6p3kLNxA9DysjcySJL4bwYdfepg-MKP-1K-B2GNyjvw';
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('process-notifications-automated','*/15 * * * *','process-notifications'),
    ('inspection-alerts-daily','0 7 * * *','inspection-alerts-cron'),
    ('manual-reminders-daily','30 7 * * *','manual-reminders-cron'),
    ('pendency-reminders-every-30min','*/30 * * * *','pendency-reminders-cron'),
    ('mcp-health-cron-5min','*/5 * * * *','mcp-health-cron'),
    ('insurance-alerts-daily','30 7 * * *','insurance-alerts-cron')) v(job, sched, fn)
  LOOP
    PERFORM cron.schedule(r.job, r.sched, format($c$
      SELECT net.http_post(
        url := 'https://zmpitnpmplemfozvtbam.supabase.co/functions/v1/%s',
        headers := jsonb_build_object('Content-Type','application/json','apikey',%L,'Authorization','Bearer ' || %L,
          'x-cron-secret', (SELECT secret FROM private.cron_config WHERE id = 1)),
        body := jsonb_build_object('trigger','cron','triggered_at', now())
      );$c$, r.fn, anon, anon));
  END LOOP;
END $$;