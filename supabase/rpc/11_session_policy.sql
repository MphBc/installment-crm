-- REVIEW ONLY. Run manually after 06/09/10. No tables, fields, roles or RLS changed.
-- Replaces the existing session RPC, storing policy metadata in its existing JSON.
-- Existing sessions without policy metadata must log in again. Never backfill age.
BEGIN;
CREATE OR REPLACE FUNCTION public.crm_backend_session(p_actor uuid,p_session uuid,p_expires_at timestamptz,p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE prior jsonb; next_value jsonb; profile_role text; ts timestamptz:=clock_timestamp(); started timestamptz; active_at timestamptz; deadline timestamptz;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 SELECT role INTO profile_role FROM public.profiles WHERE id=p_actor AND is_active IS TRUE FOR SHARE;
 IF profile_role IS NULL OR profile_role NOT IN ('admin','manager','cashier','viewer') OR p_session IS NULL
   OR p_action IS NULL OR p_action NOT IN ('register','refresh','revoke','check','touch') OR p_expires_at IS NULL THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Invalid session'; END IF;
 SELECT value INTO prior FROM public.app_settings WHERE key='crm.internal/session/'||p_session::text FOR UPDATE;
 IF prior IS NOT NULL AND (prior->>'user_id' IS DISTINCT FROM p_actor::text OR coalesce((prior->>'revoked')::boolean,true)) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Revoked session'; END IF;
 IF prior IS NULL AND p_action<>'register' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Unregistered session'; END IF;
 IF prior IS NOT NULL AND (prior->>'policy_version' IS DISTINCT FROM '2' OR prior->>'started_at' IS NULL OR prior->>'last_activity_at' IS NULL) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Legacy session requires login'; END IF;
 started:=coalesce((prior->>'started_at')::timestamptz,ts);
 active_at:=coalesce((prior->>'last_activity_at')::timestamptz,ts);
 IF p_action<>'revoke' AND (ts>=started+interval '7 days' OR ts>=active_at+interval '24 hours' OR p_expires_at<=ts) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Session expired'; END IF;
 IF p_action='touch' THEN active_at:=ts; END IF;
 deadline:=least(started+interval '7 days',active_at+interval '24 hours');
 next_value:=jsonb_build_object('user_id',p_actor,'revoked',p_action='revoke','policy_version',2,'started_at',started,'last_activity_at',active_at,'expires_at',deadline);
 IF p_action IN ('register','touch','revoke') THEN
   INSERT INTO public.app_settings(key,value,updated_by,updated_at) VALUES('crm.internal/session/'||p_session::text,next_value,p_actor,ts)
   ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 END IF;
 IF p_action IN ('register','revoke') THEN
   INSERT INTO public.audit_logs(actor_id,entity_type,entity_id,entity_key,action,before_data,after_data,created_at)
   VALUES(p_actor,'session',p_actor,p_session::text,CASE p_action WHEN 'register' THEN 'login' ELSE 'logout' END,prior,next_value,ts);
 END IF;
 RETURN jsonb_build_object('ok',true,'policy_version',2,'expires_at',deadline,'started_at',started,'last_activity_at',active_at);
END $fn$;
REVOKE ALL ON FUNCTION public.crm_backend_session(uuid,uuid,timestamptz,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.crm_backend_session(uuid,uuid,timestamptz,text) TO service_role;
COMMIT;
-- Read-only postcheck (no live session creation):
SELECT has_function_privilege('anon','public.crm_backend_session(uuid,uuid,timestamptz,text)','EXECUTE') AS anon_execute,
 has_function_privilege('authenticated','public.crm_backend_session(uuid,uuid,timestamptz,text)','EXECUTE') AS browser_execute,
 has_function_privilege('service_role','public.crm_backend_session(uuid,uuid,timestamptz,text)','EXECUTE') AS server_execute;
-- Rollback: restore only crm_backend_session from 06 (not the entire SQL pack).
-- This removes the 7-day/24-hour guarantee; pause app access first. Do not drop JSON/data.
