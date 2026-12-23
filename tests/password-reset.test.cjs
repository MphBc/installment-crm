'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {PasswordResetLimiter,normalizeEmail,message}=require('../server/password-reset.js'),UI=require('../forgot-password.js'),Page=require('../set-password.js');
const {SupabaseAuth}=require('../server/supabase-auth.js'),{createApplication}=require('../server/app.js');
test('normalizes valid emails without accepting passwords, script input or oversized values',()=>{
 assert.equal(normalizeEmail(' Member@Example.Test '),'member@example.test');
 for(const value of ['',null,{},'bad','a@b','x'.repeat(255)+'@example.test'])assert.equal(normalizeEmail(value),null);
 assert.equal(UI.validEmail(' Member@Example.Test '),true);assert.equal(UI.validEmail('bad'),false);
});
test('reset limiter enforces shared per-email cooldown and per-IP quota without storing plaintext identities',()=>{
 let time=100000;const r=new PasswordResetLimiter({clock:()=>time,ipLimit:2});
 assert.equal(r.consume('ip-a','one@example.test'),0);assert.equal(r.consume('ip-b','one@example.test'),60);
 assert.equal(r.consume('ip-a','two@example.test'),0);assert.equal(r.consume('ip-a','three@example.test'),900);
 assert.equal([...r.entries.keys()].some(k=>k.includes('example.test')||k.includes('ip-a')),false);
 time+=60000;assert.equal(r.consume('ip-c','one@example.test'),0);
 time+=15*60000;assert.equal(r.consume('ip-a','one@example.test'),0);
 const bounded=new PasswordResetLimiter({maxKeys:2});assert.equal(bounded.consume('a','one@example.test'),0);assert.equal(bounded.consume('b','two@example.test'),60);
});
test('public reset uses configured recovery helper and identical responses for known, unknown, disabled and failed deliveries',async()=>{
 const calls=[];let fault=null;
 const auth=new SupabaseAuth({auth:{async resetPasswordForEmail(email,options){calls.push({email,options});if(fault==='throw')throw Error('test outage');return {error:fault?{code:fault}:null};}}},{from(){throw Error('Public forgot flow must not inspect profile/account existence');}},{invitation:{redirectTo:'https://staging.example.test/crm/set-password.html',minimum:8}});
 const normal=await auth.requestPasswordReset('known@example.test');assert.deepEqual(normal,{ok:true,message});
 for(const state of ['user_not_found','email_not_confirmed','over_email_send_rate_limit','unexpected_failure','throw']){fault=state;assert.deepEqual(await auth.requestPasswordReset('unknown@example.test'),normal);}
 assert.ok(calls.every(c=>c.options.redirectTo==='https://staging.example.test/crm/set-password.html'));assert.equal(JSON.stringify(calls).includes('password:'),false);
});
test('public reset HTTP needs no session, rejects foreign origins/payload overrides and applies uniform quota',async()=>{
 const emails=[],provider={context:()=>null,flush:async()=>null,close(){},store:{},auth:{async requestPasswordReset(email){emails.push(email);return {ok:true,message};}}};
 const app=createApplication({supabaseRuntime:provider,supabaseEnv:{},allowedOrigins:['https://mphbc.github.io']});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
 async function request(body,from=origin){const r=await fetch(origin+'/api/auth/forgot-password',{method:'POST',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,after:r.headers.get('retry-after'),body:await r.json()};}
 try{
  const first=await request({email:'KNOWN@EXAMPLE.TEST'});assert.equal(first.status,200);assert.deepEqual(first.body,{ok:true,message});assert.equal(emails[0],'known@example.test');
  const unknown=await request({email:'unknown@example.test'});assert.equal(unknown.status,200);assert.deepEqual(unknown.body,first.body);
  const repeat=await request({email:'known@example.test'});assert.equal(repeat.status,429);assert.ok(Number(repeat.after)>0);assert.equal(emails.length,2);
  assert.equal((await request({email:'other@example.test',role:'admin'})).status,400);
  assert.equal((await request({email:'other@example.test',redirectTo:'https://evil.test'})).status,400);
  assert.equal((await request({email:'bad'})).status,400);assert.equal((await request({email:'other@example.test'},'https://evil.test')).status,403);
  const missingOrigin=await fetch(origin+'/api/auth/forgot-password',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"email":"x@example.test"}'});assert.equal(missingOrigin.status,403);
  const page=await fetch(origin+'/forgot-password.html');assert.equal(page.status,200);assert.match(await page.text(),/forgotPasswordRoot/);
 }finally{await app.close();}
});
test('recovery and invitation callback purpose stay distinct while sharing password validation',()=>{
 const recovery=Page.callbackParts('https://app.test/crm/set-password.html#access_token=test&refresh_token=test&type=recovery');assert.equal(recovery.flow,'recovery');
 const invite=Page.callbackParts('https://app.test/crm/set-password.html#access_token=test&refresh_token=test&type=invite');assert.equal(invite.flow,'invite');
 assert.equal(Page.callbackParts('https://app.test/set-password.html#token_hash=test&type=recovery').type,'recovery');
 assert.throws(()=>Page.callbackParts('https://app.test/set-password.html#access_token=test&refresh_token=test&type=signup'));
 assert.ok(Page.validate('short','short'));assert.ok(Page.validate('eight-eight','mismatch'));assert.equal(Page.validate('new-valid-password','new-valid-password'),'');
});
