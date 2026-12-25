'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const Deployment=require('../server/deployment-config.js'),{createApplication}=require('../server/app.js');
test('production binds public PORT and refuses missing storage or unconfirmed ephemeral SQLite',()=>{
  const base={NODE_ENV:'production',PORT:'10000',RENDER_EXTERNAL_URL:'https://crm.example.com',CRM_ALLOWED_ORIGINS:'https://mphbc.github.io'};
  assert.equal(Deployment.resolve({...base,CRM_STORAGE_PROVIDER:'supabase'}).provider,'supabase');
  assert.throws(()=>Deployment.resolve(base),/explicitly/);
  assert.throws(()=>Deployment.resolve({...base,CRM_STORAGE_PROVIDER:'sqlite'}),/persistent disk/);
  const c=Deployment.resolve({...base,CRM_STORAGE_PROVIDER:'sqlite',CRM_DATA_DIR:'/var/data',CRM_SQLITE_PERSISTENT_CONFIRMED:'true'});assert.equal(c.host,'0.0.0.0');assert.equal(c.port,10000);assert.deepEqual(c.allowedOrigins,['https://mphbc.github.io']);
  for(const url of ['*','https://mphbc.github.io/installment-crm/','https://user:pass@example.com','http://example.com'])assert.throws(()=>Deployment.parseOrigin(url,'test'));
  assert.equal(Deployment.resolve({}).host,'127.0.0.1');
});
test('GitHub Pages resolves configured API root and never silently falls back to Pages or localhost',()=>{
  const ctx={location:{hostname:'mphbc.github.io',protocol:'https:'},URL};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../api-config.js'),'utf8'),ctx);
  assert.throws(()=>ctx.CRMApi.endpoint('/api/login'),/apiBaseUrl/);ctx.CRM_PUBLIC_CONFIG={apiBaseUrl:'https://crm.example.com'};
  assert.equal(ctx.CRMApi.endpoint('/api/login'),'https://crm.example.com/api/login');
  ctx.CRM_PUBLIC_CONFIG.apiBaseUrl='http://127.0.0.1:3000';assert.throws(()=>ctx.CRMApi.endpoint('/api/login'),/HTTPS/);
  ctx.CRM_PUBLIC_CONFIG.apiBaseUrl='https://crm.example.com/path';assert.throws(()=>ctx.CRMApi.endpoint('/api/login'));
  assert.throws(()=>ctx.CRMApi.endpoint('https://evil.example/api/login'));
});
test('cross-origin preflight/login/session/CSRF/roles/revocation work with memory bearer and exact origin',async()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'crm-deploy-test-')),frontend='https://mphbc.github.io';
  const app=createApplication({filename:path.join(folder,'test.sqlite'),allowedOrigins:[frontend],supabaseEnv:{}});
  await app.createAdmin('administrator','Test-only-long-password!');await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
  try{
    const preflight=await fetch(origin+'/api/login',{method:'OPTIONS',headers:{Origin:frontend,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-csrf-token,idempotency-key'}});
    assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),frontend);assert.notEqual(preflight.headers.get('access-control-allow-origin'),'*');
    assert.equal((await fetch(origin+'/api/login',{method:'OPTIONS',headers:{Origin:'https://evil.example','Access-Control-Request-Method':'POST'}})).status,403);
    const health=await(await fetch(origin+'/api/health')).json();assert.equal(health.storageProvider,'sqlite');assert.equal(health.schema,3);assert.equal(health.supabase.crudEnabled,false);
    const login=await fetch(origin+'/api/login',{method:'POST',headers:{Origin:frontend,'Content-Type':'application/json'},body:JSON.stringify({username:'administrator',password:'Test-only-long-password!'})});assert.equal(login.status,200);const data=await login.json();assert.match(data.accessToken,/^[a-f0-9]{64}$/);
    const headers={Origin:frontend,Authorization:'Bearer '+data.accessToken};
    assert.equal((await fetch(origin+'/api/state')).status,401);
    const session=await(await fetch(origin+'/api/session',{headers})).json();assert.equal(session.csrf,data.csrf);assert.equal(session.user.role,'admin');
    assert.equal((await fetch(origin+'/api/state',{headers:{...headers,Origin:'https://evil.example'}})).status,403);
    assert.equal((await fetch(origin+'/api/logout',{method:'POST',headers})).status,403);
    assert.equal((await fetch(origin+'/api/users',{method:'POST',headers:{...headers,'X-CSRF-Token':data.csrf,'Content-Type':'application/json'},body:JSON.stringify({username:'view-only',password:'Test-only-long-password!',role:'viewer'})})).status,201);
    const v=await(await fetch(origin+'/api/login',{method:'POST',headers:{Origin:frontend,'Content-Type':'application/json'},body:JSON.stringify({username:'view-only',password:'Test-only-long-password!'})})).json();
    assert.equal((await fetch(origin+'/api/users',{headers:{Origin:frontend,Authorization:'Bearer '+v.accessToken}})).status,403);
    const logout=await fetch(origin+'/api/logout',{method:'POST',headers:{...headers,'X-CSRF-Token':data.csrf}});assert.equal(logout.status,200);assert.equal((await fetch(origin+'/api/state',{headers})).status,401);
    assert.equal(app.store.state().transactions.length,0);assert.equal(app.store.state().customers.length,0);
  }finally{await app.close();fs.rmSync(folder,{recursive:true,force:true});}
});
