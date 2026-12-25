'use strict';
const crypto=require('node:crypto');
const message='หากอีเมลนี้ลงทะเบียนไว้ในระบบ คุณจะได้รับลิงก์สำหรับตั้งรหัสผ่านใหม่';
function normalizeEmail(value){if(typeof value!=='string'||value.length>254)return null;const email=value.trim().toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null;}
class PasswordResetLimiter{
 constructor({clock=Date.now,windowMs=15*60000,ipLimit=5,cooldownMs=60000,maxKeys=10000}={}){Object.assign(this,{clock,windowMs,ipLimit,cooldownMs,maxKeys});this.entries=new Map();}
 consume(ip,email){
  const now=this.clock();for(const [key,r] of this.entries)if(r.until<=now)this.entries.delete(key);
  const digest=value=>crypto.createHash('sha256').update(value).digest('hex'),ik='ip:'+digest(String(ip||'unknown')),ek='email:'+digest(email),a=this.entries.get(ik),b=this.entries.get(ek);
  if(a?.count>=this.ipLimit)return Math.max(1,Math.ceil((a.until-now)/1000));
  if(b)return Math.max(1,Math.ceil((b.until-now)/1000));
  if(this.entries.size+Number(!a)+1>this.maxKeys)return 60;
  this.entries.set(ik,{count:(a?.count||0)+1,until:a?.until||now+this.windowMs});this.entries.set(ek,{count:1,until:now+this.cooldownMs});return 0;
 }
}
module.exports={message,normalizeEmail,PasswordResetLimiter};
