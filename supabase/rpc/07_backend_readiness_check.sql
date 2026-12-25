-- READ ONLY. Run manually AFTER reviewing/installing 06 in staging.
BEGIN TRANSACTION READ ONLY;
SELECT public.crm_backend_health();
SELECT n.nspname,p.proname,p.prosecdef,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS browser_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS server_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname LIKE 'crm_backend_%' ORDER BY p.proname;
-- Expect 5 functions before 10, 6 after 10: anon=false, browser=false, server=true.
SELECT
 has_column_privilege('service_role','public.profiles','id','SELECT')
 AND has_column_privilege('service_role','public.profiles','display_name','SELECT')
 AND has_column_privilege('service_role','public.profiles','role','SELECT')
 AND has_column_privilege('service_role','public.profiles','is_active','SELECT')
 AND has_column_privilege('service_role','public.profiles','created_at','SELECT') AS server_profile_read,
 has_column_privilege('service_role','public.app_settings','key','SELECT')
 AND has_column_privilege('service_role','public.app_settings','value','SELECT') AS server_session_read;
-- Both true; if false, review/run 09_backend_auth_read_permissions.sql.
SELECT p.id,p.role,p.is_active,u.email_confirmed_at IS NOT NULL AS email_confirmed
FROM public.profiles p JOIN auth.users u ON u.id=p.id;
SELECT 'legacy_transactions' AS check_name,count(*) AS unresolved FROM public.transactions WHERE ledger_version<>1
UNION ALL SELECT 'missing_snapshots',count(*) FROM public.contracts
 WHERE product_name_snapshot IS NULL OR price_name_snapshot IS NULL OR calendar_snapshot IS NULL OR interest_accounting_mode IS DISTINCT FROM 'recorded'
UNION ALL SELECT 'canonical_cash_mismatch',count(*) FROM public.transactions
 WHERE ledger_version=1 AND transaction_type='payment' AND amount<>principal_amount+interest_amount;
SELECT 'Read-only checks only. Auth/RLS impersonation, concurrency, financial replay and private Storage still require staging tests.' AS result;
COMMIT;
