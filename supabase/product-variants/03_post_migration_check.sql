-- READ ONLY. No data migration/replay. Run after the NEW folder's 02.
BEGIN READ ONLY;
DO $check$
DECLARE tbl regclass;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM crm_migration.journal WHERE migration_id='crm_product_variants_v1' AND state='applied') THEN RAISE EXCEPTION 'Variant migration did not finish';END IF;
 tbl:=to_regclass('public.product_variants');IF tbl IS NULL OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid=tbl) THEN RAISE EXCEPTION 'Variant table/RLS missing';END IF;
 IF has_table_privilege('anon',tbl,'SELECT') OR has_table_privilege('anon',tbl,'INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',tbl,'INSERT,UPDATE,DELETE') OR has_table_privilege('service_role',tbl,'INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Unexpected direct table access';END IF;
 IF has_function_privilege('anon','public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Browser can execute financial commit';END IF;
 IF position('catalog_variant_version' IN pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure))=0 OR position($a$'products','product_variants','customers'$a$ IN pg_get_functiondef('public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure))=0 THEN RAISE EXCEPTION 'Variant RPC extension missing';END IF;
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid IN ('public.product_variants'::regclass,'public.product_prices'::regclass,'public.contracts'::regclass) AND conname LIKE 'crm_%variant%' AND NOT convalidated) THEN RAISE EXCEPTION 'Unvalidated variant relationship';END IF;
END; $check$;
SELECT 'unmapped_price' AS check_name,count(*) AS unresolved FROM public.product_prices WHERE variant_id IS NULL
UNION ALL SELECT 'price_variant_product_mismatch',count(*) FROM public.product_prices p LEFT JOIN public.product_variants v ON v.id=p.variant_id AND v.product_id=p.product_id WHERE v.id IS NULL
UNION ALL SELECT 'contract_variant_price_mismatch',count(*) FROM public.contracts c LEFT JOIN public.product_prices p ON p.id=c.price_id AND p.variant_id=c.variant_id AND p.product_id=c.product_id WHERE c.variant_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'duplicate_sku',count(*) FROM (SELECT lower(sku) FROM public.product_variants GROUP BY lower(sku) HAVING count(*)>1) x
UNION ALL SELECT 'duplicate_variant',count(*) FROM (SELECT product_id,lower(btrim(capacity)),lower(btrim(color)) FROM public.product_variants GROUP BY product_id,lower(btrim(capacity)),lower(btrim(color)) HAVING count(*)>1) x
UNION ALL SELECT 'counter_below_variant',count(*) FROM public.product_variants v JOIN public.products p ON p.id=v.product_id WHERE v.sequence_no>p.next_variant_seq;
SELECT count(*) AS preserved_legacy_contracts_without_variant FROM public.contracts WHERE variant_id IS NULL;
SELECT p.proname,has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,has_function_privilege('authenticated',p.oid,'EXECUTE') AS browser_execute,has_function_privilege('service_role',p.oid,'EXECUTE') AS server_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('crm_backend_health','crm_backend_snapshot','crm_backend_commit');
SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename IN ('product_variants','product_prices') AND indexname LIKE 'crm_%variant%';
COMMIT;
-- Zero unresolved + ACLs is not a staging approval. Test real roles/concurrent
-- catalog commits, independent prices, immutable old snapshots and full replay.
