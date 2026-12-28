-- READ ONLY. Run in SQL Editor and review every nonzero issue before 02.
-- This is the NEW product-variants folder, not the original 01-05 migration.
BEGIN READ ONLY;
SELECT table_name,column_name,data_type,is_nullable,column_default
FROM information_schema.columns WHERE table_schema='public'
AND table_name IN ('products','product_variants','product_prices','contracts') ORDER BY table_name,ordinal_position;
SELECT c.relname AS table_name,n.conname,pg_get_constraintdef(n.oid) AS definition,n.convalidated
FROM pg_constraint n JOIN pg_class c ON c.oid=n.conrelid JOIN pg_namespace s ON s.oid=c.relnamespace
WHERE s.nspname='public' AND c.relname IN ('products','product_variants','product_prices','contracts') ORDER BY c.relname,n.conname;
SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='public' AND tablename IN ('products','product_variants','product_prices','contracts');
SELECT p.proname,p.prosecdef,has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
has_function_privilege('authenticated',p.oid,'EXECUTE') AS browser_execute,has_function_privilege('service_role',p.oid,'EXECUTE') AS server_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
AND p.proname IN ('crm_backend_health','crm_backend_snapshot','crm_backend_commit');
SELECT 'missing_product_code' AS check_name,count(*) AS unresolved FROM public.products
WHERE coalesce(legacy_product_id,'')!~'^P[0-9]+$'
UNION ALL SELECT 'missing_product_status',count(*) FROM public.products WHERE status IS NULL
UNION ALL SELECT 'orphan_price',count(*) FROM public.product_prices r LEFT JOIN public.products p ON p.id=r.product_id WHERE p.id IS NULL
UNION ALL SELECT 'legacy_option_too_long',count(*) FROM public.products p
WHERE length(coalesce(p.metadata#>>'{crm,model,capacity}',p.capacity,''))>100 OR length(coalesce(p.metadata#>>'{crm,model,color}',''))>100
UNION ALL SELECT 'contract_price_product_mismatch',count(*) FROM public.contracts c JOIN public.product_prices p ON p.id=c.price_id WHERE p.product_id<>c.product_id;
SELECT p.id AS admin_profile_id,p.display_name FROM public.profiles p JOIN auth.users u ON u.id=p.id
WHERE p.role='admin' AND p.is_active IS TRUE AND u.email_confirmed_at IS NOT NULL AND coalesce(length(u.encrypted_password)>0,false);
SELECT p.proname,
CASE p.proname WHEN 'crm_backend_commit' THEN position($a$ARRAY['products','customers','payment_methods','product_prices'$a$ IN pg_get_functiondef(p.oid))>0
 WHEN 'crm_backend_snapshot' THEN position($a$'products',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.products t),'[]'),$a$ IN pg_get_functiondef(p.oid))>0
 ELSE position($a$RETURN jsonb_build_object('version',1,'database','ok');$a$ IN pg_get_functiondef(p.oid))>0 END AS expected_patch_anchor
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('crm_backend_health','crm_backend_snapshot','crm_backend_commit');
SELECT migration_id,state,created_at FROM crm_migration.journal WHERE migration_id IN ('crm_schema_v1','crm_product_variants_v1');
COMMIT;
-- OpenAPI metadata inspection confirmed the old 13-table shape on 2026-12-27.
-- This catalog query, not OpenAPI, confirms constraints/RLS/current RPC bodies.
