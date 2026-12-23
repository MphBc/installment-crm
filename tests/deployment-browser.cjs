// Cross-origin browser integration, with two local origins and disposable SQLite.
// This verifies transport only; it is not proof of a Supabase CRUD migration.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),{createApplication}=require('../server/app.js');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'crm-cross-browser-')),root=path.resolve(__dirname,'..');
  const app=createApplication({filename:path.join(dir,'test.sqlite'),supabaseEnv:{}});await app.createAdmin('administrator','Test-only-long-password!');await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const api='http://127.0.0.1:'+app.server.address().port;app.setOrigin(api);
  const frontend=http.createServer(async(req,res)=>{
    const relative=req.url.replace(/^\/installment-crm\//,'/');
    if(relative==='/frontend-config.js'){res.setHeader('Content-Type','application/javascript');res.end('globalThis.CRM_PUBLIC_CONFIG={apiBaseUrl:'+JSON.stringify(api)+'};');return;}
    try{const r=await fetch(api+(relative==='/'?'/index.html':relative));res.writeHead(r.status,{'Content-Type':r.headers.get('content-type')||'text/plain'});res.end(Buffer.from(await r.arrayBuffer()));}catch{res.writeHead(500);res.end();}
  });
  await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+frontend.address().port;
  // Recreate the same backend instance with its explicit frontend allowlist.
  await app.close();
  const backend=createApplication({filename:path.join(dir,'test.sqlite'),origin:api,allowedOrigins:[origin],supabaseEnv:{}});await new Promise(r=>backend.server.listen(new URL(api).port,'127.0.0.1',r));
  const profile=path.join(dir,'edge'),browser=spawn(process.env.CRM_BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-sandbox','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
  try{
    let port;for(let i=0;i<100;i++){await pause(100);try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break;}catch{}}
    const pages=await(await fetch('http://127.0.0.1:'+port+'/json')).json();ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
    let serial=0;const pending=new Map(),errors=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);};
    const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
    await send('Runtime.enable');await send('Page.enable');await send('Page.navigate',{url:origin+'/installment-crm/'});
    for(let i=0;i<100;i++){await pause(100);if(await evaluate('typeof crmBackend!=="undefined"&&!el("backendLogin").hidden'))break;}
    console.log(await evaluate(`(async()=>{if(customers.length||contracts.length||transactions.length||products.length)throw Error('HTTP mock data exposed');el('backendUsername').value='administrator';el('backendPassword').value='Test-only-long-password!';await backendLogin({preventDefault(){}});if(!crmBackend.authenticated||crmBackend.token.length!==64)throw Error('Cross-origin login '+el('backendLoginError').textContent);const state=await backendRequest('/api/state');if(state.state.customers.length)throw Error('Unexpected data');const session=await backendRequest('/api/session');if(session.csrf!==crmBackend.csrf)throw Error('Bearer/CSRF mismatch');if(Object.keys(localStorage).some(k=>/token|session/i.test(k)))throw Error('Auth persisted in localStorage');await backendRequest('/api/logout',{method:'POST',body:{}});let denied=false;try{await backendRequest('/api/state');}catch(e){denied=e.status===401;}if(!denied||crmBackend.authenticated||crmBackend.token)throw Error('Revocation/login reset');return 'PASS real browser subpath + cross-origin preflight/login/bearer/session/CSRF/state/logout, zero HTTP mocks and no token persistence';})()`));
    if(errors.length)throw Error(errors.join('\n'));await send('Browser.close');
  }finally{ws?.close();browser.kill();await backend.close();await new Promise(r=>{frontend.close(r);frontend.closeAllConnections();});await pause(400);try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200});}catch{console.error('Temporary browser files remain: '+dir);}}
})().catch(error=>{console.error(error);process.exitCode=1;});
