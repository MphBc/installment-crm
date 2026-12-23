// file:// retains the isolated prototype. HTTP runs against the authenticated server.
const crmBackend={authenticated:false,user:null,csrf:'',token:'',refreshToken:'',expiresAt:0,authProvider:'',capabilities:{},revision:0,state:null,prototype:null};
const backendActive=()=>crmBackend.authenticated;
const backendCan=permission=>({admin:['payments','discount','waiver','edit','delete','policy','catalog'],manager:['payments','discount','waiver','edit','delete'],cashier:['payments'],viewer:[]})[crmBackend.user?.role]?.includes(permission)||false;
let backendPaymentKey=null,backendDeleteKey=null,backendDeleteReview=false,backendAdjustmentReview=null;
let backendRefreshing=null;
async function refreshBackendSession(){
  if(!crmBackend.refreshToken)throw Object.assign(Error('กรุณาเข้าสู่ระบบใหม่'),{status:401});
  if(!backendRefreshing)backendRefreshing=(async()=>{
    const response=await fetch(CRMApi.endpoint('/api/refresh'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refreshToken:crmBackend.refreshToken})});
    let data;try{data=await response.json();}catch{throw Error('Backend ไม่ตอบกลับเป็น JSON');}
    if(!response.ok)throw Object.assign(Error(data.error||'Session หมดอายุ'),{status:response.status});
    acceptBackendSession(data);
  })().catch(error=>{showBackendLogin();throw error;}).finally(()=>{backendRefreshing=null;});
  return backendRefreshing;
}
async function backendRequest(path,{method='GET',body,key,retried=false}={}){
  if(crmBackend.authProvider==='supabase'&&crmBackend.token&&path!=='/api/login'&&Date.now()>=crmBackend.expiresAt*1000-30000)await refreshBackendSession();
  key=key||crypto.randomUUID();
  const url=typeof CRMApi!=='undefined'?CRMApi.endpoint(path):path;
  const response=await fetch(url,{method,credentials:'same-origin',headers:{...(crmBackend.token?{Authorization:'Bearer '+crmBackend.token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...(method==='GET'?{}:{'X-CSRF-Token':crmBackend.csrf,'Idempotency-Key':key||crypto.randomUUID()})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const text=await response.text();let data;
  try{data=JSON.parse(text);}catch{throw Error('API ไม่ได้ตอบกลับเป็น JSON กรุณาตรวจ API Base URL และสถานะ Backend');}
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Backend ส่งข้อมูลไม่ถูกต้อง');
  if(!response.ok){if(response.status===401&&path!=='/api/login'){if(!retried&&crmBackend.authProvider==='supabase'&&crmBackend.refreshToken){await refreshBackendSession();return backendRequest(path,{method,body,key,retried:true});}showBackendLogin();}throw Object.assign(Error(data.error||'Server ไม่สามารถทำรายการได้'),{status:response.status,...data});}return data;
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
function showBackendLogin(){crmBackend.authenticated=false;crmBackend.token='';crmBackend.refreshToken='';crmBackend.expiresAt=0;document.querySelector('.app').inert=true;el('backendLogin').hidden=false;el('backendUsername').focus();}
function backendSnapshot(){return JSON.parse(JSON.stringify({products,customers,contracts,transactions,payment_methods:paymentMethodLabels}));}
async function initializeBackend(){
  if(location.protocol==='file:'){el('backendSession').hidden=false;el('backendUserLabel').textContent='โหมดตัวอย่าง';el('backendSession').title='ข้อมูลไม่บันทึกถาวร เปิดผ่าน Server เพื่อใช้งานข้อมูลจริง';el('backendSession').querySelector('button').hidden=true;return;}
  crmBackend.prototype=backendSnapshot();showBackendLogin();
  try{const result=await backendRequest('/api/session');acceptBackendSession(result);}catch(error){if(error.status!==401)el('backendLoginError').textContent=error.message;}
}
function acceptBackendSession(result){
  crmBackend.authenticated=true;crmBackend.user=result.user;crmBackend.csrf=result.csrf;crmBackend.token=result.accessToken||crmBackend.token||'';crmBackend.capabilities=result.capabilities;
  crmBackend.refreshToken=result.refreshToken||crmBackend.refreshToken;crmBackend.expiresAt=result.expiresAt||crmBackend.expiresAt;crmBackend.authProvider=result.authProvider||crmBackend.authProvider;
  if(result.state)hydrateBackendState(result.state);document.querySelector('.app').inert=false;el('backendLogin').hidden=true;
  el('backendSession').hidden=false;el('backendUserLabel').textContent=result.user.username;
}
async function backendLogin(event){
  event.preventDefault();el('backendLoginButton').disabled=true;el('backendLoginError').textContent='';
  try{const result=await backendRequest('/api/login',{method:'POST',body:{username:el('backendUsername').value,password:el('backendPassword').value}});el('backendPassword').value='';acceptBackendSession(result);}catch(error){el('backendLoginError').textContent=error.message;}finally{el('backendLoginButton').disabled=false;}
}
async function backendLogout(){try{await backendRequest('/api/logout',{method:'POST',body:{}});location.reload();}catch(error){backendNotice(error.message);}}
function hydrateBackendState(state){
  crmBackend.state=JSON.parse(JSON.stringify(state));crmBackend.revision=state.revision;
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
  el('backendManagement').hidden=!manager;el('backendUserForm').hidden=!admin;
  el('backendUsersButton').hidden=!admin;
  el('backendImportButton').hidden=!admin||!!state.contracts.length||!!state.customers.length||!!state.products.length;
  el('backendMigrationField').hidden=el('backendImportButton').hidden;
  if(visibleProfileCustomerId&&customers.some(c=>c.id===visibleProfileCustomerId))showCustomerProfile(visibleProfileCustomerId,false);
  if(visibleContractDetailId&&contracts.some(c=>c.id===visibleContractDetailId))showContractDetails(visibleContractDetailId,false);
  if(el('paymentModal').classList.contains('open')&&!quickPaymentState?.transactionId)updatePaymentOverdue();
}
async function refreshBackendState(){try{hydrateBackendState((await backendRequest('/api/state')).state);}catch(error){backendNotice(error.message);}}
async function backendProductForStorage(product){
  const next=JSON.parse(JSON.stringify(product)),convert=async src=>{if(typeof src!=='string'||!src.startsWith('blob:'))return src;const blob=await (await fetch(src)).blob();return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});};
  next.images=await Promise.all((next.images||[]).map(convert));if(next.image)next.image=await convert(next.image);return next;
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
async function persistBackendProduct(product,index){
  el('productError').textContent='';
  try{
    product=await backendProductForStorage(product);
    const next=products.slice();if(index<0)next.push(product);else next[index]=product;await persistBackendCatalog({products:next});closeProduct();
  }catch(error){el('productError').textContent=error.message;}
}
async function persistBackendCustomer(customer,contract,isNew){
  el('saveCustomerButton').disabled=true;
  try{const discount=Number(el('initialDiscount').value);await persistBackendCatalog({customers:isNew?[...customers,customer]:customers,contracts:[...contracts,contract],initial_discounts:discount>0?[{contract_id:contract.id,amount:discount,note:el('initialDiscountNote').value.trim()}]:[]});closeCustomer();showCustomerProfile(customer.id);}
  catch(error){customerSaveCommitted=false;el('customerError').textContent=error.message;}finally{el('saveCustomerButton').disabled=false;}
}
async function persistBackendCustomerEdit(customer,fields,drafts){
  try{await persistBackendCatalog({customers:customers.map(c=>c.id===customer.id?{...c,...fields}:c),contracts:contracts.map(c=>drafts.has(c.id)?{...c,...drafts.get(c.id)}:c)});closeModal('editCustomerModal');}
  catch(error){el('editCustomerError').textContent=error.message;}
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
  window[name]=function(...args){const before=backendActive()?JSON.stringify([products,paymentMethodLabels]):null,result=original(...args);if(before&&before!==JSON.stringify([products,paymentMethodLabels]))persistBackendCatalog({products,payment_methods:paymentMethodLabels}).catch(error=>{hydrateBackendState(crmBackend.state);backendNotice(error.message);});return result;};
}
