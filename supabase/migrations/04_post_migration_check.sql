-- 04: READ ONLY, administrator. Review ALL result sets, not only the final one.
-- This checks structural invariants; it DOES NOT certify financial migration/replay.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='120s';

SELECT migration_id,state,created_at,rls_applied_at FROM crm_migration.journal WHERE migration_id='crm_schema_v1';
SELECT c.relname,c.relrowsecurity AS rls_enabled,c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname;
SELECT * FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;
SELECT grantee,table_name,privilege_type FROM information_schema.role_table_grants
WHERE table_schema='public' AND grantee IN ('PUBLIC','anon','authenticated') ORDER BY 2,1,3;

DO $checks$
DECLARE r record; n bigint; baseline jsonb;
BEGIN
 SELECT j.baseline INTO baseline FROM crm_migration.journal j WHERE migration_id='crm_schema_v1' AND state='rls_applied';
 IF baseline IS NULL THEN RAISE EXCEPTION '02/03 did not finish'; END IF;
 FOR r IN SELECT * FROM jsonb_each_text(baseline->'counts') LOOP
   EXECUTE format('SELECT count(*) FROM public.%I',r.key) INTO n;
   IF n<>r.value::bigint THEN RAISE EXCEPTION 'Row count changed %. Baseline %, now %; reconcile before proceeding.',r.key,r.value,n; END IF;
 END LOOP;
 FOR r IN SELECT * FROM (VALUES ('profiles'),('customers'),('products'),('contracts'),('transactions'),
   ('payment_gap_overrides'),('payment_methods'),('contract_documents'),('contract_templates'),
   ('app_settings'),('audit_logs'),('product_prices'),('interest_records')) AS x(tbl)
 LOOP
   IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.'||r.tbl)) THEN RAISE EXCEPTION 'RLS not enabled: %',r.tbl; END IF;
   IF NOT EXISTS(SELECT 1 FROM pg_policy WHERE polrelid=to_regclass('public.'||r.tbl) AND polname='crm_v1_fence' AND NOT polpermissive) THEN RAISE EXCEPTION 'Missing restrictive fence %',r.tbl; END IF;
   IF has_table_privilege('anon','public.'||r.tbl,'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Anonymous table privilege remains: %',r.tbl; END IF;
   IF has_table_privilege('authenticated','public.'||r.tbl,'INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Raw authenticated write privilege remains: %',r.tbl; END IF;
 END LOOP;
 SELECT count(*) INTO n FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.id WHERE u.id IS NULL;
 IF n<>0 THEN RAISE EXCEPTION 'Orphan Auth profiles: %',n; END IF;
 IF has_column_privilege('authenticated','public.products','cost_price','SELECT')
    OR has_column_privilege('authenticated','public.contracts','cost_snapshot','SELECT')
    OR has_column_privilege('authenticated','public.contracts','metadata','SELECT')
    OR has_column_privilege('authenticated','public.transactions','metadata','SELECT') THEN
   RAISE EXCEPTION 'Inherited/old grants expose cost or arbitrary metadata. Review role memberships and column grants.';
 END IF;
 SELECT count(*) INTO n FROM public.transactions WHERE ledger_version=1 AND transaction_type='payment' AND amount<>principal_amount+interest_amount;
 IF n<>0 THEN RAISE EXCEPTION 'Cash allocation mismatch: %',n; END IF;
 SELECT count(*) INTO n FROM public.interest_records i JOIN public.transactions t ON t.id=i.source_transaction_id WHERE i.contract_id<>t.contract_id;
 IF n<>0 THEN RAISE EXCEPTION 'Interest record source belongs to another contract: %',n; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.audit_logs'::regclass AND tgname='crm_v1_audit_immutable' AND tgenabled<>'D') THEN RAISE EXCEPTION 'Audit immutable trigger missing'; END IF;
END $checks$;

-- Readiness gaps: zero is required for a future cutover; nothing is inferred here.
SELECT 'legacy_transactions_pending_review' AS check_name,count(*) AS unresolved FROM public.transactions WHERE ledger_version=0
UNION ALL SELECT 'contracts_missing_historical_snapshots',count(*) FROM public.contracts
 WHERE product_name_snapshot IS NULL OR price_name_snapshot IS NULL OR calendar_snapshot IS NULL OR interest_accounting_mode IS NULL
UNION ALL SELECT 'legacy_override_reference_missing',count(*) FROM public.payment_gap_overrides
 WHERE source_transaction_id IS NULL OR gap_reference IS NULL OR original_days IS NULL OR adjusted_days IS NULL OR original_periods IS NULL OR adjusted_periods IS NULL
UNION ALL SELECT 'unmapped_staff_role',count(*) FROM public.profiles WHERE role='staff';

SELECT 'customers_missing_legacy_code' AS check_name,count(*) AS unresolved FROM public.customers WHERE customer_code IS NULL OR length(trim(customer_code))=0
UNION ALL SELECT 'products_missing_legacy_id',count(*) FROM public.products WHERE legacy_product_id IS NULL
UNION ALL SELECT 'contracts_missing_legacy_code',count(*) FROM public.contracts WHERE contract_no IS NULL OR length(trim(contract_no))=0
UNION ALL SELECT 'products_without_reviewed_price_tiers',count(*) FROM public.products p WHERE NOT EXISTS(SELECT 1 FROM public.product_prices pp WHERE pp.product_id=p.id);

-- Only meaningful for the reviewed v1 ledger; legacy deltas are intentionally excluded.
SELECT c.id AS contract_id,c.sale_price,
 coalesce(sum(CASE WHEN t.transaction_type IN ('payment','discount') THEN t.principal_amount ELSE 0 END),0) AS principal_reduction,
 c.sale_price-coalesce(sum(CASE WHEN t.transaction_type IN ('payment','discount') THEN t.principal_amount ELSE 0 END),0) AS principal_balance
FROM public.contracts c LEFT JOIN public.transactions t ON t.contract_id=c.id AND t.ledger_version=1 AND t.deleted_at IS NULL AND t.status IS DISTINCT FROM 'void'
GROUP BY c.id,c.sale_price HAVING c.sale_price-coalesce(sum(CASE WHEN t.transaction_type IN ('payment','discount') THEN t.principal_amount ELSE 0 END),0)<0;

SELECT c.conrelid::regclass,c.conname,c.contype,c.convalidated,pg_get_constraintdef(c.oid)
FROM pg_constraint c WHERE c.connamespace='public'::regnamespace ORDER BY 1,2;
SELECT 'Schema checks complete; cutover is NOT approved. Test anonymous/active/disabled users, two roles, cost redaction, private Storage, atomic idempotent writes and full financial replay with the existing JS core. No Supabase backend adapter was installed by these SQL files.' AS result;
COMMIT;
