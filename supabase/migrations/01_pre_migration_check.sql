-- 01: READ ONLY. Run as the SQL Editor project administrator, export ALL results.
-- No remote schema has been inspected by the author. This file inspects YOUR database.
-- Stop the application and take an external database backup before proceeding to 02.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';

SELECT current_database() AS database_name, current_user AS operator,
       current_setting('server_version') AS postgres_version, now() AS inspected_at;

WITH expected(name) AS (VALUES
 ('profiles'),('customers'),('products'),('contracts'),('transactions'),
 ('payment_gap_overrides'),('payment_methods'),('contract_documents'),
 ('contract_templates'),('app_settings'),('audit_logs'))
SELECT e.name, c.oid IS NOT NULL AS exists, c.relkind, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls
FROM expected e LEFT JOIN pg_namespace n ON n.nspname='public'
LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.name ORDER BY e.name;

SELECT table_name,column_name,data_type,udt_name,is_nullable,column_default,
       numeric_precision,numeric_scale
FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position;
SELECT c.conrelid::regclass AS table_name,c.conname,c.contype,c.convalidated,
       pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
WHERE n.nspname='public' ORDER BY 1,2;
SELECT * FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname;
SELECT * FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;
SELECT rolname,rolsuper,rolbypassrls,rolinherit FROM pg_roles WHERE rolname IN ('anon','authenticated');
SELECT member.rolname AS member_role,parent.rolname AS inherited_role
FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member JOIN pg_roles parent ON parent.oid=m.roleid
WHERE member.rolname IN ('anon','authenticated');
SELECT grantee,table_name,privilege_type FROM information_schema.role_table_grants
WHERE table_schema='public' ORDER BY table_name,grantee,privilege_type;
SELECT table_name,column_name,grantee,privilege_type FROM information_schema.column_privileges
WHERE table_schema='public' AND grantee IN ('anon','authenticated','PUBLIC') ORDER BY 1,2,3;
SELECT t.tgrelid::regclass AS table_name,pg_get_triggerdef(t.oid) AS definition
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND NOT t.tgisinternal;

-- Only aggregate counts, never print names/phone numbers or financial rows.
-- Mandatory blockers below are repeated in 02. An exception rolls back this read-only check.
DO $precheck$
DECLARE r record; n bigint;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('profiles','id'),('customers','id'),('products','id'),('contracts','id'),
    ('transactions','id'),('payment_gap_overrides','id'),('payment_methods','id'),
    ('contract_documents','id'),('contract_templates','id'),('audit_logs','id'),
    ('app_settings','key')) AS x(tbl,pk)
  LOOP
    IF to_regclass('public.'||r.tbl) IS NULL THEN RAISE EXCEPTION 'Missing table: %',r.tbl; END IF;
    EXECUTE format('SELECT count(*) FROM public.%I',r.tbl) INTO n;
    RAISE NOTICE 'Table %: % rows',r.tbl,n;
  END LOOP;
  FOR r IN SELECT * FROM (VALUES
    ('profiles','id NOT IN (SELECT id FROM auth.users)','profiles without matching Auth user: reconcile IDs manually'),
    ('profiles','role IS NULL OR role NOT IN (''admin'',''manager'',''cashier'',''viewer'',''staff'')','unsupported profile role'),
    ('profiles','is_active IS NULL','profile is_active must be explicitly reviewed'),
    ('contracts','customer_id IS NULL OR product_id IS NULL','contract missing required relationship'),
    ('contracts','sale_price IS NULL OR sale_price<=0 OR sale_price<>round(sale_price,2)','invalid contract sale price'),
    ('contracts','frequency IS NULL OR frequency NOT IN (''daily'',''weekly'',''monthly'')','invalid contract frequency'),
    ('transactions','contract_id IS NULL OR created_by IS NULL','transaction missing contract/real actor'),
    ('transactions','amount IS NULL OR amount<0 OR amount<>round(amount,2)','invalid amount: do not round financial data'),
    ('transactions','type IS NULL OR type NOT IN (''payment'',''interest'',''discount'',''waiver'',''interest_waiver'',''interest_adjustment'')','unknown transaction semantics'),
    ('payment_gap_overrides','contract_id IS NULL OR created_by IS NULL','override missing contract/real actor'),
    ('contract_documents','contract_id IS NULL','document missing contract'),
    ('audit_logs','actor_id IS NULL','audit actor must not be fabricated')) AS x(tbl,predicate,reason)
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE %s',r.tbl,r.predicate) INTO n;
    IF n>0 THEN RAISE EXCEPTION 'BLOCKER %: % records. No automatic repair.',r.reason,n; END IF;
  END LOOP;
  FOR r IN SELECT * FROM (VALUES ('customers','customer_code'),('products','sku'),
      ('contracts','contract_no'),('contracts','customer_id'),('transactions','idempotency_key')) AS x(tbl,col)
  LOOP
    EXECUTE format('SELECT count(*) FROM (SELECT %1$I FROM public.%2$I WHERE %1$I IS NOT NULL GROUP BY %1$I HAVING count(*)>1) d',r.col,r.tbl) INTO n;
    IF n>0 THEN RAISE EXCEPTION 'BLOCKER duplicate %.%: % groups. Keep all records and review.',r.tbl,r.col,n; END IF;
  END LOOP;
  FOR r IN SELECT * FROM (VALUES ('interest_basis',2),('rate',4),('days',0)) AS x(col,scale)
  LOOP
    EXECUTE format('SELECT count(*) FROM public.transactions WHERE %I IS NOT NULL AND %I::text !~ ''^[0-9]+([.][0-9]+)?$''',r.col,r.col) INTO n;
    IF n>0 THEN RAISE EXCEPTION 'BLOCKER transactions.%: % invalid/blank numeric values. Preserve and review; do not coerce to zero.',r.col,n; END IF;
    EXECUTE format('SELECT count(*) FROM public.transactions WHERE %I IS NOT NULL AND %I::numeric<>round(%I::numeric,%s)',r.col,r.col,r.col,r.scale) INTO n;
    IF n>0 THEN RAISE EXCEPTION 'BLOCKER transactions.%: conversion would lose precision',r.col; END IF;
  END LOOP;
  -- Do not infer delta sign, principal allocation, chronological ties or old approvals.
  SELECT count(*) INTO n FROM public.transactions;
  IF n>0 THEN RAISE WARNING '% legacy transactions need ledger mapping/reconciliation; migration does NOT certify their financial semantics.',n; END IF;
  SELECT count(*) INTO n FROM public.profiles WHERE role='staff';
  IF n>0 THEN RAISE WARNING '% staff roles remain unchanged and receive NO new direct data permission until manually mapped.',n; END IF;
END $precheck$;

SELECT 'MANUAL REVIEW REQUIRED' AS status,
 'Confirm actual schema, policies, grants, existing triggers, role mapping, 13-table proposal and external backup before 02. Do not copy unknown deltas into the new canonical ledger.' AS next_step;
COMMIT;
