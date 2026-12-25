// Persistent, nonfinancial adjustments. Raw Payment Gap remains the interest source.
let overdueDeleteState=null,overdueOverrideBusy=false;
const transactionHistoryPaging=new Map();
function overdueOverrides(){return crmBackend.state?.overdue_overrides||[];}
function paymentGapBehaviorState(contract,asOf=todayBangkok()){return OverdueOverrideCore.behavior(contract,transactions,overdueOverrides(),asOf);}
function overdueRelatedInterest(contractId,sourceId,raw){return transactions.filter(t=>t.contract_id===contractId).flatMap(t=>(t.interest_records||[]).filter(r=>t.id===sourceId||raw?.period_start&&r.period_start===raw.period_start).map(record=>({transaction:t,record})));}
function openOverdueEditor(contractId,sourceId){
  if(!backendActive())return backendNotice('การปรับรายการขาดส่งต้องเปิดผ่าน Server');if(!backendCan('edit'))return backendNotice('ไม่มีสิทธิ์แก้ไขรายการ');
  const c=contracts.find(c=>c.id===contractId);if(!c)return;const raw=OverdueOverrideCore.references(c,transactions).get(sourceId),existing=overdueOverrides().find(o=>o.contract_id===contractId&&o.source_transaction_id===sourceId);if(!raw&&!existing)return;
  closeModal('overdueOverridesModal');const form=el('overdueOverrideForm');form.reset();Object.assign(form.dataset,{contractId,sourceId,revision:crmBackend.revision,gapReference:raw?.gap_reference||'',pendingAction:''});
  const current=raw?OverdueOverrideCore.resolve(raw,existing):null;el('overdueOriginalDays').value=raw?.original_days??existing.original_days;el('overdueAdjustedDays').value=current?.days??existing.adjusted_days;
  el('overdueOriginalPeriods').value=raw?.original_periods??existing.original_periods;el('overdueAdjustedPeriods').value=current?.periods??existing.adjusted_periods;
  el('overdueOverridePeriodFields').hidden=c.frequency==='daily';el('overdueAdjustedPeriods').required=c.frequency!=='daily';
  el('overdueOverrideAction').value='edit';el('overdueOverrideAction').querySelector('[value="waive"]').disabled=!backendCan('waiver');el('overdueOverrideReason').value='';
  el('overdueOverrideIdentity').textContent=`สัญญา #${contractId} · ${displayDate(raw?.period_start||existing.period_start)} – ${displayDate(raw?.period_end||existing.period_end)}`;
  el('overdueOverrideError').textContent='';el('overdueOverrideReview').textContent=!raw?'ช่วงขาดส่งเดิมไม่อยู่ในประวัติปัจจุบัน คืนค่าระบบได้เท่านั้น':current?.status==='needs_review'?'ช่วงขาดส่งเปลี่ยนจากรายการเดิม ตรวจสอบค่าที่ระบบคำนวณใหม่ก่อนบันทึก':'';
  el('overdueOverrideSave').disabled=!raw;el('overdueOverrideRestore').hidden=!existing||existing.status==='restored';
  const related=overdueRelatedInterest(contractId,sourceId,raw||existing);el('overdueOverrideInterest').hidden=!related.length;el('overdueOverrideInterest').innerHTML=related.length?`ดอกเบี้ยที่บันทึกแล้ว ฿${money(related.reduce((s,r)=>s+r.record.amount_cents,0)/100)} คงเดิม ${(backendCan('policy')?related:[]).map(({record})=>`<button type="button" data-overdue-interest="${escapeHtml('interest:'+record.id)}">ปรับดอกเบี้ยแยก</button>`).join('')}`:'';
  syncOverdueOverrideForm();openModal('overdueOverrideModal');el('overdueAdjustedDays').focus();
}
function syncOverdueOverrideForm(){const waived=el('overdueOverrideAction').value==='waive';el('overdueAdjustedDays').readOnly=waived;el('overdueAdjustedPeriods').readOnly=waived;if(waived){el('overdueAdjustedDays').value=0;el('overdueAdjustedPeriods').value=0;}}
async function saveOverdueOverride(event,action=null){
  event?.preventDefault();if(overdueOverrideBusy)return;const form=el('overdueOverrideForm'),reason=el('overdueOverrideReason').value.trim();if(!reason){el('overdueOverrideError').textContent='กรุณาระบุเหตุผล';el('overdueOverrideReason').focus();return;}
  overdueOverrideBusy=true;el('overdueOverrideSave').disabled=true;el('overdueOverrideRestore').disabled=true;el('overdueOverrideError').textContent='';
  try{const result=await backendRequest('/api/contracts/'+encodeURIComponent(form.dataset.contractId)+'/overdue/'+encodeURIComponent(form.dataset.sourceId),{method:'PATCH',body:{action_type:action||el('overdueOverrideAction').value,adjusted_days:Number(el('overdueAdjustedDays').value),adjusted_periods:Number(el('overdueAdjustedPeriods').value),reason,expected_revision:Number(form.dataset.revision),expected_gap_reference:form.dataset.gapReference}});hydrateBackendState(result.state);closeModal('overdueOverrideModal');backendNotice(action==='restore'?'คืนค่าขาดส่งตามระบบแล้ว':'บันทึกการปรับขาดส่งแล้ว');}
  catch(error){el('overdueOverrideError').textContent=error.message;}finally{overdueOverrideBusy=false;el('overdueOverrideSave').disabled=!form.dataset.gapReference;el('overdueOverrideRestore').disabled=false;}
}
function openOverdueOverrideList(contractId){
  const entries=overdueOverrides().filter(o=>o.contract_id===contractId&&o.status!=='restored');
  el('overdueOverrideList').innerHTML=entries.map(o=>`<tr><td>${escapeHtml(displayDate(o.period_end))}<br><small>${escapeHtml({edit:'แก้ไขข้อมูล',waive:'ร้านยกเว้น',void:'ลบแถว'}[o.action_type])}${o.relationship_status==='needs_review'?' · ต้องทบทวน':''}</small></td><td class="multiline">${escapeHtml(o.reason)}</td><td><button type="button" data-overdue-open="${escapeHtml(o.source_transaction_id)}" data-overdue-contract="${escapeHtml(contractId)}">ตรวจ / คืนค่า</button></td></tr>`).join('')||'<tr><td colspan="3">ไม่มีรายการที่ปรับ</td></tr>';openModal('overdueOverridesModal');
}
const overdueOldEdit=editTransactionDisplayRow;
editTransactionDisplayRow=function(id){const row=findTransactionDisplayRow(id);if(row?.rowType==='overdue')return openOverdueEditor(row.contractId,row.transactionId);return overdueOldEdit(id);};
const overdueOldDelete=deleteTransactionDisplayRow;
deleteTransactionDisplayRow=function(id){overdueDeleteState=null;const row=findTransactionDisplayRow(id);if(row?.rowType!=='overdue')return overdueOldDelete(id);if(!backendActive())return backendNotice('การลบแถวขาดส่งต้องเปิดผ่าน Server');if(!backendCan('delete'))return backendNotice('ไม่มีสิทธิ์ลบรายการ');
  overdueDeleteState={row,revision:crmBackend.revision};el('deleteTransactionSummary').hidden=true;el('deleteTransactionMessage').hidden=false;el('deleteTransactionReasonField').hidden=false;el('deleteTransactionReason').value='';el('deleteTransactionMessage').textContent=`ลบแถว ${row.displayLabel} · ${displayDate(row.overdue.raw.period_start)} – ${displayDate(row.overdue.raw.period_end)} โดยคงรายการรับชำระและยอดหนี้เดิม`;
  el('deleteTransactionModal').setAttribute('aria-describedby','deleteTransactionMessage');
  el('deleteTransactionRetry').hidden=true;el('deleteTransactionModal').querySelector('.btn-danger').disabled=false;
  const fees=overdueRelatedInterest(row.contractId,row.transactionId,row.overdue.raw);el('deleteTransactionAdjustment').textContent=fees.length?`ดอกเบี้ยที่บันทึกแล้ว ฿${money(fees.reduce((s,f)=>s+f.record.amount_cents,0)/100)} จะคงเดิม สามารถปรับดอกเบี้ยแยกจากแถวดอกเบี้ยได้`:'';el('deleteTransactionModal').querySelector('.btn-danger').textContent='ยืนยันลบแถวขาดส่ง';openModal('deleteTransactionModal');
};
const overdueOldConfirmDelete=confirmDeleteTransaction;
confirmDeleteTransaction=async function(){if(!overdueDeleteState)return overdueOldConfirmDelete();if(overdueOverrideBusy||!el('deleteTransactionModal').classList.contains('open'))return;const reason=el('deleteTransactionReason').value.trim();if(!reason){el('deleteTransactionAdjustment').textContent='กรุณาระบุเหตุผลการลบ';return;}
  const state=overdueDeleteState,row=state.row,button=el('deleteTransactionModal').querySelector('.btn-danger');overdueOverrideBusy=true;button.disabled=true;
  try{const result=await backendRequest('/api/contracts/'+encodeURIComponent(row.contractId)+'/overdue/'+encodeURIComponent(row.transactionId),{method:'DELETE',body:{reason,expected_revision:state.revision,expected_gap_reference:row.overdue.raw.gap_reference}});hydrateBackendState(result.state);overdueDeleteState=null;closeModal('deleteTransactionModal');backendNotice('ลบแถวขาดส่งแล้ว รายการรับชำระคงเดิม');}catch(error){el('deleteTransactionAdjustment').textContent=error.message;}finally{overdueOverrideBusy=false;button.disabled=false;}
};
function overdueBehaviorMarkup(contract){const s=paymentGapBehaviorState(contract),active=overdueOverrides().some(o=>o.contract_id===contract.id&&o.status!=='restored');return `<div class="overdue-behavior" aria-live="polite"><span>ขาดส่งสะสม <b>${s.totalMissedDays} วัน</b></span><span><b>${s.overduePeriodCount} ครั้ง</b></span><span>ต่อเนื่องสูงสุด <b>${s.longestMissedDays} วัน</b></span>${s.waivedPeriodCount?`<span>ร้านยกเว้น ${s.waivedPeriodCount} ครั้ง · ${s.waivedDays} วัน</span>`:''}${s.needsReview?`<span class="overdue-review-label">ต้องทบทวน ${s.needsReview} รายการ</span>`:''}${active?`<button type="button" data-overdue-list="${escapeHtml(contract.id)}">รายการขาดส่งที่ปรับ</button>`:''}</div>`;}
const overdueOldHistoryHeader=paymentHistoryHeader;
paymentHistoryHeader=function(title,customerId,contractId='',customerPicker=false){const header=overdueOldHistoryHeader(title,customerId,contractId,customerPicker),c=contracts.find(c=>c.id===contractId),markup=c?overdueBehaviorMarkup(c):'';return header+(customerPicker?`<div id="customerOverdueBehavior">${markup}</div>`:markup);};
function paginateTransactionHistory(rowsId){
  const body=el(rowsId);if(!body)return;const rows=[...body.rows].filter(r=>r.dataset.displayRowId),state=transactionHistoryPaging.get(rowsId)||{size:20,page:1},pages=Math.max(1,Math.ceil(rows.length/state.size));state.page=Math.max(1,Math.min(state.page,pages));transactionHistoryPaging.set(rowsId,state);
  rows.forEach((row,index)=>row.hidden=index<(state.page-1)*state.size||index>=state.page*state.size);
  let controls=el(rowsId+'Pagination');if(!controls){controls=document.createElement('div');controls.id=rowsId+'Pagination';controls.className='history-pagination';body.closest('.table-wrap').after(controls);}
  controls.hidden=!rows.length;controls.innerHTML=`<label>แสดง <select aria-label="จำนวนแถวประวัติรายการ" data-history-size="${rowsId}">${[20,50,100].map(size=>`<option value="${size}" ${size===state.size?'selected':''}>${size}</option>`).join('')}</select> แถว</label><span>หน้า ${state.page} / ${pages} · ${rows.length} แถว</span><button type="button" data-history-page="${rowsId}" data-direction="-1" ${state.page===1?'disabled':''} aria-label="ประวัติหน้าก่อน">←</button><button type="button" data-history-page="${rowsId}" data-direction="1" ${state.page===pages?'disabled':''} aria-label="ประวัติหน้าถัดไป">→</button>`;
}
const overdueOldProfile=showCustomerProfile;
showCustomerProfile=function(...args){const result=overdueOldProfile(...args);paginateTransactionHistory('customerPaymentHistoryRows');return result;};
const overdueOldContract=showContractDetails;
showContractDetails=function(...args){const result=overdueOldContract(...args);paginateTransactionHistory('contractPaymentHistoryRows');return result;};
const overdueOldFilterHistory=filterCustomerPaymentHistory;
filterCustomerPaymentHistory=function(...args){const result=overdueOldFilterHistory(...args);transactionHistoryPaging.set('customerPaymentHistoryRows',{size:transactionHistoryPaging.get('customerPaymentHistoryRows')?.size||20,page:1});const placeholder=el('customerOverdueBehavior'),contract=contracts.find(c=>c.id===customerHistoryContractId);if(placeholder)placeholder.innerHTML=contract?overdueBehaviorMarkup(contract):'';paginateTransactionHistory('customerPaymentHistoryRows');return result;};
document.addEventListener('click',event=>{
  const list=event.target.closest('[data-overdue-list]');if(list)return openOverdueOverrideList(list.dataset.overdueList);
  const open=event.target.closest('[data-overdue-open]');if(open)return openOverdueEditor(open.dataset.overdueContract,open.dataset.overdueOpen);
  const interest=event.target.closest('[data-overdue-interest]');if(interest){closeModal('overdueOverrideModal');return editTransactionDisplayRow(interest.dataset.overdueInterest);}
  const page=event.target.closest('[data-history-page]');if(page){const state=transactionHistoryPaging.get(page.dataset.historyPage);state.page+=Number(page.dataset.direction);paginateTransactionHistory(page.dataset.historyPage);}
});
document.addEventListener('change',event=>{const select=event.target.closest('[data-history-size]');if(select){transactionHistoryPaging.set(select.dataset.historySize,{size:Number(select.value),page:1});paginateTransactionHistory(select.dataset.historySize);}});
