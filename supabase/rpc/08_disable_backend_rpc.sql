-- REVIEW ONLY: reversible write shutdown. No tables or historical data removed.
-- Stop Node BEFORE running this. It intentionally leaves session revocations,
-- idempotency records, audit history and financial changes intact.
BEGIN;
DO $guard$
BEGIN
 IF to_regprocedure('public.crm_backend_password_state(uuid,uuid,text)') IS NOT NULL THEN
   REVOKE EXECUTE ON FUNCTION public.crm_backend_password_state(uuid,uuid,text) FROM service_role;
 END IF;
END $guard$;
REVOKE EXECUTE ON FUNCTION public.crm_backend_health(),public.crm_backend_session(uuid,uuid,timestamptz,text),
 public.crm_backend_profile(uuid,uuid,uuid,text,boolean,text),public.crm_backend_snapshot(uuid,uuid,text),
 public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb) FROM service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
-- To re-enable after investigation: review/re-run 06 (CREATE OR REPLACE functions,
-- no business-data backfill). This does not undo real financial transactions.
