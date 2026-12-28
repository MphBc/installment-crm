// file:// retains the isolated prototype. HTTP runs against the authenticated server.
const crmBackend={authenticated:false,user:null,csrf:'',token:'',refreshToken:'',expiresAt:0,authProvider:'',capabilities:{},revision:0,state:null,prototype:null};
const backendActive=()=>crmBackend.authenticated;
const backendCan=permission=>crmBackend.user?.permissions?.includes(permission)||false;
const settingsEntries=[
 {id:'company',name:'ข้อมูลบริษัท',group:'ตั้งค่าทั่วไป',permission:'catalog',icon:'M4 21V5h16v16M8 9h2m4 0h2M8 13h2m4 0h2M8 17h8'},
 {id:'codes',name:'รหัสลูกค้า / Running Number',group:'ตั้งค่าทั่วไป',permission:'catalog',icon:'M5 3 3 21m14-18-2 18M1 9h20M0 15h20'},
 {id:'methods',name:'ช่องทางการชำระเงิน',group:'ตั้งค่าทั่วไป',permission:'payments',icon:'M3 5h18v14H3zM3 10h18M7 15h4'},
 {id:'templates',name:'เทมเพลตสัญญา',group:'ตั้งค่าทั่วไป',permission:'catalog',icon:'M14 3H5v18h14V8h-5V3M8 13h8M8 17h6'},
 {id:'users',name:'จัดการผู้ใช้งาน',group:'จัดการระบบ',permission:'users',icon:'M3 21v-3a6 6 0 0 1 12 0v3M6 8a3 3 0 1 0 6 0 3 3 0 0 0-6 0M17 5a3 3 0 0 1 0 6M19 15a5 5 0 0 1 2 4v2'},
 {id:'audit',name:'ประวัติการใช้งาน',group:'จัดการระบบ',permission:'edit',icon:'M3 12a9 9 0 1 0 3-7L3 8M3 3v5h5M12 7v5l3 2'},
 {id:'backup',name:'สำรองและย้ายข้อมูล',group:'จัดการระบบ',permission:'backup',icon:'M12 3v12m-4-4 4 4 4-4M4 15v6h16v-6'}
];
let settingsSection='',companySettingsCache=null,companySettingsBusy=false,companySettingsRequest=null,settingsMethodBusy=false;
function navigationPageAllowed(id){
 if(location.protocol==='file:')return true;
 const page=id==='customerDetail'?'customers':id==='contractDetail'?'contracts':id;
 if(page==='reports')return backendCan('financials');
 if(page==='settings')return settingsEntries.some(entry=>backendCan(entry.permission));
 return backendCan('read');
}
function updateNavigationPermissions(){
 for(const button of document.querySelectorAll('.nav-btn'))button.hidden=!navigationPageAllowed(button.dataset.page);
 for(const group of document.querySelectorAll('.nav-group'))group.hidden=![...group.querySelectorAll('.nav-btn')].some(button=>!button.hidden);
 for(const control of document.querySelectorAll('[data-requires]'))control.hidden=!backendCan(control.dataset.requires);
 const entries=settingsEntries.filter(entry=>backendCan(entry.permission));
 el('settingsIndex').innerHTML=[...new Set(entries.map(entry=>entry.group))].map(group=>`<section class="settings-list-group"><h2>${escapeHtml(group)}</h2><div>${entries.filter(entry=>entry.group===group).map(entry=>`<button type="button" class="settings-list-item" data-settings-open="${entry.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="${entry.icon}"/></svg><span>${entry.name}</span><svg class="settings-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>`).join('')}</div></section>`).join('');
 if(settingsSection&&!entries.some(entry=>entry.id===settingsSection))showSettingsSection();
 renderSettingsPaymentMethods();
 if(el('settings').classList.contains('active')&&!navigationPageAllowed('settings'))go('dashboard');
 if(el('reports').classList.contains('active')&&!navigationPageAllowed('reports'))go('dashboard');
}
function showSettingsSection(id=''){
 const entry=settingsEntries.find(item=>item.id===id);if(id&&(!entry||!backendCan(entry.permission)))return false;
 const previous=settingsSection;settingsSection=id;for(const panel of el('settings').querySelectorAll('[data-setting]'))panel.hidden=panel.dataset.setting!==id;
 el('settingsIndex').hidden=!!id;el('settingsBreadcrumb').hidden=!id;el('settingsSectionTitle').textContent=entry?.name||'';el('backendManagementStatus').textContent='';
 document.title='Future AK One · ตั้งค่า'+(entry?' · '+entry.name:'');try{sessionStorage.setItem('crm.settingsSection',id);}catch{}
 if(id==='company')loadCompanySettings();if(id==='users')loadBackendUsers();if(id==='audit')loadBackendAudit();if(id==='methods')renderSettingsPaymentMethods();
 if(entry)el('settingsBreadcrumb').querySelector('button').focus({preventScroll:true});
 else if(previous)el('settingsIndex').querySelector('[data-settings-open="'+previous+'"]')?.focus({preventScroll:true});
}
el('settingsIndex').addEventListener('click',event=>{const button=event.target.closest('[data-settings-open]');if(button)showSettingsSection(button.dataset.settingsOpen);});
// Keep the original controls and listeners; only their containers change.
el('settingsUsers').append(el('backendUserForm'),el('backendUsersButton'),el('backendUsers'));el('backendUsersButton').hidden=true;
el('settingsAudit').append(el('backendAudit'));el('settingsImportControls').append(el('backendMigrationField'),el('backendImportButton'));
el('settings').append(el('backendManagementStatus'));el('backendManagement').hidden=true;el('backendManagement').replaceChildren();
function loadCompanySettings(){
 if(!backendCan('catalog')||companySettingsBusy)return;if(companySettingsRequest)return companySettingsRequest;
 el('companySave').disabled=true;companySettingsCache=null;el('companySettingsStatus').textContent='กำลังโหลด...';
 companySettingsRequest=backendRequest('/api/settings').then(response=>{companySettingsCache=response;el('companyName').value=response.settings['app.company_name']||'';el('companySettingsStatus').textContent='';}).catch(error=>{el('companySettingsStatus').textContent=error.message;}).finally(()=>{el('companySave').disabled=!companySettingsCache;companySettingsRequest=null;});return companySettingsRequest;
}
async function saveCompanySettings(event){
 event.preventDefault();if(companySettingsBusy||!companySettingsCache||!backendCan('catalog'))return;const name=el('companyName').value.trim();if(!name||name.length>200){el('companySettingsStatus').textContent='กรุณาระบุชื่อบริษัทไม่เกิน 200 ตัวอักษร';return;}
 companySettingsBusy=true;el('companySave').disabled=true;
 try{const response=await backendRequest('/api/settings',{method:'POST',body:{settings:{...companySettingsCache.settings,'app.company_name':name},expected_revision:companySettingsCache.revision}});hydrateBackendState(response.state);companySettingsCache={settings:{...companySettingsCache.settings,'app.company_name':name},revision:response.state.revision};el('companySettingsStatus').textContent='บันทึกข้อมูลบริษัทแล้ว';}catch(error){el('companySettingsStatus').textContent=error.message;}finally{companySettingsBusy=false;el('companySave').disabled=false;}
}
function renderSettingsPaymentMethods(){const target=el('settingsMethodList');if(target)target.innerHTML=Object.entries(paymentMethodLabels).map(([id,name])=>`<li><span>${escapeHtml(name)}</span><small class="muted">${escapeHtml(id)}</small></li>`).join('');}
async function saveSettingsPaymentMethod(event){
 event.preventDefault();if(settingsMethodBusy||!backendCan('payments'))return;settingsMethodBusy=true;el('settingsMethodSave').disabled=true;el('settingsMethodStatus').textContent='';
 try{const id=await addPaymentMethod({label:el('settingsMethodName').value,settings:true});if(id){el('settingsMethodName').value='';el('settingsMethodStatus').textContent='บันทึกช่องทางการชำระเงินแล้ว';renderSettingsPaymentMethods();}}finally{settingsMethodBusy=false;el('settingsMethodSave').disabled=false;}
}
let backendPaymentKey=null,backendDeleteKey=null,backendDeleteReview=false,backendAdjustmentReview=null;
let backendRefreshing=null,backendLoginBusy=false,backendRefreshTimer=null;
let backendInitializing=false;
const BrandLoading={
 show(){
  const panel=el('backendRestorePanel');panel.hidden=false;panel.setAttribute('aria-busy','true');panel.classList.remove('has-error');el('backendRestoreStatus').textContent='กำลังโหลด...';el('brandLoadingProgress').hidden=false;panel.querySelector('button').hidden=true;el('backendLogin').hidden=true;el('backendLogin').querySelector('form').hidden=true;
  const image=el('brandLoadingImage'),fallback=el('brandLoadingFallback'),logo=el('brandLoadingLogo'),source=String(globalThis.CRM_PUBLIC_CONFIG?.brandLogoUrl||'').trim();
  if(image.dataset.source===source)return;image.dataset.source=source;image.hidden=true;fallback.hidden=false;logo.classList.remove('has-image');image.removeAttribute('src');
  if(!source)return;
  let url;try{url=new URL(source,location.href);if(url.origin!==location.origin||url.search||url.hash||! /\.(png|svg|webp)$/i.test(url.pathname))return;}catch{return;}
  image.onload=()=>{if(image.dataset.source!==source)return;image.hidden=false;fallback.hidden=true;logo.classList.add('has-image');};
  image.onerror=()=>{image.hidden=true;fallback.hidden=false;logo.classList.remove('has-image');};image.src=url.href;
 },
 hide(){el('backendRestorePanel').hidden=true;el('backendRestorePanel').setAttribute('aria-busy','false');},
 error(message){const panel=el('backendRestorePanel');panel.hidden=false;panel.setAttribute('aria-busy','false');panel.classList.add('has-error');el('brandLoadingProgress').hidden=true;el('backendRestoreStatus').textContent=message;panel.querySelector('button').hidden=false;panel.querySelector('button').focus();}
};
function invalidBackendSession(error){return error.status===401||error.code==='ACCOUNT_DISABLED'||error.code==='PASSWORD_SETUP_REQUIRED';}
function toggleBackendPassword(force){const input=el('backendPassword'),button=el('backendPasswordToggle'),visible=typeof force==='boolean'?force:input.type==='password';input.type=visible?'text':'password';button.setAttribute('aria-pressed',String(visible));button.setAttribute('aria-label',visible?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน');button.innerHTML=visible?'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.5 5.3A11 11 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3 3.8M6 6.1A19 19 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.8-1.6"/></svg>':'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';}
function scheduleBackendRefresh(){clearTimeout(backendRefreshTimer);if(crmBackend.authProvider!=='supabase'||!crmBackend.authenticated)return;backendRefreshTimer=setTimeout(()=>{refreshBackendSession().catch(error=>{if(!invalidBackendSession(error)&&crmBackend.authenticated)backendRefreshTimer=setTimeout(()=>scheduleBackendRefresh(),30000);});},Math.max(1000,(crmBackend.expiresAt*1000-Date.now()-60000)));}
async function refreshBackendSession(){
  if(!crmBackend.refreshToken&&!crmBackend.cookieSession)throw Object.assign(Error('กรุณาเข้าสู่ระบบใหม่'),{status:401});
  if(!backendRefreshing)backendRefreshing=(async()=>{
    const response=await fetch(CRMApi.endpoint('/api/refresh'),{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json'},body:JSON.stringify(crmBackend.cookieSession?{}:{refreshToken:crmBackend.refreshToken})});
    let data;try{data=await response.json();}catch{throw Error('Backend ไม่ตอบกลับเป็น JSON');}
    if(!response.ok)throw Object.assign(Error(data.error||'Session หมดอายุ'),{status:response.status,code:data.code});
    acceptBackendSession(data);
  })().catch(error=>{if(invalidBackendSession(error))showBackendLogin();throw error;}).finally(()=>{backendRefreshing=null;});
  return backendRefreshing;
}
async function backendRequest(path,{method='GET',body,key,retried=false,signal,responseType='json'}={}){
  if(crmBackend.authProvider==='supabase'&&crmBackend.token&&path!=='/api/login'&&Date.now()>=crmBackend.expiresAt*1000-30000)await refreshBackendSession();
  key=key||crypto.randomUUID();
  const url=typeof CRMApi!=='undefined'?CRMApi.endpoint(path):path;
  const response=await fetch(url,{method,credentials:'same-origin',signal,headers:{...(crmBackend.token?{Authorization:'Bearer '+crmBackend.token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...(method==='GET'?{}:{'X-CSRF-Token':crmBackend.csrf,'Idempotency-Key':key||crypto.randomUUID()})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(response.ok&&responseType==='blob')return response.blob();
  const text=await response.text();let data;
  try{data=JSON.parse(text);}catch{throw Error('API ไม่ได้ตอบกลับเป็น JSON กรุณาตรวจ API Base URL และสถานะ Backend');}
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Backend ส่งข้อมูลไม่ถูกต้อง');
  if(!response.ok){if(response.status===401&&path!=='/api/login'){if(!retried&&crmBackend.authProvider==='supabase'&&(crmBackend.refreshToken||crmBackend.cookieSession)){await refreshBackendSession();return backendRequest(path,{method,body,key,retried:true,signal,responseType});}showBackendLogin();}if(data.code==='ACCOUNT_DISABLED'||data.code==='PASSWORD_SETUP_REQUIRED')showBackendLogin();throw Object.assign(Error(data.error||'Server ไม่สามารถทำรายการได้'),{status:response.status,...data});}return data;
}
async function backendDownload(path,filename){
  try{
    if(crmBackend.authProvider==='supabase'&&Date.now()>=crmBackend.expiresAt*1000-30000)await refreshBackendSession();
    const response=await fetch(typeof CRMApi!=='undefined'?CRMApi.endpoint(path):path,{credentials:'same-origin',headers:crmBackend.token?{Authorization:'Bearer '+crmBackend.token}:{}});
    if(!response.ok){if(response.status===401)showBackendLogin();let data;try{data=await response.json();}catch{}throw Error(data?.error||'ดาวน์โหลดจาก Backend ไม่สำเร็จ');}
    const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=blob.type.includes('json')?filename.replace(/\.sqlite$/,'.json'):filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(error){backendNotice(error.message);}
}
function backendNotice(text){const toast=el('transactionSummaryToast');clearTimeout(transactionSummaryToastTimer);toast.textContent=text;toast.hidden=false;transactionSummaryToastTimer=setTimeout(()=>toast.hidden=true,6000);}
function showBackendLogin(){clearTimeout(backendRefreshTimer);crmBackend.authenticated=false;crmBackend.token='';crmBackend.refreshToken='';crmBackend.cookieSession=false;crmBackend.expiresAt=0;document.querySelector('.app').inert=true;el('backendLogin').hidden=false;el('backendLogin').querySelector('form').hidden=false;BrandLoading.hide();toggleBackendPassword(false);el('backendUsername').focus();}
function backendSnapshot(){return JSON.parse(JSON.stringify({products,customers,contracts,transactions,payment_methods:paymentMethodLabels}));}
async function initializeBackend(){
  if(backendInitializing)return;backendInitializing=true;
  if(location.protocol==='file:'){document.querySelector('.app').inert=false;BrandLoading.hide();el('backendLogin').hidden=true;el('backendSession').hidden=false;el('backendUserLabel').textContent='โหมดตัวอย่าง';el('backendSession').title='ข้อมูลไม่บันทึกถาวร เปิดผ่าน Server เพื่อใช้งานข้อมูลจริง';el('backendSession').querySelector('button').hidden=true;backendInitializing=false;return;}
  if(!crmBackend.prototype)crmBackend.prototype=backendSnapshot();document.querySelector('.app').inert=true;BrandLoading.show();
  try{const result=await backendRequest('/api/session',{signal:AbortSignal.timeout(20000)});acceptBackendSession(result);try{const page=sessionStorage.getItem('crm.currentPage');const subsection=sessionStorage.getItem('crm.settingsSection');if([...document.querySelectorAll('.nav-btn')].some(b=>b.dataset.page===page)&&navigationPageAllowed(page)){go(page);if(page==='settings'&&subsection)showSettingsSection(subsection);}else go('dashboard');}catch{}}
  catch(error){if(invalidBackendSession(error)){showBackendLogin();if(error.status!==401)el('backendLoginError').textContent=error.message;}else{BrandLoading.error(error.name==='TimeoutError'||error.name==='AbortError'?'เชื่อมต่อ Server ไม่สำเร็จ กรุณาลองอีกครั้ง':error.message);}}
  finally{backendInitializing=false;}
}
function acceptBackendSession(result){
  crmBackend.authenticated=true;crmBackend.user=result.user;crmBackend.csrf=result.csrf;crmBackend.token=result.accessToken||crmBackend.token||'';crmBackend.capabilities=result.capabilities;
  crmBackend.refreshToken=result.refreshToken||crmBackend.refreshToken;crmBackend.expiresAt=result.expiresAt||crmBackend.expiresAt;crmBackend.authProvider=result.authProvider||crmBackend.authProvider;
  crmBackend.cookieSession=result.cookieSession??crmBackend.cookieSession??false;
  if(result.state)hydrateBackendState(result.state);else updateNavigationPermissions();document.querySelector('.app').inert=false;el('backendLogin').hidden=true;BrandLoading.hide();
  el('backendSession').hidden=false;el('backendUserLabel').textContent=result.user.username;
  scheduleBackendRefresh();
}
const backendOriginalGo=go;
go=function(id){const result=backendOriginalGo(id);if(result===false)return false;if(crmBackend.authenticated)try{sessionStorage.setItem('crm.currentPage',id==='customerDetail'?'customers':id==='contractDetail'?'contracts':id);}catch{}return result;};
async function backendLogin(event){
  event.preventDefault();if(backendLoginBusy)return;backendLoginBusy=true;el('backendLoginButton').disabled=true;el('backendLoginButton').textContent='กำลังเข้าสู่ระบบ…';el('backendLoginError').textContent='';
  try{const result=await backendRequest('/api/login',{method:'POST',body:{username:el('backendUsername').value,password:el('backendPassword').value}});el('backendPassword').value='';acceptBackendSession(result);go('dashboard');}catch(error){el('backendLoginError').textContent=error.message;}finally{backendLoginBusy=false;el('backendLoginButton').disabled=false;el('backendLoginButton').textContent='เข้าสู่ระบบ';}
}
async function backendLogout(){try{await backendRequest('/api/logout',{method:'POST',body:{}});location.reload();}catch(error){backendNotice(error.message);}}
function hydrateBackendState(state){
  crmBackend.state=JSON.parse(JSON.stringify(state));crmBackend.revision=state.revision;
  renderCustomerCodeSettings();
  products.splice(0,products.length,...state.products);customers.splice(0,customers.length,...state.customers);contracts.splice(0,contracts.length,...state.contracts);transactions.splice(0,transactions.length,...state.transactions);
  transactionSequence=Math.max(0,...transactions.map(t=>Number(t.id.replace(/\D/g,''))||0));
  priceSequence=Math.max(0,...products.flatMap(p=>(p.prices||[]).map(price=>Number(price.id.slice(2))||0)));
  paymentMethodSequence=Math.max(0,...Object.keys(state.payment_methods).map(id=>Number(id.match(/^method(\d+)$/)?.[1])||0));
  Object.keys(paymentMethodLabels).forEach(key=>delete paymentMethodLabels[key]);Object.assign(paymentMethodLabels,state.payment_methods);
  if(state.document_templates&&typeof documentTemplates!=='undefined'){documentTemplates.splice(0,documentTemplates.length,...state.document_templates);if(typeof renderDocumentTemplates==='function')renderDocumentTemplates();}
  interestSettings.history=state.policies;Object.assign(interestSettings,state.policies.at(-1)||{status:'disabled',enabled:false,collection_enabled:false,rate:InterestCore.config.referenceRate,period:'',kind:'default',basis:'overdue_installment_principal',day_count:'actual_calendar',allocation_order:'',effective_date:todayBangkok(),approved_by:null,approved_at:null});
  paymentGapCache.clear();interestPreviewCache.clear();quickAmountHistoryCache.clear();quickAmountRenderKey='';
  initializePaymentData();renderProducts();populateProductSelect();renderCustomerRows();renderContractRows();renderPaymentRows();
  const admin=crmBackend.user.role==='admin',manager=admin||crmBackend.user.role==='manager';
  const invite=crmBackend.authProvider==='supabase',password=el('backendNewPassword');
  password.closest('.field').hidden=invite;password.required=!invite;password.disabled=invite;if(invite)password.value='';
  el('backendNewUsername').type=invite?'email':'text';el('backendNewUsername').maxLength=invite?254:80;
  document.querySelector('label[for="backendNewUsername"]').textContent=invite?'อีเมลผู้ใช้ใหม่':'ชื่อผู้ใช้ใหม่';
  el('backendUserForm').querySelector('[type="submit"]').textContent=invite?'ส่งคำเชิญ':'เพิ่มผู้ใช้';
  el('backendManagement').hidden=true;el('backendUserForm').hidden=!admin;
  el('backendUsersButton').hidden=true;
  el('backendImportButton').hidden=!admin||!!state.contracts.length||!!state.customers.length||!!state.products.length;
  el('backendMigrationField').hidden=el('backendImportButton').hidden;
  updateNavigationPermissions();
  if(visibleProfileCustomerId&&customers.some(c=>c.id===visibleProfileCustomerId))showCustomerProfile(visibleProfileCustomerId,false);
  if(visibleContractDetailId&&contracts.some(c=>c.id===visibleContractDetailId))showContractDetails(visibleContractDetailId,false);
  if(el('paymentModal').classList.contains('open')&&!quickPaymentState?.transactionId)updatePaymentOverdue();
}
async function refreshBackendState(){try{hydrateBackendState((await backendRequest('/api/state')).state);}catch(error){backendNotice(error.message);}}
async function backendProductForStorage(product){
  const next=JSON.parse(JSON.stringify(product)),convert=async src=>{if(typeof src!=='string'||!src.startsWith('blob:'))return src;const blob=await (await fetch(src)).blob();return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});};
  next.images=await Promise.all((next.images||[]).map(convert));if(next.color_images)next.color_images=await Promise.all(next.color_images.map(async row=>({...row,image:await convert(row.image)})));if(next.image)next.image=await convert(next.image);return next;
}
async function downloadBackendBackup(){
  if(!backendActive()&&location.protocol!=='file:'){showBackendLogin();return;}
  if(!backendActive()){
    try{const state=backendSnapshot();state.products=await Promise.all(state.products.map(backendProductForStorage));const blob=new Blob([JSON.stringify({format:'installment-crm-prototype-v1',exported_at:new Date().toISOString(),state})],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='crm-prototype-'+todayBangkok()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);backendNotice('ส่งออกไฟล์ย้ายข้อมูล JSON แล้ว โหมดตัวอย่างยังไม่บันทึกถาวร');}catch(error){backendNotice(error.message);}return;
  }
  if(crmBackend.user.role!=='admin'){backendNotice('เฉพาะผู้ดูแลเท่านั้นที่ดาวน์โหลด Backup ได้');return;}return backendDownload('/api/backup','crm-backup.sqlite');
}
async function backendImportPrototype(){
  let state=crmBackend.prototype;const file=el('backendMigrationFile').files[0];
  try{
    if(file){if(file.size>20*1024*1024)throw Error('ไฟล์ย้ายข้อมูลต้องไม่เกิน 20 MB');const archive=JSON.parse(await file.text());if(archive.format!=='installment-crm-prototype-v1'||!archive.state)throw Error('รูปแบบไฟล์ย้ายข้อมูลไม่ถูกต้อง');state=archive.state;}
    if(!confirm(`${file?'นำเข้าไฟล์ '+file.name:'นำเข้าข้อมูลตัวอย่างเริ่มต้น'}: ${state.customers.length} ลูกค้า / ${state.contracts.length} สัญญา / ${state.transactions.length} ธุรกรรม?`))return;
    state={...state,products:await Promise.all(state.products.map(backendProductForStorage))};const result=await backendRequest('/api/import',{method:'POST',body:{state}});hydrateBackendState(result.state);backendNotice('นำเข้าข้อมูลแล้ว โดยไม่เปิดเรียกเก็บดอกเบี้ยให้อัตโนมัติ');
  }catch(error){backendNotice(error.message);}
}
async function createBackendUser(event){event.preventDefault();const button=el('backendUserForm').querySelector('[type="submit"]');if(button.disabled)return;button.disabled=true;try{await backendRequest('/api/users',{method:'POST',body:{username:el('backendNewUsername').value,role:el('backendNewRole').value,...(crmBackend.authProvider==='supabase'?{}:{password:el('backendNewPassword').value})}});el('backendNewPassword').value='';el('backendManagementStatus').textContent=crmBackend.authProvider==='supabase'?'ส่งคำเชิญแล้ว ผู้ใช้ตั้งรหัสผ่านจากอีเมลได้':'เพิ่มผู้ใช้แล้ว';}catch(error){el('backendManagementStatus').textContent=error.message;}finally{button.disabled=false;}}
el('backendUsers').addEventListener('click',async event=>{
  const button=event.target.closest('[data-backend-invite]');if(!button)return;button.disabled=true;
  try{const r=await backendRequest('/api/users/'+encodeURIComponent(button.dataset.backendInvite)+'/invitation',{method:'POST',body:{}});el('backendManagementStatus').textContent=r.delivery==='recovery'?'ส่งลิงก์ตั้งรหัสผ่านใหม่แล้ว':'ส่งคำเชิญใหม่แล้ว';}
  catch(error){el('backendManagementStatus').textContent=error.message;}finally{button.disabled=false;}
});
async function loadBackendUsers(){try{const result=await backendRequest('/api/users');el('backendUsers').innerHTML='<table><thead><tr><th>ชื่อผู้ใช้</th><th>บทบาท</th><th>สถานะ</th><th></th></tr></thead><tbody>'+result.users.map(u=>`<tr><td>${escapeHtml(u.username)}</td><td>${escapeHtml(u.role)}</td><td>${u.disabled?'ปิดใช้งาน':'เปิดใช้งาน'}</td><td><button type="button" data-backend-user="${escapeHtml(u.id)}" data-disabled="${u.disabled?'0':'1'}">${u.disabled?'เปิดใช้งาน':'ปิดใช้งาน'}</button>${crmBackend.authProvider==='supabase'&&!u.disabled?` <button type="button" data-backend-invite="${escapeHtml(u.id)}">ส่งลิงก์ตั้งรหัสผ่าน</button>`:''}</td></tr>`).join('')+'</tbody></table>';}catch(error){el('backendManagementStatus').textContent=error.message;}}
el('backendUsers').addEventListener('click',async event=>{const button=event.target.closest('[data-backend-user]');if(!button)return;try{await backendRequest('/api/users/'+encodeURIComponent(button.dataset.backendUser),{method:'PATCH',body:{disabled:button.dataset.disabled==='1'}});await loadBackendUsers();}catch(error){el('backendManagementStatus').textContent=error.message;}});
let backendAuditLoading=false;
async function loadBackendAudit(before=null){
  if(backendAuditLoading)return;backendAuditLoading=true;
  try{
    const result=await backendRequest('/api/audit'+(before?'?before='+before:'')),target=el('backendAudit');
    if(!before)target.innerHTML='<table><thead><tr><th>เวลา</th><th>การดำเนินการ</th><th>อ้างอิง</th><th>ผู้ดำเนินการ</th><th>ข้อมูลก่อน/หลัง</th></tr></thead><tbody></tbody></table>';
    target.querySelector('tbody').insertAdjacentHTML('beforeend',result.events.map(row=>`<tr><td>${escapeHtml(new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'medium'}).format(new Date(row.created_at)))}</td><td>${escapeHtml(row.action)}</td><td>${escapeHtml(row.entity_id)}</td><td>${escapeHtml(row.actor_name||row.actor_id)}</td><td><details><summary>รายละเอียด</summary><pre>${escapeHtml(JSON.stringify({before:row.before_json?JSON.parse(row.before_json):null,after:row.after_json?JSON.parse(row.after_json):null},null,2))}</pre></details></td></tr>`).join(''));
    target.querySelector('[data-audit-more]')?.remove();if(result.events.length===200){const button=document.createElement('button');button.type='button';button.dataset.auditMore='1';button.textContent='ดูประวัติเก่ากว่านี้';button.onclick=()=>loadBackendAudit(result.events.at(-1).id);target.append(button);}
  }catch(error){el('backendManagementStatus').textContent=error.message;}finally{backendAuditLoading=false;}
}
async function persistBackendCatalog(changes){const result=await backendRequest('/api/catalog',{method:'POST',body:{revision:crmBackend.revision,...changes}});hydrateBackendState(result.state);return result;}
async function persistBackendTemplates(){
  if(!backendActive()||crmBackend.authProvider!=='supabase')return;
  try{const result=await backendRequest('/api/document-templates',{method:'POST',body:{revision:crmBackend.revision,templates:documentTemplates}});hydrateBackendState(result.state);}
  catch(error){hydrateBackendState(crmBackend.state);backendNotice(error.message);}
}
async function persistBackendDocument(contractId){
  if(!backendActive()||crmBackend.authProvider!=='supabase')return;
  const current=contracts.find(c=>c.id===contractId),saved=crmBackend.state.contracts.find(c=>c.id===contractId);
  if(JSON.stringify(current?.document_versions)===JSON.stringify(saved?.document_versions))return;
  try{await persistBackendCatalog({contracts});}catch(error){hydrateBackendState(crmBackend.state);throw error;}
}
let productSaving=false;
async function persistBackendProduct(product,index){
  if(productSaving)return;productSaving=true;const button=el('productForm').querySelector('[type="submit"]');button.disabled=true;
  el('productError').textContent='';
  try{
    product=await backendProductForStorage(product);
    const next=products.slice();if(index<0)next.push(product);else next[index]=product;await persistBackendCatalog({products:next});closeProduct();
  }catch(error){el('productError').textContent=error.message;}finally{productSaving=false;button.disabled=false;}
}
async function persistBackendCustomer(customer,contract,isNew){
  el('saveCustomerButton').disabled=true;
  try{
    const discount=Number(el('initialDiscount').value),manual=el('customerId').dataset.manual==='1'||customer.id!==el('customerId').dataset.suggested;
    if(isNew&&!crmBackend.state?.customer_code)throw Error('Backend ยังไม่รองรับ Running Number กรุณา Restart Server ด้วยโค้ดล่าสุด');
    for(let attempt=0;attempt<3;attempt++){
      const draft=JSON.parse(JSON.stringify(contract));if(contracts.some(c=>c.id===draft.id)){draft.id=nextContractId();draft.contract_id=draft.id;for(const snapshot of Object.values(draft.document_versions||{}))if(snapshot.variables)snapshot.variables['contract.code']=draft.id;}
      try{
        const result=await persistBackendCatalog({customers:isNew?[...customers,customer]:customers,contracts:[...contracts,draft],...(isNew?{customer_code_request:{mode:manual?'manual':'suggested',customer_index:customers.length}}:{}),initial_discounts:discount>0?[{contract_id:draft.id,amount:discount,note:el('initialDiscountNote').value.trim()}]:[]});
        closeCustomer();showCustomerProfile(result.customer_code??customer.id);return;
      }catch(error){if(!['STALE_STATE','CONTRACT_PRICE_CHANGED'].includes(error.code)||attempt===2)throw error;const selection=el('customerProduct').value,sale=el('contractPrice').value,latest=await backendRequest('/api/state');hydrateBackendState(latest.state);if(customerQuoteNeedsReview(contract,selection)){
        el('customerProduct').value=selection;fillCustomerProduct({force:true});if([...el('customerPrice').options].some(option=>option.value===contract.price_id)){el('customerPrice').value=contract.price_id;fillCustomerPrice({force:true});}el('contractPrice').value=sale;calculatePriceDifference();if(typeof SearchableDropdown!=='undefined')SearchableDropdown.refresh();if(typeof updateSelectedProductImage==='function')updateSelectedProductImage();showCustomerWizardStep(2);throw Error('ข้อมูลสินค้าหรือรายการราคามีการเปลี่ยนแปลง กรุณาตรวจสอบราคาตั้งต้นและราคาตามสัญญา แล้วกดยืนยันบันทึกอีกครั้ง');
      }if(!isNew||error.code==='CONTRACT_PRICE_CHANGED')throw error;}
    }
  }
  catch(error){customerSaveCommitted=false;el('customerError').textContent=error.message;}finally{el('saveCustomerButton').disabled=false;}
}
function customerQuoteNeedsReview(contract,selection){const row=customerProductSelection(selection),price=customerSelectionPrices(row).find(price=>price.id===contract.price_id);if(!row.product||!price)return true;const cost=ContractFinancialCore.costSnapshot(price),details=[row.variant?.capacity??row.product.capacity??row.product.details,row.variant?.color??row.product.color,row.product.description].filter(Boolean).join(' / ');return details!==contract.details||moneyCents(price.price)!==moneyCents(contract.base_price_snapshot)||price.name!==contract.price_name_snapshot||row.product.name!==contract.product_name||(row.product.brand||'')!==contract.brand_snapshot||(row.product.model||row.product.name)!==contract.model_snapshot||(row.variant?.id||null)!==(contract.variant_id||null)||backendCan('financials')&&(cost.totalCost!==contract.cost_snapshot||JSON.stringify(cost.breakdown)!==JSON.stringify(contract.cost_breakdown_snapshot));}
function renderCustomerCodeSettings(){
  const field=el('customerCodeNext');if(!field)return;const config=crmBackend.state?.customer_code,admin=crmBackend.user?.role==='admin';
  el('customerCodeSuggestion').textContent=config?.suggested??'—';field.value=config?.next??'';field.disabled=!admin;el('customerCodeSave').disabled=!admin;
  el('customerCodeSettingsStatus').textContent=admin?'':'เฉพาะ Admin เท่านั้นที่แก้ไขได้';
}
let customerCodeSettingsBusy=false;
async function saveCustomerCodeSettings(event){
  event.preventDefault();if(customerCodeSettingsBusy)return;const status=el('customerCodeSettingsStatus');
  if(!backendActive()||crmBackend.user?.role!=='admin'){status.textContent='เฉพาะ Admin ที่เข้าสู่ระบบเท่านั้นที่แก้ไขได้';return;}
  try{const next=CustomerCodeCore.normalize(el('customerCodeNext').value);customerCodeSettingsBusy=true;el('customerCodeSave').disabled=true;
    const result=await backendRequest('/api/settings',{method:'POST',body:{customer_code_next:next,expected_revision:crmBackend.revision}});hydrateBackendState(result.state);status.textContent='บันทึกรหัสลูกค้าแล้ว';
  }catch(error){status.textContent=error.message;}finally{customerCodeSettingsBusy=false;el('customerCodeSave').disabled=crmBackend.user?.role!=='admin';}
}
async function persistBackendCustomerEdit(customer,fields,drafts,productChanges=[]){
  if(customerEditSaving)return;customerEditSaving=true;el('editCustomerSave').disabled=true;
  const input={revision:productChanges.length?customerEditRevision:crmBackend.revision,customers:customers.map(c=>c.id===customer.id?{...c,...fields}:c),contracts:contracts.map(c=>drafts.has(c.id)?{...c,...drafts.get(c.id)}:c),...(productChanges.length?{contract_product_changes:productChanges}:{})},hash=JSON.stringify(input);
  if(customerEditRequest?.hash!==hash)customerEditRequest={hash,key:crypto.randomUUID()};
  try{const result=await backendRequest('/api/catalog',{method:'POST',key:customerEditRequest.key,body:input});hydrateBackendState(result.state);customerEditSaving=false;closeModal('editCustomerModal');}
  catch(error){el('editCustomerError').textContent=error.message;if(productChanges.length&&['STALE_STATE','CONTRACT_PRICE_CHANGED'].includes(error.code)){try{await refreshBackendState();el('editCustomerError').textContent=error.message+' กรุณาปิดและเปิดฟอร์มอีกครั้งเพื่อตรวจสอบข้อมูลล่าสุด';}catch{/* Retain entered values and the original error; do not retry a mutation. */}}}
  finally{customerEditSaving=false;el('editCustomerSave').disabled=false;}
}
function backendPreparePayment(editing=null){
  if(!el('backendAmountInputs')){const wrap=document.createElement('div');wrap.id='backendAmountInputs';el('paymentAmount').before(wrap);wrap.append(el('paymentAmount'),el('paymentInterestField'));}
  backendPaymentKey=null;backendDeleteReview=false;backendAdjustmentReview=null;el('paymentInterestAmount').value=editing?.interest_amount||0;el('paymentInterestAmount').dataset.manual=editing?'1':'';
  el('paymentAdjustmentReview').hidden=!editing;el('paymentAdjustmentDifference').textContent=editing?'ระบุเหตุผลการแก้ไขรายการ':'';el('paymentAdjustmentReason').value='';
  if(editing?.transaction_type==='payment')el('paymentAmount').value=editing.amount;
}
function updateBackendPaymentQuote(data){
  if(!data)return;
  el('paymentPolicyNotice').hidden=!data.account.errors?.length;el('paymentPolicyNotice').textContent=data.account.errors?.join(' · ')||'';
  const c=data.contract,type=el('transactionType').value,account=data.account,original=transactions.find(t=>t.id===editingTransactionId);
  const remaining=Math.max(0,getContractBalance(c)+(original?transactionPrincipal(original)+(original.transaction_type==='discount'?original.amount:0):0));
  const field=el('paymentInterestAmount'),partial=InterestCore.policyAt(c.interest_policy_history,data.date,'active')?.allocation_order==='principal_plus_optional_interest';
  el('paymentInterestField').hidden=type!=='payment'||!(account.outstanding>0||original?.interest_amount>0);
  el('backendAmountInputs')?.classList.toggle('with-interest',!el('paymentInterestField').hidden);
  if(!field.dataset.manual)field.value=account.outstanding||0;field.max=String(Math.max(account.outstanding,original?.interest_amount||0));field.readOnly=!partial;
  if(type==='payment')el('transactionAmountLabel').textContent='เงินต้นที่ต้องการชำระ (บาท)';
  el('interestWaiverOption').disabled=!backendCan('waiver')||account.outstanding<=0&&type!=='interest_waiver';syncPaymentTypeSegments();
  el('paymentAmount').min=type==='payment'&&account.outstanding>0?'0':'0.01';el('paymentAmount').max=String(type==='interest_waiver'?account.outstanding:remaining);
  el('paymentBalance').value=money(Number(el('paymentAmount').max));
  el('savePaymentButton').disabled=!backendCan(type==='discount'?'discount':type==='interest_waiver'?'waiver':'payments')||remaining<=0&&account.outstanding<=0;
  if(quickPaymentState)renderQuickPaymentAmounts(remaining,account.outstanding);
  const principal=type==='payment'?Number(el('paymentAmount').value)||0:type==='discount'?Number(el('paymentAmount').value)||0:0,interest=type==='payment'?Number(field.value)||0:0;
  el('paymentAllocationPreview').hidden=type!=='payment'||!(account.outstanding>0||interest>0);
  el('paymentAllocationPreview').innerHTML=`<dl class="payment-customer-totals"><div><dt>เงินต้น</dt><dd>฿${money(principal)}</dd></div><div><dt>ดอกเบี้ย</dt><dd>฿${money(interest)}</dd></div><div><dt>ยอดรับรวม</dt><dd>฿${money((moneyCents(principal)+moneyCents(interest))/100)}</dd></div></dl>`;
  el('quickPaymentAfter').textContent=principal>=0&&principal<=remaining?'฿'+money((moneyCents(remaining)-moneyCents(principal))/100):'ตรวจสอบจำนวนเงิน';
}
function adjustmentDescription(a){return `ดอกเบี้ยเปลี่ยนจาก ฿${money(a.before_cents/100)} เป็น ฿${money(a.after_cents/100)} · ผลต่าง ${a.difference_cents>=0?'+':''}฿${money(a.difference_cents/100)}${a.credit_cents?' · ดอกเบี้ยรับ/ยกเว้นเกินต้องตรวจสอบ ฿'+money(a.credit_cents/100):''}`;}
async function saveBackendPayment(event){
  event.preventDefault();if(paymentSaving||quickPaymentState?.transactionId||!el('paymentModal').classList.contains('open'))return;
  clearPaymentErrors();const contract=quickPaymentContract();if(!contract){el('paymentError').textContent='กรุณาเลือกสัญญา';return;}
  if(!el('paymentForm').checkValidity()){const invalid=[...el('paymentForm').querySelectorAll('input,select')].find(control=>!control.disabled&&!control.checkValidity());invalid?.focus();invalid?.reportValidity();return;}
  const type=el('transactionType').value,enteredNote=el('paymentNote').value.trim(),original=transactions.find(t=>t.id===editingTransactionId),note=original&&enteredNote===String(original.note||'').replace(/[\r\n]+/g,' ').trim()?String(original.note||'').trim():enteredNote,reason=el('paymentAdjustmentReason').value.trim();
  if(editingTransactionId&&!reason){el('paymentError').textContent='กรุณาระบุเหตุผลการแก้ไข';el('paymentAdjustmentReason').focus();return;}
  const input={contract_id:contract.id,transaction_type:type,transaction_date:el('paymentDate').value,transaction_time:el('paymentTime').value,payment_method:el('paymentMethod').value,note,principal_amount:type==='payment'?el('paymentAmount').value:'0',interest_amount:type==='payment'&&typeof editableInterestPayment==='function'?editableInterestPayment().amount:type==='payment'&&!el('paymentInterestField').hidden?el('paymentInterestAmount').value:'0',amount:type!=='payment'?el('paymentAmount').value:'0',revision_reason:reason,confirm_adjustment:!!reason,adjustment_reason:reason};
  if(type==='payment'&&typeof editableInterestPayment==='function'){const review=editableInterestPayment({confirm:true});input.received_amount=el('paymentAmount').value;input.proposed_interest_amount=review.amount;input.interest_card=review.card;input.interest_confirmation=review.confirmed;input.require_interest_confirmation=true;delete input.principal_amount;delete input.interest_amount;}
  const financialKey=JSON.stringify([input.contract_id,type,input.transaction_date,input.transaction_time,input.principal_amount,input.interest_amount,input.amount,input.received_amount,input.proposed_interest_amount,input.interest_card]);
  input.installment_count=Number(el('paymentInstallmentCount').value||1);input.installment_adjustment_reason=el('paymentInstallmentReason').value.trim();
  input.confirm_adjustment=!!reason&&backendAdjustmentReview?.key===financialKey;input.adjustment_token=input.confirm_adjustment?backendAdjustmentReview.token:null;
  backendPaymentKey??=crypto.randomUUID();paymentSaving=true;el('savePaymentButton').disabled=true;const label=el('savePaymentButton').textContent;el('savePaymentButton').textContent='กำลังบันทึก…';el('paymentForm').setAttribute('aria-busy','true');
  try{
    const result=await backendRequest('/api/transactions'+(editingTransactionId?'/'+encodeURIComponent(editingTransactionId):''),{method:editingTransactionId?'PATCH':'POST',body:input,key:backendPaymentKey});
    if(quickPaymentState)quickPaymentState.transactionId=result.transaction.id;hydrateBackendState(result.state);
    if(quickPaymentState)showQuickPaymentSummary(result.transaction.id);else{paymentSaving=false;closePayment();}backendPaymentKey=null;
    if(result.transaction.interest_booking_notice)backendNotice('บันทึกรับชำระแล้ว · '+result.transaction.interest_booking_notice);
  }catch(error){if(error.code==='ADJUSTMENT_REQUIRED'){backendAdjustmentReview={key:financialKey,token:error.adjustment.review_token};el('paymentAdjustmentReview').hidden=false;el('paymentAdjustmentDifference').textContent=adjustmentDescription(error.adjustment);el('paymentAdjustmentReason').focus();}el('paymentError').textContent=error.message+(error.status===400&&Number(input.interest_amount)>0&&error.message.includes('ดอกเบี้ย')?' · ปรับดอกเบี้ยเป็น 0 บาทได้หากไม่เรียกเก็บ':'');}
  finally{paymentSaving=false;el('savePaymentButton').textContent=label;el('paymentForm').removeAttribute('aria-busy');el('savePaymentButton').disabled=!!quickPaymentState?.transactionId;}
}
async function deleteBackendTransaction(){
  const id=pendingDeleteTransactionId;if(!id||!el('deleteTransactionModal').classList.contains('open'))return;
  const reason=el('deleteTransactionReason').value.trim();if(!reason){el('deleteTransactionAdjustment').textContent='กรุณาระบุเหตุผลการลบ';return;}
  backendDeleteKey??=crypto.randomUUID();
  try{const result=await backendRequest('/api/transactions/'+encodeURIComponent(id),{method:'DELETE',key:backendDeleteKey,body:{revision_reason:reason,adjustment_reason:reason,confirm_adjustment:!!backendDeleteReview,adjustment_token:backendDeleteReview||null}});pendingDeleteTransactionId=null;hydrateBackendState(result.state);closeModal('deleteTransactionModal');}
  catch(error){el('deleteTransactionAdjustment').textContent=error.code==='ADJUSTMENT_REQUIRED'?adjustmentDescription(error.adjustment)+' · กดลบอีกครั้งเพื่อยืนยันผลต่าง':error.message;backendDeleteReview=error.code==='ADJUSTMENT_REQUIRED'?error.adjustment.review_token:null;}
}
// Persist master price/delete changes that already use the existing editor workflow.
for(const name of ['savePrice','confirmDeletePrice','confirmDeleteProduct','addPaymentMethod']){
  const original=window[name];if(typeof original!=='function')continue;
  window[name]=function(...args){const before=backendActive()?JSON.stringify([products,paymentMethodLabels]):null,result=original(...args);if(before&&before!==JSON.stringify([products,paymentMethodLabels])){const pending=persistBackendCatalog(name==='addPaymentMethod'?{payment_methods:paymentMethodLabels}:{products,payment_methods:paymentMethodLabels}).catch(error=>{hydrateBackendState(crmBackend.state);if(name==='addPaymentMethod'&&args[0]?.settings)el('settingsMethodStatus').textContent=error.message;else backendNotice(error.message);return null;});if(name==='addPaymentMethod')return pending.then(response=>response?result:null);}return result;};
}
