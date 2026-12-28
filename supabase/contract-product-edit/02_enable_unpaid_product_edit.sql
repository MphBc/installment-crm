-- REVIEW / MANUAL RUN ONLY, staging first. Requires the existing product-variants migration.
-- Changes functions only, preserving the existing Auth/CAS/idempotency/atomic audit RPC.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SELECT set_config('crm.contract_product.operator','REPLACE_WITH_ADMIN_PROFILE_UUID',true);
DO $prepare$
DECLARE actor uuid; guard_definition text; snapshot_definition text; commit_definition text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 IF EXISTS(SELECT 1 FROM crm_migration.journal WHERE migration_id='crm_unpaid_product_edit_v1') THEN RAISE EXCEPTION 'Already attempted/applied. Inspect journal; do not rerun'; END IF;
 BEGIN actor:=current_setting('crm.contract_product.operator')::uuid;EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Replace REPLACE_WITH_ADMIN_PROFILE_UUID with the reviewed active Admin profiles.id from 01';END;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND role='admin' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Reviewed active Admin operator required';END IF;
 IF to_regclass('public.product_variants') IS NULL OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.contracts'::regclass AND tgname='crm_contract_variant_guard' AND tgenabled='O') THEN RAISE EXCEPTION 'Existing variant table/guard must be installed and enabled';END IF;
 guard_definition:=pg_get_functiondef('crm_migration.guard_variant_contract()'::regprocedure);
 snapshot_definition:=pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure);
 commit_definition:=pg_get_functiondef('public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure);
 IF position('Contract variant snapshots are immutable' IN guard_definition)=0
 OR position('catalog_variant_version' IN snapshot_definition)=0
 OR position($anchor$role_name:=crm_migration.backend_actor(p_actor,p_session);$anchor$ IN commit_definition)=0
 OR position($anchor$jsonb_build_object('catalog_variant_version',1,'tables',$anchor$ IN snapshot_definition)=0
 THEN RAISE EXCEPTION 'Deployed functions differ from reviewed source; reconcile 01 before applying';END IF;
 INSERT INTO crm_migration.journal(migration_id,state,baseline,cast_backup) VALUES('crm_unpaid_product_edit_v1','applying',jsonb_build_object('guard',guard_definition,'snapshot',snapshot_definition,'commit',commit_definition,'operator',actor),'{}');
END $prepare$;

CREATE OR REPLACE FUNCTION crm_migration.guard_variant_contract() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $guard$
DECLARE variant public.product_variants; price public.product_prices; product public.products;
 revisions jsonb; previous jsonb; revision jsonb; actor uuid; field text;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.customer_id IS DISTINCT FROM OLD.customer_id OR NEW.contract_no IS DISTINCT FROM OLD.contract_no THEN RAISE EXCEPTION 'Contract identity is immutable';END IF;
  IF (OLD.product_id,OLD.price_id,OLD.variant_id,OLD.sku_snapshot,OLD.capacity_snapshot,OLD.color_snapshot,OLD.product_name_snapshot,OLD.product_details_snapshot,OLD.price_name_snapshot,OLD.base_price_snapshot,OLD.sale_price,OLD.cost_snapshot,OLD.cost_breakdown_snapshot)
    IS NOT DISTINCT FROM
   (NEW.product_id,NEW.price_id,NEW.variant_id,NEW.sku_snapshot,NEW.capacity_snapshot,NEW.color_snapshot,NEW.product_name_snapshot,NEW.product_details_snapshot,NEW.price_name_snapshot,NEW.base_price_snapshot,NEW.sale_price,NEW.cost_snapshot,NEW.cost_breakdown_snapshot) THEN RETURN NEW;END IF;
  actor:=nullif(current_setting('crm.contract_product.actor',true),'')::uuid;
  IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND is_active IS TRUE AND role IN ('admin','manager','cashier')) THEN RAISE EXCEPTION 'Verified backend product-edit actor required';END IF;
  IF EXISTS(SELECT 1 FROM public.transactions WHERE contract_id=OLD.id) OR EXISTS(SELECT 1 FROM public.interest_records WHERE contract_id=OLD.id)
   OR OLD.legal_interest_terms IS NOT NULL OR OLD.metadata#>>'{crm,model,delivered_at}' IS NOT NULL OR OLD.metadata#>>'{crm,model,delivery_status}'='delivered'
   OR OLD.metadata#>>'{crm,model,deletedAt}' IS NOT NULL THEN RAISE EXCEPTION 'Existing history/delivery/approved terms require a reviewed contract replacement workflow';END IF;
  previous:=coalesce(OLD.metadata#>'{crm,model,product_revisions}','[]');revisions:=NEW.metadata#>'{crm,model,product_revisions}';
  IF jsonb_typeof(revisions) IS DISTINCT FROM 'array' OR jsonb_array_length(revisions)<>jsonb_array_length(previous)+1 THEN RAISE EXCEPTION 'Append one product revision';END IF;
  revision:=revisions->-1;
  IF revisions-(jsonb_array_length(revisions)-1) IS DISTINCT FROM previous OR revision->>'actor_id' IS DISTINCT FROM actor::text OR revision->>'confirmed_undelivered' IS DISTINCT FROM 'true'
   OR coalesce(length(btrim(revision->>'reason')),0) NOT BETWEEN 1 AND 1000 OR revision->>'created_at' IS NULL
   OR (revision#>>'{before,sale_price}')::numeric IS DISTINCT FROM OLD.sale_price
   OR revision#>>'{before,product_id}' IS DISTINCT FROM OLD.metadata#>>'{crm,model,product_id}'
   OR revision#>>'{before,price_id}' IS DISTINCT FROM OLD.metadata#>>'{crm,model,price_id}' THEN RAISE EXCEPTION 'Invalid product revision evidence';END IF;
  FOR field IN SELECT jsonb_object_keys(revision->'after') LOOP
   IF revision->'after'->field IS DISTINCT FROM coalesce(NEW.metadata#>'{crm,model}'->field,'null'::jsonb) THEN RAISE EXCEPTION 'Revision after snapshot mismatch';END IF;
  END LOOP;
 ELSE
  -- UPSERT of an existing contract proceeds through the UPDATE checks above.
  IF EXISTS(SELECT 1 FROM public.contracts WHERE id=NEW.id) THEN RETURN NEW;END IF;
 END IF;
 SELECT * INTO variant FROM public.product_variants WHERE id=NEW.variant_id AND product_id=NEW.product_id;
 SELECT * INTO price FROM public.product_prices WHERE id=NEW.price_id AND variant_id=NEW.variant_id AND product_id=NEW.product_id;
 SELECT * INTO product FROM public.products WHERE id=NEW.product_id;
 IF variant.id IS NULL OR price.id IS NULL OR NOT variant.is_active OR NOT price.is_active OR product.is_active IS FALSE OR product.status IN ('sold','cancelled') THEN RAISE EXCEPTION 'Product/variant/price unavailable';END IF;
 IF NEW.sku_snapshot IS DISTINCT FROM variant.sku OR NEW.capacity_snapshot IS DISTINCT FROM variant.capacity OR NEW.color_snapshot IS DISTINCT FROM variant.color
  OR NEW.product_name_snapshot IS DISTINCT FROM product.name OR NEW.price_name_snapshot IS DISTINCT FROM price.name OR NEW.base_price_snapshot IS DISTINCT FROM price.sale_price
  OR NEW.cost_snapshot IS DISTINCT FROM price.total_cost OR NEW.sale_price<=0 THEN RAISE EXCEPTION 'Contract SKU/price/cost snapshots do not match selected variant';END IF;
 RETURN NEW;
END $guard$;

DO $patch$
DECLARE baseline jsonb; definition text;
BEGIN
 SELECT j.baseline INTO baseline FROM crm_migration.journal j WHERE migration_id='crm_unpaid_product_edit_v1' FOR UPDATE;
 definition:=replace(baseline->>'commit',$anchor$role_name:=crm_migration.backend_actor(p_actor,p_session);$anchor$,
 $replacement$role_name:=crm_migration.backend_actor(p_actor,p_session);PERFORM set_config('crm.contract_product.actor',p_actor::text,true);$replacement$);
 EXECUTE definition;
 definition:=replace(baseline->>'snapshot',$anchor$jsonb_build_object('catalog_variant_version',1,'tables',$anchor$,
 $replacement$jsonb_build_object('contract_product_change_version',1,'catalog_variant_version',1,'tables',$replacement$);
 EXECUTE definition;
 REVOKE ALL ON FUNCTION crm_migration.guard_variant_contract() FROM PUBLIC,anon,authenticated,service_role;
 REVOKE ALL ON FUNCTION public.crm_backend_snapshot(uuid,uuid,text),public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
 GRANT EXECUTE ON FUNCTION public.crm_backend_snapshot(uuid,uuid,text),public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb) TO service_role;
 UPDATE crm_migration.journal SET state='applied',post_hashes=jsonb_build_object('guard',md5(pg_get_functiondef('crm_migration.guard_variant_contract()'::regprocedure)),'snapshot',md5(pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure)),'commit',md5(pg_get_functiondef('public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure))) WHERE migration_id='crm_unpaid_product_edit_v1';
 INSERT INTO public.audit_logs(actor_id,entity_type,entity_key,action,after_data,created_at) VALUES((baseline->>'operator')::uuid,'schema','crm_unpaid_product_edit_v1','schema.unpaid_product_edit',jsonb_build_object('enabled',true),clock_timestamp());
END $patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
