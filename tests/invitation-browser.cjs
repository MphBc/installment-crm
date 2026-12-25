'use strict';
// Local browser + two HTTP origins. Auth SDK transport is simulated; no emails,
// real tokens, project secrets, users or database writes are involved.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const root=path.resolve(__dirname,'..'),folder=fs.mkdtempSync(path.join(os.tmpdir(),'crm-invite-browser-'));
 let mode='normal',frontendOrigin,apiBodies=[],wrongReferrer=false;
 const fakeSDK=`(()=>{const calls=[];let weak=false;const client={auth:{async setSession(){calls.push('setSession');return {data:{}};},async verifyOtp(input){calls.push('verifyOtp');return input.token_hash==='expired'?{error:{code:'otp_expired'}}:{data:{}};},async exchangeCodeForSession(){return {error:{code:'flow_state_not_found'}};},async getUser(){return {data:{user:{id:'test-only',email:'member@example.test'}}};},async getSession(){return {data:{session:{access_token:'test-access-token'}}};},async updateUser(input){calls.push({action:'updateUser',keys:Object.keys(input)});if(weak){weak=false;return {error:{code:'weak_password'}};}return {data:{user:{}}};},async signOut(){calls.push('signOut');return {error:null};}}};globalThis.testAuth={calls,weak(){weak=true;}};globalThis.CRMSupabase={async getClient(){return client;}};})();`;
 const api=http.createServer(async(req,res)=>{
  if(req.headers.origin===frontendOrigin){res.setHeader('Access-Control-Allow-Origin',frontendOrigin);res.setHeader('Vary','Origin');}
  if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST'});res.end();return;}
  let text='';for await(const part of req)text+=part;apiBodies.push(text);
  if(/access_token|token_hash/.test(req.headers.referer||''))wrongReferrer=true;
  res.setHeader('Content-Type','application/json');
  if(req.headers.authorization!=='Bearer test-access-token'){res.writeHead(401);res.end('{}');return;}
  if(req.url==='/api/auth/password/context'){if(mode==='used'){res.writeHead(409);res.end(JSON.stringify({code:'LINK_ALREADY_USED'}));}else res.end(JSON.stringify({email:'member@example.test',minimum:8}));return;}
  if(req.url==='/api/auth/password/complete'){res.end(JSON.stringify({ok:true}));return;}
  res.writeHead(404);res.end('{}');
 });await new Promise(r=>api.listen(0,'127.0.0.1',r));const apiOrigin='http://127.0.0.1:'+api.address().port;
 const site=http.createServer((req,res)=>{
  if(/access_token|token_hash/.test(req.headers.referer||''))wrongReferrer=true;
  const relative=new URL(req.url,'http://localhost').pathname.replace(/^\/installment-crm\//,'');
  if(relative==='frontend-config.js'){res.setHeader('Content-Type','text/javascript');res.end('globalThis.CRM_PUBLIC_CONFIG={apiBaseUrl:'+JSON.stringify(apiOrigin)+'};');return;}
  if(relative==='supabase-client.js'){res.setHeader('Content-Type','text/javascript');res.end(fakeSDK);return;}
  if(relative==='index.html'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Login redirect target</title>');return;}
  const files=['set-password.html','set-password.js','set-password.css','auth-flow.css','ui-theme.css','api-config.js','supabase-config.js','index.html'];
  if(!files.includes(relative)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',relative.endsWith('.js')?'text/javascript':relative.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(fs.readFileSync(path.join(root,relative)));
 });await new Promise(r=>site.listen(0,'127.0.0.1',r));frontendOrigin='http://127.0.0.1:'+site.address().port;
 const profile=path.join(folder,'edge'),browser=spawn(process.env.CRM_BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-sandbox','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
 try{
  let port;for(let i=0;i<100;i++){await pause(100);try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break;}catch{}}
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json')).json();ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let sequence=0;const pending=new Map(),errors=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const navigate=async suffix=>{await evaluate('document.documentElement.setAttribute("data-test-old","1")');await send('Page.navigate',{url:frontendOrigin+'/installment-crm/set-password.html'+suffix});for(let i=0;i<80;i++){await pause(50);if(await evaluate('!document.documentElement.hasAttribute("data-test-old")&&document.readyState==="complete"&&document.getElementById("passwordStatus")&&document.getElementById("passwordStatus").textContent!=="กำลังตรวจสอบลิงก์…"'))return;}throw Error('Password page did not finish initialization');};
  await send('Runtime.enable');await send('Page.enable');
  await navigate('');assert.equal(await evaluate('document.getElementById("setPasswordForm").hidden'),true);console.log('PASS missing callback shows error and help');
  await navigate('#access_token=test&refresh_token=test&type=invite');
  assert.equal(await evaluate('location.hash+location.search'),'');assert.equal(await evaluate('document.getElementById("inviteEmail").readOnly'),true);
  assert.equal(await evaluate('document.getElementById("inviteEmail").value'),'member@example.test');assert.equal(await evaluate('document.getElementById("setPasswordForm").hidden'),false);
  await evaluate('document.querySelector("[data-toggle]").click()');assert.equal(await evaluate('document.getElementById("newPassword").type'),'text');await evaluate('document.querySelector("[data-toggle]").click()');
  for(const width of [1440,390]){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true);}
  await evaluate('document.getElementById("newPassword").value="valid-pass-one";document.getElementById("confirmPassword").value="valid-pass-two";document.getElementById("setPasswordForm").requestSubmit()');await pause(80);assert.equal(await evaluate('testAuth.calls.some(c=>c.action==="updateUser")'),false);
  await evaluate('testAuth.weak();document.getElementById("confirmPassword").value="valid-pass-one";document.getElementById("setPasswordForm").requestSubmit()');await pause(80);assert.equal(await evaluate('document.getElementById("passwordError").hidden'),false);
  await evaluate('document.getElementById("setPasswordForm").requestSubmit()');await pause(100);
  assert.equal(await evaluate('document.getElementById("setPasswordForm").hidden'),true);assert.equal(await evaluate('testAuth.calls.includes("signOut")'),true);
  assert.equal(await evaluate('testAuth.calls.filter(c=>c.action==="updateUser").every(c=>c.keys.length===1&&c.keys[0]==="password")'),true);
  assert.equal(await evaluate('localStorage.length+sessionStorage.length'),0);assert.ok(apiBodies.every(v=>v==='{}'));assert.equal(wrongReferrer,false);
  console.log('PASS subpath/cross-origin invite, readonly email, show/hide, mismatch, weak password, updateUser/password only, logout, scrubbed URL and no persistence; 1440/390px');
  await pause(1800);assert.equal(await evaluate('location.pathname'),'/installment-crm/index.html');console.log('PASS success redirects to login after logout');
  mode='used';await navigate('#access_token=test&refresh_token=test&type=recovery');assert.equal(await evaluate('document.getElementById("setPasswordForm").hidden'),true);console.log('PASS used link blocked by backend context');
  mode='normal';await navigate('#token_hash=expired&type=invite');assert.equal(await evaluate('document.getElementById("setPasswordForm").hidden'),true);console.log('PASS expired OTP shows controlled error');
  await navigate('#token_hash=fresh&type=recovery');assert.equal(await evaluate('testAuth.calls.includes("verifyOtp")'),true);assert.equal(await evaluate('document.getElementById("setPasswordForm").hidden'),false);console.log('PASS recovery OTP callback supports a different browser without PKCE state');
  assert.equal(await evaluate('document.getElementById("passwordTitle").textContent'),'ตั้งรหัสผ่านใหม่');
  assert.equal(await evaluate('document.getElementById("setPasswordButton").textContent'),'บันทึกรหัสผ่านใหม่');
  await evaluate('document.getElementById("newPassword").value="valid-new-password";document.getElementById("confirmPassword").value="valid-new-password";document.getElementById("setPasswordForm").requestSubmit()');await pause(100);
  assert.equal(await evaluate('document.getElementById("passwordToast").textContent'),'ตั้งรหัสผ่านใหม่สำเร็จ');
  assert.equal(await evaluate('document.getElementById("passwordToast").hidden'),false);
  assert.equal(await evaluate('testAuth.calls.includes("signOut")'),true);
  console.log('PASS shared recovery form, exact success toast, logout and no automatic Dashboard');
  assert.deepEqual(errors,[]);await send('Browser.close');
 }finally{ws?.close();browser.kill();await new Promise(r=>{api.close(r);api.closeAllConnections();});await new Promise(r=>{site.close(r);site.closeAllConnections();});await pause(300);try{fs.rmSync(folder,{recursive:true,force:true,maxRetries:10,retryDelay:100});}catch{}}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
