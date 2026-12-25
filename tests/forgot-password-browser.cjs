'use strict';
// Actual application DOM and HTTP/CORS, with simulated Auth delivery only.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),assert=require('node:assert/strict'),{createApplication}=require('../server/app.js'),{message}=require('../server/password-reset.js');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'crm-forgot-browser-'));let api,deliveries=0,ws,browser;
 const frontend=http.createServer(async(req,res)=>{
  const relative=req.url.replace(/^\/installment-crm\//,'/');
  if(relative==='/frontend-config.js'){res.setHeader('Content-Type','application/javascript');res.end('globalThis.CRM_PUBLIC_CONFIG={apiBaseUrl:'+JSON.stringify(api)+'};');return;}
  try{const r=await fetch(api+(relative==='/'?'/index.html':relative));res.writeHead(r.status,{'Content-Type':r.headers.get('content-type')||'text/plain'});res.end(Buffer.from(await r.arrayBuffer()));}catch{res.writeHead(500);res.end();}
 });await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+frontend.address().port;
 const provider={context:()=>null,flush:async()=>null,close(){},store:{},auth:{async verify(){throw Object.assign(Error('Login required'),{status:401});},async requestPasswordReset(){deliveries++;await pause(100);return {ok:true,message};}}};
 const app=createApplication({supabaseRuntime:provider,supabaseEnv:{},allowedOrigins:[origin]});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));api='http://127.0.0.1:'+app.server.address().port;app.setOrigin(api);
 const profile=path.join(dir,'edge');browser=spawn(process.env.CRM_BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-sandbox','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
 try{
  let port;for(let i=0;i<100;i++){await pause(100);try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break;}catch{}}
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json')).json();ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let serial=0;const pending=new Map(),errors=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const until=async expression=>{for(let i=0;i<100;i++){await pause(50);if(await evaluate(expression))return;}throw Error('Browser condition timed out');};
  const navigate=async page=>{await send('Page.navigate',{url:origin+'/installment-crm/'+page});await until('document.readyState==="complete"');};
  await send('Runtime.enable');await send('Page.enable');await navigate('');await until('typeof crmBackend!=="undefined"&&!document.getElementById("backendLogin").hidden');
  for(const width of [1440,390]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
   assert.equal(await evaluate('(()=>{const b=el("backendLoginButton").getBoundingClientRect(),a=el("backendForgotLink").getBoundingClientRect();return a.top>=b.bottom&&Math.abs((a.left+a.width/2)-(b.left+b.width/2))<2&&a.right<=innerWidth&&a.left>=0})()'),true);
  }
  console.log('PASS centered small forgot link below Login, desktop 1440/mobile 390');
  await evaluate('el("backendUsername").value="known@example.test";el("backendForgotLink").click()');assert.equal(await evaluate('document.getElementById("forgotPasswordEmail").value'),'known@example.test');
  assert.equal(await evaluate('document.querySelector("#backendLogin > form").hidden'),true);await evaluate('document.getElementById("forgotPasswordBack").click()');assert.equal(await evaluate('document.querySelector("#backendLogin > form").hidden'),false);
  await evaluate('el("backendForgotLink").click();document.getElementById("forgotPasswordForm").requestSubmit();document.getElementById("forgotPasswordForm").requestSubmit()');
  assert.equal(await evaluate('document.getElementById("forgotPasswordSubmit").disabled'),true);await until('!document.getElementById("forgotPasswordStatus").hidden');assert.equal(deliveries,1);
  assert.equal(await evaluate('document.getElementById("forgotPasswordStatus").textContent'),message);assert.equal(await evaluate('crmBackend.authenticated'),false);console.log('PASS prefills email/back/loading/double-submit guard/generic result, no CRM login');
  await navigate('forgot-password.html');await until('!!document.getElementById("forgotPasswordForm")');
  await evaluate('document.getElementById("forgotPasswordEmail").value="known@example.test";document.getElementById("forgotPasswordForm").requestSubmit()');await until('!document.getElementById("forgotPasswordError").hidden');assert.equal(deliveries,1);assert.equal(await evaluate('document.getElementById("forgotPasswordSubmit").disabled'),true);console.log('PASS new page cannot bypass backend per-email cooldown');
  await navigate('forgot-password.html?test=unknown');await until('!!document.getElementById("forgotPasswordForm")');
  await evaluate('document.getElementById("forgotPasswordEmail").value="unknown@example.test";document.getElementById("forgotPasswordForm").requestSubmit()');await until('!document.getElementById("forgotPasswordStatus").hidden');assert.equal(await evaluate('document.getElementById("forgotPasswordStatus").textContent'),message);assert.equal(deliveries,2);
  assert.equal(await evaluate('localStorage.length+sessionStorage.length'),0);assert.deepEqual(errors,[]);console.log('PASS standalone GitHub-style subpath/cross-origin request, same unknown result and no browser credential storage');await send('Browser.close');
 }finally{ws?.close();browser?.kill();await app.close();await new Promise(r=>{frontend.close(r);frontend.closeAllConnections();});await pause(300);try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});}catch{}}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
