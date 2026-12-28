-- READ ONLY. Review actual deployed definitions before applying 02.
BEGIN READ ONLY;
SELECT c.relname,n.conname,pg_get_constraintdef(n.oid) AS definition,n.convalidated
FROM pg_constraint n JOIN pg_class c ON c.oid=n.conrelid
WHERE n.connamespace='public'::regnamespace AND c.relname IN ('contracts','product_prices','product_variants');
SELECT pg_get_functiondef('crm_migration.guard_variant_contract()'::regprocedure) AS contract_guard,
 pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure) AS snapshot_rpc,
 pg_get_functiondef('public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure) AS commit_rpc;
SELECT migration_id,state FROM crm_migration.journal;
SELECT id,display_name FROM public.profiles WHERE role='admin' AND is_active IS TRUE;
SELECT table_name,column_name,data_type FROM information_schema.columns WHERE table_schema='public'
 AND table_name IN ('contracts','transactions','interest_records','product_variants','product_prices') ORDER BY table_name,ordinal_position;
COMMIT;
