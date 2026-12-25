(function(root){
 'use strict';
 const invalid='ลิงก์ไม่ถูกต้อง หมดอายุ หรือถูกใช้งานแล้ว กรุณาขอลิงก์ตั้งรหัสผ่านใหม่';
 function callbackParts(url){
  const q=new URL(url),hash=new URLSearchParams(q.hash.slice(1)),search=q.searchParams;
  if(hash.has('error')||search.has('error'))throw Error(invalid);
  const type=hash.get('type')||search.get('type');
  if(hash.has('access_token')&&hash.has('refresh_token')&&['invite','recovery'].includes(type))return {kind:'session',flow:type,access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token')};
  const tokenHash=hash.get('token_hash')||search.get('token_hash');if(tokenHash&&['invite','recovery'].includes(type))return {kind:'otp',token_hash:tokenHash,type};
  if(search.get('code'))return {kind:'code',flow:type==='invite'?'invite':'recovery',code:search.get('code')};
  throw Error(invalid);
 }
 function validate(password,confirmation,minimum=8){if(Array.from(password).length<Math.max(8,minimum))return 'รหัสผ่านต้องมีอย่างน้อย '+Math.max(8,minimum)+' ตัวอักษร';if(password!==confirmation)return 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';return '';}
 if(typeof module==='object'&&module.exports){module.exports={callbackParts,validate};return;}
 let callback,error;try{callback=callbackParts(location.href);}catch(e){error=e.message;}
 const recovery=(callback?.flow||callback?.type||'recovery')==='recovery';
 history.replaceState(null,'',location.pathname);
 root.addEventListener('hashchange',()=>{if(location.hash)location.reload();});
 let sdk,established=false,updated=false,busy=false,minimum=8;
 const el=id=>document.getElementById(id);
 const fail=message=>{el('passwordError').textContent=message;el('passwordError').hidden=false;el('passwordHelp').hidden=false;el('passwordStatus').textContent='';};
 async function accessToken(){const r=await sdk.auth.getSession();if(r.error||!r.data?.session?.access_token)throw Error(invalid);return r.data.session.access_token;}
 async function api(path){
  const response=await fetch(CRMApi.endpoint(path),{method:'POST',credentials:'same-origin',headers:{Authorization:'Bearer '+await accessToken(),'Content-Type':'application/json'},body:'{}'});
  let data;try{data=await response.json();}catch{throw Error('ติดต่อ Backend ไม่สำเร็จ กรุณาตรวจว่าเปิด Server แล้ว');}
  if(!response.ok){const message=data.code==='LINK_ALREADY_USED'?invalid:response.status===403?'บัญชีไม่พร้อมใช้งาน กรุณาติดต่อ Admin':data.error||'ติดต่อ Backend ไม่สำเร็จ';throw Error(message);}return data;
 }
 async function initialize(){
  if(busy)return;busy=true;el('passwordRetry').hidden=true;el('passwordError').hidden=true;
  try{
   if(error)throw Error(error);
   sdk=await CRMSupabase.getClient();
   if(!established){let r;if(callback.kind==='session')r=await sdk.auth.setSession({access_token:callback.access_token,refresh_token:callback.refresh_token});else if(callback.kind==='otp')r=await sdk.auth.verifyOtp({token_hash:callback.token_hash,type:callback.type});else r=await sdk.auth.exchangeCodeForSession(callback.code);if(r.error)throw Error(invalid);established=true;callback=null;}
   const user=await sdk.auth.getUser();if(user.error||!user.data?.user?.email)throw Error(invalid);
   const context=await api('/api/auth/password/context');minimum=Math.max(8,Number(context.minimum)||8);
   el('inviteEmail').value=context.email;el('newPassword').minLength=minimum;el('confirmPassword').minLength=minimum;
   el('passwordHint').textContent='อย่างน้อย '+minimum+' ตัวอักษร และตรงตามนโยบายรหัสผ่านของระบบ';
   el('passwordFields').disabled=false;el('setPasswordForm').hidden=false;el('passwordStatus').textContent='';el('newPassword').focus();
  }catch(e){fail(established?e.message:'ตรวจสอบลิงก์ไม่สำเร็จ: '+(e.message===invalid?invalid:'กรุณาลองอีกครั้ง'));el('setPasswordForm').hidden=true;el('passwordRetry').hidden=!!error;}
  finally{busy=false;}
 }
 async function submit(event){
  event.preventDefault();if(busy)return;el('passwordError').hidden=true;
  if(!updated){const message=validate(el('newPassword').value,el('confirmPassword').value,minimum);if(message){fail(message);el('confirmPassword').focus();return;}}
  busy=true;el('setPasswordButton').disabled=true;el('passwordFields').disabled=true;el('setPasswordForm').setAttribute('aria-busy','true');
  try{
   if(!updated){const r=await sdk.auth.updateUser({password:el('newPassword').value});if(r.error)throw Error(r.error.code==='weak_password'?'รหัสผ่านไม่ผ่านนโยบาย Supabase กรุณาใช้รหัสผ่านที่ยาวและคาดเดายาก':r.error.code==='same_password'?'กรุณาใช้รหัสผ่านใหม่ที่ต่างจากเดิม':invalid);updated=true;el('newPassword').value='';el('confirmPassword').value='';el('newPassword').required=false;el('confirmPassword').required=false;}
   await api('/api/auth/password/complete');
   const out=await sdk.auth.signOut({scope:'local'});if(out.error&&![401,403,404].includes(out.error.status))throw Error('ตั้งรหัสผ่านแล้ว แต่ Logout ยังไม่สำเร็จ กรุณาลองอีกครั้ง');
   el('setPasswordForm').hidden=true;el('passwordHelp').hidden=true;el('passwordToast').textContent=recovery?'ตั้งรหัสผ่านใหม่สำเร็จ':'ตั้งรหัสผ่านสำเร็จ';el('passwordToast').hidden=false;el('passwordStatus').textContent='กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่';el('passwordLogin').focus();
   setTimeout(()=>location.replace(new URL('index.html',location.href).href),1800);
  }catch(e){fail(e.message);if(updated)el('setPasswordButton').textContent='ดำเนินการ Logout อีกครั้ง';}
  finally{busy=false;el('setPasswordButton').disabled=false;el('passwordFields').disabled=updated;el('setPasswordForm').removeAttribute('aria-busy');}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  el('passwordTitle').textContent=recovery?'ตั้งรหัสผ่านใหม่':'ตั้งรหัสผ่าน';el('setPasswordButton').textContent=recovery?'บันทึกรหัสผ่านใหม่':'บันทึกรหัสผ่าน';
  el('setPasswordForm').addEventListener('submit',submit);el('passwordRetry').addEventListener('click',initialize);
  document.querySelectorAll('[data-toggle]').forEach(button=>button.addEventListener('click',()=>{const input=el(button.dataset.toggle),visible=input.type==='password';input.type=visible?'text':'password';button.setAttribute('aria-label',visible?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน');button.title=visible?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน';button.setAttribute('aria-pressed',String(visible));}));
  initialize();
 });
})(globalThis);
