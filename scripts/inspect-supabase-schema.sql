-- READ ONLY. Run in Supabase SQL Editor as the project administrator.
-- Export the single "report" JSON cell, not customer/financial records.
-- This does not create objects, change grants, disable RLS or query business rows.
WITH expected(name) AS (VALUES ('profiles'),('customers'),('products'),('contracts'),('transactions'),('payment_gap_overrides'),('payment_methods'),('contract_documents'),('contract_templates'),('app_settings'),('audit_logs'))
SELECT jsonb_build_object(
 'schema','public','captured_at',now(),
 'tables',(SELECT jsonb_agg(jsonb_build_object(
   'name',e.name,'exists',c.oid IS NOT NULL,'kind',c.relkind,
   'rls_enabled',c.relrowsecurity,'force_rls',c.relforcerowsecurity,
   'columns',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'nullable',NOT a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),'[]'::jsonb),
   'primary_key',COALESCE((SELECT jsonb_agg(a.attname ORDER BY k.ord) FROM pg_constraint con CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY k(num,ord) JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.num WHERE con.conrelid=c.oid AND con.contype='p'),'[]'::jsonb),
   'constraints',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',con.conname,'type',con.contype,'definition',pg_get_constraintdef(con.oid))) FROM pg_constraint con WHERE con.conrelid=c.oid),'[]'::jsonb),
   'foreign_keys',COALESCE((SELECT jsonb_agg(jsonb_build_object('column',a.attname,'references',fn.nspname||'.'||fc.relname||'.'||fa.attname)) FROM pg_constraint con CROSS JOIN LATERAL unnest(con.conkey,con.confkey) k(src,dst) JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.src JOIN pg_class fc ON fc.oid=con.confrelid JOIN pg_namespace fn ON fn.oid=fc.relnamespace JOIN pg_attribute fa ON fa.attrelid=fc.oid AND fa.attnum=k.dst WHERE con.conrelid=c.oid AND con.contype='f'),'[]'::jsonb),
   'policies',COALESCE((SELECT jsonb_agg(to_jsonb(p)) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.name),'[]'::jsonb),
   'grants',COALESCE((SELECT jsonb_agg(jsonb_build_object('role',g.grantee,'privilege',g.privilege_type)) FROM information_schema.role_table_grants g WHERE g.table_schema='public' AND g.table_name=e.name),'[]'::jsonb),
   'column_grants',COALESCE((SELECT jsonb_agg(to_jsonb(g)) FROM information_schema.column_privileges g WHERE g.table_schema='public' AND g.table_name=e.name),'[]'::jsonb),
   'indexes',COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM pg_indexes i WHERE i.schemaname='public' AND i.tablename=e.name),'[]'::jsonb),
   'triggers',COALESCE((SELECT jsonb_agg(pg_get_triggerdef(t.oid)) FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal),'[]'::jsonb)
 ) ORDER BY e.name) FROM expected e LEFT JOIN pg_namespace n ON n.nspname='public' LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.name),
 'public_security_definers',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',p.proname,'arguments',pg_get_function_identity_arguments(p.oid),'acl',p.proacl,'settings',p.proconfig)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef),'[]'::jsonb)
) AS report;
