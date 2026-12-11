'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
function acquireServerLock(filename,origin){
  const record=JSON.stringify({pid:process.pid,token:crypto.randomUUID(),origin});
  for(let attempt=0;attempt<3;attempt++){
    try{
      const descriptor=fs.openSync(filename,'wx');
      try{fs.writeFileSync(descriptor,record);}finally{fs.closeSync(descriptor);}
      return ()=>{try{if(fs.readFileSync(filename,'utf8')===record)fs.unlinkSync(filename);}catch(error){if(error.code!=='ENOENT')throw error;}};
    }catch(error){
      if(error.code!=='EEXIST')throw error;
      let previous;
      try{previous=fs.readFileSync(filename,'utf8');}catch(readError){if(readError.code==='ENOENT')continue;throw readError;}
      let owner;try{const parsed=JSON.parse(previous);owner=typeof parsed==='number'?parsed:parsed?.pid;}catch{}
      if(!Number.isSafeInteger(owner)||owner<=0)throw Error('ไฟล์ server.lock ไม่สมบูรณ์ กรุณาตรวจว่าไม่มี Server ทำงานก่อนนำไฟล์ล็อกออก');
      try{process.kill(owner,0);throw Error(`Server ยังทำงานอยู่ (PID ${owner}) เปิด ${origin} ได้เลย ไม่ต้องรันซ้ำ`);}
      catch(ownerError){
        if(ownerError.code!=='ESRCH')throw ownerError;
        // Recover only a dead owner's unchanged lock, never a running or unknown process.
        try{if(fs.readFileSync(filename,'utf8')===previous)fs.unlinkSync(filename);}catch(removeError){if(removeError.code!=='ENOENT')throw removeError;}
      }
    }
  }
  throw Error('มี Server อื่นกำลังเริ่มทำงาน กรุณาลองใหม่');
}
module.exports={acquireServerLock};
