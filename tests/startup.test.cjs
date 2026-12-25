'use strict';
// Real server.js child processes / HTTP; Supabase transport is simulated.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn,spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function environment(folder,extra={}){
 const env={...process.env};
 for(const key of Object.keys(env))if(/^(CRM_|SUPABASE_|RENDER|NODE_ENV$|NODE_OPTIONS$|PORT$|HOST$)/.test(key))delete env[key];
 return {...env,NODE_ENV:'production',RENDER:'true',RENDER_EXTERNAL_URL:'https://crm.example.test',CRM_DATA_DIR:path.join(folder,'no-sqlite'),...extra};
}
function fixture(){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'crm-startup-')),preload=path.join(folder,'transport.cjs');
 fs.writeFileSync(preload,`const Module=require('node:module'),load=Module._load;
Module._load=function(name,...args){
 if(name==='node:sqlite')throw Error('UNEXPECTED_SQLITE_LOAD');
 if(name==='@supabase/supabase-js')return {createClient:()=>({removeAllChannels(){},rpc:async name=>{
  if(name!=='crm_backend_health')throw Error('Unexpected RPC');
  return process.env.TEST_HEALTH_FAIL==='true'?{error:{code:'NETWORK'}}:{data:{version:1,database:'ok'},error:null};
 }})};
 return load.call(this,name,...args);
};`);
 return {folder,preload,clean(){fs.rmSync(folder,{recursive:true,force:true});}};
}
const supabase={CRM_STORAGE_PROVIDER:'supabase',SUPABASE_URL:'https://test-project.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_only',SUPABASE_SECRET_KEY:'sb_secret_fake_test_only',CRM_SUPABASE_RPC_REVIEWED:'true',CRM_PASSWORD_REDIRECT_URL:'https://mphbc.github.io/installment-crm/set-password.html'};
test('production startup rejects invalid configuration before SQLite and never prints credentials',()=>{
 const f=fixture();try{
  const cases=[
   [{},/CRM_STORAGE_PROVIDER/],
   [{NODE_ENV:''},/NODE_ENV=production/],
   [{CRM_STORAGE_PROVIDER:'unknown'},/CRM_STORAGE_PROVIDER/],
   [{CRM_STORAGE_PROVIDER:'sqlite'},/persistent disk/],
   [{CRM_STORAGE_PROVIDER:'supabase'},/SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY/],
   [{...supabase,CRM_SUPABASE_RPC_REVIEWED:'false'},/CRM_SUPABASE_RPC_REVIEWED/],
   [{...supabase,CRM_PASSWORD_REDIRECT_URL:''},/CRM_PASSWORD_REDIRECT_URL/],
   [{...supabase,TEST_HEALTH_FAIL:'true'},/Supabase/]
  ];
  for(const [extra,expected] of cases){
   const run=spawnSync(process.execPath,['--require',f.preload,'server.js'],{cwd:root,env:environment(f.folder,extra),encoding:'utf8',timeout:10000});
   assert.equal(run.error,undefined);assert.equal(run.status,1);assert.match(run.stderr,expected);
   assert.doesNotMatch(run.stderr,/UNEXPECTED_SQLITE_LOAD|init-admin|sb_secret_fake_test_only|sb_publishable_test_only/);
   assert.equal(fs.existsSync(path.join(f.folder,'no-sqlite')),false);
  }
  const run=spawnSync(process.execPath,['--require',f.preload,'server.js','init-admin'],{cwd:root,env:environment(f.folder,supabase),encoding:'utf8',timeout:10000});
  assert.equal(run.status,1);assert.match(run.stderr,/Use Supabase Auth/);assert.equal(fs.existsSync(path.join(f.folder,'no-sqlite')),false);
 }finally{f.clean();}
});
test('production Supabase server starts on PORT and serves health without SQLite admin initialization',async()=>{
 const f=fixture(),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const child=spawn(process.execPath,['--require',f.preload,'server.js'],{cwd:root,env:environment(f.folder,{...supabase,PORT:String(port),CRM_ALLOWED_ORIGINS:'https://mphbc.github.io'}),stdio:['ignore','pipe','pipe']});
 let output='',errors='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>errors+=d);
 try{
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>finish(Error('Startup timed out')),10000);
   const check=()=>{if(output.includes('(storage: supabase)'))finish();};
   const ended=code=>finish(Error('Unexpected startup exit '+code+': '+errors));
   function finish(error){clearTimeout(timeout);child.stdout.off('data',check);child.off('exit',ended);error?reject(error):resolve();}
   child.stdout.on('data',check);child.once('exit',ended);check();
  });
  const response=await new Promise((resolve,reject)=>{
   require('node:http').get({hostname:'127.0.0.1',port,path:'/api/health',headers:{Host:'crm.example.test',Origin:'https://mphbc.github.io'}},res=>{
    let body='';res.on('data',d=>body+=d);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
   }).on('error',reject);
  });
  assert.equal(response.status,200);assert.equal(response.headers['access-control-allow-origin'],'https://mphbc.github.io');
  const health=JSON.parse(response.body);assert.equal(health.storageProvider,'supabase');assert.equal(health.database,'ok');assert.equal(health.authProvider,'supabase');assert.equal(health.rpcVersion,1);
  assert.equal(fs.existsSync(path.join(f.folder,'no-sqlite')),false);assert.doesNotMatch(output+errors,/UNEXPECTED_SQLITE_LOAD|init-admin|sb_secret_fake_test_only/);
 }finally{if(child.exitCode===null){const ended=new Promise(r=>child.once('exit',r));child.kill();await ended;}f.clean();}
});
