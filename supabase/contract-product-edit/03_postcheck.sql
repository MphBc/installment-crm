BEGIN READ ONLY;
SELECT migration_id,state FROM crm_migration.journal WHERE migration_id='crm_unpaid_product_edit_v1';
SELECT position('contract_product_change_version' IN pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure))>0 AS snapshot_capability,
 position('crm.contract_product.actor' IN pg_get_functiondef('public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure))>0 AS verified_actor;
SELECT p.proname,has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS browser_execute,has_function_privilege('service_role',p.oid,'EXECUTE') AS server_execute
FROM pg_proc p WHERE p.oid IN ('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure,'public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure);
SELECT relname,relrowsecurity FROM pg_class WHERE oid IN ('public.contracts'::regclass,'public.transactions'::regclass,'public.audit_logs'::regclass);
COMMIT;
