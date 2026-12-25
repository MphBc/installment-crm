-- 03: administrator, same maintenance window, ONLY after 02 committed.
-- One-store permission model mirrors existing Node roles; not multi-tenant RLS.
-- Browser access is READ ONLY. Financial writes await the reviewed atomic adapter.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(hashtext('installment_crm_schema_v1'));
DO $gate$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM crm_migration.journal WHERE migration_id='crm_schema_v1' AND state='schema_applied') THEN
   RAISE EXCEPTION 'Run 02 once first; 03 cannot overwrite a prior RLS application';
 END IF;
END $gate$;

-- Definer must be the trusted SQL Editor administrator, never authenticated.
-- No parameters, no dynamic SQL, fixed search_path, only the caller auth.uid().
CREATE FUNCTION crm_migration.current_crm_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $fn$
 SELECT p.role FROM public.profiles p
 WHERE p.id=auth.uid() AND p.is_active IS TRUE
   AND p.role IN ('admin','manager','cashier','viewer')
$fn$;
REVOKE ALL ON FUNCTION crm_migration.current_crm_role() FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA crm_migration TO authenticated;
GRANT EXECUTE ON FUNCTION crm_migration.current_crm_role() TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

DO $policies$
DECLARE r record; c record; role_sql text; predicate text;
BEGIN
 FOR r IN SELECT * FROM (VALUES ('profiles'),('customers'),('products'),('contracts'),('transactions'),
   ('payment_gap_overrides'),('payment_methods'),('contract_documents'),('contract_templates'),
   ('app_settings'),('audit_logs'),('product_prices'),('interest_records')) AS x(tbl)
 LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',r.tbl);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',r.tbl);
   -- Old column-level grants survive a table-level REVOKE, so revoke those too.
   FOR c IN SELECT column_name,grantee FROM information_schema.column_privileges
     WHERE table_schema='public' AND table_name=r.tbl AND grantee IN ('PUBLIC','anon','authenticated')
   LOOP
     role_sql:=CASE WHEN c.grantee='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(c.grantee) END;
     EXECUTE format('REVOKE ALL (%I) ON public.%I FROM %s',c.column_name,r.tbl,role_sql);
   END LOOP;
   predicate:='(crm_migration.current_crm_role() IS NOT NULL)';
   IF r.tbl IN ('audit_logs','product_prices','app_settings') THEN
     predicate:='(crm_migration.current_crm_role() IN (''admin'',''manager''))';
   END IF;
   IF r.tbl='app_settings' THEN
     predicate:=predicate||' AND key NOT LIKE ''crm.request/%'' AND key NOT LIKE ''crm.internal/%''';
   END IF;
   IF r.tbl='profiles' THEN
     predicate:=predicate||' AND (id=auth.uid() OR crm_migration.current_crm_role() IN (''admin'',''manager''))';
   END IF;
   -- Restrictive fences also apply to unknown old permissive policies.
   EXECUTE format('ALTER POLICY crm_v1_fence ON public.%I USING (%s) WITH CHECK (false)',r.tbl,predicate);
   EXECUTE format('CREATE POLICY crm_v1_read ON public.%I FOR SELECT TO authenticated USING (%s)',r.tbl,predicate);
   EXECUTE format('CREATE POLICY crm_v1_no_insert ON public.%I AS RESTRICTIVE FOR INSERT TO PUBLIC WITH CHECK(false)',r.tbl);
   EXECUTE format('CREATE POLICY crm_v1_no_update ON public.%I AS RESTRICTIVE FOR UPDATE TO PUBLIC USING(false) WITH CHECK(false)',r.tbl);
   EXECUTE format('CREATE POLICY crm_v1_no_delete ON public.%I AS RESTRICTIVE FOR DELETE TO PUBLIC USING(false)',r.tbl);
 END LOOP;
END $policies$;

-- Never expose arbitrary metadata or cost snapshots to a low-privilege browser.
-- Admin/manager financial details still go through the future authorized backend.
GRANT SELECT(id,display_name,role,is_active,created_at) ON public.profiles TO authenticated;
GRANT SELECT ON public.customers,public.payment_methods,public.contract_templates,
 public.product_prices,public.audit_logs,public.app_settings TO authenticated;
GRANT SELECT(id,legacy_product_id,sku,name,capacity,sale_price,is_active,created_at,status,images) ON public.products TO authenticated;
GRANT SELECT(id,customer_id,product_id,contract_no,sale_price,contract_type,frequency,minimum_payment,
 start_date,first_due_date,due_weekday,due_monthday,month_end,delivery_target_pct,status,closed_at,
 created_at,product_name_snapshot,product_details_snapshot,price_name_snapshot,price_id,revision)
 ON public.contracts TO authenticated;
GRANT SELECT(id,contract_id,method_id,created_by,related_transaction_id,type,amount,principal_delta,
 interest_delta,effective_at,created_at,note,status,idempotency_key,interest_basis,rate,days,
 legacy_transaction_id,transaction_type,principal_amount,interest_amount,ledger_version,sequence_no,transaction_date,
 transaction_time,auto_note,additional_note,deleted_at,entry_mode,revision) ON public.transactions TO authenticated;
GRANT SELECT(id,contract_id,created_by,gap_start,gap_end,original_count,adjusted_count,action,reason,
 status,created_at,updated_at,source_transaction_id,gap_reference,original_days,original_periods,
 adjusted_days,adjusted_periods,updated_by) ON public.payment_gap_overrides TO authenticated;
GRANT SELECT(id,contract_id,template_id,file_type,version,generated_at) ON public.contract_documents TO authenticated;
GRANT SELECT(id,contract_id,source_transaction_id,gap_reference,period_start,period_end,amount,
 approved_by,created_at,voided_at,void_reason) ON public.interest_records TO authenticated;

REVOKE ALL ON crm_migration.journal FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA crm_migration FROM PUBLIC,anon,authenticated;
UPDATE crm_migration.journal SET state='rls_applied',rls_applied_at=now() WHERE migration_id='crm_schema_v1';
COMMIT;
SELECT 'RLS read-only. No anonymous access, self-role update, audit edit or browser financial writes. Review Storage/buckets/other functions separately. Run 04.' AS result;
