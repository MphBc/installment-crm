-- DESTRUCTIVE, MANUAL ONLY. Not a migration. Back up DB + Storage and stop ALL app servers first.
-- Clears CRM business rows permanently; preserves Auth/profiles/configuration/templates/payment methods/audit/schema.
-- Does not delete managed Storage metadata or binary objects. Empty CRM files via Storage UI/API first.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SELECT set_config('crm.reset.actor','REPLACE_WITH_ADMIN_PROFILE_UUID',true);
-- Change REVIEW_ONLY to CLEAR_CRM_BUSINESS_DATA only when ready to erase the business data.
SELECT set_config('crm.reset.confirmation','REVIEW_ONLY',true);

DO $reset$
DECLARE actor uuid; target text; targets text[]:=ARRAY['products','product_variants','product_prices','customers','contracts','transactions','interest_records','payment_gap_overrides','contract_documents','customer_attachments'];
 before_counts jsonb:='{}'; after_counts jsonb:='{}'; n bigint; runtime jsonb; aux jsonb; settings jsonb; policies jsonb; revision bigint; unknown_refs text;
BEGIN
 IF current_setting('crm.reset.confirmation',true) IS DISTINCT FROM 'CLEAR_CRM_BUSINESS_DATA' THEN RAISE EXCEPTION 'Review-only: set confirmation to CLEAR_CRM_BUSINESS_DATA only after backup and stopping all app servers';END IF;
 BEGIN actor:=current_setting('crm.reset.actor')::uuid;EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Replace REPLACE_WITH_ADMIN_PROFILE_UUID with an active Admin profiles.id';END;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND role='admin' AND is_active IS TRUE) THEN RAISE EXCEPTION 'An active Admin audit actor is required';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 SELECT value INTO runtime FROM public.app_settings WHERE key='crm.internal/runtime' FOR UPDATE;
 IF runtime IS NULL THEN RAISE EXCEPTION 'Existing CRM runtime missing; review schema before resetting';END IF;
 revision:=(runtime->>'revision')::bigint;
 IF revision IS NULL THEN RAISE EXCEPTION 'CRM revision missing';END IF;
 FOREACH target IN ARRAY targets LOOP
  IF to_regclass('public.'||target) IS NULL THEN RAISE EXCEPTION 'Expected table % missing; do not partially reset',target;END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.'||target)) THEN RAISE EXCEPTION 'RLS not enabled on %; review before reset',target;END IF;
  EXECUTE format('SELECT count(*) FROM public.%I',target) INTO n;before_counts:=before_counts||jsonb_build_object(target,n);
 END LOOP;
 SELECT string_agg(c.conrelid::regclass::text,', ') INTO unknown_refs FROM pg_constraint c
 WHERE c.contype='f' AND c.confrelid=ANY(ARRAY(SELECT to_regclass('public.'||t) FROM unnest(targets) t))
 AND NOT c.conrelid=ANY(ARRAY(SELECT to_regclass('public.'||t) FROM unnest(targets) t));
 IF unknown_refs IS NOT NULL THEN RAISE EXCEPTION 'Other tables reference the reset scope: %. Review manually; CASCADE is not permitted',unknown_refs;END IF;
 IF EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='customer-attachments' OR EXISTS(SELECT 1 FROM public.contract_documents d WHERE d.storage_path=o.name)) THEN RAISE EXCEPTION 'CRM files remain. Remove them through Supabase Storage UI/API first; never DELETE storage.objects through SQL';END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.transactions'::regclass AND tgname='crm_v1_transaction_no_truncate' AND tgenabled='O')
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.interest_records'::regclass AND tgname='crm_v1_interest_no_truncate' AND tgenabled='O') THEN RAISE EXCEPTION 'Expected financial truncate guards are not enabled; review actual triggers';END IF;

 -- Explicit maintenance exception for these TWO statement guards only. FK/RLS/audit/row guards remain enabled.
 -- PostgreSQL rolls back these DDL changes too if anything fails before COMMIT.
 ALTER TABLE public.transactions DISABLE TRIGGER crm_v1_transaction_no_truncate;
 ALTER TABLE public.interest_records DISABLE TRIGGER crm_v1_interest_no_truncate;
 TRUNCATE TABLE public.customer_attachments,public.contract_documents,public.payment_gap_overrides,
  public.interest_records,public.transactions,public.contracts,public.product_prices,public.product_variants,public.products,public.customers;
 ALTER TABLE public.transactions ENABLE TRIGGER crm_v1_transaction_no_truncate;
 ALTER TABLE public.interest_records ENABLE TRIGGER crm_v1_interest_no_truncate;

 aux:=coalesce(runtime->'aux','{}');
 SELECT coalesce(jsonb_object_agg(key,value),'{}') INTO settings FROM jsonb_each(coalesce(aux->'settings','{}'))
 WHERE key NOT LIKE 'policy_sequence:%' OR key='policy_sequence:defaults';
 SELECT coalesce(jsonb_agg(value),'[]') INTO policies FROM jsonb_array_elements(coalesce(aux->'policies','[]')) WHERE value->>'contract_id' IS NULL;
 -- Keep configured customer running number, company settings, method mapping and global interest policies.
 runtime:=runtime||jsonb_build_object('revision',revision+1,'aux',jsonb_build_object('settings',settings,'policies',policies,'revisions','[]'::jsonb,'assessments','[]'::jsonb));
 UPDATE public.app_settings SET value=runtime,updated_by=actor,updated_at=clock_timestamp() WHERE key='crm.internal/runtime';
 DELETE FROM public.app_settings WHERE key LIKE 'crm.request/%';
 -- Old browser sessions must log in again; no old in-memory catalog may resurrect cleared records.
 UPDATE public.app_settings SET value=value||jsonb_build_object('revoked',true),updated_by=actor,updated_at=clock_timestamp() WHERE key LIKE 'crm.internal/session/%';
 FOREACH target IN ARRAY targets LOOP
  EXECUTE format('SELECT count(*) FROM public.%I',target) INTO n;IF n<>0 THEN RAISE EXCEPTION 'Reset incomplete: % has % rows',target,n;END IF;after_counts:=after_counts||jsonb_build_object(target,n);
 END LOOP;
 INSERT INTO public.audit_logs(actor_id,entity_type,entity_key,action,before_data,after_data,reason,metadata,created_at)
 VALUES(actor,'business','business-reset-'||gen_random_uuid()::text,'business.reset',before_counts,after_counts,'Operator requested full CRM business-data reset',jsonb_build_object('sql_operator',current_user,'prior_revision',revision,'new_revision',revision+1,'auth_and_configuration_preserved',true),clock_timestamp());
 PERFORM set_config('crm.reset.result',jsonb_build_object('cleared',after_counts,'revision',revision+1,'profiles_settings_and_audit_preserved',true,'login_again_required',true)::text,true);
END $reset$;
SELECT current_setting('crm.reset.result')::jsonb AS reset_result;
COMMIT;
