'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {acquireServerLock}=require('../server/runtime-lock.js');
function fixture(t){const directory=fs.mkdtempSync(path.join(os.tmpdir(),'crm-runtime-lock-'));t.after(()=>{if(!path.resolve(directory).startsWith(path.resolve(os.tmpdir())+path.sep+'crm-runtime-lock-'))throw Error('Unsafe cleanup');fs.rmSync(directory,{recursive:true,force:true});});return {directory,filename:path.join(directory,'server.lock')};}
test('recovers a legacy lock only after its owner process has exited',t=>{
  const {filename}=fixture(t),child=spawnSync(process.execPath,['-e','process.stdout.write(String(process.pid))'],{encoding:'utf8'}),pid=Number(child.stdout);
  assert.equal(child.status,0);assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});fs.writeFileSync(filename,String(pid));
  const release=acquireServerLock(filename,'http://127.0.0.1:3000');assert.equal(JSON.parse(fs.readFileSync(filename,'utf8')).pid,process.pid);release();assert.equal(fs.existsSync(filename),false);
});
test('does not remove a live owner lock and gives a useful startup message',t=>{
  const {filename}=fixture(t);fs.writeFileSync(filename,String(process.pid));assert.throws(()=>acquireServerLock(filename,'http://127.0.0.1:3000'),/127\.0\.0\.1:3000/);assert.equal(fs.readFileSync(filename,'utf8'),String(process.pid));
});
test('does not guess malformed locks or release a different owner token',t=>{
  const {filename}=fixture(t);fs.writeFileSync(filename,'broken');assert.throws(()=>acquireServerLock(filename,'http://127.0.0.1:3000'));assert.equal(fs.readFileSync(filename,'utf8'),'broken');fs.unlinkSync(filename);
  const release=acquireServerLock(filename,'http://127.0.0.1:3000'),other=JSON.stringify({pid:process.pid,token:'another-owner'});fs.writeFileSync(filename,other);release();assert.equal(fs.readFileSync(filename,'utf8'),other);
});
test('failed startup without users releases its own lock',t=>{
  const {directory,filename}=fixture(t),result=spawnSync(process.execPath,[path.join(__dirname,'../server.js')],{env:{...process.env,CRM_DATA_DIR:directory,CRM_APP_ORIGIN:'http://127.0.0.1:3000',PORT:'3000'},encoding:'utf8'});
  assert.equal(result.status,1);assert.equal(fs.existsSync(filename),false);assert.ok(fs.existsSync(path.join(directory,'crm.sqlite')));
});
