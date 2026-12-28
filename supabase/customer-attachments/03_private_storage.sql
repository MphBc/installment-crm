-- REVIEW / MANUAL RUN ONLY. Private, server-only Storage; do not grant public/browser access.
BEGIN;
DO $guard$
BEGIN
 IF EXISTS(SELECT 1 FROM storage.buckets WHERE id='customer-attachments' AND public IS TRUE) THEN RAISE EXCEPTION 'Existing bucket is public; review exposure before continuing'; END IF;
END $guard$;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('customer-attachments','customer-attachments',false,10485760,ARRAY['application/pdf','image/jpeg','image/png','image/webp','application/msword','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
ON CONFLICT(id) DO NOTHING;
-- RESTRICTIVE denial also blocks accidentally broad existing permissive policies.
CREATE POLICY crm_attachments_browser_deny ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(bucket_id<>'customer-attachments') WITH CHECK(bucket_id<>'customer-attachments');
-- service_role bypasses Storage RLS on the server only. Auth/role/session are checked by Node and RPC.
COMMIT;
