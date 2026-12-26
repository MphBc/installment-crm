'use strict';
const crypto=require('node:crypto'),{promisify}=require('node:util');const scrypt=promisify(crypto.scrypt);
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const scryptOptions={N:131072,r:8,p:1,maxmem:256*1024*1024};
async function passwordRecord(password){if(typeof password!=='string'||password.length<4||password.length>256)throw Error('รหัสผ่านต้องยาว 4–256 ตัวอักษร');const salt=crypto.randomBytes(24).toString('hex');return {salt,password_hash:'scrypt$131072$8$1$'+Buffer.from(await scrypt(password,salt,64,scryptOptions)).toString('hex')};}
async function verifyPassword(password,user){if(typeof password!=='string'||password.length>256)return false;const encoded=user?.password_hash?.match(/^scrypt\$131072\$8\$1\$([a-f0-9]{128})$/),computed=await scrypt(password,user?.salt||'unknown-account',64,scryptOptions);return !!encoded&&crypto.timingSafeEqual(Buffer.from(encoded[1],'hex'),computed);}
const publicUser=u=>({id:u.id,username:u.username,role:u.role,permissions:(permissions[u.role]||[]).filter(permission=>has(u,permission))});
const permissions={admin:['read','payments','discount','waiver','edit','delete','policy','terms','catalog','users','backup','financials'],manager:['read','payments','discount','waiver','edit','delete','financials'],cashier:['read','payments'],viewer:['read']};
function has(user,permission){return !!user&&!user.disabled&&permissions[user.role]?.includes(permission);}
module.exports={hash,passwordRecord,verifyPassword,publicUser,has};
