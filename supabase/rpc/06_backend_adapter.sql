-- REVIEW ONLY. Do not run 01-05 again. Requires their reviewed 13-table schema.
-- Install in a staging Supabase project FIRST. No data migration or backfill.
-- Server-only RPCs; service key stays in Node. Browser roles receive NO EXECUTE.
-- After 06, review/run 09 for minimal server Auth SELECT grants (separate fix).
-- Trust boundary: Node verifies the real JWT via Auth before passing actor/session.
-- These functions check fresh profiles/session/permissions again, not auth.uid()
-- (auth.uid() here identifies the server credential, not the end user).
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';

CREATE OR REPLACE FUNCTION crm_migration.backend_actor(p_actor uuid,p_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE role_name text; session_value jsonb;
BEGIN
 SELECT role INTO role_name FROM public.profiles WHERE id=p_actor AND is_active IS TRUE FOR SHARE;
 IF role_name IS NULL OR role_name NOT IN ('admin','manager','cashier','viewer') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Inactive or unmapped profile'; END IF;
 SELECT value INTO session_value FROM public.app_settings WHERE key='crm.internal/session/'||p_session::text FOR SHARE;
 IF session_value IS NULL OR session_value->>'user_id' IS DISTINCT FROM p_actor::text
   OR coalesce((session_value->>'revoked')::boolean,true)
   OR coalesce((session_value->>'expires_at')::timestamptz<=clock_timestamp(),true) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Unregistered, expired or revoked session'; END IF;
 RETURN role_name;
END $fn$;

CREATE OR REPLACE FUNCTION public.crm_backend_health()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE tbl text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM crm_migration.journal WHERE migration_id='crm_schema_v1' AND state='rls_applied') THEN
   RAISE EXCEPTION 'Schema/RLS migration is incomplete'; END IF;
 FOREACH tbl IN ARRAY ARRAY['profiles','customers','products','contracts','transactions','payment_gap_overrides',
   'payment_methods','contract_documents','contract_templates','app_settings','audit_logs','product_prices','interest_records'] LOOP
   IF NOT coalesce((SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.'||tbl)),false) THEN
     RAISE EXCEPTION 'Missing table or RLS: %',tbl; END IF;
 END LOOP;
 RETURN jsonb_build_object('version',1,'database','ok');
END $fn$;

CREATE OR REPLACE FUNCTION public.crm_backend_session(p_actor uuid,p_session uuid,p_expires_at timestamptz,p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE prior jsonb; next_value jsonb; profile_role text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 SELECT role INTO profile_role FROM public.profiles WHERE id=p_actor AND is_active IS TRUE FOR SHARE;
 IF profile_role IS NULL OR profile_role NOT IN ('admin','manager','cashier','viewer') OR p_session IS NULL
   OR p_action NOT IN ('register','refresh','revoke') OR p_expires_at IS NULL THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Invalid session registration'; END IF;
 SELECT value INTO prior FROM public.app_settings WHERE key='crm.internal/session/'||p_session::text FOR UPDATE;
 IF prior IS NOT NULL AND (prior->>'user_id' IS DISTINCT FROM p_actor::text OR coalesce((prior->>'revoked')::boolean,true)) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Session already revoked'; END IF;
 IF p_action IN ('refresh','revoke') AND prior IS NULL THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Session not registered'; END IF;
 IF p_action<>'revoke' AND p_expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Expired access token'; END IF;
 next_value:=jsonb_build_object('user_id',p_actor,'expires_at',p_expires_at,'revoked',p_action='revoke');
 INSERT INTO public.app_settings(key,value,updated_by,updated_at)
 VALUES('crm.internal/session/'||p_session::text,next_value,p_actor,clock_timestamp())
 ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 IF p_action IN ('register','revoke') THEN
   INSERT INTO public.audit_logs(actor_id,entity_type,entity_id,entity_key,action,before_data,after_data,created_at)
   VALUES(p_actor,'session',p_actor,p_session::text,CASE p_action WHEN 'register' THEN 'login' ELSE 'logout' END,prior,next_value,clock_timestamp());
 END IF;
 RETURN jsonb_build_object('ok',true);
END $fn$;

CREATE OR REPLACE FUNCTION public.crm_backend_profile(p_actor uuid,p_session uuid,p_id uuid,p_role text,p_active boolean,p_name text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE old_row public.profiles; new_row public.profiles;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 IF crm_migration.backend_actor(p_actor,p_session)<>'admin' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Administrator required'; END IF;
 IF p_role IS NULL OR p_role NOT IN ('admin','manager','cashier','viewer') OR p_active IS NULL THEN RAISE EXCEPTION 'Invalid role'; END IF;
 SELECT * INTO old_row FROM public.profiles WHERE id=p_id FOR UPDATE;
 IF old_row.role='admin' AND old_row.is_active AND (p_role<>'admin' OR NOT p_active)
   AND (SELECT count(*) FROM public.profiles WHERE role='admin' AND is_active)<2 THEN RAISE EXCEPTION 'Last administrator must remain active'; END IF;
 INSERT INTO public.profiles(id,display_name,role,is_active,created_at) VALUES(p_id,p_name,p_role,p_active,clock_timestamp())
 ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,is_active=excluded.is_active RETURNING * INTO new_row;
 UPDATE public.app_settings SET value=jsonb_set(value,'{revoked}','true'),updated_by=p_actor,updated_at=clock_timestamp()
 WHERE key LIKE 'crm.internal/session/%' AND value->>'user_id'=p_id::text;
 INSERT INTO public.audit_logs(actor_id,entity_type,entity_id,entity_key,action,before_data,after_data,created_at)
 VALUES(p_actor,'profile',p_id,p_id::text,'user.profile',CASE WHEN old_row.id IS NULL THEN NULL ELSE to_jsonb(old_row) END,to_jsonb(new_row),clock_timestamp());
 RETURN jsonb_build_object('ok',true);
END $fn$;

CREATE OR REPLACE FUNCTION public.crm_backend_snapshot(p_actor uuid,p_session uuid,p_request_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE payload jsonb;
BEGIN
 PERFORM crm_migration.backend_actor(p_actor,p_session);
 -- A single statement gives one MVCC snapshot across all 13 tables.
 SELECT jsonb_build_object('tables',jsonb_build_object(
   'profiles',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.profiles t),'[]'),
   'customers',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.customers t),'[]'),
   'products',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.products t),'[]'),
   'product_prices',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.product_prices t),'[]'),
   'contracts',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.contracts t),'[]'),
   'transactions',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.transactions t),'[]'),
   'interest_records',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.interest_records t),'[]'),
   'payment_gap_overrides',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.payment_gap_overrides t),'[]'),
   'payment_methods',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.payment_methods t),'[]'),
   'contract_documents',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.contract_documents t),'[]'),
   'contract_templates',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.contract_templates t),'[]'),
   'app_settings',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.app_settings t WHERE key='crm.internal/runtime'),'[]'),
   'audit_logs',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM public.audit_logs t),'[]')),
   'request',(SELECT value FROM public.app_settings WHERE key='crm.request/'||p_actor::text||'/'||p_request_key)) INTO payload;
 RETURN payload;
END $fn$;

CREATE OR REPLACE FUNCTION public.crm_backend_commit(p_actor uuid,p_session uuid,p_expected_revision bigint,
 p_key text,p_request_hash text,p_operation text,p_changes jsonb,p_result jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE role_name text; runtime jsonb; prior jsonb; current_revision bigint; tbl text; row_value jsonb;
 cols text; vals text; updates text; bad_column text; event jsonb; target uuid; old_fee public.interest_records;
 reason_text text; request_uuid uuid; method text; path text; require_admin boolean; next_aux jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.backend.v1',0));
 role_name:=crm_migration.backend_actor(p_actor,p_session);
 IF p_key IS NULL OR p_key!~'^[a-zA-Z0-9_-]{16,100}$' OR p_request_hash IS NULL OR length(p_request_hash)<>64 THEN RAISE EXCEPTION 'Invalid idempotency request'; END IF;
 SELECT value INTO prior FROM public.app_settings WHERE key='crm.request/'||p_actor::text||'/'||p_key;
 IF prior IS NOT NULL THEN
   IF prior->>'request_hash' IS DISTINCT FROM p_request_hash THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Idempotency payload conflict'; END IF;
   RETURN jsonb_build_object('replayed',true,'result',prior->'result');
 END IF;
 SELECT value INTO runtime FROM public.app_settings WHERE key='crm.internal/runtime' FOR UPDATE;
 current_revision:=coalesce((runtime->>'revision')::bigint,0);
 IF p_expected_revision IS DISTINCT FROM current_revision THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Refresh state before retry'; END IF;
 method:=split_part(p_operation,' ',1);path:=split_part(split_part(p_operation,' ',2),'?',1);
 require_admin:=path IN ('/api/import','/api/settings','/api/document-templates','/api/backup') OR path LIKE '/api/policies%' OR path LIKE '%/terms';
 IF require_admin AND role_name<>'admin' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Administrator required'; END IF;
 IF path LIKE '/api/transactions%' OR path LIKE '/api/interest-records%' THEN
   IF method IN ('PATCH','DELETE') AND role_name NOT IN ('admin','manager') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Edit/delete permission required'; END IF;
   IF role_name='viewer' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Payment permission required'; END IF;
 ELSIF path LIKE '%overdue%' OR path LIKE '%gap-overrides%' THEN
   IF role_name NOT IN ('admin','manager') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Override permission required'; END IF;
 ELSIF path NOT IN ('/api/catalog','/api/import','/api/settings','/api/document-templates','/api/backup')
   AND path NOT LIKE '/api/policies%' AND path NOT LIKE '%/terms' AND path NOT LIKE '%/policy%' THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Unrecognized server operation';
 END IF;
 IF role_name='viewer' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Read-only account'; END IF;
 IF jsonb_typeof(p_changes->'rows') IS DISTINCT FROM 'object' OR jsonb_typeof(p_changes->'audits') IS DISTINCT FROM 'array'
   OR jsonb_typeof(p_changes->'aux') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Incomplete atomic change set'; END IF;
 IF coalesce(jsonb_array_length(p_changes->'audits'),0)=0 THEN RAISE EXCEPTION 'Mutation requires audit'; END IF;
 IF role_name<>'admin' AND (jsonb_array_length(p_changes->'rows'->'products')>0 OR jsonb_array_length(p_changes->'rows'->'product_prices')>0
   OR jsonb_array_length(p_changes->'rows'->'contract_templates')>0) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Catalog permission required'; END IF;
 IF role_name NOT IN ('admin','manager') AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_changes->'rows'->'transactions') j
   WHERE j->>'transaction_type' IN ('discount','interest_waiver')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Discount/waiver permission required'; END IF;
 -- Replacements/voids precede new rows so the unique active-gap fence remains valid.
 reason_text:=coalesce(nullif(p_changes->>'reason',''),'Reviewed server operation');
 FOR target IN SELECT value::text::uuid FROM jsonb_array_elements_text(coalesce(p_changes->'void_interest','[]')) LOOP
   UPDATE public.interest_records SET voided_at=clock_timestamp(),void_reason=reason_text,updated_by=p_actor,updated_at=clock_timestamp(),revision_reason=reason_text WHERE id=target AND voided_at IS NULL;
 END LOOP;
 FOREACH tbl IN ARRAY ARRAY['products','customers','payment_methods','product_prices','contract_templates','contracts','transactions','interest_records','payment_gap_overrides','contract_documents'] LOOP
   FOR row_value IN SELECT value FROM jsonb_array_elements(coalesce(p_changes->'rows'->tbl,'[]'))
     ORDER BY CASE WHEN value->>'voided_at' IS NOT NULL THEN 0 ELSE 1 END LOOP
     IF jsonb_typeof(row_value) IS DISTINCT FROM 'object' OR row_value->>'id' IS NULL THEN RAISE EXCEPTION 'Invalid record'; END IF;
     IF tbl='interest_records' THEN
       SELECT * INTO old_fee FROM public.interest_records WHERE id=(row_value->>'id')::uuid;
       IF NOT FOUND OR (row_value->>'amount')::numeric IS DISTINCT FROM old_fee.amount THEN
         IF role_name<>'admin' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Interest approval permission required'; END IF;
       END IF;
       IF old_fee.id IS NULL AND row_value->>'approved_by' IS DISTINCT FROM p_actor::text THEN RAISE EXCEPTION 'Approval actor mismatch'; END IF;
     END IF;
     SELECT key INTO bad_column FROM jsonb_object_keys(row_value) k(key)
     WHERE NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.'||tbl) AND attname=k.key AND attnum>0 AND NOT attisdropped) LIMIT 1;
     IF bad_column IS NOT NULL THEN RAISE EXCEPTION 'Unrecognized column %.%',tbl,bad_column; END IF;
     SELECT string_agg(format('%I',key),',' ORDER BY key),string_agg(format('r.%I',key),',' ORDER BY key),
       string_agg(format('%I=excluded.%I',key,key),',' ORDER BY key) FILTER(WHERE key<>'id') INTO cols,vals,updates FROM jsonb_object_keys(row_value) k(key);
     EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I,$1) r ON CONFLICT(id) DO UPDATE SET %s',tbl,cols,vals,tbl,updates) USING row_value;
   END LOOP;
 END LOOP;
 FOR row_value IN SELECT value FROM jsonb_array_elements(coalesce(p_changes->'deleted_transactions','[]')) LOOP
   IF role_name NOT IN ('admin','manager') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Delete permission required'; END IF;
   UPDATE public.transactions SET status='void',deleted_at=clock_timestamp(),revision=revision+1 WHERE id=(row_value->>'id')::uuid AND contract_id=(row_value->>'contract_id')::uuid;
 END LOOP;
 FOR target IN SELECT value::text::uuid FROM jsonb_array_elements_text(coalesce(p_changes->'inactive_prices','[]')) LOOP
   IF role_name<>'admin' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Catalog permission required'; END IF;
   UPDATE public.product_prices SET is_active=false WHERE id=target;
 END LOOP;
 next_aux:=p_changes->'aux';
 IF coalesce((p_changes->>'revision')::bigint,current_revision)<current_revision THEN RAISE EXCEPTION 'Invalid revision'; END IF;
 -- Every durable change, including an audit-only request, advances the CAS revision.
 INSERT INTO public.app_settings(key,value,updated_by,updated_at) VALUES('crm.internal/runtime',
   jsonb_build_object('revision',current_revision+1,'aux',next_aux),p_actor,clock_timestamp())
 ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 request_uuid:=md5(p_actor::text||'/'||p_key)::uuid;
 FOR event IN SELECT value FROM jsonb_array_elements(p_changes->'audits') LOOP
   INSERT INTO public.audit_logs(actor_id,entity_type,entity_key,action,before_data,after_data,reason,request_id,metadata,created_at)
   VALUES(p_actor,split_part(event->>'action','.',1),event->>'entity_key',event->>'action',event->'before',event->'after',reason_text,request_uuid,
     jsonb_build_object('actor_name',event->>'actor_name'),clock_timestamp());
 END LOOP;
 INSERT INTO public.app_settings(key,value,updated_by,updated_at) VALUES('crm.request/'||p_actor::text||'/'||p_key,
   jsonb_build_object('actor_id',p_actor,'request_key',p_key,'request_hash',p_request_hash,'result',p_result),p_actor,clock_timestamp());
 -- Existing deferred ledger guards run in the same Postgres transaction.
 SET CONSTRAINTS ALL IMMEDIATE;
 RETURN jsonb_build_object('replayed',false,'revision',current_revision+1,'result',p_result);
END $fn$;

REVOKE ALL ON FUNCTION crm_migration.backend_actor(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.crm_backend_health() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.crm_backend_session(uuid,uuid,timestamptz,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.crm_backend_profile(uuid,uuid,uuid,text,boolean,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.crm_backend_snapshot(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.crm_backend_health(),public.crm_backend_session(uuid,uuid,timestamptz,text),
 public.crm_backend_profile(uuid,uuid,uuid,text,boolean,text),public.crm_backend_snapshot(uuid,uuid,text),
 public.crm_backend_commit(uuid,uuid,bigint,text,text,text,jsonb,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
