'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const Config=require('../server/invitation-config.js'),Page=require('../set-password.js'),{SupabaseAuth}=require('../server/supabase-auth.js'),{createApplication}=require('../server/app.js');
function fixture(){
 const id=crypto.randomUUID(),sid=crypto.randomUUID(),clock=()=> '2026-12-23T00:00:00Z';let ready=false,completed=false,active=true,role='cashier',registered=false,confirmed=false,calls=[];
 const jwt='test.'+Buffer.from(JSON.stringify({sub:id,session_id:sid,exp:1798000000})).toString('base64url')+'.test';
 const user=()=>({id,email:'member@example.test',email_confirmed_at:confirmed?clock():null,user_metadata:{role:'admin',password_setup_complete:true}});
 const pub={auth:{getUser:async token=>token===jwt?{data:{user:user()}}:{error:{code:'invalid'}},signInWithPassword:async()=>({data:{session:{access_token:jwt,refresh_token:'test-only'}}}),resetPasswordForEmail:async(email,options)=>{calls.push({action:'recovery',email,options});return {data:{}};}}};
 const server={auth:{admin:{inviteUserByEmail:async(email,options)=>{calls.push({action:'invite',email,options});return {data:{user:user()}};},getUserById:async()=>({data:{user:user()}}),signOut:async()=>{calls.push({action:'logout'});return {error:null};}}},from(table){return {select(){return this;},eq(){return this;},async maybeSingle(){return {data:table==='profiles'?{id,display_name:'Member',role,is_active:active}:registered?{value:{user_id:id,expires_at:'2026-12-24T00:00:00Z',started_at:clock(),last_activity_at:clock(),policy_version:2,revoked:completed}}:null};}};},async rpc(name,args){calls.push({action:name,args});if(name==='crm_backend_password_state'){if(args.p_action==='complete'){if(!ready)return {error:{code:'42501'}};completed=true;registered=true;}return {data:{ready,completed}};}if(name==='crm_backend_profile')return {data:{ok:true}};if(name==='crm_backend_session'){registered=true;return {data:{ok:true,policy_version:2}};}throw Error('Unexpected RPC');}};
 const auth=new SupabaseAuth(pub,server,{clock,invitation:Config.resolve({CRM_PASSWORD_REDIRECT_URL:'https://mphbc.github.io/installment-crm/set-password.html'})});
 return {auth,id,jwt,calls,actor:{id,sessionId:sid,username:'admin@example.test',role:'admin'},set ready(v){ready=v;},set active(v){active=v;},set role(v){role=v;},set confirmed(v){confirmed=v;}};
}
test('Local/staging/production redirects are explicit and reject insecure/open redirects',()=>{
 assert.equal(Config.resolve({PORT:'3001'}).redirectTo,'http://127.0.0.1:3001/set-password.html');
 assert.equal(Config.resolve({CRM_PASSWORD_REDIRECT_URL:'https://staging.example.test/crm/set-password.html'}).redirectTo,'https://staging.example.test/crm/set-password.html');
 assert.throws(()=>Config.resolve({NODE_ENV:'production'}));
 for(const url of ['https://u:p@example.test/set-password.html','http://example.test/set-password.html','https://example.test/set-password.html?redirect=https://evil.test','https://example.test/other.html'])assert.throws(()=>Config.resolve({CRM_PASSWORD_REDIRECT_URL:url}));
 assert.throws(()=>Config.resolve({CRM_AUTH_MIN_PASSWORD_LENGTH:'7'}));
});
test('callback supports invite/recovery fragments, OTP hashes, PKCE codes and rejects missing/expired material',()=>{
 assert.equal(Page.callbackParts('https://app.test/crm/set-password.html#access_token=test&refresh_token=test&type=invite').kind,'session');
 assert.equal(Page.callbackParts('https://app.test/crm/set-password.html?token_hash=test&type=recovery').kind,'otp');
 assert.equal(Page.callbackParts('https://app.test/crm/set-password.html?code=test').kind,'code');
 for(const url of ['https://app.test/set-password.html','https://app.test/set-password.html#error=access_denied','https://app.test/set-password.html?token_hash=test&type=signup','https://app.test/set-password.html#access_token=test&type=invite'])assert.throws(()=>Page.callbackParts(url));
 assert.ok(Page.validate('short','short'));assert.ok(Page.validate('abcdefgh','abcdefgi'));assert.equal(Page.validate('valid-password','valid-password'),'');assert.ok(Page.validate('abcdefgh','abcdefgh',12));
});
test('invitation contains redirect and role remains exclusively in protected profile RPC, never user metadata',async()=>{
 const f=fixture();const created=await f.auth.createUser({username:'member@example.test',role:'cashier'},f.actor);assert.equal(created.delivery,'invitation');
 const invite=f.calls.find(c=>c.action==='invite');assert.equal(invite.options.redirectTo,'https://mphbc.github.io/installment-crm/set-password.html');assert.equal(invite.options.data,undefined);assert.equal(f.calls.find(c=>c.action==='crm_backend_profile').args.p_role,'cashier');
 await assert.rejects(()=>f.auth.createUser({username:'member@example.test',role:'admin',password:'never-accepted'},f.actor));
 await assert.rejects(()=>f.auth.createUser({username:'member@example.test',role:'admin'},{...f.actor,role:'cashier'}),e=>e.status===403);
 await assert.rejects(()=>f.auth.updateUser(f.id,{password:'never-accepted'},f.actor));
});
test('pending invite can read setup context but cannot register/login or access CRM even with forged metadata',async()=>{
 const f=fixture();const context=await f.auth.passwordContext(f.jwt);assert.equal(context.email,'member@example.test');assert.equal(context.minimum,8);
 await assert.rejects(()=>f.auth.login('member@example.test','anything'),e=>e.code==='PASSWORD_SETUP_REQUIRED');
 assert.equal(f.calls.some(c=>c.action==='crm_backend_session'),false);
 await assert.rejects(()=>f.auth.verify(f.jwt),e=>e.code==='PASSWORD_SETUP_REQUIRED');
 await assert.rejects(()=>f.auth.completePassword(f.jwt),e=>e.status===403);assert.equal(f.calls.some(c=>c.action==='logout'),false);
});
test('password completion requires real Auth readiness, revokes setup session, blocks reuse and permits fresh password login',async()=>{
 const f=fixture();f.ready=true;assert.deepEqual(await f.auth.completePassword(f.jwt),{ok:true});assert.ok(f.calls.some(c=>c.action==='logout'));
 await assert.rejects(()=>f.auth.passwordContext(f.jwt),e=>e.code==='LINK_ALREADY_USED');
 assert.deepEqual(await f.auth.completePassword(f.jwt),{ok:true});
 await assert.rejects(()=>f.auth.verify(f.jwt),e=>e.status===401);
 const fresh=fixture();fresh.ready=true;const login=await fresh.auth.login('member@example.test','new-password');assert.ok(login.credentials.accessToken);assert.equal(login.actor.role,'cashier');
 assert.equal(JSON.stringify(f.calls).includes('never-accepted'),false);
});
test('inactive/invalid-token users cannot use setup endpoints; resend uses recovery only after email confirmation',async()=>{
 const f=fixture();await assert.rejects(()=>f.auth.passwordContext('forged'),e=>e.status===401);
 f.active=false;await assert.rejects(()=>f.auth.passwordContext(f.jwt),e=>e.status===403);await assert.rejects(()=>f.auth.resendInvitation(f.id,f.actor));f.active=true;
 assert.equal((await f.auth.resendInvitation(f.id,f.actor)).delivery,'invitation');f.confirmed=true;assert.equal((await f.auth.resendInvitation(f.id,f.actor)).delivery,'recovery');
 assert.equal(f.calls.find(c=>c.action==='recovery').options.redirectTo,'https://mphbc.github.io/installment-crm/set-password.html');
 await assert.rejects(()=>f.auth.resendInvitation(f.id,{...f.actor,role:'manager'}),e=>e.status===403);
});
test('logout failure can be retried after completion without reopening the setup session',async()=>{
 const f=fixture();f.ready=true;const signOut=f.auth.serverClient.auth.admin.signOut;
 f.auth.serverClient.auth.admin.signOut=async()=>({error:{code:'network'}});
 await assert.rejects(()=>f.auth.completePassword(f.jwt),e=>e.code==='PASSWORD_LOGOUT_PENDING');
 await assert.rejects(()=>f.auth.passwordContext(f.jwt),e=>e.code==='LINK_ALREADY_USED');
 f.auth.serverClient.auth.admin.signOut=signOut;assert.equal((await f.auth.completePassword(f.jwt)).ok,true);
});
test('real HTTP setup routes run before CRM hydration, require bearer/origin and reject password/role/identity payloads',async()=>{
 const f=fixture(),runtime={auth:f.auth,context:()=>null,flush:async()=>null,close(){},store:{},health:async()=>({database:'ok'})},app=createApplication({supabaseRuntime:runtime,supabaseEnv:{}});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
 const request=async(path,body={},token=f.jwt,foreign=false)=>{const r=await fetch(origin+path,{method:'POST',headers:{Origin:foreign?'https://evil.test':origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,...await r.json()};};
 try{
  const context=await request('/api/auth/password/context');assert.equal(context.email,'member@example.test',JSON.stringify(context));
  assert.equal((await request('/api/auth/password/context',{role:'admin'})).status,400);
  assert.equal((await request('/api/auth/password/complete',{password:'not-accepted'})).status,400);
  assert.equal((await request('/api/auth/password/context',{},'forged')).status,401);
  assert.equal((await request('/api/auth/password/context',{},f.jwt,true)).status,403);
  assert.equal((await fetch(origin+'/api/state',{headers:{Authorization:'Bearer '+f.jwt}})).status,403);
  const page=await fetch(origin+'/set-password.html');assert.equal(page.status,200);assert.match(await page.text(),/setPasswordForm/);
 }finally{await app.close();}
});
