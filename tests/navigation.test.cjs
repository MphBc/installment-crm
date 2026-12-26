'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Auth=require('../server/auth.js');
const matrix={admin:['read','payments','discount','waiver','edit','delete','policy','terms','catalog','users','backup','financials'],manager:['read','payments','discount','waiver','edit','delete','financials'],cashier:['read','payments'],viewer:['read']};
test('session navigation permissions are derived from the unchanged server matrix and grant nothing to disabled/unknown users',()=>{
 for(const [role,permissions] of Object.entries(matrix)){assert.deepEqual(Auth.publicUser({id:'test',username:'test',role}).permissions,permissions);assert.deepEqual(Auth.publicUser({id:'test',role,disabled:true}).permissions,[]);}
 assert.deepEqual(Auth.publicUser({id:'test',role:'unknown'}).permissions,[]);
});
test('settings/navigation APIs keep user, audit, finance, company and method authorization for all four real roles',async()=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{createApplication}=require('../server/app.js'),folder=fs.mkdtempSync(path.join(os.tmpdir(),'crm-navigation-')),app=createApplication({filename:path.join(folder,'test.sqlite'),supabaseEnv:{}});
 try{
  await app.createAdmin('administrator','test-password');for(const role of ['manager','cashier','viewer'])app.store.db.prepare('INSERT INTO users SELECT ?,?,password_hash,salt,?,0,created_at FROM users WHERE username=?').run(crypto.randomUUID(),role,role,'administrator');await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
  const connect=async username=>{const login=await fetch(origin+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username,password:'test-password'})}),user=await login.json(),cookie=login.headers.get('set-cookie').split(';')[0];assert.equal(login.status,200);return {user,req:async(route,body)=>{const response=await fetch(origin+route,{method:body?'POST':'GET',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':user.csrf,'Idempotency-Key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,...await response.json()};}};};
  for(const role of Object.keys(matrix)){
   const session=await connect(role==='admin'?'administrator':role);assert.deepEqual(session.user.user.permissions,matrix[role]);
   for(const [route,permission] of [['/api/users','users'],['/api/audit','edit'],['/api/reports/financial','financials'],['/api/settings','catalog']])assert.equal((await session.req(route)).status,matrix[role].includes(permission)?200:403,role+' '+route);
   const state=(await session.req('/api/state')).state,result=await session.req('/api/catalog',{revision:state.revision,payment_methods:{...state.payment_methods,['nav_'+role]:role}});assert.equal(result.status,matrix[role].includes('payments')?200:403);
   if(role!=='admin')assert.equal((await session.req('/api/settings',{settings:{'app.company_name':'Unauthorized'}})).status,403);
  }
  const admin=await connect('administrator'),before=await admin.req('/api/settings');assert.ok(Number.isInteger(before.revision));const saved=await admin.req('/api/settings',{expected_revision:before.revision,settings:{'app.company_name':'บริษัทสมมติ','app.preserved':'keep'}});assert.equal(saved.status,200);assert.equal((await admin.req('/api/settings')).settings['app.company_name'],'บริษัทสมมติ');assert.equal((await admin.req('/api/settings',{expected_revision:before.revision,settings:{'app.company_name':'Stale'}})).status,409);
  for(const name of ['',{},'x'.repeat(201)])assert.equal((await admin.req('/api/settings',{settings:{'app.company_name':name}})).status,400);assert.equal((await admin.req('/api/settings')).settings['app.preserved'],'keep');assert.equal(app.store.state().transactions.length,0);
  app.store.db.prepare("UPDATE users SET disabled=1 WHERE username='administrator'").run();assert.equal((await admin.req('/api/settings')).status,401);
 }finally{await app.close();fs.rmSync(folder,{recursive:true,force:true});}
});
