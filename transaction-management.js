// Shared history actions. Receipt editing preserves independently approved fees.
let transactionEditReview=null,transactionDeleteReview=null,transactionInterestReview=null,transactionManagedBusy=false;
function findTransactionDisplayRow(id){const separator=id.indexOf(':'),type=id.slice(0,separator),key=id.slice(separator+1),source=type==='interest'?transactions.find(t=>t.interest_records?.some(r=>r.id===key)):transactions.find(t=>t.id===key);return source?buildTransactionDisplayRows(source.contract_id).find(row=>row.id===id)||null:null;}
function transactionReviewText(review){return `หนี้คงเหลือ ฿${money(review.before_balance)} → ฿${money(review.after_balance)}`+(review.allocations||[]).map(a=>`\n${a.id}: รับเงินจริง ฿${money(a.cash)} · เงินต้น ฿${money(a.before_principal)} → ฿${money(a.after_principal)} · ดอกเบี้ย ฿${money(a.before_interest)} → ฿${money(a.after_interest)}`).join('')+'\nตรวจสอบแล้วกดปุ่มยืนยันอีกครั้ง';}
async function managedTransactionRequest(path,method,body,review){
  const signature=JSON.stringify(body),same=review?.signature===signature;
  try{return {result:await backendRequest(path,{method,body:{...body,...(same?{confirm_effects:true,effects_token:review.token}:{})},key:same?review.key:crypto.randomUUID()})};}
  catch(error){if(error.code==='EFFECTS_REVIEW_REQUIRED')return {review:{signature,token:error.adjustment.review_token,key:crypto.randomUUID()},message:transactionReviewText(error.adjustment),impact:error.adjustment};throw error;}
}
function showTransactionDisplayDetail(id){
  const row=findTransactionDisplayRow(id);if(!row||row.rowType==='overdue')return;
  const t=row.transaction,r=row.record,kind={payment:'รับชำระเงิน',interest:'ดอกเบี้ย',discount:'ส่วนลด',promotion:'โปรโมชั่น',interest_waiver:'ยกเว้นดอกเบี้ย'}[row.rowType]||row.displayLabel;
  const fields=[['ประเภทรายการ',kind],['วันที่ / เวลา',row.dateTime.split(' ')[0].split('-').reverse().join('/')+' '+(row.dateTime.split(' ')[1]||'')]];
  if(row.rowType==='payment')fields.push(['รับเงินจริง','฿'+money(t.amount)],['ตัดเงินต้น','฿'+money(transactionPrincipal(t))],['ตัดดอกเบี้ย','฿'+money(t.interest_amount||0)]);
  else fields.push([kind,'฿'+money(Math.abs(row.displayAmount||0))]);
  if(r){const m=r.calculation||{};fields.push(['จำนวนวันขาดส่ง',String(m.adjusted_overdue_days??m.original_overdue_days??0)+' วัน'],['อัตราดอกเบี้ย',String(m.interest_rate??m.rate??'')+'%'],['ฐานคำนวณ','฿'+money(m.interest_calculation_base||0)]);}
  else if(t.payment_gap?.missedDays)fields.push(['ขาดส่ง',t.payment_gap.missedDays+' วัน']);
  fields.push(['หนี้ก่อนรายการ','฿'+money(row.balanceBefore)],['หนี้หลังรายการ','฿'+money(row.balanceAfter)]);
  if(row.paymentMethod!=='-')fields.push(['ช่องทาง',row.paymentMethod]);
  const note=r?row.note:transactionNotes(t,false);if(note)fields.push(['หมายเหตุ',note]);
  el('financialDetailTitle').textContent='รายละเอียด'+kind;
  el('financialDetailValues').innerHTML=fields.map(([label,value])=>`<div><dt>${escapeHtml(label)}</dt><dd class="transaction-detail-value">${escapeHtml(value)}</dd></div>`).join('');openModal('contractFinancialDetailModal');
}
function editTransactionDisplayRow(id){const row=findTransactionDisplayRow(id);if(!row?.editable)return;if(row.rowType==='interest'){if(!backendActive())return backendNotice('การแก้ดอกเบี้ยต้องเปิดผ่าน Server');openTransactionInterestEditor(row);}else openEditTransaction(row.transactionId);}
function openTransactionInterestEditor(row){
  if(!backendCan('edit')||!backendCan('policy'))return backendNotice('ไม่มีสิทธิ์แก้ไขดอกเบี้ย');
  transactionInterestReview=null;const form=el('transactionInterestForm');form.reset();delete form.dataset.manual;form.dataset.rowId=row.id;form.dataset.revision=crmBackend.revision;
  const m=row.record.calculation||{};el('transactionInterestDate').value=row.dateTime.slice(0,10);el('transactionInterestTime').value=row.dateTime.slice(11)||'00:00';
  el('transactionInterestDays').value=m.adjusted_overdue_days??m.original_overdue_days??0;el('transactionInterestRate').value=m.interest_rate??m.rate??InterestCore.config.referenceRate;el('transactionInterestBase').value=m.interest_calculation_base??0;el('transactionInterestAmount').value=row.record.amount_cents/100;el('transactionInterestNote').value=row.record.note||'';
  el('transactionInterestError').textContent='';el('transactionInterestReview').textContent='';el('transactionInterestSave').textContent='ตรวจสอบและบันทึก';openModal('transactionInterestModal');
}
async function saveTransactionInterest(event){
  event.preventDefault();if(transactionManagedBusy)return;const form=event.currentTarget,row=findTransactionDisplayRow(form.dataset.rowId);if(!row)return;
  const body={amount:el('transactionInterestAmount').value,transaction_date:el('transactionInterestDate').value,transaction_time:el('transactionInterestTime').value,adjusted_days:Number(el('transactionInterestDays').value),rate:el('transactionInterestRate').value,base_amount:el('transactionInterestBase').value,note:el('transactionInterestNote').value,revision_reason:el('transactionInterestReason').value.trim(),expected_revision:Number(form.dataset.revision)};
  transactionManagedBusy=true;el('transactionInterestSave').disabled=true;el('transactionInterestError').textContent='';
  try{const response=await managedTransactionRequest('/api/transactions/'+encodeURIComponent(row.transactionId)+'/interest/'+encodeURIComponent(row.recordId),'PATCH',body,transactionInterestReview);if(response.review){transactionInterestReview=response.review;el('transactionInterestReview').textContent=response.message;el('transactionInterestSave').textContent='ยืนยันผลกระทบและบันทึก';}else{hydrateBackendState(response.result.state);closeModal('transactionInterestModal');backendNotice('บันทึกดอกเบี้ยแล้ว');}}
  catch(error){el('transactionInterestError').textContent=error.message;}finally{transactionManagedBusy=false;el('transactionInterestSave').disabled=false;}
}
function renderTransactionDeleteSummary(row,impact=null){
  const labels={payment:'ยอดชำระที่ลบ',interest:'ดอกเบี้ยที่ลบ',discount:'ส่วนลดที่ลบ',promotion:'โปรโมชั่นที่ลบ',interest_waiver:'ยอดยกเว้นดอกเบี้ยที่ลบ'};
  const [date,time]=row.dateTime.split(' '),before=impact?.before_balance??calculateContractFinancials(row.contractId).outstandingBalance;
  el('deleteTransactionMessage').hidden=true;el('deleteTransactionSummary').hidden=false;
  el('deleteTransactionModal').setAttribute('aria-describedby','deleteTransactionSummary');
  el('deleteTransactionDate').textContent=displayDate(date)+(time?' '+time:'');
  el('deleteTransactionAmountLabel').textContent=labels[row.rowType]||'ยอดรายการที่ลบ';
  el('deleteTransactionAmount').textContent='฿'+Number(Math.abs(row.displayAmount||0)).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  el('deleteTransactionBefore').textContent='฿'+money(before);
  el('deleteTransactionAfter').textContent=impact?'฿'+money(impact.after_balance):'รอตรวจสอบ';
  el('deleteTransactionAfter').classList.toggle('is-increase',!!impact&&moneyCents(impact.after_balance)>moneyCents(impact.before_balance));
  const details=el('deleteTransactionAllocationDetails'),count=impact?.allocations?.length||0;
  details.hidden=!count;details.open=false;
  el('deleteTransactionAllocationLabel').textContent=`การจัดสรรเปลี่ยน ${count} รายการ`;
  el('deleteTransactionAllocationText').textContent=impact?transactionReviewText(impact).split('\n').slice(1,-1).join('\n'):'';
}
function resetTransactionDeletePreview(){
  if(!transactionDeleteReview||el('deleteTransactionSummary').hidden||transactionManagedBusy)return;
  transactionDeleteReview.finalToken=null;transactionDeleteReview.request=null;
  el('deleteTransactionModal').querySelector('.btn-danger').textContent='ยืนยันการลบ';
  if(transactionDeleteReview.impact)showTransactionDeleteImpact(transactionDeleteReview,transactionDeleteReview.impact);
}
function transactionDeletePath(row){return '/api/transactions/'+encodeURIComponent(row.transactionId)+(row.rowType==='interest'?'/interest/'+encodeURIComponent(row.recordId):'');}
function transactionDeleteCurrent(state){return transactionDeleteReview===state&&!el('deleteTransactionSummary').hidden&&el('deleteTransactionModal').classList.contains('open');}
function showTransactionDeleteImpact(state,impact){
  if(typeof impact?.requires_extra_confirmation!=='boolean'||!Number.isFinite(impact.before_balance)||!Number.isFinite(impact.after_balance)||!impact.review_token)throw Error('ไม่สามารถตรวจสอบผลกระทบได้ กรุณาตรวจเวอร์ชัน Backend');
  state.impact=impact;state.token=impact.review_token;state.failed=false;
  renderTransactionDeleteSummary(state.row,impact);
  el('deleteTransactionAdjustment').textContent=impact.requires_extra_confirmation?(impact.impact_reasons||[]).join('\n'):'';
}
async function loadTransactionDeletePreview(state,{refresh=false}={}){
  state.loading=true;state.failed=false;state.impact=null;state.finalToken=null;state.request=null;
  const button=el('deleteTransactionModal').querySelector('.btn-danger');
  button.disabled=true;button.textContent='ยืนยันการลบ';el('deleteTransactionRetry').hidden=true;
  el('deleteTransactionSummary').setAttribute('aria-busy','true');renderTransactionDeleteSummary(state.row);
  el('deleteTransactionAfter').textContent='กำลังตรวจสอบ…';el('deleteTransactionAdjustment').textContent='กำลังตรวจสอบผลกระทบ…';
  try{
    if(refresh){
      const latest=await backendRequest('/api/state');if(!transactionDeleteCurrent(state))return;
      hydrateBackendState(latest.state);state.revision=crmBackend.revision;
      const row=findTransactionDisplayRow(state.row.id);if(!row?.deletable)throw Error('รายการนี้เปลี่ยนแปลงหรือถูกลบแล้ว กรุณาเปิดประวัติรายการใหม่');state.row=row;
    }
    const response=await managedTransactionRequest(transactionDeletePath(state.row),'DELETE',{expected_revision:state.revision,manage_independently:true,delete_flow:'automatic',preview_only:true},null);
    if(!transactionDeleteCurrent(state))return;
    if(!response.review)throw Error('ไม่สามารถตรวจสอบผลกระทบได้');
    showTransactionDeleteImpact(state,response.impact);
    if(refresh)el('deleteTransactionAdjustment').textContent='ข้อมูลเปลี่ยนแปลง โปรดยืนยันยอดล่าสุด'+(response.impact.requires_extra_confirmation?'\n'+response.impact.impact_reasons.join('\n'):'');
  }catch(error){
    if(!transactionDeleteCurrent(state))return;
    if(error.code==='STALE_STATE'&&!refresh)return await loadTransactionDeletePreview(state,{refresh:true});
    state.failed=true;state.impact=null;el('deleteTransactionAfter').textContent='ตรวจสอบไม่สำเร็จ';
    el('deleteTransactionAdjustment').textContent=error.message;el('deleteTransactionRetry').hidden=false;
  }finally{
    state.loading=false;
    if(transactionDeleteCurrent(state)){el('deleteTransactionSummary').setAttribute('aria-busy','false');button.disabled=state.failed||!state.impact;}
  }
}
function retryTransactionDeletePreview(){const state=transactionDeleteReview;if(!state||state.loading||transactionManagedBusy||!transactionDeleteCurrent(state))return;state.promise=loadTransactionDeletePreview(state,{refresh:true});return state.promise;}
function deleteTransactionDisplayRow(id){
  if(transactionManagedBusy)return;
  const row=findTransactionDisplayRow(id);if(!row?.deletable)return;if(!backendActive())return requestDeleteTransaction(row.transactionId);
  if(!backendCan('delete'))return backendNotice('ไม่มีสิทธิ์ลบรายการ');
  transactionDeleteReview={row,revision:crmBackend.revision,loading:true,impact:null,finalToken:null,request:null};pendingDeleteTransactionId=row.transactionId;
  el('deleteTransactionReasonField').hidden=false;el('deleteTransactionReason').value='';el('deleteTransactionAdjustment').textContent='';
  renderTransactionDeleteSummary(row);
  el('deleteTransactionModal').querySelector('.btn-danger').textContent='ยืนยันการลบ';openModal('deleteTransactionModal');
  transactionDeleteReview.promise=loadTransactionDeletePreview(transactionDeleteReview);return transactionDeleteReview.promise;
}
const managedOriginalDelete=confirmDeleteTransaction,managedOriginalRequestDelete=requestDeleteTransaction;
requestDeleteTransaction=function(id){if(backendActive()){const t=transactions.find(t=>t.id===id);if(t)return deleteTransactionDisplayRow('transaction:'+id);}return managedOriginalRequestDelete(id);};
confirmDeleteTransaction=async function(){
  if(!backendActive()||!transactionDeleteReview)return managedOriginalDelete();if(transactionManagedBusy)return;
  if(!transactionDeleteCurrent(transactionDeleteReview)||transactionDeleteReview.loading||transactionDeleteReview.failed||!transactionDeleteReview.impact)return;
  const state=transactionDeleteReview,row=state.row,reason=el('deleteTransactionReason').value.trim();if(!reason){el('deleteTransactionAdjustment').textContent='กรุณาระบุเหตุผลการลบ';return;}
  const button=el('deleteTransactionModal').querySelector('.btn-danger');transactionManagedBusy=true;button.disabled=true;el('deleteTransactionReason').disabled=true;
  try{
    const body={revision_reason:reason,expected_revision:state.revision,manage_independently:true,delete_flow:'automatic',confirm_effects:true,effects_token:state.token,...(state.finalToken?{final_confirmation_token:state.finalToken}:{})},signature=JSON.stringify(body);
    if(state.request?.signature!==signature)state.request={signature,key:crypto.randomUUID()};
    const result=await backendRequest(transactionDeletePath(row),{method:'DELETE',body,key:state.request.key});
    hydrateBackendState(result.state);
    if(transactionDeleteCurrent(state)){transactionDeleteReview=null;pendingDeleteTransactionId=null;closeModal('deleteTransactionModal');}
    backendNotice('ลบรายการสำเร็จ');
  }catch(error){
    if(!transactionDeleteCurrent(state))return;
    if(error.code==='DELETE_FINAL_CONFIRMATION_REQUIRED'){
      showTransactionDeleteImpact(state,error.adjustment);state.finalToken=error.adjustment.final_confirmation_token;state.request=null;
      button.textContent='ยืนยันผลกระทบและลบ';
    }else if(['STALE_STATE','EFFECTS_REVIEW_REQUIRED'].includes(error.code)){
      state.promise=loadTransactionDeletePreview(state,{refresh:true});await state.promise;
    }else{
      el('deleteTransactionAdjustment').textContent=error.message;
      if(error.status===404||['INTEREST_REVIEW_REQUIRED','GAP_CHANGED'].includes(error.code)){
        state.failed=true;state.impact=null;el('deleteTransactionAfter').textContent='ตรวจสอบไม่สำเร็จ';el('deleteTransactionRetry').hidden=false;
      }
    }
  }finally{transactionManagedBusy=false;if(transactionDeleteCurrent(state))button.disabled=state.loading||state.failed||!state.impact;el('deleteTransactionReason').disabled=false;}
};
const managedOriginalOpenEdit=openEditTransaction;
openEditTransaction=function(id){transactionEditReview=null;managedOriginalOpenEdit(id);if(backendActive()){el('paymentForm').dataset.editRevision=crmBackend.revision;el('transactionType').disabled=true;el('paymentAdjustmentReview').hidden=false;el('paymentAdjustmentReview').querySelector('label').textContent='เหตุผลการแก้ไขรายการ';el('paymentAmount').removeAttribute('max');el('transactionAmountLabel').textContent=el('transactionType').value==='payment'?'ยอดรับเงินจริง (บาท)':'จำนวนเงิน (บาท)';}};
const managedOriginalResetQuick=resetQuickPayment;
resetQuickPayment=function(...args){el('transactionType').disabled=false;return managedOriginalResetQuick(...args);};
const managedOriginalSegments=syncPaymentTypeSegments;
syncPaymentTypeSegments=function(){managedOriginalSegments();if(backendActive()&&editingTransactionId)el('paymentTypeSegments').querySelectorAll('button').forEach(button=>button.disabled=true);};
const managedOriginalRenderOverdue=renderPaymentOverdue;
renderPaymentOverdue=function(data){if(backendActive()&&editingTransactionId){editableInterestReset();el('paymentOverdueCard').hidden=true;el('paymentInterestField').hidden=true;el('paymentSummaryCards').classList.remove('is-overdue');el('paymentSummaryCards').classList.add('is-normal');return;}return managedOriginalRenderOverdue(data);};
const managedOriginalFooter=editableInterestFooter;
editableInterestFooter=function(){if(backendActive()&&editingTransactionId){const t=transactions.find(t=>t.id===editingTransactionId);el('transactionAmountLabel').textContent=t?.transaction_type==='payment'?'ยอดรับเงินจริง (บาท)':'จำนวนเงิน (บาท)';el('paymentAmount').removeAttribute('max');el('paymentInterestField').hidden=true;el('editablePaymentTotal').textContent='฿'+money(Number(el('paymentAmount').value)||0);el('paymentAllocationPreview').hidden=false;el('paymentAllocationPreview').textContent=t?.transaction_type==='payment'?`การจัดสรรเดิม: เงินต้น ฿${money(transactionPrincipal(t))} · ดอกเบี้ย ฿${money(t.interest_amount||0)}`:'';return;}return managedOriginalFooter();};
const managedOriginalSaveBackend=saveBackendPayment;
saveBackendPayment=async function(event){
  if(!editingTransactionId)return managedOriginalSaveBackend(event);event.preventDefault();if(transactionManagedBusy)return;
  const t=transactions.find(t=>t.id===editingTransactionId);if(!t)return;
  const reason=el('paymentAdjustmentReason').value.trim();if(!reason){el('paymentError').textContent='กรุณาระบุเหตุผลการแก้ไข';return;}
  const entered=el('paymentNote').value.trim(),note=entered===String(t.note||'').replace(/[\r\n]+/g,' ').trim()?t.note:entered;
  const body={contract_id:t.contract_id,transaction_type:t.transaction_type,transaction_date:el('paymentDate').value,transaction_time:el('paymentTime').value,payment_method:el('paymentMethod').value,note,revision_reason:reason,manage_independently:true,expected_revision:Number(el('paymentForm').dataset.editRevision),...(t.transaction_type==='payment'?{received_amount:el('paymentAmount').value,preserve_interest_records:true}:{amount:el('paymentAmount').value,discount_kind:t.discount_kind})};
  transactionManagedBusy=true;el('savePaymentButton').disabled=true;el('paymentError').textContent='';
  try{const response=await managedTransactionRequest('/api/transactions/'+encodeURIComponent(t.id),'PATCH',body,transactionEditReview);if(response.review){transactionEditReview=response.review;el('paymentAdjustmentDifference').textContent=response.message;el('savePaymentButton').textContent='ยืนยันผลกระทบและบันทึก';}else{hydrateBackendState(response.result.state);closePayment();backendNotice('บันทึกการแก้ไขแล้ว');}}
  catch(error){el('paymentError').textContent=error.message;}finally{transactionManagedBusy=false;el('savePaymentButton').disabled=false;}
};
const managedOriginalHydrate=hydrateBackendState;
hydrateBackendState=function(state){const changed=crmBackend.revision!==state.revision,media=changed?transactionSummaryMedia:null;if(changed)releaseTransactionSummary();const result=managedOriginalHydrate(state);if(media?.contractId&&state.contracts.some(c=>c.id===media.contractId)){const data=transactionSummaryData(media.contractId);if(quickPaymentState?.transactionId&&media.targetId==='paymentSummaryPages')quickPaymentState.data=data;renderTransactionSummary(data,media.targetId);}return result;};
document.addEventListener('click',event=>{const action=event.target.closest('[data-display-edit],[data-display-delete]');if(action){if(action.dataset.displayEdit)editTransactionDisplayRow(action.dataset.displayEdit);else deleteTransactionDisplayRow(action.dataset.displayDelete);return;}if(event.target.closest('button,a,input,select'))return;const row=event.target.closest('[data-display-detail]');if(row)showTransactionDisplayDetail(row.dataset.displayDetail);});
document.addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key)||event.target.closest('button,a,input,select'))return;const row=event.target.closest('[data-display-detail]');if(row){event.preventDefault();showTransactionDisplayDetail(row.dataset.displayDetail);}});
el('transactionInterestForm').addEventListener('input',event=>{
  transactionInterestReview=null;el('transactionInterestReview').textContent='';el('transactionInterestSave').textContent='ตรวจสอบและบันทึก';
  if(event.target.id==='transactionInterestAmount')event.currentTarget.dataset.manual='1';
  if(!['transactionInterestDays','transactionInterestRate','transactionInterestBase'].includes(event.target.id)||event.currentTarget.dataset.manual==='1')return;
  try{const row=findTransactionDisplayRow(event.currentTarget.dataset.rowId),m=row?.record.calculation||{},amount=InterestCore.estimate({base_cents:moneyCents(Number(el('transactionInterestBase').value)),rate:Number(el('transactionInterestRate').value),days:Number(el('transactionInterestDays').value),period:m.interest_rate_period||InterestCore.config.referencePeriod,day_count:m.day_count||'actual_calendar',as_of:el('transactionInterestDate').value});if(amount!==null)el('transactionInterestAmount').value=amount/100;}catch{}
});
