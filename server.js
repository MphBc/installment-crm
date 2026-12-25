'use strict';
const fs=require('node:fs'),path=require('node:path'),{createApplication}=require('./server/app.js');
const dataDirectory=path.resolve(process.env.CRM_DATA_DIR||path.join(__dirname,'data')),filename=path.join(dataDirectory,'crm.sqlite'),lock=path.join(dataDirectory,'server.lock');
const {acquireServerLock}=require('./server/runtime-lock.js');
async function main(){
  const command=process.argv[2]||'start';
  // Validate hosting/provider configuration before touching the SQLite directory.
  const deployment=['backup','restore'].includes(command)?null:require('./server/deployment-config.js').resolve();
  if((deployment?.provider||process.env.CRM_STORAGE_PROVIDER)==='supabase'){
    if(command!=='start')throw Error('Supabase mode supports start only. Use Supabase Auth for administrators; SQLite maintenance remains offline and explicit.');
    const app=createApplication({origin:deployment.origin,allowedOrigins:deployment.allowedOrigins,storageProvider:'supabase'});
    try{await app.ready();}catch(error){await app.close();throw error;}
    let stopping=false;const stop=async()=>{if(stopping)return;stopping=true;await app.close();};
    process.on('SIGINT',()=>stop().then(()=>process.exit(0)));process.on('SIGTERM',()=>stop().then(()=>process.exit(0)));
    app.server.on('error',error=>{console.error(error.message);stop().finally(()=>{process.exitCode=1;});});
    app.server.listen(deployment.port,deployment.host,()=>console.log('Installment CRM: '+deployment.origin+' (storage: supabase)'));return;
  }
  fs.mkdirSync(dataDirectory,{recursive:true});
  const {DatabaseSync,backup}=require('node:sqlite');
  if(command==='backup'){
    if(!fs.existsSync(filename))throw Error('ยังไม่มีฐานข้อมูลสำหรับ Backup');
    const target=path.resolve(process.argv[3]||path.join(dataDirectory,'backup-'+Date.now()+'.sqlite'));if(target===filename||fs.existsSync(target))throw Error('ไฟล์ Backup ต้องเป็นไฟล์ใหม่');
    const db=new DatabaseSync(filename);try{await backup(db,target);}finally{db.close();}console.log('Backup สำเร็จ:',target);return;
  }
  if(command==='restore'){
    if(fs.existsSync(lock))throw Error('ต้องหยุด Server และตรวจ lock file ก่อน Restore');
    const source=path.resolve(process.argv[3]||'');if(source===filename||!fs.statSync(source).isFile())throw Error('กรุณาระบุไฟล์ Backup');
    const temporary=filename+'.restore.tmp';if(fs.existsSync(temporary))throw Error('มีไฟล์ Restore ชั่วคราวเดิม กรุณาตรวจสอบก่อน');
    const check=new DatabaseSync(source,{readOnly:true});try{if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||![1,2,3].includes(check.prepare('SELECT MAX(version) AS v FROM schema_migrations').get().v))throw Error('Backup เสียหายหรือ schema ไม่ตรง');await backup(check,temporary);}finally{check.close();}
    const restored=new DatabaseSync(temporary);try{restored.prepare('DELETE FROM sessions').run();}finally{restored.close();}
    const archive=filename+'.before-restore-'+Date.now();
    if(fs.existsSync(filename))fs.renameSync(filename,archive);
    for(const suffix of ['-wal','-shm'])if(fs.existsSync(filename+suffix))fs.renameSync(filename+suffix,archive+suffix);
    fs.renameSync(temporary,filename);console.log('Restore สำเร็จ เก็บฐานข้อมูลเดิมเป็น .before-restore-* แล้ว');return;
  }
  const {port,origin}=deployment;
  if(!Number.isSafeInteger(port)||port<1||port>65535)throw Error('PORT ต้องอยู่ระหว่าง 1–65535');
  if(!['http:','https:'].includes(new URL(origin).protocol))throw Error('CRM_APP_ORIGIN ไม่ถูกต้อง');
  if(new URL(origin).protocol==='http:'&&!['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname))throw Error('การใช้งานผ่านเครือข่ายต้องใช้ HTTPS');
  const releaseLock=command==='start'?acquireServerLock(lock,origin):()=>{};
  let app;try{app=createApplication({filename,origin,allowedOrigins:deployment.allowedOrigins});}catch(error){releaseLock();throw error;}
  if(command==='init-admin'){
    try{await app.createAdmin(process.env.CRM_ADMIN_USERNAME,process.env.CRM_ADMIN_PASSWORD);console.log('สร้างผู้ดูแลแล้ว');}finally{app.store.close();}return;
  }
  if(command!=='start'){app.store.close();throw Error('ใช้ start, init-admin, backup หรือ restore');}
  if(!app.store.db.prepare('SELECT id FROM users LIMIT 1').get()){app.store.close();releaseLock();throw Error('ยังไม่มีผู้ดูแล ตั้ง CRM_ADMIN_USERNAME/CRM_ADMIN_PASSWORD แล้วรัน node server.js init-admin ก่อน');}
  let stopping=false;const stop=async()=>{if(stopping)return;stopping=true;try{await app.close();}finally{releaseLock();}process.exit(0);};
  process.on('SIGINT',stop);process.on('SIGTERM',stop);app.server.on('error',async error=>{console.error(error.message);try{await app.close();}finally{releaseLock();}process.exitCode=1;});
  app.server.listen(port,deployment.host,()=>console.log(`Installment CRM: ${origin} (storage: ${deployment.provider})`));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
