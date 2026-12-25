'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const Code=require('../customer-code-core.js'),{createApplication}=require('../server/app.js');
test('customer codes accept zero/exact large integers, preserve existing defaults and skip occupied numeric codes',()=>{
 assert.equal(Code.normalize(0),'0');assert.equal(Code.normalize('000'),'0');assert.equal(Code.normalize('900719925474099312345'),'900719925474099312345');
 for(const value of ['',null,-1,0.1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'1e3','-1','1.0',true,'1'.repeat(31)])assert.throws(()=>Code.normalize(value));
 assert.equal(Code.config(null,[]).suggested,'0');assert.equal(Code.config(null,[{id:'2501'}]).next,'2502');assert.equal(Code.config('0',[{id:'2501'}]).next,'0');
 assert.equal(Code.available('0',[{id:'0'},{id:'001'}]),'2');assert.equal(Code.config('40',[{id:'90000'}]).suggested,'40');
});
async function setup(){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'crm-codes-')),app=createApplication({filename:path.join(directory,'test.sqlite'),supabaseEnv:{}});await app.createAdmin('administrator','Test-only-password!');
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);let cookie='',csrf='';
 const req=async(route,method='GET',body,key=crypto.randomUUID())=>{const r=await fetch(origin+route,{method,headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':csrf,'Idempotency-Key':key},...(body===undefined?{}:{body:JSON.stringify(body)})});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const data=await r.json();if(data.csrf)csrf=data.csrf;return {status:r.status,...data};};
 assert.equal((await req('/api/login','POST',{username:'administrator',password:'Test-only-password!'})).status,200);
 return {app,req,state:async()=> (await req('/api/state')).state,async close(){await app.close();fs.rmSync(directory,{recursive:true,force:true});}};
}
function creation(state,id,mode,name='Member'){return {revision:state.revision,customers:[...state.customers,{id,name}],contracts:state.contracts,customer_code_request:{mode,customer_index:state.customers.length}};}
test('admin settings persist zero/audit; automatic allocation advances while manual codes and collisions do not jump the pointer',async()=>{
 const a=await setup();try{
  let state=await a.state();assert.equal(state.customer_code.next,'0');
  const set=await a.req('/api/settings','POST',{customer_code_next:0,expected_revision:state.revision});assert.equal(set.status,200);state=set.state;
  const first=await a.req('/api/catalog','POST',creation(state,'0','suggested'));assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.customer_code,'0');assert.equal(first.state.customer_code.next,'1');
  const manual=await a.req('/api/catalog','POST',creation(first.state,'90000','manual'));assert.equal(manual.customer_code,'90000');assert.equal(manual.state.customer_code.next,'1');
  const automatic=await a.req('/api/catalog','POST',creation(manual.state,'1','suggested'));assert.equal(automatic.customer_code,'1');assert.equal(automatic.state.customer_code.next,'2');
  const collision=await a.req('/api/catalog','POST',creation(automatic.state,'0','manual'));assert.equal(collision.customer_code,'2');assert.equal(collision.state.customer_code.next,'2');assert.equal(collision.state.customer_code.suggested,'3');
  const key=crypto.randomUUID(),body=creation(collision.state,'3','suggested'),last=await a.req('/api/catalog','POST',body,key),repeated=await a.req('/api/catalog','POST',body,key);assert.equal(last.customer_code,'3');assert.equal(repeated.replayed,true);assert.equal(repeated.state.customers.length,5);
  const codes=last.state.customers.map(c=>c.id);const reset=await a.req('/api/settings','POST',{customer_code_next:'0',expected_revision:last.state.revision});assert.deepEqual(reset.state.customers.map(c=>c.id),codes);assert.equal(reset.state.customer_code.suggested,'4');
  assert.ok(a.app.store.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action='customer_code.update'").get().n>=2);
 }finally{await a.close();}
});
test('concurrent creates conflict safely, retry allocates the next code, failed save rolls back pointer and audits',async()=>{
 const a=await setup();try{
  const state=await a.state(),results=await Promise.all([a.req('/api/catalog','POST',creation(state,'0','suggested','A')),a.req('/api/catalog','POST',creation(state,'0','suggested','B'))]);assert.equal(results.filter(r=>r.status===200).length,1);assert.equal(results.find(r=>r.status!==200).code,'STALE_STATE');
  const fresh=await a.state(),retry=await a.req('/api/catalog','POST',creation(fresh,'0','suggested','Retry'));assert.equal(retry.customer_code,'1');assert.equal(new Set(retry.state.customers.map(c=>c.id)).size,2);
  const before=await a.state(),count=a.app.store.db.prepare('SELECT COUNT(*) AS n FROM audit_events').get().n,invalid=creation(before,'2','suggested');invalid.contracts=[{id:'C1',customer_id:'2',product_id:'P404',price_id:'PR404'}];
  assert.notEqual((await a.req('/api/catalog','POST',invalid)).status,200);assert.deepEqual(await a.state(),before);assert.equal(a.app.store.db.prepare('SELECT COUNT(*) AS n FROM audit_events').get().n,count);
 }finally{await a.close();}
});
test('existing manual catalog creates preserve the old pointer; role and value validation cannot reset it',async()=>{
 const a=await setup();try{
  const state=await a.state();const legacy=await a.req('/api/catalog','POST',{revision:state.revision,customers:[{id:'8123',name:'Existing style'}]});assert.equal(legacy.status,200);assert.equal(legacy.state.customer_code.next,'0');
  for(const value of ['',-1,1.5,'1e3',null])assert.equal((await a.req('/api/settings','POST',{customer_code_next:value,expected_revision:legacy.state.revision})).status,400);
  for(const role of ['manager','cashier','viewer']){
   const name='user-'+role;assert.equal((await a.req('/api/users','POST',{username:name,password:'Test-only-password!',role})).status,201);
   assert.equal((await a.req('/api/login','POST',{username:name,password:'Test-only-password!'})).status,200);
   assert.equal((await a.req('/api/settings','POST',{customer_code_next:'0',expected_revision:(await a.state()).revision})).status,403);
   if(role==='cashier'){const current=await a.state();assert.equal((await a.req('/api/catalog','POST',creation(current,'0','suggested'))).customer_code,'0');}
   await a.req('/api/login','POST',{username:'administrator',password:'Test-only-password!'});
  }
 }finally{await a.close();}
});
