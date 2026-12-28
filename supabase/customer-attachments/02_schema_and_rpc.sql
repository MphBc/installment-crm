-- REVIEW / MANUAL RUN ONLY. Additive feature; no ledger writes, backfill or automatic execution.
-- Run 01 first. Existing attachment tables/functions require reconciliation, never overwrite them.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(hashtext('crm.customer.attachments.v1'));
DO $check$
BEGIN
 IF to_regclass('public.customer_attachments') IS NOT NULL THEN RAISE EXCEPTION 'Attachment table exists: inspect actual schema; do not rerun'; END IF;
 IF to_regprocedure('crm_migration.backend_actor(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'Install/review existing backend Auth RPC first'; END IF;
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='customer_code') THEN RAISE EXCEPTION 'Customer code mapping missing'; END IF;
END $check$;
CREATE TABLE public.customer_attachments(
 id uuid PRIMARY KEY,
 customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
 contract_id uuid REFERENCES public.contracts(id) ON DELETE RESTRICT,
 file_name text NOT NULL CHECK(length(btrim(file_name)) BETWEEN 1 AND 255 AND file_name !~ '[[:cntrl:]/\\]'),
 storage_path text NOT NULL UNIQUE,
 mime_type text NOT NULL CHECK(mime_type IN ('application/pdf','image/jpeg','image/png','image/webp','application/msword','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
 file_size bigint NOT NULL CHECK(file_size BETWEEN 1 AND 26214400),
 note text CHECK(length(note)<=2000),
 created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz,
 deleted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
 -- Extra lifecycle/hash fields track failed/ambiguous Storage writes and prevent duplicate request uploads.
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 storage_state text NOT NULL DEFAULT 'pending' CHECK(storage_state IN ('pending','ready','deleting','deleted')),
 upload_lease_until timestamptz,
 upload_lease_token uuid,
 CHECK((deleted_at IS NULL AND deleted_by IS NULL AND storage_state IN ('pending','ready')) OR
       (deleted_at IS NOT NULL AND deleted_by IS NOT NULL AND storage_state IN ('deleting','deleted'))),
 CHECK(storage_path ~ ('^customers/'||customer_id::text||'/'||id::text||'\.(pdf|jpg|jpeg|png|webp|doc|docx|xls|xlsx)$'))
);
CREATE INDEX customer_attachments_customer_created ON public.customer_attachments(customer_id,created_at DESC,id) WHERE deleted_at IS NULL;
CREATE INDEX customer_attachments_cleanup ON public.customer_attachments(storage_state,updated_at) WHERE storage_state IN ('pending','deleting');
ALTER TABLE public.customer_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_attachments FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION crm_migration.guard_customer_attachment() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $guard$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Keep attachment metadata and audit; use soft deletion'; END IF;
 IF NEW.contract_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.contracts WHERE id=NEW.contract_id AND customer_id=NEW.customer_id) THEN RAISE EXCEPTION 'Attachment contract/customer mismatch'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id,NEW.customer_id,NEW.contract_id,NEW.storage_path,NEW.mime_type,NEW.file_size,NEW.sha256,NEW.created_by,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.customer_id,OLD.contract_id,OLD.storage_path,OLD.mime_type,OLD.file_size,OLD.sha256,OLD.created_by,OLD.created_at) THEN RAISE EXCEPTION 'Attachment identity/content metadata is immutable'; END IF;
 RETURN NEW;
END $guard$;
REVOKE ALL ON FUNCTION crm_migration.guard_customer_attachment() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER customer_attachment_identity BEFORE INSERT OR UPDATE OR DELETE ON public.customer_attachments FOR EACH ROW EXECUTE FUNCTION crm_migration.guard_customer_attachment();

CREATE FUNCTION public.crm_backend_attachment(p_actor uuid,p_session uuid,p_customer_code text,p_action text,p_id uuid DEFAULT NULL,p_data jsonb DEFAULT '{}',p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE actor_role text; customer_uuid uuid; contract_uuid uuid; row_value public.customer_attachments;
 prior public.customer_attachments; ext text; expected_mime text; count_value bigint; items jsonb; snapshot_before jsonb;
BEGIN
 actor_role:=crm_migration.backend_actor(p_actor,p_session);
 IF p_action IS NULL OR p_action NOT IN ('count','list','reserve','upload','finish','release','get','edit','delete','delete_complete') OR p_data IS NULL OR jsonb_typeof(p_data)<>'object' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid attachment action'; END IF;
 IF (p_action IN ('reserve','upload','finish','release') AND actor_role NOT IN ('admin','manager','cashier')) OR
    (p_action IN ('edit','delete','delete_complete') AND actor_role NOT IN ('admin','manager')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Attachment permission denied'; END IF;
 SELECT id INTO customer_uuid FROM public.customers WHERE customer_code=p_customer_code;
 IF customer_uuid IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Customer unavailable'; END IF;
 IF p_action IN ('count','list') THEN
  IF p_offset IS NULL OR p_offset<0 OR p_offset>1000000 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid page'; END IF;
  SELECT count(*) INTO count_value FROM public.customer_attachments WHERE customer_id=customer_uuid AND storage_state='ready';
  IF p_action='count' THEN RETURN jsonb_build_object('count',count_value); END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY created_at DESC,id),'[]') INTO items FROM
   (SELECT id,file_name,mime_type,file_size,note,created_at,updated_at,storage_state FROM public.customer_attachments
     WHERE customer_id=customer_uuid AND (storage_state='ready' OR (storage_state='deleting' AND actor_role IN ('admin','manager')))
     ORDER BY created_at DESC,id LIMIT 20 OFFSET p_offset) x;
  RETURN jsonb_build_object('count',count_value,'items',items,'offset',p_offset,'has_more',
   (SELECT count(*)>p_offset+20 FROM public.customer_attachments WHERE customer_id=customer_uuid AND (storage_state='ready' OR (storage_state='deleting' AND actor_role IN ('admin','manager')))));
 END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Attachment ID required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('crm.attachment/'||p_id::text,0));
 SELECT * INTO row_value FROM public.customer_attachments WHERE id=p_id FOR UPDATE;
 IF row_value.id IS NOT NULL AND row_value.customer_id<>customer_uuid THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Attachment unavailable'; END IF;
 IF p_action='reserve' THEN
  ext:=lower(p_data->>'extension');
  expected_mime:=CASE ext WHEN 'pdf' THEN 'application/pdf' WHEN 'jpg' THEN 'image/jpeg' WHEN 'jpeg' THEN 'image/jpeg' WHEN 'png' THEN 'image/png' WHEN 'webp' THEN 'image/webp' WHEN 'doc' THEN 'application/msword' WHEN 'xls' THEN 'application/vnd.ms-excel' WHEN 'docx' THEN 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' WHEN 'xlsx' THEN 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' END;
  IF expected_mime IS NULL OR p_data->>'mime_type' IS DISTINCT FROM expected_mime OR lower(substring(p_data->>'file_name' FROM '[^.]+$')) IS DISTINCT FROM ext
    OR coalesce((p_data->>'file_size')::bigint,0) NOT BETWEEN 1 AND 26214400 OR coalesce(p_data->>'sha256','') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid attachment metadata'; END IF;
  IF p_data->>'contract_id' IS NOT NULL THEN
   SELECT id INTO contract_uuid FROM public.contracts WHERE contract_no=p_data->>'contract_id' AND customer_id=customer_uuid;
   IF contract_uuid IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Contract does not belong to customer'; END IF;
  END IF;
  IF row_value.id IS NOT NULL THEN
   IF row_value.deleted_at IS NOT NULL OR row_value.created_by<>p_actor OR row_value.sha256 IS DISTINCT FROM p_data->>'sha256' OR row_value.file_size IS DISTINCT FROM (p_data->>'file_size')::bigint OR row_value.mime_type IS DISTINCT FROM expected_mime OR row_value.contract_id IS DISTINCT FROM contract_uuid THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Attachment request conflict'; END IF;
   RETURN to_jsonb(row_value);
  END IF;
  INSERT INTO public.customer_attachments(id,customer_id,contract_id,file_name,storage_path,mime_type,file_size,note,created_by,sha256)
  VALUES(p_id,customer_uuid,contract_uuid,p_data->>'file_name','customers/'||customer_uuid::text||'/'||p_id::text||'.'||ext,expected_mime,(p_data->>'file_size')::bigint,p_data->>'note',p_actor,p_data->>'sha256') RETURNING * INTO row_value;
  RETURN to_jsonb(row_value);
 END IF;
 IF row_value.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Attachment unavailable'; END IF;
 prior:=row_value;
 IF p_action='get' THEN
  IF row_value.storage_state<>'ready' THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Attachment unavailable'; END IF;
  RETURN to_jsonb(row_value);
 ELSIF p_action IN ('upload','finish','release') THEN
  IF row_value.created_by<>p_actor OR row_value.storage_state NOT IN ('pending','ready') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Upload owner required'; END IF;
  IF row_value.storage_state='ready' THEN RETURN to_jsonb(row_value); END IF;
  IF p_action='release' THEN
   UPDATE public.customer_attachments SET upload_lease_until=NULL,upload_lease_token=NULL WHERE id=p_id AND upload_lease_token=(p_data->>'lease_token')::uuid RETURNING * INTO row_value;
   RETURN coalesce(to_jsonb(row_value),'{}');
  END IF;
  IF p_action='upload' THEN
   IF row_value.upload_lease_until>clock_timestamp() THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Upload already in progress'; END IF;
   IF p_data->>'lease_token' IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Upload lease required'; END IF;
   UPDATE public.customer_attachments SET upload_lease_until=clock_timestamp()+interval '2 minutes',upload_lease_token=(p_data->>'lease_token')::uuid WHERE id=p_id RETURNING * INTO row_value;
   RETURN to_jsonb(row_value);
  END IF;
  IF row_value.upload_lease_token IS DISTINCT FROM (p_data->>'lease_token')::uuid OR row_value.upload_lease_until<=clock_timestamp() THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Upload lease expired'; END IF;
  IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='customer-attachments' AND name=row_value.storage_path AND (metadata->>'size')::bigint=row_value.file_size AND metadata->>'mimetype'=row_value.mime_type) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Stored file verification required'; END IF;
  UPDATE public.customer_attachments SET storage_state='ready',upload_lease_until=NULL,upload_lease_token=NULL,updated_at=clock_timestamp() WHERE id=p_id RETURNING * INTO row_value;
 ELSIF p_action='edit' THEN
  IF row_value.storage_state<>'ready' THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Attachment unavailable'; END IF;
  IF p_data->>'expected_updated_at' IS NULL OR (p_data->>'expected_updated_at')::timestamptz<>row_value.updated_at THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Attachment changed'; END IF;
  IF p_data ? 'file_name' AND lower(substring(p_data->>'file_name' FROM '[^.]+$')) IS DISTINCT FROM lower(substring(row_value.file_name FROM '[^.]+$')) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Keep the original file extension'; END IF;
  UPDATE public.customer_attachments SET file_name=CASE WHEN p_data ? 'file_name' THEN btrim(p_data->>'file_name') ELSE file_name END,note=CASE WHEN p_data ? 'note' THEN p_data->>'note' ELSE note END,updated_at=clock_timestamp() WHERE id=p_id RETURNING * INTO row_value;
 ELSIF p_action='delete' THEN
  IF row_value.deleted_at IS NOT NULL THEN RETURN to_jsonb(row_value); END IF;
  IF row_value.upload_lease_until>clock_timestamp() THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Upload still in progress'; END IF;
  UPDATE public.customer_attachments SET storage_state='deleting',deleted_at=clock_timestamp(),deleted_by=p_actor,updated_at=clock_timestamp() WHERE id=p_id RETURNING * INTO row_value;
 ELSIF p_action='delete_complete' THEN
  IF row_value.storage_state='deleted' THEN RETURN to_jsonb(row_value); END IF;
  IF row_value.storage_state<>'deleting' OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='customer-attachments' AND name=row_value.storage_path) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Remove Storage object before completing deletion'; END IF;
  UPDATE public.customer_attachments SET storage_state='deleted',updated_at=clock_timestamp() WHERE id=p_id RETURNING * INTO row_value;
 END IF;
 -- Metadata only: never document bytes, signed URL, token or password.
 snapshot_before:=CASE WHEN p_action='finish' THEN NULL ELSE jsonb_build_object('file_name',prior.file_name,'file_size',prior.file_size,'note',prior.note,'storage_state',prior.storage_state) END;
 INSERT INTO public.audit_logs(actor_id,entity_type,entity_id,entity_key,action,before_data,after_data,created_at)
 VALUES(p_actor,'customer_attachment',p_id,p_id::text,'attachment.'||CASE p_action WHEN 'finish' THEN 'upload' ELSE p_action END,snapshot_before,jsonb_build_object('file_name',row_value.file_name,'file_size',row_value.file_size,'note',row_value.note,'storage_state',row_value.storage_state),clock_timestamp());
 RETURN to_jsonb(row_value);
END $fn$;
REVOKE ALL ON FUNCTION public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer) TO service_role;
COMMIT;
