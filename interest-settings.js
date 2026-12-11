// Interest settings presentation and history management. Calculation remains in the existing cores.
let interestFormBaseline='',interestEditingPolicy=null,interestHistoryRows=[],interestHistoryRequest=0,interestSettingsSaving=false;
const leanOriginalLoad=loadInterestPolicyForm,leanOriginalSave=saveInterestPolicy;
function interestSettingsLive(){return typeof crmBackend!=='undefined'&&crmBackend.authenticated;}
function interestSettingsHistory(){return contracts.find(c=>c.id===el('interestPolicyTarget').value)?.interest_policy_history||interestSettings.history;}
function interestFormInput(){
  const input={status:el('interestEnabled').value==='active'?'active':el('interestEnabled').value==='on'?'preview':'disabled',enabled:el('interestEnabled').value!=='off',rate:el('interestRate').value,period:el('interestPeriod').value,effective_date:el('interestEffectiveDate').value,kind:el('interestKind').value||'default',day_count:el('interestDayCount').value,basis:interestSettingsLive()?'overdue_installment_principal':'remaining_principal_preview',allocation_order:el('interestAllocationOrder').value,contract_type:el('interestContractType').value,legal_review_reference:el('interestLegalReference').value};
  for(const [suffix,key] of [['Contract','contract_type_confirmed'],['Rate','rate_confirmed'],['Basis','basis_confirmed'],['Default','default_confirmed'],['Allocation','allocation_confirmed']])input[key]=el('interestConfirm'+suffix).checked;
  return input;
}
function populateLeanInterestForm(policy){
  const p=PolicySettingsCore.settings(policy);
  el('interestEnabled').value=p.status==='active'?'active':p.status==='preview'?'on':'off';
  for(const [id,key] of [['interestRate','rate'],['interestPeriod','period'],['interestEffectiveDate','effective_date'],['interestKind','kind'],['interestDayCount','day_count'],['interestAllocationOrder','allocation_order'],['interestContractType','contract_type'],['interestLegalReference','legal_review_reference']])el(id).value=p[key];
  for(const [suffix,key] of [['Contract','contract_type_confirmed'],['Rate','rate_confirmed'],['Basis','basis_confirmed'],['Default','default_confirmed'],['Allocation','allocation_confirmed']])el('interestConfirm'+suffix).checked=p[key];
  el('interestApprovalInfo').textContent=policy.approved_by?`อนุมัติโดย ${policy.approved_name||policy.approved_by} · ${policy.approved_at?new Date(policy.approved_at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}):''}`:'ยังไม่มีการอนุมัติเรียกเก็บจริง';
  syncLeanInterestControls();
}
function syncLeanInterestControls(){
  const value=el('interestEnabled').value;el('interestToggle').checked=value!=='off';el('interestPreviewMode').checked=value==='on';
  el('interestModeLabel').textContent=value==='on'?'คำนวณตัวอย่าง':value==='active'?'เรียกเก็บตามเงื่อนไขที่อนุมัติ':'';
  const admin=!interestSettingsLive()||crmBackend.user.role==='admin';
  el('interestToggle').disabled=!admin;el('interestPreviewMode').disabled=!admin;
  el('interestSaveButton').disabled=!admin||interestSettingsSaving||PolicySettingsCore.fingerprint(interestFormInput())===interestFormBaseline;
  el('interestNewButton').disabled=!admin||interestSettingsSaving;
}
function changeInterestToggle(){
  el('interestEnabled').value=el('interestToggle').checked?(el('interestPreviewMode').checked||!interestSettingsLive()?'on':'active'):'off';
  el('interestSettingsError').textContent='';syncLeanInterestControls();
  if(el('interestEnabled').value==='active'){
    const input=interestFormInput(),errors=InterestCore.validatePolicy({...input,approved_by:crmBackend.user.id,approved_at:new Date().toISOString()},crmBackend.capabilities);
    if(errors.length)el('interestSettingsError').textContent=errors.join(' · ')+' — ตรวจสอบในตั้งค่าเพิ่มเติม';
  }
}
function changeInterestPreview(){el('interestEnabled').value=el('interestToggle').checked?(el('interestPreviewMode').checked?'on':interestSettingsLive()?'active':'on'):'off';syncLeanInterestControls();}
loadInterestPolicyForm=function(){
  leanOriginalLoad();interestEditingPolicy=null;
  const p=interestSettingsHistory().slice().sort((a,b)=>(a.version||0)-(b.version||0)).at(-1)||{status:'disabled',rate:InterestCore.config.referenceRate,effective_date:todayBangkok()};
  populateLeanInterestForm(p);interestFormBaseline=PolicySettingsCore.fingerprint(interestFormInput());el('interestEditingLabel').textContent='';syncLeanInterestControls();
  renderLeanInterestHistory(interestSettingsHistory().slice().reverse().map(row=>({...row,can_edit:false,can_delete:false,lock_reason:'กำลังตรวจสอบการอ้างอิง'})));refreshInterestHistory();
};
function newInterestPolicy(){
  interestEditingPolicy=null;el('interestEffectiveDate').value=todayBangkok();el('interestEditingLabel').textContent='การตั้งค่าใหม่';el('interestSettingsError').textContent='';syncLeanInterestControls();
}
function leanHistoryStatus(p,list){
  if(p.status==='disabled'||p.enabled===false)return 'ไม่ได้ใช้งาน';
  if(p.status==='preview'||!p.status)return 'แบบร่าง';
  if(p.effective_date>todayBangkok())return 'รอเริ่มใช้งาน';
  const current=list.filter(row=>row.effective_date<=todayBangkok()).sort((a,b)=>a.effective_date.localeCompare(b.effective_date)||(a.version||0)-(b.version||0)).at(-1);
  return current?.id===p.id?'ใช้งานอยู่':'ไม่ได้ใช้งาน';
}
function leanPolicyIcon(kind){
  const paths={edit:'<path d="m18 2 4 4-14 14-6 2 2-6Z"/><path d="m14.5 5.5 4 4"/>',delete:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>'};
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${paths[kind]}</svg>`;
}
function renderLeanInterestHistory(rows){
  interestHistoryRows=rows;el('interestHistoryTitle').textContent=`ประวัติอัตราดอกเบี้ย (${rows.length})`;
  const admin=!interestSettingsLive()||crmBackend.user.role==='admin';
  el('interestRateHistory').innerHTML=rows.map((p,i)=>{
    const editLabel=p.can_edit?'แก้ไข':'สร้างเวอร์ชันใหม่ (รักษารายการเดิม)',reason=p.lock_reason||'รายการนี้ไม่สามารถลบได้';
    return `<tr><td>${escapeHtml(displayDate(p.effective_date))}</td><td>${escapeHtml(p.rate)}% / ${escapeHtml(interestPeriods[p.period]||'ยังไม่ระบุ')}${p.duplicate_of?'<span class="interest-duplicate" title="การตั้งค่าเหมือนรายการก่อนหน้า">ซ้ำ</span>':''}</td><td>${leanHistoryStatus(p,rows)}</td><td><div class="interest-history-actions"><button type="button" class="interest-icon" data-policy-edit="${i}" title="${editLabel}" aria-label="${editLabel}" ${admin?'':'disabled'}>${leanPolicyIcon('edit')}</button>${p.can_delete?`<button type="button" class="interest-icon danger" data-policy-delete="${i}" title="ลบ" aria-label="ลบ" ${admin?'':'disabled'}>${leanPolicyIcon('delete')}</button>`:`<button type="button" class="interest-icon locked" title="${escapeHtml(reason)}" aria-label="${escapeHtml(reason)}">${leanPolicyIcon('lock')}</button>`}</div></td></tr>`;
  }).join('')||'<tr><td colspan="4" class="muted">ยังไม่มีประวัติอัตราดอกเบี้ย</td></tr>';
}
async function refreshInterestHistory(){
  const request=++interestHistoryRequest,target=el('interestPolicyTarget').value;
  if(interestSettingsLive()){
    try{const result=await backendRequest('/api/policies'+(target==='defaults'?'':'?contract_id='+encodeURIComponent(target)));if(request===interestHistoryRequest)renderLeanInterestHistory(result.policies);}
    catch(error){if(request===interestHistoryRequest)el('interestSettingsError').textContent=error.message;}
    return;
  }
  // Prototype snapshots lack persisted identities: preserve them rather than guessing references.
  renderLeanInterestHistory(interestSettingsHistory().slice().reverse().map(p=>({...p,can_edit:false,can_delete:false,lock_reason:'ข้อมูลตัวอย่าง ไม่มีระบบตรวจสอบการอ้างอิงฝั่ง Server'})));
}
function editLeanInterestPolicy(index){
  const p=interestHistoryRows[index];if(!p||interestSettingsSaving)return;
  populateLeanInterestForm(p);el('interestSettingsError').textContent='';
  if(p.can_edit){interestEditingPolicy=p;interestFormBaseline=PolicySettingsCore.fingerprint(interestFormInput());el('interestEditingLabel').textContent='แก้ไขรายการเดิม';}
  else{interestEditingPolicy=null;interestFormBaseline=PolicySettingsCore.fingerprint(interestSettingsHistory().slice().sort((a,b)=>(a.version||0)-(b.version||0)).at(-1)||{});el('interestEffectiveDate').value=todayBangkok();el('interestEditingLabel').textContent='บันทึกเป็นเวอร์ชันใหม่';}
  syncLeanInterestControls();el('interestRate').focus();
}
async function deleteLeanInterestPolicy(index){
  const p=interestHistoryRows[index];if(!p?.can_delete||!interestSettingsLive()||interestSettingsSaving)return;
  if(!window.confirm(`ลบอัตรา ${p.rate}% เริ่มใช้ ${displayDate(p.effective_date)} หรือไม่?`))return;
  interestSettingsSaving=true;syncLeanInterestControls();
  try{const result=await backendRequest('/api/policies/'+encodeURIComponent(p.id),{method:'DELETE',body:{expected_fingerprint:PolicySettingsCore.fingerprint(p)}});hydrateBackendState(result.state);backendNotice('ลบรายการแล้ว');}
  catch(error){el('interestSettingsError').textContent=error.message;await refreshInterestHistory();}
  finally{interestSettingsSaving=false;syncLeanInterestControls();}
}
saveInterestPolicy=async function(event){
  event.preventDefault();if(interestSettingsSaving)return;
  const input=interestFormInput();
  if(PolicySettingsCore.fingerprint(input)===interestFormBaseline){backendNotice('ไม่มีการเปลี่ยนแปลงข้อมูล');return;}
  if(!interestSettingsLive()){leanOriginalSave(event);if(!el('interestSettingsError').textContent)backendNotice('บันทึกการตั้งค่าแล้ว');return;}
  interestSettingsSaving=true;syncLeanInterestControls();el('interestSettingsError').textContent='';
  try{
    const target=el('interestPolicyTarget').value,latest=interestSettingsHistory().slice().sort((a,b)=>(a.version||0)-(b.version||0)).at(-1);
    const result=await backendRequest('/api/policies'+(interestEditingPolicy?'/'+encodeURIComponent(interestEditingPolicy.id):''),{method:interestEditingPolicy?'PATCH':'POST',body:{policy:input,contract_id:target==='defaults'?null:target,expected_fingerprint:PolicySettingsCore.fingerprint(interestEditingPolicy||latest)}});
    hydrateBackendState(result.state);backendNotice(result.unchanged?'ไม่มีการเปลี่ยนแปลงข้อมูล':'บันทึกการตั้งค่าแล้ว');
  }catch(error){el('interestSettingsError').textContent=error.message;}
  finally{interestSettingsSaving=false;syncLeanInterestControls();}
};
(function initializeLeanInterestSurface(){
  const form=el('interestSettingsForm'),advanced=el('interestAdvanced'),card=el('interestSettingsCard');
  // Advanced controls stay associated with the existing form; the legal-terms form stays separate.
  advanced.querySelectorAll('input,select').forEach(control=>control.setAttribute('form','interestSettingsForm'));
  form.after(advanced);advanced.append(el('interestReadiness'),el('interestBasisHint'));
  form.querySelectorAll('p.muted').forEach(p=>advanced.append(p));
  const preview=document.createElement('label');preview.className='interest-preview';preview.innerHTML='<input id="interestPreviewMode" type="checkbox" onchange="changeInterestPreview()"> คำนวณตัวอย่าง (ไม่เรียกเก็บจริง)';advanced.append(preview);
  const approval=document.createElement('p');approval.id='interestApprovalInfo';approval.className='muted';advanced.append(approval,el('legalTermsSettings'));
  card.addEventListener('input',syncLeanInterestControls);card.addEventListener('change',syncLeanInterestControls);
  el('interestRateHistory').addEventListener('click',event=>{const edit=event.target.closest('[data-policy-edit]'),remove=event.target.closest('[data-policy-delete]');if(edit&&!edit.disabled)editLeanInterestPolicy(Number(edit.dataset.policyEdit));if(remove&&!remove.disabled)deleteLeanInterestPolicy(Number(remove.dataset.policyDelete));});
})();
const leanOriginalHydrate=hydrateBackendState;
hydrateBackendState=function(state){leanOriginalHydrate(state);el('interestAdvanced').querySelectorAll('input,select,button').forEach(control=>control.disabled=crmBackend.user.role!=='admin');el('interestKind').closest('.field').hidden=false;el('interestKind').disabled=true;syncLeanInterestControls();};
