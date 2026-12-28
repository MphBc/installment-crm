'use strict';
const crypto=require('node:crypto'),Auth=require('./auth.js'),F=require('./finance.js');
function remoteError(error){const code=error?.code;
 if(code==='42501'&&['Session revoked','Revoked session','Session owner mismatch','Unregistered, expired or revoked session','Unregistered session','Legacy session requires login','Session expired'].includes(error.message))return Object.assign(Error('Session หมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่'),{status:401,code:'SESSION_INVALID'});
 if(['PGRST202','42883'].includes(code))return Object.assign(Error('Supabase RPC ยังไม่ได้ติดตั้ง กรุณาตรวจ SQL สำหรับ Review'),{status:503,code:'RPC_NOT_INSTALLED'});if(['40001','23505','55P03','STALE_STATE','IDEMPOTENCY_CONFLICT'].includes(code))return Object.assign(Error('ข้อมูลเปลี่ยนแปลงหรือคำขอซ้ำ กรุณาโหลดข้อมูลล่าสุด'),{status:409,code:code==='40001'?'STALE_STATE':code});return Object.assign(Error('Supabase ไม่สามารถทำรายการได้ ไม่มีการบันทึกลงฐานอื่นแทน'),{status:code==='42501'?403:503,code:code||'SUPABASE_UNAVAILABLE'});}
async function result(promise){let value;try{value=await promise;}catch{throw remoteError();}if(value.error)throw remoteError(value.error);return value.data;}
class SupabaseAuth{
 constructor(publicClient,serverClient,{clock=()=>new Date().toISOString(),invitation=require('./invitation-config.js').resolve()}={}){this.publicClient=publicClient;this.serverClient=serverClient;this.clock=clock;this.invitation=invitation;this.refreshFlights=new Map();}
 async rpc(name,args){return result(this.serverClient.rpc(name,args));}
 async sessionPolicy(actor,action){
  let state;try{state=await this.rpc('crm_backend_session',{p_actor:actor.id,p_session:actor.sessionId,p_expires_at:new Date(actor.expiresAt*1000).toISOString(),p_action:action});}
  catch(error){if(error.code==='42501')F.fail('Session หมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่',401);throw error;}
  if(state?.policy_version!==2)F.fail('ต้อง Review และติดตั้ง SQL 11_session_policy.sql ก่อนใช้ Session Persistence',503,{code:'SESSION_POLICY_REQUIRED'});
  return state;
 }
 async sendPasswordRecovery(email){return this.publicClient.auth.resetPasswordForEmail(email,{redirectTo:this.invitation.redirectTo});}
 async requestPasswordReset(email){
  // Never query account/profile existence here. Every valid address has the same
  // public result, including Auth errors, provider throttles and unknown users.
  try{await this.sendPasswordRecovery(email);}catch{}
  return {ok:true,message:require('./password-reset.js').message};
 }
 async verify(token,{registered=true,passwordSetup=false,allowCompleted=false}={}){
  if(typeof token!=='string'||token.length>16000||token.split('.').length!==3)F.fail('กรุณาเข้าสู่ระบบด้วย Supabase',401);
  let auth;try{auth=await this.publicClient.auth.getUser(token);}catch{throw remoteError();}
  if(auth.error){if(!auth.error.status||auth.error.status>=500||auth.error.status===429){if(auth.error.code!=='invalid')throw remoteError();}F.fail('Session หมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่',401);}
  if(!auth.data?.user)F.fail('Session หมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่',401);
  let claims;try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));}catch{F.fail('Session ไม่ถูกต้อง',401);}
  if(claims.sub!==auth.data.user.id||!Number.isSafeInteger(claims.exp)||claims.exp*1000<=Date.parse(this.clock())||!claims.session_id)F.fail('Session หมดอายุหรือไม่ถูกต้อง',401);
  const profile=await result(this.serverClient.from('profiles').select('id,display_name,role,is_active,created_at').eq('id',auth.data.user.id).maybeSingle());
  if(!profile||profile.is_active!==true||!['admin','manager','cashier','viewer'].includes(profile.role))F.fail('บัญชีไม่มี Profile ที่เปิดใช้งานหรือไม่มีสิทธิ์ในระบบ',403,{code:'ACCOUNT_DISABLED'});
  const actor={id:profile.id,username:auth.data.user.email||profile.display_name||profile.id,role:profile.role,disabled:0,accessToken:token,sessionId:claims.session_id,expiresAt:claims.exp,csrf_hash:Auth.hash(Auth.hash(token+'|csrf'))};
  const state=await this.rpc('crm_backend_password_state',{p_actor:actor.id,p_session:actor.sessionId,p_action:'read'});
  if(!passwordSetup&&state?.ready!==true)F.fail('กรุณาตั้งรหัสผ่านจากอีเมลเชิญก่อนเข้าใช้งาน',403,{code:'PASSWORD_SETUP_REQUIRED'});
  if(passwordSetup&&state.completed&&!allowCompleted)F.fail('ลิงก์นี้ตั้งรหัสผ่านเสร็จแล้ว กรุณาเข้าสู่ระบบหรือขอลิงก์ใหม่',409,{code:'LINK_ALREADY_USED'});
  if(registered){const record=await result(this.serverClient.from('app_settings').select('value').eq('key','crm.internal/session/'+claims.session_id).maybeSingle());if(!require('./session-policy.js').valid(record?.value,actor,Date.parse(this.clock())))F.fail('Session หมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่',401);await this.sessionPolicy(actor,'touch');}
  return actor;
 }
 async passwordContext(token){const actor=await this.verify(token,{registered:false,passwordSetup:true});return {email:actor.username,minimum:this.invitation.minimum};}
 async completePassword(token){
  const actor=await this.verify(token,{registered:false,passwordSetup:true,allowCompleted:true});
  await this.rpc('crm_backend_password_state',{p_actor:actor.id,p_session:actor.sessionId,p_action:'complete'});
  const signedOut=await this.serverClient.auth.admin.signOut(actor.accessToken,'global');
  if(signedOut.error)throw Object.assign(Error('ตั้งรหัสผ่านแล้ว แต่ Logout ยังไม่สำเร็จ กรุณาลองยืนยันอีกครั้ง'),{status:503,code:'PASSWORD_LOGOUT_PENDING'});
  return {ok:true};
 }
 async login(username,password,{refresh=false}={}){
  let response;
  if(refresh&&(typeof password!=='string'||!password))F.fail('กรุณาเข้าสู่ระบบใหม่',401);
  try{
    if(refresh){const key=Auth.hash(password);if(!this.refreshFlights.has(key))this.refreshFlights.set(key,this.publicClient.auth.refreshSession({refresh_token:password}));try{response=await this.refreshFlights.get(key);}finally{this.refreshFlights.delete(key);}}
    else response=await this.publicClient.auth.signInWithPassword({email:String(username||'').trim(),password});
  }catch{throw remoteError();}
  if(response.error?.status>=500||response.error?.status===429||response.error?.name==='AuthRetryableFetchError')throw remoteError();
  if(response.error||!response.data?.session)F.fail(refresh?'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่':'อีเมลหรือรหัสผ่าน Supabase ไม่ถูกต้อง',401);
  const session=response.data.session,actor=await this.verify(session.access_token,{registered:false});
  await this.sessionPolicy(actor,refresh?'refresh':'register');
  return {actor,credentials:{accessToken:session.access_token,refreshToken:session.refresh_token,expiresAt:actor.expiresAt,csrf:Auth.hash(session.access_token+'|csrf'),authProvider:'supabase'}};
 }
 async logout(actor){await this.rpc('crm_backend_session',{p_actor:actor.id,p_session:actor.sessionId,p_expires_at:new Date(actor.expiresAt*1000).toISOString(),p_action:'revoke'});const response=await this.serverClient.auth.admin.signOut(actor.accessToken,'local');if(response.error)throw remoteError(response.error);}
 async createUser(input,actor){
  if(!Auth.has(actor,'users'))F.fail('ไม่มีสิทธิ์จัดการผู้ใช้',403);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.username||'')||!['admin','manager','cashier','viewer'].includes(input.role))F.fail('ใช้ Email จริงของ Supabase และบทบาทที่ระบบรองรับ');
  if(input.password!=null)F.fail('ให้ผู้ใช้งานตั้งรหัสผ่านจากอีเมลเชิญเอง');
  const response=await this.serverClient.auth.admin.inviteUserByEmail(input.username,{redirectTo:this.invitation.redirectTo});
  if(response.error)throw remoteError(response.error);
  try{await this.rpc('crm_backend_profile',{p_actor:actor.id,p_session:actor.sessionId,p_id:response.data.user.id,p_role:input.role,p_active:true,p_name:input.username});}
  catch{throw Object.assign(Error('สร้าง Auth User แล้วแต่ Profile ยังไม่สำเร็จ บัญชียังเข้าระบบไม่ได้ ให้ผู้ดูแลตรวจ Profile ก่อนลองสร้างซ้ำ'),{status:409,code:'USER_PROFILE_PENDING'});}
  return {id:response.data.user.id,delivery:'invitation'};
 }
 async resendInvitation(id,actor){
  if(!Auth.has(actor,'users'))F.fail('ไม่มีสิทธิ์จัดการผู้ใช้',403);
  const profile=await result(this.serverClient.from('profiles').select('id,role,is_active,display_name').eq('id',id).maybeSingle());if(!profile||!profile.is_active)F.fail('ไม่พบบัญชีที่เปิดใช้งาน',404);
  const response=await this.serverClient.auth.admin.getUserById(id);if(response.error)throw remoteError(response.error);
  const user=response.data?.user;if(!user?.email)F.fail('ไม่พบอีเมลผู้ใช้งาน',404);
  const recovery=!!user.email_confirmed_at;
  const sent=recovery?await this.sendPasswordRecovery(user.email):await this.serverClient.auth.admin.inviteUserByEmail(user.email,{redirectTo:this.invitation.redirectTo});
  if(sent.error)throw remoteError(sent.error);return {ok:true,delivery:recovery?'recovery':'invitation'};
 }
 async updateUser(id,input,actor){
  if(!Auth.has(actor,'users'))F.fail('ไม่มีสิทธิ์จัดการผู้ใช้',403);
  if(input.password!=null)F.fail('ใช้ส่งลิงก์ตั้งรหัสผ่าน ให้ผู้ใช้งานตั้งรหัสผ่านเอง');
  const old=await result(this.serverClient.from('profiles').select('id,role,is_active,display_name').eq('id',id).maybeSingle());if(!old)F.fail('ไม่พบผู้ใช้',404);
  const role=input.role||old.role,active=input.disabled==null?old.is_active:!input.disabled;
  if(!['admin','manager','cashier','viewer'].includes(role)||input.disabled!=null&&typeof input.disabled!=='boolean')F.fail('ข้อมูลสิทธิ์ไม่ถูกต้อง');
  await this.rpc('crm_backend_profile',{p_actor:actor.id,p_session:actor.sessionId,p_id:id,p_role:role,p_active:active,p_name:old.display_name});
  return {ok:true};
 }
}
module.exports={SupabaseAuth,result,remoteError};
