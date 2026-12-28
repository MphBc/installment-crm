-- READ ONLY. Run manually before reviewing 02/03. No customer rows or file contents returned.
BEGIN READ ONLY;
SELECT to_regclass('public.customer_attachments') AS existing_attachment_table,
 to_regprocedure('crm_migration.backend_actor(uuid,uuid)') AS required_actor_guard;
SELECT table_name,column_name,data_type,is_nullable,column_default
FROM information_schema.columns WHERE table_schema='public'
 AND table_name IN ('customer_attachments','contract_documents','customers','contracts','profiles','audit_logs')
ORDER BY table_name,ordinal_position;
SELECT id,name,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='customer-attachments';
SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check FROM pg_policies
WHERE (schemaname='storage' AND tablename='objects') OR (schemaname='public' AND tablename='customer_attachments');
SELECT conrelid::regclass AS table_name,conname,pg_get_constraintdef(oid) AS definition
FROM pg_constraint WHERE conrelid IN ('public.customers'::regclass,'public.contracts'::regclass,'public.contract_documents'::regclass);
COMMIT;
