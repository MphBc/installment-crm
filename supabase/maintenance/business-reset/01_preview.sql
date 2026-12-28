-- READ ONLY. Business reset preview; no customer rows or credentials are returned.
BEGIN READ ONLY;
SELECT jsonb_build_object(
 'business_rows',jsonb_build_object(
  'products',(SELECT count(*) FROM public.products),
  'product_variants',(SELECT count(*) FROM public.product_variants),
  'product_prices',(SELECT count(*) FROM public.product_prices),
  'customers',(SELECT count(*) FROM public.customers),
  'contracts',(SELECT count(*) FROM public.contracts),
  'transactions',(SELECT count(*) FROM public.transactions),
  'interest_records',(SELECT count(*) FROM public.interest_records),
  'payment_gap_overrides',(SELECT count(*) FROM public.payment_gap_overrides),
  'contract_documents',(SELECT count(*) FROM public.contract_documents),
  'customer_attachments',(SELECT count(*) FROM public.customer_attachments)),
 'preserved',jsonb_build_object(
  'profiles',(SELECT count(*) FROM public.profiles),
  'payment_methods',(SELECT count(*) FROM public.payment_methods),
  'contract_templates',(SELECT count(*) FROM public.contract_templates),
  'audit_logs',(SELECT count(*) FROM public.audit_logs)),
 'storage_objects_to_remove_first',(SELECT count(*) FROM storage.objects o
  WHERE o.bucket_id='customer-attachments' OR EXISTS(SELECT 1 FROM public.contract_documents d WHERE d.storage_path=o.name)),
 'admins',(SELECT jsonb_agg(jsonb_build_object('id',id,'display_name',display_name)) FROM public.profiles WHERE role='admin' AND is_active IS TRUE),
 'revision',(SELECT value->'revision' FROM public.app_settings WHERE key='crm.internal/runtime')
) AS reset_preview;
COMMIT;
