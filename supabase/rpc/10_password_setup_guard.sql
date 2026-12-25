-- REVIEW ONLY. Install manually in staging before restarting the updated Node app.
-- No tables/fields/password copies. Auth owns password storage and validation.
-- Only a boolean is read from Auth; encrypted_password is never returned/logged.
BEGIN;
SET LOCAL lock_timeout='10s';

CREATE OR REPLACE FUNCTION public.crm_backend_password_state(p_actor uuid,p_session uuid,p_action text DEFAULT 'read')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE ready boolean; completed boolean; prior jsonb; registry_key text;
BEGIN
 IF p_actor IS NULL OR p_session IS NULL OR p_action IS NULL OR p_action NOT IN ('read','complete') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Invalid password setup context'; END IF;
 IF p_action='complete' THEN PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0)); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor AND is_active IS TRUE AND role IN ('admin','manager','cashier','viewer')) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Inactive or unmapped profile'; END IF;
 SELECT coalesce(length(u.encrypted_password)>0,false) AND u.email_confirmed_at IS NOT NULL
 INTO ready FROM auth.users u WHERE u.id=p_actor;
 registry_key:='crm.internal/session/'||p_session::text;
 SELECT value INTO prior FROM public.app_settings WHERE key=registry_key;
 IF prior IS NOT NULL AND prior->>'user_id' IS DISTINCT FROM p_actor::text THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Session owner mismatch'; END IF;
 completed:=coalesce((prior->>'password_setup_completed')::boolean,false);
 IF coalesce((prior->>'revoked')::boolean,false) AND NOT completed THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Session revoked'; END IF;
 IF p_action='complete' THEN
   IF NOT coalesce(ready,false) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Set password through Supabase Auth first'; END IF;
   IF NOT completed THEN
     UPDATE public.app_settings SET value=jsonb_set(value,'{revoked}','true'),updated_by=p_actor,updated_at=clock_timestamp()
     WHERE key LIKE 'crm.internal/session/%' AND value->>'user_id'=p_actor::text;
     INSERT INTO public.app_settings(key,value,updated_by,updated_at) VALUES(registry_key,
       jsonb_build_object('user_id',p_actor,'revoked',true,'expires_at',clock_timestamp(),'password_setup_completed',true),p_actor,clock_timestamp())
     ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
     INSERT INTO public.audit_logs(actor_id,entity_type,entity_id,entity_key,action,after_data,created_at)
     VALUES(p_actor,'profile',p_actor,p_actor::text,'user.password_setup_complete',jsonb_build_object('completed',true),clock_timestamp());
   END IF;
   completed:=true;
 END IF;
 RETURN jsonb_build_object('ready',coalesce(ready,false),'completed',completed);
END $fn$;
REVOKE ALL ON FUNCTION public.crm_backend_password_state(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.crm_backend_password_state(uuid,uuid,text) TO service_role;

-- Preserve roles, active-state and session checks; add readiness to every RPC.
CREATE OR REPLACE FUNCTION crm_migration.backend_actor(p_actor uuid,p_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE role_name text; session_value jsonb;
BEGIN
 SELECT role INTO role_name FROM public.profiles WHERE id=p_actor AND is_active IS TRUE FOR SHARE;
 IF role_name IS NULL OR role_name NOT IN ('admin','manager','cashier','viewer') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Inactive or unmapped profile'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_actor AND coalesce(length(encrypted_password)>0,false) AND email_confirmed_at IS NOT NULL) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Password setup required'; END IF;
 SELECT value INTO session_value FROM public.app_settings WHERE key='crm.internal/session/'||p_session::text FOR SHARE;
 IF session_value IS NULL OR session_value->>'user_id' IS DISTINCT FROM p_actor::text
   OR coalesce((session_value->>'revoked')::boolean,true)
   OR coalesce((session_value->>'expires_at')::timestamptz<=clock_timestamp(),true) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Unregistered, expired or revoked session'; END IF;
 RETURN role_name;
END $fn$;
REVOKE ALL ON FUNCTION crm_migration.backend_actor(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Existing restrictive RLS policies already call this helper. Pending invite
-- sessions must not read CRM tables directly through the public SDK either.
CREATE OR REPLACE FUNCTION crm_migration.current_crm_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p.role FROM public.profiles p JOIN auth.users u ON u.id=p.id
 WHERE p.id=auth.uid() AND p.is_active IS TRUE
 AND p.role IN ('admin','manager','cashier','viewer')
 AND coalesce(length(u.encrypted_password)>0,false) AND u.email_confirmed_at IS NOT NULL
$fn$;
REVOKE ALL ON FUNCTION crm_migration.current_crm_role() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION crm_migration.current_crm_role() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
