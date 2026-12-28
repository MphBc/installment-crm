-- REVIEW / MANUAL ONLY. Disables future product editing; never restores/changes customer data.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $rollback$
DECLARE entry crm_migration.journal;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 SELECT * INTO entry FROM crm_migration.journal WHERE migration_id='crm_unpaid_product_edit_v1' FOR UPDATE;
 IF entry.state IS DISTINCT FROM 'applied' THEN RAISE EXCEPTION 'Applied journal entry required';END IF;
 IF entry.post_hashes->>'guard' IS DISTINCT FROM md5(pg_get_functiondef('crm_migration.guard_variant_contract()'::regprocedure))
 OR entry.post_hashes->>'snapshot' IS DISTINCT FROM md5(pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure))
 OR entry.post_hashes->>'commit' IS DISTINCT FROM md5(pg_get_functiondef('public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure)) THEN RAISE EXCEPTION 'Functions changed since migration; reconcile before rollback';END IF;
 EXECUTE entry.baseline->>'guard';EXECUTE entry.baseline->>'snapshot';EXECUTE entry.baseline->>'commit';
 UPDATE crm_migration.journal SET state='rolled_back' WHERE migration_id='crm_unpaid_product_edit_v1';
END $rollback$;
NOTIFY pgrst,'reload schema';
COMMIT;
