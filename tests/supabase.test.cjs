'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const Config=require('../supabase-config.js'),{csv,validate}=require('../scripts/validate-supabase-schema.cjs');
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_only'};
test('remote diagnostic requests only public settings and OpenAPI metadata, never business rows',async()=>{
  const {check}=require('../scripts/check-supabase-connection.cjs'),calls=[];
  const denied=await check(Config.resolve(env),async(url,options)=>{calls.push({url,options});return {ok:calls.length===1,status:calls.length===1?200:401};});
  assert.equal(denied.authEndpointStatus,200);assert.equal(denied.metadataStatus,401);assert.equal(denied.businessRowsRead,0);assert.equal(denied.rlsVerified,false);assert.equal(calls.length,2);
  assert(calls.every(c=>!c.options.method&&!c.options.body));assert(calls[1].url.endsWith('/rest/v1/'));
  const ok=await check(Config.resolve(env),async url=>({ok:true,status:200,json:async()=>({definitions:{customers:{properties:{id:{type:'string'}}}}})}));
  assert.equal(ok.tables.find(t=>t.table==='customers').exposedInMetadata,true);assert.equal(ok.tables.find(t=>t.table==='contracts').exposedInMetadata,false);assert.equal(ok.authenticatedReadTested,false);
});
test('configuration is optional, validates origin and rejects all secret/service keys',()=>{
  assert.equal(Config.resolve({}).enabled,false);assert.equal(Config.resolve(env).url,env.SUPABASE_URL);
  for(const e of [{SUPABASE_URL:env.SUPABASE_URL},{...env,SUPABASE_URL:'https://example.supabase.co/x'},{...env,SUPABASE_URL:'https://user:pass@example.supabase.co'},{...env,SUPABASE_URL:'http://example.supabase.co'},{...env,SUPABASE_PUBLISHABLE_KEY:'sb_secret_test'},{...env,SUPABASE_PUBLISHABLE_KEY:'eyJservice_role'}])assert.throws(()=>Config.resolve(e));
});
function browser({configuration=Config.resolve(env),authenticated=false,tableError=false,configFailure=false}={}){
  let creates=0,probes=0,requests=0;const projections=[];
  const sdk={auth:{async signInWithPassword(){authenticated=true;return {data:{user:{id:'test-user'}},error:null};},async getUser(){return {data:{user:authenticated?{id:'test-user'}:null},error:authenticated?null:Error('No session')};},async signOut(){authenticated=false;return {error:null};}},from(table){probes++;return {select(column,options){projections.push({table,column,options});return {limit:async()=>({error:tableError?{code:'42501'}:null})};}};}};
  const context={CRMSupabaseConfig:Config,supabase:{createClient(url,key,options){creates++;assert.equal(options.auth.persistSession,false);assert.equal(options.auth.autoRefreshToken,false);return sdk;}},AbortSignal,setTimeout,clearTimeout,fetch:async()=>{requests++;return {ok:!configFailure,json:async()=>configuration};},document:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../supabase-client.js'),'utf8'),context);
  return {service:context.CRMSupabase,stats:()=>({creates,probes,requests,projections})};
}
test('client is lazy and singleton under concurrent calls; no storage reads, hydration or anonymous table access',async()=>{
  const {service,stats}=browser();assert.equal(stats().requests,0);
  const clients=await Promise.all([service.getClient(),service.getClient(),service.getClient()]);assert.equal(clients[0],clients[1]);assert.equal(stats().creates,1);assert.equal(stats().requests,1);
  await assert.rejects(service.checkConnection(),/login required/);assert.equal(stats().probes,0);
  await service.authenticate('test@example.invalid','test-only');const report=await service.checkConnection();assert.equal(report.tables.length,11);assert.equal(report.rlsVerified,false);assert.equal(report.schemaVerified,false);
  const settings=stats().projections.find(p=>p.table==='app_settings');assert.equal(settings.column,'key');assert.equal(settings.options.head,true);
  await service.signOut();await assert.rejects(service.checkConnection());assert.equal(stats().probes,11);
});
test('disabled/missing configuration and network failures do not fall back or silently succeed',async()=>{
  const a=browser({configuration:Config.resolve({})});await assert.rejects(a.service.getClient(),/not configured/);assert.equal(a.service.getStatus().phase,'disabled');assert.equal(a.stats().creates,0);
  const b=browser({configFailure:true});await assert.rejects(b.service.getClient(),/configuration/);assert.equal(b.service.getStatus().phase,'error');await assert.rejects(b.service.getClient());assert.equal(b.stats().requests,2);
  const c=browser({authenticated:true,tableError:true});const r=await c.service.checkConnection();assert.equal(r.tables[0].code,'42501');assert.equal(c.service.getStatus().phase,'error');
});
test('dictionary covers eleven tables and validator detects PK/FK/types/uniqueness/RLS without declaring deployment safe',()=>{
  const dictionary=csv(fs.readFileSync(path.join(__dirname,'../docs/supabase-data-dictionary-v2.csv'),'utf8'));assert.equal(new Set(dictionary.map(r=>r.table_name)).size,11);
  assert.equal(dictionary.find(r=>r.table_name==='products'&&r.column_name==='cost_price').data_type,'numeric(14,2)');
  const tables=Config.tables.map(name=>({name,exists:true,rls_enabled:true,policies:[{roles:['authenticated']}],columns:dictionary.filter(r=>r.table_name===name).map(r=>({name:r.column_name,type:r.data_type})),primary_key:dictionary.filter(r=>r.table_name===name&&r.key_type.includes('PK')).map(r=>r.column_name),foreign_keys:dictionary.filter(r=>r.table_name===name&&r.references).map(r=>({column:r.column_name,references:r.references.startsWith('auth.')?r.references:'public.'+r.references})),constraints:dictionary.filter(r=>r.table_name===name&&r.key_type.includes('UQ')).map(r=>({type:'u',definition:'UNIQUE ('+r.column_name+')'}))}));
  assert.equal(validate(dictionary,{tables}).issues.length,0);assert.equal(validate(dictionary,{tables}).crudReady,false);
  tables.find(t=>t.name==='profiles').rls_enabled=false;tables.find(t=>t.name==='contracts').foreign_keys=[];tables.find(t=>t.name==='transactions').columns.find(c=>c.name==='amount').type='double precision';
  const issues=validate(dictionary,{tables}).issues;assert(issues.some(i=>i.issue==='rls_not_enabled'));assert(issues.some(i=>i.issue==='foreign_key_mismatch'));assert(issues.some(i=>i.issue==='different_type'));
});
test('server publishes only validated public config, permits exact project origin, protects original data, hides env and node_modules',async()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'crm-supabase-test-')),{createApplication}=require('../server/app.js');
  const app=createApplication({filename:path.join(folder,'test.sqlite'),supabaseEnv:env});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
  try{
    const r=await fetch(origin+'/api/supabase/config');assert.equal(r.status,200);assert.deepEqual(await r.json(),Config.resolve(env));assert.match(r.headers.get('cache-control'),/no-store/);
    const page=await fetch(origin);const csp=page.headers.get('content-security-policy');assert(csp.includes("connect-src 'self' blob: https://example.supabase.co;"));assert(!csp.includes('https:;'));
    assert.equal((await fetch(origin+'/api/state')).status,401);
    for(const file of ['supabase-config.js','supabase-client.js','vendor/supabase.js'])assert.equal((await fetch(origin+'/'+file)).status,200);
    for(const file of ['.env','package-lock.json','node_modules/@supabase/supabase-js/package.json'])assert.equal((await fetch(origin+'/'+file)).status,404);
    assert.equal(app.store.state().customers.length,0);
  }finally{await app.close();fs.rmSync(folder,{recursive:true,force:true});}
});
