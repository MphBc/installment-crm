'use strict';
// Offline database rotation. Old financial/audit history remains in full backups.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{DatabaseSync,backup}=require('node:sqlite'),{openDatabase}=require('../server/database.js'),{acquireServerLock}=require('../server/runtime-lock.js');
async function resetBusinessData({dataDirectory,confirmed=false,now=new Date().toISOString()}={}){
  if(!confirmed)throw Error('ต้องระบุ --confirm-reset เพื่อยืนยันการล้างข้อมูลธุรกิจ');
  const directory=fs.realpathSync(path.resolve(dataDirectory||path.join(__dirname,'../data'))),filename=path.join(directory,'crm.sqlite');if(!fs.existsSync(filename)||fs.realpathSync(filename)!==filename)throw Error('ไม่พบฐานข้อมูล หรือเส้นทางฐานข้อมูลไม่ตรงกับโฟลเดอร์ที่ระบุ');
  const release=acquireServerLock(path.join(directory,'server.lock'),'http://127.0.0.1:3000');let source,staged;
  const suffix=now.replace(/[:.]/g,'-')+'-'+crypto.randomBytes(4).toString('hex'),backupPath=path.join(directory,'backup-before-clean-'+suffix+'.sqlite'),archivePath=path.join(directory,'crm-before-clean-'+suffix+'.sqlite'),stagePath=path.join(directory,'crm-reset-'+suffix+'.sqlite');
  const moved=[];let installed=false;
  try{
    source=new DatabaseSync(filename,{readOnly:true});const users=source.prepare('SELECT * FROM users ORDER BY id').all(),actor=users.find(u=>u.role==='admin'&&!u.disabled);if(!actor)throw Error('ต้องมีผู้ดูแลที่ยังใช้งานได้ จึงจะล้างโดยคงบัญชีเดิมได้');
    const tables=['products','customers','contracts','transactions','overdue_overrides','interest_policies'],counts=Object.fromEntries(tables.map(table=>[table,source.prepare('SELECT count(*) n FROM '+table).get().n])),revision=JSON.parse(source.prepare("SELECT data_json FROM settings WHERE id='revision'").get()?.data_json||'0');
    await backup(source,backupPath);const checked=new DatabaseSync(backupPath,{readOnly:true});try{if(checked.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup ไม่ผ่านการตรวจสอบ');}finally{checked.close();}
    staged=openDatabase(stagePath,{now,clock:()=>now});staged.atomic(()=>{const keys=['id','username','password_hash','salt','role','disabled','created_at'];for(const u of users)staged.db.prepare('INSERT INTO users('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').run(...keys.map(k=>u[k]));staged.setSetting('revision',revision+1);staged.audit('business.reset','business',counts,{products:0,customers:0,contracts:0,transactions:0,overdue_overrides:0,backup:backupPath},actor,now);});
    if(JSON.stringify(staged.db.prepare('SELECT * FROM users ORDER BY id').all())!==JSON.stringify(users))throw Error('บัญชีผู้ใช้ไม่ตรงกับข้อมูลเดิม');if(staged.db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('ฐานใหม่ไม่ผ่านการตรวจสอบ');
    staged.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');staged.close();staged=null;source.close();source=null;
    for(const tail of ['','-wal','-shm'])if(fs.existsSync(filename+tail)){fs.renameSync(filename+tail,archivePath+tail);moved.push(tail);}
    fs.renameSync(stagePath,filename);installed=true;
    return {backup:backupPath,archive:archivePath,usersPreserved:users.length,before:counts,after:{products:0,customers:0,contracts:0,transactions:0,overdue_overrides:0}};
  }catch(error){if(!installed)for(const tail of moved.reverse())if(fs.existsSync(archivePath+tail)&&!fs.existsSync(filename+tail))fs.renameSync(archivePath+tail,filename+tail);throw error;}
  finally{source?.close();staged?.close();release();}
}
module.exports={resetBusinessData};if(require.main===module)resetBusinessData({dataDirectory:process.env.CRM_DATA_DIR,confirmed:process.argv.includes('--confirm-reset')}).then(result=>console.log(JSON.stringify(result,null,2))).catch(error=>{console.error(error.message);process.exitCode=1;});
