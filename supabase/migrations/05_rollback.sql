-- 05: MANUAL, non-destructive operational rollback during the SAME maintenance window.
-- Does NOT drop new tables/columns or disable RLS. New fields/data are retained.
-- If any application row changed after 02, this script ABORTS. Use reviewed recovery
-- with your external backup instead of overwriting new cash/audit/history.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
SET LOCAL timezone='UTC';
SELECT pg_advisory_xact_lock(hashtext('installment_crm_schema_v1'));

DO $guard$
DECLARE r record; expected jsonb; actual text;
BEGIN
 SELECT post_hashes INTO expected FROM crm_migration.journal WHERE migration_id='crm_schema_v1' AND state IN ('schema_applied','rls_applied');
 IF expected IS NULL THEN RAISE EXCEPTION 'No reversible completed migration; stop and inspect journal'; END IF;
 FOR r IN SELECT * FROM jsonb_each_text(expected) LOOP
   EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE',r.key);
   EXECUTE format('SELECT md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)::text) FROM public.%I t',r.key) INTO actual;
   IF actual<>r.value THEN RAISE EXCEPTION 'Data changed after migration in %. Rollback refused; preserve new records and use reviewed recovery.',r.key; END IF;
 END LOOP;
END $guard$;

-- Enter deny-all maintenance BEFORE touching constraints/defaults.
DO $lockdown$
DECLARE r record; p record;
BEGIN
 FOR r IN SELECT key AS tbl FROM crm_migration.journal j CROSS JOIN LATERAL jsonb_each(j.post_hashes) WHERE migration_id='crm_schema_v1' LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',r.tbl);
   EXECUTE format('ALTER POLICY crm_v1_fence ON public.%I USING(false) WITH CHECK(false)',r.tbl);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',r.tbl);
 FOR p IN SELECT polname FROM pg_policy WHERE polrelid=to_regclass('public.'||r.tbl) AND left(polname,7)='crm_v1_' AND polname<>'crm_v1_fence'
   LOOP EXECUTE format('DROP POLICY %I ON public.%I',p.polname,r.tbl); END LOOP;
 END LOOP;
END $lockdown$;
DROP TRIGGER IF EXISTS crm_v1_transaction_guard ON public.transactions;
DROP TRIGGER IF EXISTS crm_v1_transaction_no_truncate ON public.transactions;
DROP TRIGGER IF EXISTS crm_v1_transaction_reconcile ON public.transactions;
DROP TRIGGER IF EXISTS crm_v1_interest_guard ON public.interest_records;
DROP TRIGGER IF EXISTS crm_v1_interest_no_truncate ON public.interest_records;
DROP TRIGGER IF EXISTS crm_v1_interest_reconcile ON public.interest_records;
DROP TRIGGER IF EXISTS crm_v1_audit_immutable ON public.audit_logs;
DROP TRIGGER IF EXISTS crm_v1_audit_no_truncate ON public.audit_logs;

-- Drop ONLY migration-owned constraints/indexes on old tables, never old constraints.
DO $owned_objects$
DECLARE r record;
BEGIN
 FOR r IN SELECT c.conrelid::regclass AS tbl,c.conname FROM pg_constraint c
   WHERE c.connamespace='public'::regnamespace AND left(c.conname,7)='crm_v1_'
   ORDER BY CASE c.contype WHEN 'f' THEN 0 WHEN 'c' THEN 1 ELSE 2 END
 LOOP EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',r.tbl,r.conname); END LOOP;
 FOR r IN SELECT schemaname,indexname FROM pg_indexes WHERE schemaname='public' AND left(indexname,7)='crm_v1_'
 LOOP EXECUTE format('DROP INDEX %I.%I',r.schemaname,r.indexname); END LOOP;
END $owned_objects$;

DO $restore_metadata$
DECLARE t record; c jsonb; current_type text; baseline jsonb; cast_rows jsonb;
BEGIN
 SELECT j.baseline,j.cast_backup INTO baseline,cast_rows FROM crm_migration.journal j WHERE migration_id='crm_schema_v1';
 FOR t IN SELECT * FROM jsonb_each(baseline->'columns') LOOP
   FOR c IN SELECT value FROM jsonb_array_elements(t.value) LOOP
     SELECT format_type(a.atttypid,a.atttypmod) INTO current_type FROM pg_attribute a
       WHERE a.attrelid=to_regclass('public.'||t.key) AND a.attname=c->>'name' AND NOT a.attisdropped;
     IF current_type IS DISTINCT FROM c->>'type' THEN
       EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I TYPE %s USING %I::text::%s',t.key,c->>'name',c->>'type',c->>'name',c->>'type');
     END IF;
     IF (c->>'notnull')::boolean THEN EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET NOT NULL',t.key,c->>'name');
     ELSE EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL',t.key,c->>'name'); END IF;
     IF c->>'default' IS NULL THEN EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT',t.key,c->>'name');
     ELSE EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT %s',t.key,c->>'name',c->>'default'); END IF;
     IF t.key='transactions' AND c->>'name' IN ('interest_basis','rate','days') THEN
       EXECUTE format('UPDATE public.transactions t SET %1$I=(b.value->>%2$L)::%3$s FROM jsonb_array_elements($1) b(value) WHERE t.id=(b.value->>''id'')::uuid',c->>'name',c->>'name',c->>'type') USING cast_rows;
     END IF;
   END LOOP;
 END LOOP;
END $restore_metadata$;

-- Keep append-only audit protection, even after an operational rollback.
CREATE TRIGGER crm_v1_audit_immutable BEFORE UPDATE OR DELETE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_audit();
CREATE TRIGGER crm_v1_audit_no_truncate BEFORE TRUNCATE ON public.audit_logs FOR EACH STATEMENT EXECUTE FUNCTION crm_migration.guard_audit();
REVOKE ALL ON crm_migration.journal FROM PUBLIC,anon,authenticated;
UPDATE crm_migration.journal SET state='rolled_back_retained' WHERE migration_id='crm_schema_v1';
COMMIT;
SELECT 'Operational rollback complete. Original column types/defaults/nullability restored; new objects/data retained; RLS remains enabled and application access DENIED. Do not restart writes until a human reviews grants/policies/defaults. This is not a substitute for an external database backup.' AS result;
