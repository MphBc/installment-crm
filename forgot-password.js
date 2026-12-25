(function(root){
 'use strict';
 const generic='หากอีเมลนี้ลงทะเบียนไว้ในระบบ คุณจะได้รับลิงก์สำหรับตั้งรหัสผ่านใหม่';
 function validEmail(value){return typeof value==='string'&&value.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());}
 if(typeof module==='object'&&module.exports){module.exports={validEmail,generic};return;}
 function createForm(container,{onBack=()=>location.assign('index.html')}={}){
  container.innerHTML='<form id="forgotPasswordForm"><h1>ลืมรหัสผ่าน</h1><p class="muted">Installment CRM</p><div class="field"><label for="forgotPasswordEmail">อีเมล</label><input id="forgotPasswordEmail" type="email" autocomplete="email" maxlength="254" required></div><p id="forgotPasswordStatus" role="status" aria-live="polite" hidden></p><p id="forgotPasswordError" role="alert" hidden></p><button id="forgotPasswordSubmit" type="submit" class="btn-primary">ส่งลิงก์ตั้งรหัสผ่านใหม่</button><a id="forgotPasswordBack" href="index.html" class="auth-text-link">กลับหน้าเข้าสู่ระบบ</a></form>';
  const form=container.querySelector('form'),email=form.querySelector('input'),button=form.querySelector('button'),status=form.querySelector('[role="status"]'),error=form.querySelector('[role="alert"]'),back=form.querySelector('a');
  let busy=false,until=0,timer=null;
  function tick(){const seconds=Math.max(0,Math.ceil((until-Date.now())/1000));button.disabled=busy||seconds>0;button.textContent=busy?'กำลังส่งคำขอ…':seconds?'ส่งอีกครั้งได้ใน '+seconds+' วินาที':'ส่งลิงก์ตั้งรหัสผ่านใหม่';if(!seconds&&timer){clearInterval(timer);timer=null;}}
  back.addEventListener('click',event=>{event.preventDefault();onBack();});
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(busy||Date.now()<until)return;
   error.hidden=true;status.hidden=true;if(!validEmail(email.value)){error.textContent='กรุณาระบุอีเมลให้ถูกต้อง';error.hidden=false;email.focus();return;}
   busy=true;tick();form.setAttribute('aria-busy','true');
   try{
    const r=await fetch(CRMApi.endpoint('/api/auth/forgot-password'),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.value.trim()})});
    let data;try{data=await r.json();}catch{throw Error('ติดต่อ Backend ไม่สำเร็จ กรุณาลองอีกครั้ง');}
    if(r.status===429){until=Date.now()+Math.max(60,Number(data.retry_after_seconds)||60)*1000;throw Error('ขอรีเซ็ตถี่เกินไป กรุณารอแล้วลองใหม่');}
    if(!r.ok)throw Error('ยังไม่สามารถส่งคำขอได้ กรุณาลองอีกครั้ง');
    status.textContent=generic;status.hidden=false;until=Date.now()+60000;
   }catch(e){error.textContent=e instanceof TypeError?'ติดต่อ Backend ไม่สำเร็จ กรุณาลองอีกครั้ง':e.message;error.hidden=false;until=Math.max(until,Date.now()+60000);}
   finally{busy=false;form.removeAttribute('aria-busy');tick();if(!timer&&Date.now()<until)timer=setInterval(tick,1000);}
  });
  return {open(value){if(validEmail(value))email.value=value.trim();container.hidden=false;email.focus();tick();},close(){container.hidden=true;},destroy(){if(timer)clearInterval(timer);}};
 }
 document.addEventListener('DOMContentLoaded',()=>{
  const standalone=document.getElementById('forgotPasswordRoot');if(standalone){createForm(standalone).open('');return;}
  const link=document.getElementById('backendForgotLink'),login=document.querySelector('#backendLogin > form'),panel=document.getElementById('backendForgotPasswordPanel');if(!link||!login||!panel)return;
  const controller=createForm(panel,{onBack(){controller.close();login.hidden=false;document.getElementById('backendUsername').focus();}});
  link.addEventListener('click',event=>{event.preventDefault();login.hidden=true;controller.open(document.getElementById('backendUsername').value);});
 });
})(globalThis);
