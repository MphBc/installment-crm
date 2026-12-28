-- REVIEW ONLY. Do not execute automatically. Staging + maintenance window first.
-- Adds one public table. Never changes old contract/transaction monetary snapshots.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';
-- Replace with an existing, active Admin Profile UUID from 01. This is NOT an API key.
SELECT set_config('crm.product_variants.actor','REPLACE_WITH_ADMIN_PROFILE_UUID',true);
DO $migration$
DECLARE snapshot_definition text;commit_definition text;health_definition text;patched text;baseline jsonb;state_name text;migration_actor uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 SELECT state INTO state_name FROM crm_migration.journal WHERE migration_id='crm_product_variants_v1' FOR UPDATE;
 IF state_name='applied' THEN
  IF to_regclass('public.product_variants') IS NULL OR position('catalog_variant_version' IN pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure))=0 THEN RAISE EXCEPTION 'Migration marker/schema disagreement; reconcile manually';END IF;
  RAISE NOTICE 'Already applied; no variants, prices or snapshots were recreated';RETURN;
 ELSIF state_name IS NOT NULL THEN RAISE EXCEPTION 'Migration already has state %. Review before reapplying',state_name;END IF;
 BEGIN migration_actor:=current_setting('crm.product_variants.actor',true)::uuid;EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Replace REPLACE_WITH_ADMIN_PROFILE_UUID with the reviewed operator profile UUID';END;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=migration_actor AND p.role='admin' AND p.is_active IS TRUE AND u.email_confirmed_at IS NOT NULL AND coalesce(length(u.encrypted_password)>0,false)) THEN RAISE EXCEPTION 'An active, password-ready Admin audit actor is required';END IF;
 IF to_regclass('public.product_variants') IS NOT NULL OR EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='next_variant_seq') THEN RAISE EXCEPTION 'Unexpected partial/custom variant schema; review 01 first';END IF;
 IF NOT EXISTS(SELECT 1 FROM crm_migration.journal WHERE migration_id='crm_schema_v1' AND state='rls_applied') THEN RAISE EXCEPTION 'Original reviewed schema/RLS not ready';END IF;
 snapshot_definition:=pg_get_functiondef('public.crm_backend_snapshot(uuid,uuid,text)'::regprocedure);
 commit_definition:=pg_get_functiondef('public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb)'::regprocedure);
 health_definition:=pg_get_functiondef('public.crm_backend_health()'::regprocedure);
 IF position($anchor$ARRAY['products','customers','payment_methods','product_prices'$anchor$ IN commit_definition)=0
 OR position($anchor$jsonb_array_length(p_changes->'rows'->'product_prices')>0$anchor$ IN commit_definition)=0
 OR position($anchor$jsonb_build_object('tables',jsonb_build_object($anchor$ IN snapshot_definition)=0
 OR position($anchor$'products',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.products t),'[]'),$anchor$ IN snapshot_definition)=0
 OR position($anchor$RETURN jsonb_build_object('version',1,'database','ok');$anchor$ IN health_definition)=0 THEN RAISE EXCEPTION 'RPC source differs from reviewed anchors. Stop; do not replace the financial RPC wholesale';END IF;
 IF EXISTS(SELECT 1 FROM public.products WHERE coalesce(legacy_product_id,'')!~'^P[0-9]+$' OR status IS NULL
 OR length(coalesce(metadata#>>'{crm,model,capacity}',capacity,''))>100 OR length(coalesce(metadata#>>'{crm,model,color}',''))>100) THEN RAISE EXCEPTION 'Legacy product codes/options need explicit reconciliation';END IF;
 LOCK TABLE public.products,public.product_prices,public.contracts IN SHARE ROW EXCLUSIVE MODE;
 SELECT jsonb_build_object('migration_actor',migration_actor,'sql_operator',current_user,'snapshot_definition',snapshot_definition,'commit_definition',commit_definition,'health_definition',health_definition,
 'product_metadata',coalesce((SELECT jsonb_object_agg(id::text,metadata) FROM public.products),'{}'),
 'price_ids',coalesce((SELECT jsonb_agg(id) FROM public.product_prices),'[]'),
 'contract_ids',coalesce((SELECT jsonb_agg(id) FROM public.contracts),'[]'),
 'revision',coalesce((SELECT (value->>'revision')::bigint FROM public.app_settings WHERE key='crm.internal/runtime'),0)) INTO baseline;
 INSERT INTO crm_migration.journal(migration_id,state,baseline,cast_backup) VALUES('crm_product_variants_v1','applying',baseline,'{}');
 ALTER TABLE public.products ADD COLUMN next_variant_seq integer NOT NULL DEFAULT 0 CHECK(next_variant_seq>=0);
 CREATE TABLE public.product_variants(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  sku text NOT NULL,sequence_no integer NOT NULL CHECK(sequence_no>0),capacity text NOT NULL DEFAULT '',color text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),metadata jsonb NOT NULL DEFAULT '{}',
  CONSTRAINT crm_variant_id_product_unique UNIQUE(id,product_id),CONSTRAINT crm_variant_sku_unique UNIQUE(sku),
  CONSTRAINT crm_variant_sequence_unique UNIQUE(product_id,sequence_no),CONSTRAINT crm_variant_option_length CHECK(length(capacity)<=100 AND length(color)<=100),
  CONSTRAINT crm_variant_sku_format CHECK(sku~'^P[0-9]+-[0-9]{2,}$')
 );
 CREATE UNIQUE INDEX crm_variant_pair_unique ON public.product_variants(product_id,lower(btrim(capacity)),lower(btrim(color)));
 CREATE UNIQUE INDEX crm_variant_sku_ci ON public.product_variants(lower(sku));
 ALTER TABLE public.product_prices ADD COLUMN variant_id uuid;
 ALTER TABLE public.contracts ADD COLUMN variant_id uuid,ADD COLUMN sku_snapshot text,ADD COLUMN capacity_snapshot text,ADD COLUMN color_snapshot text;
 -- A deterministic ID per preexisting product makes the explicit legacy seed stable.
 INSERT INTO public.product_variants(id,product_id,sku,sequence_no,capacity,color,is_active)
 SELECT md5('crm.product-variant.v1/'||p.id::text)::uuid,p.id,coalesce(p.legacy_product_id,p.metadata#>>'{crm,model,id}')||'-01',1,
 btrim(coalesce(p.metadata#>>'{crm,model,capacity}',p.capacity,'')),btrim(coalesce(p.metadata#>>'{crm,model,color}','')),
 p.is_active IS DISTINCT FROM false AND p.status NOT IN ('sold','cancelled') FROM public.products p;
 UPDATE public.products SET next_variant_seq=1;
 UPDATE public.product_prices p SET variant_id=v.id FROM public.product_variants v WHERE v.product_id=p.product_id AND p.variant_id IS NULL;
 ALTER TABLE public.product_prices ALTER COLUMN variant_id SET NOT NULL;
 ALTER TABLE public.product_prices ADD CONSTRAINT crm_price_variant_product_fk FOREIGN KEY(variant_id,product_id) REFERENCES public.product_variants(id,product_id) ON DELETE RESTRICT;
 ALTER TABLE public.product_prices ADD CONSTRAINT crm_price_variant_identity_unique UNIQUE(id,variant_id,product_id);
 ALTER TABLE public.contracts ADD CONSTRAINT crm_contract_variant_product_fk FOREIGN KEY(variant_id,product_id) REFERENCES public.product_variants(id,product_id) ON DELETE RESTRICT;
 ALTER TABLE public.contracts ADD CONSTRAINT crm_contract_price_variant_fk FOREIGN KEY(price_id,variant_id,product_id) REFERENCES public.product_prices(id,variant_id,product_id) ON DELETE RESTRICT;
 CREATE INDEX crm_prices_variant_index ON public.product_prices(variant_id,is_active);
 CREATE INDEX crm_contracts_variant_index ON public.contracts(variant_id);
 -- Existing contracts deliberately keep NULL new links/snapshots: no historical color is guessed from today's master.
 -- Their product/price UUIDs and original details/cost/sale/ledger snapshots are unchanged.
 EXECUTE $ddl$CREATE FUNCTION crm_migration.guard_product_variant() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
 DECLARE prior public.product_variants;code text;counter integer;
 BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Retire variants instead of deleting';END IF;
  SELECT * INTO prior FROM public.product_variants WHERE id=NEW.id;
  IF FOUND AND (prior.product_id IS DISTINCT FROM NEW.product_id OR prior.sku IS DISTINCT FROM NEW.sku OR prior.sequence_no IS DISTINCT FROM NEW.sequence_no OR prior.capacity IS DISTINCT FROM NEW.capacity OR prior.color IS DISTINCT FROM NEW.color) THEN RAISE EXCEPTION 'Stored variant identity/options/SKU are immutable';END IF;
  SELECT legacy_product_id,next_variant_seq INTO code,counter FROM public.products WHERE id=NEW.product_id;
  IF code IS NULL OR NEW.sku IS DISTINCT FROM code||'-'||(CASE WHEN NEW.sequence_no<10 THEN '0'||NEW.sequence_no::text ELSE NEW.sequence_no::text END) OR NEW.sequence_no>counter THEN RAISE EXCEPTION 'Variant allocation is inconsistent with product counter';END IF;
  RETURN NEW;
 END; $body$
 $ddl$;
 CREATE TRIGGER crm_variant_identity_guard BEFORE INSERT OR UPDATE OR DELETE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_product_variant();
 EXECUTE $ddl$CREATE FUNCTION crm_migration.guard_variant_counter() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
 BEGIN IF NEW.next_variant_seq<OLD.next_variant_seq THEN RAISE EXCEPTION 'Variant counter must not decrease';END IF;RETURN NEW;END; $body$
 $ddl$;
 CREATE TRIGGER crm_variant_counter_guard BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_variant_counter();
 EXECUTE $ddl$CREATE FUNCTION crm_migration.guard_variant_price() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
 DECLARE before_variant uuid;
 BEGIN SELECT variant_id INTO before_variant FROM public.product_prices WHERE id=NEW.id;IF FOUND AND before_variant IS DISTINCT FROM NEW.variant_id THEN RAISE EXCEPTION 'Stored price must not move between variants';END IF;RETURN NEW;END; $body$
 $ddl$;
 CREATE TRIGGER crm_price_variant_guard BEFORE INSERT OR UPDATE ON public.product_prices FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_variant_price();
 EXECUTE $ddl$CREATE FUNCTION crm_migration.guard_variant_contract() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
 DECLARE variant public.product_variants;price public.product_prices;product public.products;
 BEGIN
  IF TG_OP='UPDATE' THEN
   IF OLD.variant_id IS DISTINCT FROM NEW.variant_id OR OLD.sku_snapshot IS DISTINCT FROM NEW.sku_snapshot OR OLD.capacity_snapshot IS DISTINCT FROM NEW.capacity_snapshot OR OLD.color_snapshot IS DISTINCT FROM NEW.color_snapshot THEN RAISE EXCEPTION 'Contract variant snapshots are immutable';END IF;RETURN NEW;
  END IF;
  -- Before INSERT also runs for UPSERT of old contracts; the UPDATE trigger guards those.
  IF EXISTS(SELECT 1 FROM public.contracts WHERE id=NEW.id) THEN RETURN NEW;END IF;
  SELECT * INTO variant FROM public.product_variants WHERE id=NEW.variant_id AND product_id=NEW.product_id;
  SELECT * INTO price FROM public.product_prices WHERE id=NEW.price_id AND variant_id=NEW.variant_id AND product_id=NEW.product_id;
  SELECT * INTO product FROM public.products WHERE id=NEW.product_id;
  IF variant.id IS NULL OR price.id IS NULL OR NOT variant.is_active OR NOT price.is_active OR product.is_active IS FALSE OR product.status IN ('sold','cancelled') THEN RAISE EXCEPTION 'Product/variant/price unavailable';END IF;
  IF NEW.sku_snapshot IS DISTINCT FROM variant.sku OR NEW.capacity_snapshot IS DISTINCT FROM variant.capacity OR NEW.color_snapshot IS DISTINCT FROM variant.color OR NEW.product_name_snapshot IS DISTINCT FROM product.name OR NEW.price_name_snapshot IS DISTINCT FROM price.name OR NEW.base_price_snapshot IS DISTINCT FROM price.sale_price OR NEW.cost_snapshot IS DISTINCT FROM price.total_cost THEN RAISE EXCEPTION 'New contract SKU/price/cost snapshots do not match selected variant';END IF;
  RETURN NEW;
 END; $body$
 $ddl$;
 CREATE TRIGGER crm_contract_variant_guard BEFORE INSERT OR UPDATE ON public.contracts FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_variant_contract();
 ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
 REVOKE ALL ON public.product_variants FROM PUBLIC,anon,authenticated,service_role;
 GRANT SELECT ON public.product_variants TO authenticated,service_role;
 CREATE POLICY crm_variant_read ON public.product_variants FOR SELECT TO authenticated USING(crm_migration.current_crm_role() IS NOT NULL);
 REVOKE ALL ON FUNCTION crm_migration.guard_product_variant(),crm_migration.guard_variant_counter(),crm_migration.guard_variant_price(),crm_migration.guard_variant_contract() FROM PUBLIC,anon,authenticated,service_role;
 -- Narrow, checked patches preserve the deployed Auth/session/financial replay/idempotency guards verbatim.
 patched:=replace(snapshot_definition,$anchor$jsonb_build_object('tables',jsonb_build_object($anchor$,$replacement$jsonb_build_object('catalog_variant_version',1,'tables',jsonb_build_object($replacement$);
 patched:=replace(patched,$anchor$'products',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.products t),'[]'),$anchor$,$replacement$'products',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.products t),'[]'),'product_variants',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.product_variants t),'[]'),$replacement$);
 EXECUTE patched;
 patched:=replace(commit_definition,$anchor$ARRAY['products','customers','payment_methods','product_prices'$anchor$,$replacement$ARRAY['products','product_variants','customers','payment_methods','product_prices'$replacement$);
 patched:=replace(patched,$anchor$jsonb_array_length(p_changes->'rows'->'product_prices')>0$anchor$,$replacement$jsonb_array_length(p_changes->'rows'->'product_prices')>0 OR coalesce(jsonb_array_length(p_changes->'rows'->'product_variants'),0)>0$replacement$);
 EXECUTE patched;
 patched:=replace(health_definition,$anchor$RETURN jsonb_build_object('version',1,'database','ok');$anchor$,$replacement$IF NOT coalesce((SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.product_variants')),false) THEN RAISE EXCEPTION 'Variant RLS not ready';END IF;RETURN jsonb_build_object('version',1,'database','ok','catalog_variant_version',1);$replacement$);
 EXECUTE patched;
 REVOKE ALL ON FUNCTION public.crm_backend_snapshot(uuid,uuid,text),public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb),public.crm_backend_health() FROM PUBLIC,anon,authenticated;
 GRANT EXECUTE ON FUNCTION public.crm_backend_snapshot(uuid,uuid,text),public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb),public.crm_backend_health() TO service_role;
 UPDATE public.app_settings SET value=jsonb_set(value,'{revision}',to_jsonb(coalesce((value->>'revision')::bigint,0)+1)),updated_by=migration_actor,updated_at=clock_timestamp() WHERE key='crm.internal/runtime';
 INSERT INTO public.audit_logs(actor_id,entity_type,entity_key,action,after_data,metadata,created_at) VALUES(migration_actor,'catalog','product-variants-v1','catalog.variant_migration',jsonb_build_object('seeded_variants',(SELECT count(*) FROM public.product_variants)),jsonb_build_object('actor_name',(SELECT display_name FROM public.profiles WHERE id=migration_actor),'sql_operator',current_user),clock_timestamp());
 UPDATE crm_migration.journal SET state='applied',post_hashes=jsonb_build_object('legacy_variants',(SELECT jsonb_agg(id) FROM public.product_variants)) WHERE migration_id='crm_product_variants_v1';
END; $migration$;
NOTIFY pgrst,'reload schema';
COMMIT;
