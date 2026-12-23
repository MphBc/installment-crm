-- 02: MAINTENANCE WINDOW. SQL Editor administrator only. Do NOT run automatically.
-- Read README.md and 01 first. This is a PROPOSED 13-public-table design, not a
-- claim that an unavailable 13-table ERD was inspected. No app data is deleted.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
SET LOCAL timezone='UTC';
SELECT pg_advisory_xact_lock(hashtext('installment_crm_schema_v1'));

-- Private bookkeeping is not an application table and must NOT be exposed by Data API.
CREATE SCHEMA IF NOT EXISTS crm_migration;
REVOKE ALL ON SCHEMA crm_migration FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS crm_migration.journal (
  migration_id text PRIMARY KEY, state text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), baseline jsonb NOT NULL,
  cast_backup jsonb NOT NULL, post_hashes jsonb, rls_applied_at timestamptz
);
ALTER TABLE crm_migration.journal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON crm_migration.journal FROM PUBLIC,anon,authenticated;

DO $gate$
DECLARE r record; actual record; issues text[]:=ARRAY[]::text[]; n bigint; baseline jsonb:='{}'; counts jsonb:='{}'; cols jsonb; tx_backup jsonb;
BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Frontend roles must not be superuser/BYPASSRLS';
  END IF;
  IF EXISTS(SELECT 1 FROM crm_migration.journal WHERE migration_id='crm_schema_v1') THEN
    RAISE EXCEPTION 'Already attempted/applied/rolled back. Inspect journal; do not rerun or overwrite the baseline.';
  END IF;
  IF to_regclass('public.product_prices') IS NOT NULL OR to_regclass('public.interest_records') IS NOT NULL THEN
    RAISE EXCEPTION 'Proposed new table already exists. Review actual shape; do not overwrite.';
  END IF;
  FOR r IN SELECT * FROM (VALUES ('profiles'),('customers'),('products'),('contracts'),
    ('transactions'),('payment_gap_overrides'),('payment_methods'),('contract_documents'),
    ('contract_templates'),('app_settings'),('audit_logs')) AS x(tbl)
  LOOP
    IF to_regclass('public.'||r.tbl) IS NULL THEN RAISE EXCEPTION 'Missing actual table %',r.tbl; END IF;
    IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_roles p ON p.oid=c.relowner WHERE c.oid=to_regclass('public.'||r.tbl) AND p.rolname IN ('anon','authenticated')) THEN
      RAISE EXCEPTION 'Frontend role owns %. Review table ownership before applying RLS.',r.tbl;
    END IF;
    EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE',r.tbl);
    SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
      'notnull',a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum)
      INTO cols FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
      WHERE a.attrelid=to_regclass('public.'||r.tbl) AND a.attnum>0 AND NOT a.attisdropped;
    baseline:=baseline||jsonb_build_object(r.tbl,cols);
    EXECUTE format('SELECT count(*) FROM public.%I',r.tbl) INTO n;
    counts:=counts||jsonb_build_object(r.tbl,n);
  END LOOP;
  FOR r IN SELECT * FROM (VALUES
    ('profiles','id NOT IN (SELECT id FROM auth.users)','orphan Auth profile'),
    ('profiles','is_active IS NULL OR role IS NULL OR role NOT IN (''admin'',''manager'',''cashier'',''viewer'',''staff'')','unreviewed profile'),
    ('contracts','customer_id IS NULL OR product_id IS NULL OR sale_price IS NULL OR sale_price<=0 OR sale_price<>round(sale_price,2)','invalid contract'),
    ('contracts','frequency IS NULL OR frequency NOT IN (''daily'',''weekly'',''monthly'')','invalid frequency'),
    ('transactions','contract_id IS NULL OR created_by IS NULL OR amount IS NULL OR amount<0 OR amount<>round(amount,2)','invalid transaction'),
    ('transactions','type IS NULL OR type NOT IN (''payment'',''interest'',''discount'',''waiver'',''interest_waiver'',''interest_adjustment'')','unknown transaction type'),
    ('payment_gap_overrides','contract_id IS NULL OR created_by IS NULL','invalid override relationships'),
    ('contract_documents','contract_id IS NULL','invalid document relationship'),
    ('audit_logs','actor_id IS NULL','missing audit actor')) AS x(tbl,predicate,reason)
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE %s',r.tbl,r.predicate) INTO n;
    IF n>0 THEN RAISE EXCEPTION 'BLOCKER %: % rows. No data was repaired.',r.reason,n; END IF;
  END LOOP;
  -- Inspect every proposed column before reusing any existing definition.
  -- No blind IF NOT EXISTS: incompatible types/generated columns/NULL data or
  -- incorrect FK targets abort the entire transaction with a combined report.
  FOR r IN SELECT * FROM (VALUES
    ('customers','name','text',false,NULL::text),
    ('customers','age','integer',false,NULL::text),
    ('customers','metadata','jsonb',true,NULL::text),
    ('products','legacy_product_id','text',false,NULL::text),
    ('products','status','text',false,NULL::text),
    ('products','images','jsonb',true,NULL::text),
    ('products','metadata','jsonb',true,NULL::text),
    ('contracts','product_name_snapshot','text',false,NULL::text),
    ('contracts','product_details_snapshot','text',false,NULL::text),
    ('contracts','price_name_snapshot','text',false,NULL::text),
    ('contracts','base_price_snapshot','numeric(14,2)',false,NULL::text),
    ('contracts','cost_breakdown_snapshot','jsonb',false,NULL::text),
    ('contracts','calendar_snapshot','jsonb',false,NULL::text),
    ('contracts','interest_policy_history','jsonb',false,NULL::text),
    ('contracts','legal_interest_terms','jsonb',false,NULL::text),
    ('contracts','interest_accounting_mode','text',false,NULL::text),
    ('contracts','metadata','jsonb',true,NULL::text),
    ('contracts','revision','bigint',true,NULL::text),
    ('contracts','price_id','uuid',false,'product_prices'),
    ('transactions','legacy_transaction_id','text',false,NULL::text),
    ('transactions','transaction_type','text',false,NULL::text),
    ('transactions','principal_amount','numeric(14,2)',false,NULL::text),
    ('transactions','interest_amount','numeric(14,2)',false,NULL::text),
    ('transactions','ledger_version','smallint',true,NULL::text),
    ('transactions','sequence_no','bigint',false,NULL::text),
    ('transactions','transaction_date','date',false,NULL::text),
    ('transactions','transaction_time','time without time zone',false,NULL::text),
    ('transactions','auto_note','text',false,NULL::text),
    ('transactions','additional_note','text',false,NULL::text),
    ('transactions','deleted_at','timestamp with time zone',false,NULL::text),
    ('transactions','entry_mode','text',false,NULL::text),
    ('transactions','metadata','jsonb',true,NULL::text),
    ('transactions','revision','bigint',true,NULL::text),
    ('payment_gap_overrides','source_transaction_id','uuid',false,'transactions'),
    ('payment_gap_overrides','gap_reference','text',false,NULL::text),
    ('payment_gap_overrides','original_days','integer',false,NULL::text),
    ('payment_gap_overrides','original_periods','integer',false,NULL::text),
    ('payment_gap_overrides','adjusted_days','integer',false,NULL::text),
    ('payment_gap_overrides','adjusted_periods','integer',false,NULL::text),
    ('payment_gap_overrides','updated_by','uuid',false,'profiles'),
    ('payment_gap_overrides','metadata','jsonb',true,NULL::text),
    ('contract_templates','body','text',false,NULL::text),
    ('contract_templates','metadata','jsonb',true,NULL::text),
    ('audit_logs','reason','text',false,NULL::text),
    ('audit_logs','request_id','uuid',false,NULL::text),
    ('audit_logs','entity_key','text',false,NULL::text),
    ('audit_logs','metadata','jsonb',true,NULL::text)) AS x(tbl,col,expected_type,required,ref_tbl)
  LOOP
    SELECT a.attnum,format_type(a.atttypid,a.atttypmod) AS actual_type,
      a.attnotnull AS not_null,a.attgenerated AS generated_kind,a.attidentity AS identity_kind
      INTO actual FROM pg_attribute a
      WHERE a.attrelid=to_regclass('public.'||r.tbl) AND a.attname=r.col AND NOT a.attisdropped;
    IF FOUND THEN
      IF actual.actual_type<>r.expected_type OR actual.generated_kind<>'' OR actual.identity_kind<>'' THEN
        issues:=array_append(issues,format('%I.%I: expected plain %s; actual %s, generated=%s, identity=%s',r.tbl,r.col,r.expected_type,actual.actual_type,actual.generated_kind,actual.identity_kind));
      ELSE
        IF r.required AND NOT actual.not_null THEN
          EXECUTE format('SELECT count(*) FROM public.%I WHERE %I IS NULL',r.tbl,r.col) INTO n;
          IF n>0 THEN issues:=array_append(issues,format('%I.%I: %s NULL values; NOT NULL required. No automatic fill.',r.tbl,r.col,n)); END IF;
        END IF;
        IF r.ref_tbl IS NOT NULL AND EXISTS(SELECT 1 FROM pg_constraint c
          WHERE c.conrelid=to_regclass('public.'||r.tbl) AND c.contype='f' AND actual.attnum=ANY(c.conkey)
            AND (c.confrelid IS DISTINCT FROM to_regclass('public.'||r.ref_tbl) OR c.confdeltype NOT IN ('a','r'))) THEN
          issues:=array_append(issues,format('%I.%I: existing FK target/delete action conflicts with public.%I. Review, do not overwrite.',r.tbl,r.col,r.ref_tbl));
        END IF;
        RAISE NOTICE 'Reusing existing column %.% (%) without changing its values',r.tbl,r.col,actual.actual_type;
      END IF;
    END IF;
  END LOOP;
  IF cardinality(issues)>0 THEN
    RAISE EXCEPTION 'Existing-column compatibility check failed:%',E'\n'||array_to_string(issues,E'\n');
  END IF;
  -- Preserve original text spelling for reversible text->numeric conversion.
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'interest_basis',interest_basis,'rate',rate,'days',days)),'[]') INTO tx_backup FROM public.transactions;
  INSERT INTO crm_migration.journal VALUES('crm_schema_v1','applying',now(),jsonb_build_object('columns',baseline,'counts',counts),tx_backup,NULL,NULL);
END $gate$;

DO $relationships$
DECLARE r record; existing record; child regclass; parent regclass; child_key smallint; parent_key smallint;
BEGIN
  FOR r IN SELECT * FROM (VALUES ('profiles','id'),('customers','id'),('products','id'),('contracts','id'),
    ('transactions','id'),('payment_gap_overrides','id'),('payment_methods','id'),('contract_documents','id'),
    ('contract_templates','id'),('audit_logs','id'),('app_settings','key')) AS x(tbl,col)
  LOOP
    child:=to_regclass('public.'||r.tbl);
    SELECT attnum INTO child_key FROM pg_attribute WHERE attrelid=child AND attname=r.col AND NOT attisdropped;
    IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=child AND contype='p' AND conkey=ARRAY[child_key]) THEN
      RAISE EXCEPTION 'Actual PK missing or different on %. Review the exported schema before continuing.',r.tbl;
    END IF;
  END LOOP;
  FOR r IN SELECT * FROM (VALUES
    ('contracts','customer_id','customers'),('contracts','product_id','products'),
    ('transactions','contract_id','contracts'),('transactions','method_id','payment_methods'),
    ('transactions','created_by','profiles'),('transactions','related_transaction_id','transactions'),
    ('payment_gap_overrides','contract_id','contracts'),('payment_gap_overrides','created_by','profiles'),
    ('contract_documents','contract_id','contracts'),('contract_documents','template_id','contract_templates'),
    ('audit_logs','actor_id','profiles'),('app_settings','updated_by','profiles')) AS x(tbl,col,ref)
  LOOP
    child:=to_regclass('public.'||r.tbl);parent:=to_regclass('public.'||r.ref);
    SELECT attnum INTO child_key FROM pg_attribute WHERE attrelid=child AND attname=r.col AND NOT attisdropped;
    SELECT attnum INTO parent_key FROM pg_attribute WHERE attrelid=parent AND attname='id' AND NOT attisdropped;
    IF EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=child AND contype='f' AND conkey=ARRAY[child_key] AND confdeltype NOT IN ('a','r')) THEN
      RAISE EXCEPTION 'Review destructive FK delete action on %.% before migration',r.tbl,r.col;
    END IF;
    IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=child AND contype='f' AND conkey=ARRAY[child_key] AND confrelid=parent AND confkey=ARRAY[parent_key]) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY(%I) REFERENCES public.%I(id) ON DELETE RESTRICT',r.tbl,'crm_v1_'||r.tbl||'_'||r.col||'_fk',r.col,r.ref);
    ELSE
      FOR existing IN SELECT conname FROM pg_constraint WHERE conrelid=child AND contype='f' AND conkey=ARRAY[child_key] AND confrelid=parent AND NOT convalidated
      LOOP EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I',r.tbl,existing.conname); END LOOP;
    END IF;
  END LOOP;
END $relationships$;

-- Never manufacture a foreign identity. Existing IDs/values are not rewritten.
ALTER TABLE public.profiles ALTER COLUMN id DROP DEFAULT;
ALTER TABLE public.profiles ADD CONSTRAINT crm_v1_profiles_auth_fk FOREIGN KEY(id) REFERENCES auth.users(id) ON DELETE RESTRICT;
DO $defaults$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('contracts','customer_id'),('contracts','product_id'),('transactions','contract_id'),
    ('transactions','method_id'),('transactions','created_by'),('transactions','related_transaction_id'),
    ('transactions','idempotency_key'),('payment_gap_overrides','contract_id'),('payment_gap_overrides','created_by'),
    ('contract_documents','contract_id'),('contract_documents','template_id'),('audit_logs','actor_id'),
    ('audit_logs','entity_id'),('app_settings','updated_by')) AS x(tbl,col)
  LOOP EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT',r.tbl,r.col); END LOOP;
END $defaults$;

-- Casts reject invalid or over-precision values. No rounding/coercing blank to zero.
DO $casts$
DECLARE r record; n bigint;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('products','cost_price','numeric(14,2)',2),('products','sale_price','numeric(14,2)',2),
    ('contracts','sale_price','numeric(14,2)',2),('contracts','cost_snapshot','numeric(14,2)',2),
    ('contracts','minimum_payment','numeric(14,2)',2),('transactions','amount','numeric(14,2)',2),
    ('transactions','interest_basis','numeric(14,2)',2),('transactions','rate','numeric(9,4)',4),
    ('transactions','days','integer',0)) AS x(tbl,col,target,scale)
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE %I IS NOT NULL AND (%I::text !~ ''^[0-9]+([.][0-9]+)?$'')',r.tbl,r.col,r.col) INTO n;
    IF n>0 THEN RAISE EXCEPTION 'Non-canonical values %.%: %. Review including blanks/negative/NaN; no automatic repair.',r.tbl,r.col,n; END IF;
    EXECUTE format('SELECT count(*) FROM public.%I WHERE %I IS NOT NULL AND %I::numeric<>round(%I::numeric,%s)',r.tbl,r.col,r.col,r.col,r.scale) INTO n;
    IF n>0 THEN RAISE EXCEPTION 'Precision loss %.%; migration aborted',r.tbl,r.col; END IF;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I TYPE %s USING %I::numeric::%s',r.tbl,r.col,r.target,r.col,r.target);
  END LOOP;
END $casts$;

ALTER TABLE public.profiles ALTER COLUMN role SET NOT NULL, ALTER COLUMN role SET DEFAULT 'viewer',
 ALTER COLUMN is_active SET NOT NULL, ALTER COLUMN is_active SET DEFAULT false;
ALTER TABLE public.profiles ADD CONSTRAINT crm_v1_profile_roles CHECK(role IN ('admin','manager','cashier','viewer','staff'));
ALTER TABLE public.profiles ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS name text, ADD COLUMN IF NOT EXISTS age integer,
 ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}', ADD CONSTRAINT crm_v1_customer_age CHECK(age BETWEEN 0 AND 120),
 ADD CONSTRAINT crm_v1_customer_metadata CHECK(jsonb_typeof(metadata)='object');
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS legacy_product_id text, ADD COLUMN IF NOT EXISTS status text, ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]',
 ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}',
 ADD CONSTRAINT crm_v1_product_status CHECK(status IN ('available','reserved','sold','cancelled')),
 ADD CONSTRAINT crm_v1_product_metadata CHECK(jsonb_typeof(metadata)='object' AND jsonb_typeof(images)='array');
ALTER TABLE public.contracts ALTER COLUMN customer_id SET NOT NULL, ALTER COLUMN product_id SET NOT NULL,
 ALTER COLUMN sale_price SET NOT NULL, ALTER COLUMN frequency SET NOT NULL,
 ADD COLUMN IF NOT EXISTS product_name_snapshot text, ADD COLUMN IF NOT EXISTS product_details_snapshot text,
 ADD COLUMN IF NOT EXISTS price_name_snapshot text, ADD COLUMN IF NOT EXISTS base_price_snapshot numeric(14,2),
 ADD COLUMN IF NOT EXISTS cost_breakdown_snapshot jsonb, ADD COLUMN IF NOT EXISTS calendar_snapshot jsonb,
 ADD COLUMN IF NOT EXISTS interest_policy_history jsonb, ADD COLUMN IF NOT EXISTS legal_interest_terms jsonb,
 ADD COLUMN IF NOT EXISTS interest_accounting_mode text, ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0,
 ADD CONSTRAINT crm_v1_contract_values CHECK(sale_price>0 AND minimum_payment>=0 AND frequency IN ('daily','weekly','monthly') AND revision>=0),
 ADD CONSTRAINT crm_v1_contract_metadata CHECK(jsonb_typeof(metadata)='object'),
 ADD CONSTRAINT crm_v1_contract_interest_mode CHECK(interest_accounting_mode IN ('recorded','legacy'));

-- New table 12: master price tiers, not a backfill from current master prices.
CREATE TABLE public.product_prices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
 legacy_price_id text, name text NOT NULL CHECK(length(trim(name))>0),
 sale_price numeric(14,2) NOT NULL CHECK(sale_price>0), total_cost numeric(14,2) CHECK(total_cost>=0),
 cost_breakdown jsonb NOT NULL DEFAULT '{}', is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(product_id,legacy_price_id), UNIQUE(id,product_id),
 CHECK(jsonb_typeof(cost_breakdown)='object')
);
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS price_id uuid REFERENCES public.product_prices(id) ON DELETE RESTRICT;
ALTER TABLE public.contracts ADD CONSTRAINT crm_v1_contract_price_product FOREIGN KEY(price_id,product_id) REFERENCES public.product_prices(id,product_id) ON DELETE RESTRICT;

ALTER TABLE public.transactions ALTER COLUMN contract_id SET NOT NULL, ALTER COLUMN created_by SET NOT NULL,
 ALTER COLUMN amount SET NOT NULL,
 ADD COLUMN IF NOT EXISTS legacy_transaction_id text, ADD COLUMN IF NOT EXISTS transaction_type text, ADD COLUMN IF NOT EXISTS principal_amount numeric(14,2), ADD COLUMN IF NOT EXISTS interest_amount numeric(14,2),
 ADD COLUMN IF NOT EXISTS ledger_version smallint NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS sequence_no bigint, ADD COLUMN IF NOT EXISTS transaction_date date, ADD COLUMN IF NOT EXISTS transaction_time time,
 ADD COLUMN IF NOT EXISTS auto_note text, ADD COLUMN IF NOT EXISTS additional_note text, ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
 ADD COLUMN IF NOT EXISTS entry_mode text, ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0,
 ADD CONSTRAINT crm_v1_transaction_metadata CHECK(jsonb_typeof(metadata)='object' AND revision>=0),
 ADD CONSTRAINT crm_v1_transaction_ledger CHECK(ledger_version=0 OR (
   ledger_version=1 AND transaction_type IS NOT NULL AND principal_amount IS NOT NULL AND interest_amount IS NOT NULL
   AND sequence_no IS NOT NULL AND sequence_no>0 AND transaction_date IS NOT NULL AND effective_at IS NOT NULL AND idempotency_key IS NOT NULL
   AND status IS NOT NULL AND status IN ('posted','void')
   AND principal_amount>=0 AND interest_amount>=0
   AND ((transaction_type='payment' AND amount>0 AND amount=principal_amount+interest_amount)
     OR (transaction_type='discount' AND amount>0 AND principal_amount=amount AND interest_amount=0 AND length(trim(coalesce(additional_note,note,'')))>0)
     OR (transaction_type='interest_waiver' AND amount>0 AND principal_amount=0 AND interest_amount=0)
     OR (transaction_type='interest_adjustment' AND amount=0 AND principal_amount=0 AND interest_amount=0))
 ));
CREATE SEQUENCE crm_migration.transaction_sequence;
-- Keep pre-existing sequence numbers; start future allocations above their maximum.
SELECT setval('crm_migration.transaction_sequence',greatest(coalesce(max(sequence_no),1),1),coalesce(max(sequence_no)>=1,false)) FROM public.transactions;
ALTER TABLE public.transactions ALTER COLUMN sequence_no SET DEFAULT nextval('crm_migration.transaction_sequence');
ALTER TABLE public.transactions ALTER COLUMN ledger_version SET DEFAULT 1;
ALTER TABLE public.transactions ALTER COLUMN status SET DEFAULT 'posted';

-- New table 13: approved NONCASH receivables. Cash stays in transactions.
CREATE TABLE public.interest_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE RESTRICT,
 source_transaction_id uuid NOT NULL REFERENCES public.transactions(id) ON DELETE RESTRICT,
 gap_reference text NOT NULL CHECK(length(gap_reference)>0),
 period_start date, period_end date NOT NULL, amount numeric(14,2) NOT NULL CHECK(amount>0),
 calculation_snapshot jsonb NOT NULL, approval_snapshot jsonb NOT NULL,
 approval_type text NOT NULL CHECK(approval_type IN ('manual_card','policy')),
 policy_snapshot jsonb, legal_terms_snapshot jsonb,
 approved_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 updated_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT, updated_at timestamptz, revision_reason text,
 created_at timestamptz NOT NULL DEFAULT now(), voided_at timestamptz, void_reason text,
 CHECK(jsonb_typeof(calculation_snapshot)='object' AND jsonb_typeof(approval_snapshot)='object'),
 CHECK(period_start IS NULL OR period_start<=period_end),
 CHECK(voided_at IS NULL OR length(trim(coalesce(void_reason,'')))>0),
 CHECK(approval_snapshot->>'approved_by' IS NOT NULL AND approval_snapshot->>'approved_by'=approved_by::text
   AND approval_snapshot->>'approved_at' IS NOT NULL
   AND approval_snapshot->>'allocation_order' IS NOT NULL
   AND approval_snapshot->>'allocation_order' IN ('principal_first','interest_first')
   AND (approval_type<>'manual_card' OR approval_snapshot->>'approved_role' IS NOT NULL AND approval_snapshot->>'approved_role'='admin')
   AND (approval_type<>'policy' OR policy_snapshot IS NOT NULL AND jsonb_typeof(policy_snapshot)='object'))
);
CREATE UNIQUE INDEX crm_v1_interest_gap ON public.interest_records(contract_id,gap_reference) WHERE voided_at IS NULL;

ALTER TABLE public.payment_gap_overrides ALTER COLUMN contract_id SET NOT NULL, ALTER COLUMN created_by SET NOT NULL,
 ADD COLUMN IF NOT EXISTS source_transaction_id uuid REFERENCES public.transactions(id) ON DELETE RESTRICT,
 ADD COLUMN IF NOT EXISTS gap_reference text, ADD COLUMN IF NOT EXISTS original_days integer, ADD COLUMN IF NOT EXISTS original_periods integer,
 ADD COLUMN IF NOT EXISTS adjusted_days integer, ADD COLUMN IF NOT EXISTS adjusted_periods integer,
 ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
 ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}',
 ADD CONSTRAINT crm_v1_override_counts CHECK(original_days>=0 AND original_periods>=0 AND adjusted_days>=0 AND adjusted_periods>=0),
 ADD CONSTRAINT crm_v1_override_metadata CHECK(jsonb_typeof(metadata)='object');
ALTER TABLE public.contract_documents ALTER COLUMN contract_id SET NOT NULL;
ALTER TABLE public.contract_templates ADD COLUMN IF NOT EXISTS body text, ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS reason text, ADD COLUMN IF NOT EXISTS request_id uuid,
 ADD COLUMN IF NOT EXISTS entity_key text, ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.audit_logs ALTER COLUMN actor_id SET NOT NULL, ALTER COLUMN created_at SET DEFAULT now();

-- ADD COLUMN IF NOT EXISTS also skips inline constraints on reused columns.
-- Enforce required nullability and exact FK relationships explicitly afterwards.
DO $reused_column_constraints$
DECLARE r record; existing record; child regclass; parent regclass; child_key smallint; parent_key smallint;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('customers','metadata'),
    ('products','images'),
    ('products','metadata'),
    ('contracts','metadata'),
    ('contracts','revision'),
    ('transactions','ledger_version'),
    ('transactions','metadata'),
    ('transactions','revision'),
    ('payment_gap_overrides','metadata'),
    ('contract_templates','metadata'),
    ('audit_logs','metadata')) AS x(tbl,col)
  LOOP EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET NOT NULL',r.tbl,r.col); END LOOP;
  FOR r IN SELECT * FROM (VALUES
    ('contracts','price_id','product_prices'),
    ('payment_gap_overrides','source_transaction_id','transactions'),
    ('payment_gap_overrides','updated_by','profiles')) AS x(tbl,col,ref)
  LOOP
    child:=to_regclass('public.'||r.tbl);parent:=to_regclass('public.'||r.ref);
    SELECT attnum INTO child_key FROM pg_attribute WHERE attrelid=child AND attname=r.col AND NOT attisdropped;
    SELECT attnum INTO parent_key FROM pg_attribute WHERE attrelid=parent AND attname='id' AND NOT attisdropped;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT',r.tbl,r.col);
    IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=child AND contype='f'
      AND conkey=ARRAY[child_key] AND confrelid=parent AND confkey=ARRAY[parent_key]) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY(%I) REFERENCES public.%I(id) ON DELETE RESTRICT',r.tbl,'crm_v1_reused_'||r.tbl||'_'||r.col||'_fk',r.col,r.ref);
    END IF;
    FOR existing IN SELECT conname FROM pg_constraint WHERE conrelid=child AND contype='f'
      AND conkey=ARRAY[child_key] AND confrelid=parent AND confkey=ARRAY[parent_key] AND NOT convalidated
    LOOP EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I',r.tbl,existing.conname); END LOOP;
  END LOOP;
END $reused_column_constraints$;

CREATE UNIQUE INDEX crm_v1_customer_code ON public.customers(customer_code) WHERE customer_code IS NOT NULL;
CREATE UNIQUE INDEX crm_v1_product_sku ON public.products(sku) WHERE sku IS NOT NULL;
CREATE UNIQUE INDEX crm_v1_legacy_product ON public.products(legacy_product_id) WHERE legacy_product_id IS NOT NULL;
CREATE UNIQUE INDEX crm_v1_legacy_transaction ON public.transactions(legacy_transaction_id) WHERE legacy_transaction_id IS NOT NULL;
CREATE UNIQUE INDEX crm_v1_contract_no ON public.contracts(contract_no) WHERE contract_no IS NOT NULL;
CREATE UNIQUE INDEX crm_v1_customer_one_contract ON public.contracts(customer_id);
CREATE UNIQUE INDEX crm_v1_idempotency ON public.transactions(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX crm_v1_tx_sequence ON public.transactions(sequence_no) WHERE sequence_no IS NOT NULL;
CREATE UNIQUE INDEX crm_v1_override_source ON public.payment_gap_overrides(contract_id,source_transaction_id) WHERE source_transaction_id IS NOT NULL;
ALTER TABLE public.transactions ADD CONSTRAINT crm_v1_transaction_id_contract UNIQUE(id,contract_id);
ALTER TABLE public.transactions ADD CONSTRAINT crm_v1_related_transaction_contract FOREIGN KEY(related_transaction_id,contract_id) REFERENCES public.transactions(id,contract_id) ON DELETE RESTRICT;
ALTER TABLE public.payment_gap_overrides ADD CONSTRAINT crm_v1_override_source_contract FOREIGN KEY(source_transaction_id,contract_id) REFERENCES public.transactions(id,contract_id) ON DELETE RESTRICT;
CREATE INDEX crm_v1_transaction_order ON public.transactions(contract_id,transaction_date,transaction_time,sequence_no,id);
CREATE INDEX crm_v1_contract_product ON public.contracts(product_id);
CREATE INDEX crm_v1_override_actor ON public.payment_gap_overrides(created_by);
CREATE INDEX crm_v1_document_contract ON public.contract_documents(contract_id);
CREATE INDEX crm_v1_audit_actor ON public.audit_logs(actor_id,created_at);
CREATE INDEX crm_v1_interest_source ON public.interest_records(source_transaction_id);
CREATE INDEX crm_v1_transaction_method ON public.transactions(method_id);
CREATE INDEX crm_v1_transaction_actor ON public.transactions(created_by);
CREATE INDEX crm_v1_transaction_related ON public.transactions(related_transaction_id);
CREATE INDEX crm_v1_contract_price ON public.contracts(price_id);
CREATE INDEX crm_v1_override_source_fk ON public.payment_gap_overrides(source_transaction_id);
CREATE INDEX crm_v1_override_updated_by ON public.payment_gap_overrides(updated_by);
CREATE INDEX crm_v1_document_template ON public.contract_documents(template_id);
CREATE INDEX crm_v1_interest_contract ON public.interest_records(contract_id);
CREATE INDEX crm_v1_interest_approver ON public.interest_records(approved_by);
CREATE INDEX crm_v1_interest_updated_by ON public.interest_records(updated_by);
CREATE INDEX crm_v1_setting_actor ON public.app_settings(updated_by);

CREATE FUNCTION crm_migration.guard_audit() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
BEGIN RAISE EXCEPTION 'Audit logs are append-only'; END $fn$;
REVOKE ALL ON FUNCTION crm_migration.guard_audit() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER crm_v1_audit_immutable BEFORE UPDATE OR DELETE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_audit();
CREATE TRIGGER crm_v1_audit_no_truncate BEFORE TRUNCATE ON public.audit_logs FOR EACH STATEMENT EXECUTE FUNCTION crm_migration.guard_audit();

CREATE FUNCTION crm_migration.guard_transaction() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
BEGIN
  IF TG_OP IN ('DELETE','TRUNCATE') THEN RAISE EXCEPTION 'Use audited soft void; do not delete a financial transaction'; END IF;
  IF TG_OP='INSERT' AND NEW.ledger_version<>1 THEN RAISE EXCEPTION 'New transactions must use the reviewed canonical ledger'; END IF;
  IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.contract_id<>OLD.contract_id) THEN RAISE EXCEPTION 'Financial identity/contract cannot change'; END IF;
  RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION crm_migration.guard_transaction() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER crm_v1_transaction_guard BEFORE INSERT OR UPDATE OR DELETE ON public.transactions FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_transaction();
CREATE TRIGGER crm_v1_transaction_no_truncate BEFORE TRUNCATE ON public.transactions FOR EACH STATEMENT EXECUTE FUNCTION crm_migration.guard_transaction();

CREATE FUNCTION crm_migration.guard_interest() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
BEGIN
 IF TG_OP IN ('DELETE','TRUNCATE') THEN RAISE EXCEPTION 'Void an interest record with audit; never delete it'; END IF;
 IF TG_OP='UPDATE' THEN
   IF NEW.id<>OLD.id OR NEW.contract_id<>OLD.contract_id OR NEW.source_transaction_id<>OLD.source_transaction_id THEN RAISE EXCEPTION 'Interest identity/source cannot change'; END IF;
   IF NEW IS DISTINCT FROM OLD AND (NEW.updated_by IS NULL OR length(trim(coalesce(NEW.revision_reason,'')))=0) THEN RAISE EXCEPTION 'Interest edit requires actor and reason'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION crm_migration.guard_interest() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER crm_v1_interest_guard BEFORE UPDATE OR DELETE ON public.interest_records FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_interest();
CREATE TRIGGER crm_v1_interest_no_truncate BEFORE TRUNCATE ON public.interest_records FOR EACH STATEMENT EXECUTE FUNCTION crm_migration.guard_interest();

-- Deferred: one receipt and its approved noncash fee may be inserted in either
-- order inside ONE transaction. A contract lock serializes aggregate validation.
-- This is reconciliation, NOT a replacement interest-rate or payment-gap formula.
CREATE FUNCTION crm_migration.check_ledger() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE contract uuid; mode text; price numeric; principal numeric; paid_interest numeric; waived numeric; charged numeric;
BEGIN
 contract:=CASE WHEN TG_OP='DELETE' THEN OLD.contract_id ELSE NEW.contract_id END;
 SELECT sale_price,interest_accounting_mode INTO price,mode FROM public.contracts WHERE id=contract FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown ledger contract'; END IF;
 IF mode IS DISTINCT FROM 'recorded' THEN RAISE EXCEPTION 'Canonical writes require a reviewed recorded account. Legacy credits/policies remain unchanged and need explicit JS-core reconciliation.'; END IF;
 IF EXISTS(SELECT 1 FROM public.transactions WHERE contract_id=contract AND ledger_version=0) THEN
   RAISE EXCEPTION 'Legacy ledger must be reconciled in full before writing this contract';
 END IF;
 SELECT coalesce(sum(CASE WHEN transaction_type IN ('payment','discount') THEN principal_amount ELSE 0 END),0),
        coalesce(sum(CASE WHEN transaction_type='payment' THEN interest_amount ELSE 0 END),0),
        coalesce(sum(CASE WHEN transaction_type='interest_waiver' THEN amount ELSE 0 END),0)
 INTO principal,paid_interest,waived FROM public.transactions
 WHERE contract_id=contract AND deleted_at IS NULL AND status='posted';
 SELECT coalesce(sum(amount),0) INTO charged FROM public.interest_records WHERE contract_id=contract AND voided_at IS NULL;
 IF principal>price THEN RAISE EXCEPTION 'Principal overpayment/discount exceeds contract price'; END IF;
 IF paid_interest+waived>charged THEN RAISE EXCEPTION 'Interest received/waived exceeds approved noncash debt'; END IF;
 IF EXISTS(SELECT 1 FROM public.interest_records i JOIN public.transactions t ON t.id=i.source_transaction_id WHERE i.contract_id=contract AND t.contract_id<>i.contract_id) THEN
   RAISE EXCEPTION 'Interest source belongs to another contract';
 END IF;
 RETURN NULL;
END $fn$;
REVOKE ALL ON FUNCTION crm_migration.check_ledger() FROM PUBLIC,anon,authenticated;
CREATE CONSTRAINT TRIGGER crm_v1_transaction_reconcile AFTER INSERT OR UPDATE OR DELETE ON public.transactions
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION crm_migration.check_ledger();
CREATE CONSTRAINT TRIGGER crm_v1_interest_reconcile AFTER INSERT OR UPDATE OR DELETE ON public.interest_records
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION crm_migration.check_ledger();

-- Lock down immediately, even if the operator has not run 03 yet.
DO $security_and_hash$
DECLARE r record; hashes jsonb:='{}'; digest text;
BEGIN
  FOR r IN SELECT * FROM (VALUES ('profiles'),('customers'),('products'),('contracts'),('transactions'),
    ('payment_gap_overrides'),('payment_methods'),('contract_documents'),('contract_templates'),('app_settings'),
    ('audit_logs'),('product_prices'),('interest_records')) AS x(tbl)
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',r.tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',r.tbl);
    EXECUTE format('CREATE POLICY crm_v1_fence ON public.%I AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false)',r.tbl);
    EXECUTE format('SELECT md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)::text) FROM public.%I t',r.tbl) INTO digest;
    hashes:=hashes||jsonb_build_object(r.tbl,digest);
  END LOOP;
  UPDATE crm_migration.journal SET state='schema_applied',post_hashes=hashes WHERE migration_id='crm_schema_v1';
END $security_and_hash$;
COMMIT;
SELECT 'Schema applied; direct application writes remain blocked. Run 03 then 04. Legacy ledger_version=0 and missing snapshots require explicit reconciliation, not an automatic backfill.' AS result;
