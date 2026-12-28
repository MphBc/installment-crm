-- REVIEW ONLY. Conservative feature rollback, NOT DROP TABLE / data deletion.
-- Refuses after variant-bearing catalog/contract usage; reconcile that data first.
BEGIN;
SET LOCAL lock_timeout='10s';
SELECT set_config('crm.product_variants.actor','REPLACE_WITH_ADMIN_PROFILE_UUID',true);
DO $rollback$
DECLARE saved crm_migration.journal;operator_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 SELECT * INTO saved FROM crm_migration.journal WHERE migration_id='crm_product_variants_v1' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No variant migration baseline';END IF;
 IF saved.state='rolled_back' THEN RAISE NOTICE 'Already rolled back; retained data unchanged';RETURN;END IF;
 IF saved.state<>'applied' THEN RAISE EXCEPTION 'Unexpected journal state';END IF;
 BEGIN operator_id:=current_setting('crm.product_variants.actor',true)::uuid;EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Set the reviewed Admin operator UUID first';END;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=operator_id AND role='admin' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Active Admin audit actor required';END IF;
 LOCK TABLE public.products,public.product_variants,public.product_prices,public.contracts IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM public.products p WHERE (saved.baseline->'product_metadata'->(p.id::text)) IS DISTINCT FROM p.metadata)
 OR EXISTS(SELECT 1 FROM public.product_prices p WHERE NOT ((saved.baseline->'price_ids') @> jsonb_build_array(p.id)))
 OR EXISTS(SELECT 1 FROM public.product_variants v WHERE NOT ((saved.post_hashes->'legacy_variants') @> jsonb_build_array(v.id)))
 OR EXISTS(SELECT 1 FROM public.contracts c WHERE c.variant_id IS NOT NULL OR NOT ((saved.baseline->'contract_ids') @> jsonb_build_array(c.id))) THEN RAISE EXCEPTION 'Variant catalog/contract changes exist. Stop and prepare a data-preserving reconciliation; do not delete rows';END IF;
 EXECUTE (saved.baseline->>'snapshot_definition');
 EXECUTE (saved.baseline->>'commit_definition');
 EXECUTE (saved.baseline->>'health_definition');
 -- Old writers omit variant_id during INSERT/UPSERT; keep old rows/UUIDs/FKs,
 -- but permit NULL for newly created legacy prices again.
 DROP TRIGGER crm_contract_variant_guard ON public.contracts;
 DROP TRIGGER crm_price_variant_guard ON public.product_prices;
 ALTER TABLE public.product_prices ALTER COLUMN variant_id DROP NOT NULL;
 -- Keep the seeded table, counters, uniqueness, immutable SKU guard and RLS.
 -- No original metadata, price amount, snapshot or transaction is rewritten.
 UPDATE public.app_settings SET value=jsonb_set(value,'{revision}',to_jsonb(coalesce((value->>'revision')::bigint,0)+1)),updated_by=operator_id,updated_at=clock_timestamp() WHERE key='crm.internal/runtime';
 INSERT INTO public.audit_logs(actor_id,entity_type,entity_key,action,metadata,created_at) VALUES(operator_id,'catalog','product-variants-v1','catalog.variant_migration_rollback',jsonb_build_object('sql_operator',current_user,'retained_catalog',true),clock_timestamp());
 UPDATE crm_migration.journal SET state='rolled_back' WHERE migration_id='crm_product_variants_v1';
 REVOKE ALL ON FUNCTION public.crm_backend_snapshot(uuid,uuid,text),public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb),public.crm_backend_health() FROM PUBLIC,anon,authenticated;
 GRANT EXECUTE ON FUNCTION public.crm_backend_snapshot(uuid,uuid,text),public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb),public.crm_backend_health() TO service_role;
END; $rollback$;
NOTIFY pgrst,'reload schema';
COMMIT;
