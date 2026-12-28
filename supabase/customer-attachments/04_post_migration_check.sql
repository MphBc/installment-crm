-- READ ONLY. Does not approve production cutover or perform uploads.
BEGIN READ ONLY;
SELECT c.relname,c.relrowsecurity FROM pg_class c WHERE c.oid='public.customer_attachments'::regclass;
SELECT has_table_privilege('anon','public.customer_attachments','SELECT,INSERT,UPDATE,DELETE') AS anon_direct,
 has_table_privilege('authenticated','public.customer_attachments','SELECT,INSERT,UPDATE,DELETE') AS browser_direct,
 has_table_privilege('service_role','public.customer_attachments','SELECT,INSERT,UPDATE,DELETE') AS server_direct,
 has_function_privilege('anon','public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer)','EXECUTE') AS anon_rpc,
 has_function_privilege('authenticated','public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer)','EXECUTE') AS browser_rpc,
 has_function_privilege('service_role','public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer)','EXECUTE') AS server_rpc;
SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='customer-attachments';
SELECT policyname,permissive,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='storage' AND policyname='crm_attachments_browser_deny';
SELECT 'wrong_contract_customer' AS check_name,count(*) AS unresolved FROM public.customer_attachments a JOIN public.contracts c ON c.id=a.contract_id WHERE a.customer_id<>c.customer_id
UNION ALL SELECT 'ready_file_missing',count(*) FROM public.customer_attachments a WHERE a.storage_state='ready' AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='customer-attachments' AND o.name=a.storage_path)
UNION ALL SELECT 'untracked_storage_object',count(*) FROM storage.objects o WHERE o.bucket_id='customer-attachments' AND NOT EXISTS(SELECT 1 FROM public.customer_attachments a WHERE a.storage_path=o.name)
UNION ALL SELECT 'deleted_file_remaining',count(*) FROM public.customer_attachments a WHERE a.storage_state='deleted' AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='customer-attachments' AND o.name=a.storage_path);
SELECT storage_state,count(*) FROM public.customer_attachments GROUP BY storage_state;
-- Operational review queue, not an instruction to delete automatically. Retry/reconcile these UUIDs through API/Storage SDK.
SELECT a.id,c.customer_code,a.storage_state,a.storage_path,a.created_at,a.updated_at
FROM public.customer_attachments a JOIN public.customers c ON c.id=a.customer_id
WHERE (a.storage_state='pending' AND coalesce(a.upload_lease_until,a.created_at)<now()-interval '1 day') OR a.storage_state='deleting';
COMMIT;
