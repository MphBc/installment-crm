'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('attachment SQL compiles and enforces UUID paths, role ACL, contract relationship, upload lease, audit and soft deletion',{skip:!process.env.CRM_PGLITE_MODULE},async()=>{
 const {PGlite}=require(process.env.CRM_PGLITE_MODULE),db=new PGlite();
 const admin='10000000-0000-4000-8000-000000000001',viewer='10000000-0000-4000-8000-000000000002',cashier='10000000-0000-4000-8000-000000000003',customer='20000000-0000-4000-8000-000000000001',other='20000000-0000-4000-8000-000000000002',contract='30000000-0000-4000-8000-000000000001',id='40000000-0000-4000-8000-000000000001',session='50000000-0000-4000-8000-000000000001',lease='60000000-0000-4000-8000-000000000001';
 const call=async(action,data={},actor=admin,code='0',attachment=id)=>(await db.query('SELECT public.crm_backend_attachment($1,$2,$3,$4,$5,$6,0) AS value',[actor,session,code,action,attachment,JSON.stringify(data)])).rows[0].value;
 try{
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
   CREATE SCHEMA crm_migration; CREATE SCHEMA storage;
   CREATE TABLE profiles(id uuid PRIMARY KEY,role text,is_active boolean);
   CREATE TABLE customers(id uuid PRIMARY KEY,customer_code text UNIQUE);
   CREATE TABLE contracts(id uuid PRIMARY KEY,customer_id uuid REFERENCES customers(id),contract_no text UNIQUE);
   CREATE TABLE audit_logs(actor_id uuid,entity_type text,entity_id uuid,entity_key text,action text,before_data jsonb,after_data jsonb,created_at timestamptz);
   CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text,metadata jsonb);
   ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;GRANT USAGE ON SCHEMA storage TO authenticated;GRANT ALL ON storage.objects TO authenticated;
   CREATE POLICY broad_old_policy ON storage.objects FOR ALL TO authenticated USING(true) WITH CHECK(true);
   CREATE FUNCTION crm_migration.backend_actor(a uuid,s uuid) RETURNS text LANGUAGE plpgsql AS $$DECLARE r text; BEGIN SELECT role INTO r FROM public.profiles WHERE id=a AND is_active; IF r IS NULL OR s<>'${session}'::uuid THEN RAISE EXCEPTION USING ERRCODE='42501'; END IF; RETURN r;END$$;
   INSERT INTO profiles VALUES('${admin}','admin',true),('${viewer}','viewer',true),('${cashier}','cashier',true);
   INSERT INTO customers VALUES('${customer}','0'),('${other}','1');INSERT INTO contracts VALUES('${contract}','${other}','C1');`);
  const folder=path.join(__dirname,'../supabase/customer-attachments');for(const name of ['02_schema_and_rpc.sql','03_private_storage.sql'])await db.exec(fs.readFileSync(path.join(folder,name),'utf8'));
  const acl=(await db.query("SELECT has_function_privilege('authenticated','public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer)','EXECUTE') AS browser,has_function_privilege('service_role','public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer)','EXECUTE') AS server,has_table_privilege('service_role','public.customer_attachments','INSERT') AS direct")).rows[0];assert.deepEqual(acl,{browser:false,server:true,direct:false});
  const meta={file_name:'receipt.pdf',file_size:15,mime_type:'application/pdf',extension:'pdf',sha256:'a'.repeat(64),note:'File metadata only'};
  await assert.rejects(call('reserve',meta,viewer),/permission/);await assert.rejects(call('reserve',{...meta,contract_id:'C1'}),/does not belong/);
  const row=await call('reserve',meta);assert.equal(row.storage_path,'customers/'+customer+'/'+id+'.pdf');assert.equal(row.storage_state,'pending');assert.equal((await call('reserve',meta)).id,id);await assert.rejects(call('reserve',{...meta,sha256:'b'.repeat(64)}),/conflict/);
  await call('upload',{lease_token:lease});await assert.rejects(call('upload',{lease_token:lease}),/in progress/);await assert.rejects(call('delete'),/in progress/);
  await assert.rejects(call('finish',{lease_token:lease}),/verification/);await db.query('INSERT INTO storage.objects(bucket_id,name,metadata) VALUES($1,$2,$3)',['customer-attachments',row.storage_path,JSON.stringify({size:15,mimetype:'application/pdf'})]);
  assert.equal((await call('finish',{lease_token:lease})).storage_state,'ready');await call('finish',{lease_token:lease});assert.equal((await db.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='attachment.upload'")).rows[0].n,1);
  assert.equal((await call('count')).count,1);await assert.rejects(call('get',{},admin,'1'),/unavailable/);await assert.rejects(call('get',{},'10000000-0000-4000-8000-000000000099'));
  const changed=await call('edit',{file_name:'renamed.pdf',expected_updated_at:(await call('get')).updated_at});assert.equal(changed.file_name,'renamed.pdf');await assert.rejects(call('edit',{file_name:'bad.html',expected_updated_at:changed.updated_at}),/extension/);await assert.rejects(call('edit',{note:'stale',expected_updated_at:row.updated_at}),/changed/);
  await assert.rejects(call('delete',{},cashier),/permission/);await call('delete');await assert.rejects(call('get'),/unavailable/);await assert.rejects(call('delete_complete'),/Remove Storage/);await db.query('DELETE FROM storage.objects WHERE name=$1',[row.storage_path]);assert.equal((await call('delete_complete')).storage_state,'deleted');assert.equal((await call('count')).count,0);
  await assert.rejects(db.exec('DELETE FROM customer_attachments'),/Keep attachment/);
  await db.exec('SET ROLE authenticated');await assert.rejects(db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('customer-attachments','forbidden.pdf')"),/row-level security/);await db.exec('RESET ROLE');
  await db.exec(fs.readFileSync(path.join(folder,'04_post_migration_check.sql'),'utf8'));
  assert.equal((await db.query("SELECT count(*)::int AS n FROM audit_logs WHERE before_data::text LIKE '%storage_path%' OR after_data::text LIKE '%signedUrl%'")).rows[0].n,0);
  await db.exec(fs.readFileSync(path.join(folder,'05_disable_feature.sql'),'utf8'));assert.equal((await db.query("SELECT has_function_privilege('service_role','public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer)','EXECUTE') AS granted")).rows[0].granted,false);
 }finally{await db.close();}
});
