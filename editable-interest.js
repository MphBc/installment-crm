// Transaction-scoped edits. Neither the contract balance nor Payment Gap is edited here.
let editableInterestState=null;
const editableClone=value=>JSON.parse(JSON.stringify(value));
function editableInterestReset(){editableInterestState=null;}
function editableInterestOriginal(){return transactions.find(t=>t.id===editingTransactionId);}
function editableInterestKey(data){return JSON.stringify([data.contract.id,data.date,el('paymentTime').value,editingTransactionId,el('transactionType').value,data.beforeLedger,data.contract.interest_policy_history,data.contract.legal_interest_terms]);}
function editableInterestDefaults(data){return InterestCardCore.defaults(data.contract,data.beforeLedger,data.date,typeof crmBackend!=='undefined'&&crmBackend.authenticated?crmBackend.capabilities:{});}
function editableInterestMakeState(data){
  const defaults=editableInterestDefaults(data),original=editableInterestOriginal(),saved=original?.interest_calculation;
  const current={days:defaults.days,rate:defaults.rate,base_cents:defaults.base_cents,amount_cents:defaults.amount_cents};
  let reason='',manual=false;
  if(original?.transaction_type==='payment'&&original.transaction_date===data.date&&(original.transaction_time||'')===(el('paymentTime').value||'')){
    current.amount_cents=original.entry_mode==='total_received'?(original.interest_records||[]).reduce((s,r)=>s+r.amount_cents,0):InterestCore.cents(original.interest_amount||0);
    if(!saved)defaults.amount_cents=current.amount_cents;
    if(saved){Object.assign(current,{days:saved.adjusted_overdue_days,rate:saved.interest_rate,base_cents:InterestCore.cents(saved.interest_calculation_base)});reason=saved.override_reason||'';manual=!!saved.manual_amount;}
    // Preserve historical calculation metadata during a note-only edit.
    if(saved)Object.assign(defaults,{days:saved.original_overdue_days,base_cents:InterestCore.cents(saved.original_outstanding_balance)});
  }
  const state={key:editableInterestKey(data),defaults,current,reason,manual,editing:false,manualWarning:false,approvalSignature:null};
  if((original?.interest_records||[]).length&&original.transaction_date===data.date&&(original.transaction_time||'')===(el('paymentTime').value||''))state.approvalSignature=editableInterestSignature(state);
  return state;
}
function editableInterestOrder(s=editableInterestState){const order=s?.defaults.approved_policy?.allocation_order;return ['principal_first','interest_first'].includes(order)?order:InterestCore.config.receiptAllocationOrder;}
function editableInterestSignature(s=editableInterestState){return JSON.stringify([s.key,s.current.days,InterestCore.rateUnits(s.current.rate),s.current.base_cents,s.current.amount_cents,s.reason,s.manual,editableInterestOrder(s)]);}
function editableInterestIsConfirmed(){return !!editableInterestState&&editableInterestState.approvalSignature===editableInterestSignature();}
function editableInterestNeedsConfirmation(){const data=paymentOverdueState();return !!data&&data.gap.currentMissedDays>0&&editableInterestState?.current.amount_cents>0&&!InterestBookingCore.records(data.contract,data.beforeLedger).some(r=>r.gap_key===InterestBookingCore.gapKey(data.contract,data.gap));}
function confirmInterestReceivable(){
  const s=editableInterestState;if(!s)return;
  try{
    if(!backendActive()||crmBackend.user.role!=='admin')throw Error('เฉพาะผู้ดูแลระบบเท่านั้นที่ยืนยันดอกเบี้ยได้');
    if(s.editing){s.current=editableInterestParse();s.reason=el('editableInterestReason').value.trim();}
    InterestCardCore.review(s.defaults,s.current,{reason:s.reason,manual_amount:s.manual,recorded_interest_cents:s.current.amount_cents});
    const data=paymentOverdueState(),policy=InterestCore.policyAt(data.contract.interest_policy_history,data.date,'active'),payload={adjusted_days:s.current.days,rate:s.current.rate,base_amount:s.current.base_cents/100,reason:s.reason,manual_amount:s.manual,receivable_confirmed:true,allocation_order:editableInterestOrder()};
    if(data.contract.interest_accounting_mode!=='recorded'&&(policy||data.account.accrued>0||data.beforeLedger.some(t=>t.interest_amount>0||t.transaction_type==='interest_waiver')))throw Error('สัญญานี้มีบัญชีดอกเบี้ยเดิม ต้องทบทวนก่อนเพิ่มหนี้ใหม่');
    const result=policy?InterestBookingCore.proposal(data.contract,data.beforeLedger,data.date,s.current.amount_cents,payload,crmBackend.capabilities):InterestBookingCore.cardProposal(data.contract,data.beforeLedger,data.date,s.current.amount_cents,payload,{actor:crmBackend.user,now:new Date().toISOString()});
    if(!result.record)throw Error(result.reason||'ไม่มีดอกเบี้ยใหม่ให้ยืนยัน');
    s.editing=false;s.manualWarning=false;s.validationMessage='';s.approvalSignature=editableInterestSignature();el('editableInterestError').textContent='';el('paymentError').textContent='';editableInterestSync();
  }catch(error){el('editableInterestError').textContent=error.message;}
}
function editableInterestParse(){
  if(['editableInterestDays','editableInterestRate','editableInterestBase','paymentInterestAmount'].some(id=>el(id).value===''))throw Error('กรุณาระบุค่าการคำนวณให้ครบ');
  const current={days:Number(el('editableInterestDays').value),rate:el('editableInterestRate').value,base_cents:InterestCore.cents(el('editableInterestBase').value),amount_cents:InterestCore.cents(el('paymentInterestAmount').value)};
  if(!Number.isSafeInteger(current.days)||current.days<0||current.days>36600)throw Error('จำนวนวันต้องเป็นจำนวนเต็ม 0–36,600 วัน');InterestCore.rateUnits(current.rate);return current;
}
function editableInterestSync(){
  const s=editableInterestState;if(!s||!el('editableInterestDays'))return;
  const type=el('transactionType').value,field=el('paymentInterestAmount');
  el('paymentOverdueCard').classList.toggle('is-editing',s.editing);
  el('editableInterestGrid').hidden=!s.editing;el('editableInterestReadout').hidden=s.editing;el('editableInterestReadoutMeta').hidden=s.editing;
  el('editableInterestDaysValue').textContent=String(s.current.days);
  el('paymentOverdueCard').querySelector('[data-overdue-days-label]').textContent='จำนวนวันขาดส่ง';
  el('paymentOverdueCard').querySelector('[data-overdue-day-unit]').textContent='วัน';
  el('paymentOverdueCard').querySelector('[data-overdue-amount-label]').textContent='ดอกเบี้ย';
  el('editableInterestAmountValue').textContent='฿'+new Intl.NumberFormat('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2}).format(s.current.amount_cents/100);
  el('editableInterestReadoutMeta').textContent=`อัตราดอกเบี้ย ${s.current.rate}% · ฐาน ฿${money(s.current.base_cents/100)}`;
  if(document.activeElement!==field)field.value=s.current.amount_cents/100;field.readOnly=!s.editing;field.removeAttribute('max');field.removeAttribute('oninput');el('paymentInterestField').hidden=false;
  for(const [id,value] of [['editableInterestDays',s.current.days],['editableInterestRate',s.current.rate],['editableInterestBase',s.current.base_cents/100]]){el(id).readOnly=!s.editing;if(document.activeElement!==el(id))el(id).value=value;}
  el('editableInterestActions').hidden=!s.editing;el('editableInterestReasonField').hidden=!s.editing;
  if(document.activeElement!==el('editableInterestReason'))el('editableInterestReason').value=s.reason;
  el('editableInterestEdit').hidden=s.editing||type!=='payment';el('editableInterestManual').hidden=s.editing||!s.manual&&InterestCardCore.same(s.defaults,s.current);
  el('editableInterestManualWarning').hidden=!s.manualWarning;
  el('editableInterestStatus').hidden=el('editableInterestManual').hidden;
  el('editableInterestMetaRow').hidden=s.editing;
  const info=el('editableInterestInfo');
  info.textContent=s.validationMessage||'';
  const approval=el('editableInterestApproval'),button=el('editableInterestConfirm');
  approval.hidden=!editableInterestNeedsConfirmation()||el('transactionType').value!=='payment';
  const confirmed=editableInterestIsConfirmed();button.textContent=confirmed?'ยืนยันแล้ว':'ยืนยันดอกเบี้ย';button.disabled=confirmed||!backendActive()||crmBackend.user.role!=='admin';
  button.setAttribute('aria-pressed',String(confirmed));button.title=!backendActive()?'เปิดผ่าน Node Server เพื่อยืนยัน':crmBackend.user.role!=='admin'?'เฉพาะผู้ดูแลระบบยืนยันได้':'ยืนยันยอดนี้สำหรับรายการที่กำลังบันทึก';
  el('editableInterestApprovalNote').textContent=(editableInterestOrder()==='interest_first'?'ตัดดอกเบี้ยก่อน':'ตัดเงินต้นก่อนตามสัญญา')+(confirmed?' · รอบันทึกรายการ':'');
  editableInterestFooter();
}
function editableInterestFooter(){
  const type=el('transactionType').value,received=type==='payment'?Number(el('paymentAmount').value)||0:0;
  el('transactionAmountLabel').textContent=type==='payment'?'จำนวนเงินที่ลูกค้าส่งยอด (บาท)':type==='discount'?'จำนวนส่วนลด (บาท)':'ดอกเบี้ยที่ยกเว้น (บาท)';
  el('editablePaymentTotal').textContent='฿'+money(Math.max(0,received));
  el('quickPaymentRemaining').hidden=true;el('paymentAllocationPreview').hidden=true;el('paymentAllocationPreview').textContent='';
  if(type==='payment'){
    const data=paymentOverdueState(),original=editableInterestOriginal();let extra=0;
    try{if(data&&editableInterestState&&editableInterestIsConfirmed()){extra=editableInterestState.current.amount_cents/100;}}catch{}
    const c=data?.contract,limit=c?Math.max(0,getContractBalance(c)+(original?transactionPrincipal(original)+(original.transaction_type==='discount'?original.amount:0):0))+(data.account.outstanding||0)+extra:0;
    el('paymentAmount').min='0.01';el('paymentAmount').max=String(limit);if(quickPaymentState)renderQuickPaymentAmounts(limit);
  }
  el('paymentPolicyNotice').hidden=true;
}
const editableOldRender=renderPaymentOverdue;
renderPaymentOverdue=function(data){
  el('editableInterestParking').append(el('paymentInterestField'));editableOldRender(data);
  const original=editableInterestOriginal(),visible=!!data&&(data.gap.currentMissedDays>0||data.account.outstanding>0||original?.interest_amount>0),card=el('paymentOverdueCard');
  card.hidden=!visible;el('paymentSummaryCards').classList.toggle('is-overdue',visible&&!!quickPaymentState);el('paymentSummaryCards').classList.toggle('is-normal',!visible||!quickPaymentState);
  if(!visible){editableInterestState=null;el('paymentInterestAmount').value=0;return;}
  const key=editableInterestKey(data);
  if(editableInterestState?.key!==key)editableInterestState=editableInterestMakeState(data);
  card.innerHTML=`<div class="editable-interest-heading"><h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5m0 3v1"/></svg>${data.gap.currentMissedDays>0?'ขาดส่ง':'ดอกเบี้ยรายการเดิม'}</h3><button id="editableInterestEdit" type="button" class="interest-icon" title="แก้ไขการคำนวณดอกเบี้ย" aria-label="แก้ไขการคำนวณดอกเบี้ย" onclick="editInterestCard()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m18 2 4 4-14 14-6 2 2-6Z"/><path d="m14.5 5.5 4 4"/></svg></button></div><div id="editableInterestReadout" class="overdue-readout"><div><span class="overdue-readout-label" data-overdue-days-label></span><div class="overdue-readout-number"><span id="editableInterestDaysValue"></span> <span class="overdue-day-unit" data-overdue-day-unit></span></div></div><div><span class="overdue-readout-label" data-overdue-amount-label></span><output id="editableInterestAmountValue" class="overdue-readout-number"></output></div></div><p id="editableInterestReadoutMeta" class="overdue-readout-meta"></p><div id="editableInterestGrid" class="editable-interest-grid" hidden><div class="field"><label for="editableInterestDays">จำนวนวันขาดส่ง</label><div class="editable-days"><input id="editableInterestDays" type="number" min="0" max="36600" step="1" readonly><span>วัน</span></div></div><div class="field"><label for="editableInterestRate">อัตราดอกเบี้ย (%)</label><input id="editableInterestRate" type="number" min="0" max="100" step="0.0001" readonly><span class="editable-period">${escapeHtml(interestPeriods[editableInterestState.defaults.period]||'ยังไม่ยืนยันรอบอัตรา')}</span></div><div class="field"><label for="editableInterestBase">ฐานคำนวณ (บาท)</label><input id="editableInterestBase" type="number" min="0" step="0.01" readonly></div><div id="editableInterestAmountSlot"></div></div><div id="editableInterestStatus" class="editable-interest-status"><small id="editableInterestManual" hidden>ปรับด้วยตนเอง</small></div><p id="editableInterestInfo" class="editable-interest-info"></p><div id="editableInterestReasonField" class="field" hidden><label for="editableInterestReason">เหตุผลการปรับ</label><input id="editableInterestReason" maxlength="1000"></div><p id="editableInterestManualWarning" class="editable-interest-info" hidden>คงยอดที่กรอกเองไว้ แม้เปลี่ยนค่าคำนวณ <button type="button" onclick="useCalculatedInterest()">ใช้ยอดคำนวณ</button></p><div id="editableInterestActions" class="editable-interest-actions" hidden><button type="button" onclick="resetInterestCard()">คืนค่าเริ่มต้น</button><button type="button" onclick="confirmInterestCard()">เสร็จสิ้น</button><button type="button" onclick="cancelInterestCard()">ยกเลิก</button></div><p id="editableInterestError" class="field-error" role="alert"></p>`;
  const approval=document.createElement('div');approval.id='editableInterestApproval';approval.className='editable-interest-approval';approval.innerHTML='<span id="editableInterestApprovalNote"></span><button id="editableInterestConfirm" type="button" onclick="confirmInterestReceivable()" aria-pressed="false">ยืนยันดอกเบี้ย</button>';card.insertBefore(approval,el('editableInterestError'));
  const metaRow=document.createElement('div');metaRow.id='editableInterestMetaRow';metaRow.className='editable-interest-meta-row';card.insertBefore(metaRow,el('editableInterestReadoutMeta'));metaRow.append(el('editableInterestReadoutMeta'),el('editableInterestStatus'));
  el('editableInterestAmountSlot').append(el('paymentInterestField'));el('paymentInterestField').querySelector('label').textContent='ดอกเบี้ย (บาท)';editableInterestSync();
};
function editInterestCard(){const s=editableInterestState;s.beforeEdit=editableClone({current:s.current,reason:s.reason,manual:s.manual,approvalSignature:s.approvalSignature});s.editing=true;s.validationMessage='';el('editableInterestError').textContent='';editableInterestSync();el('editableInterestDays').focus();}
function resetInterestCard(){const s=editableInterestState;s.defaults=editableInterestDefaults(paymentOverdueState());s.current={days:s.defaults.days,rate:s.defaults.rate,base_cents:s.defaults.base_cents,amount_cents:s.defaults.amount_cents};s.reason='';s.manual=false;s.manualWarning=false;s.validationMessage='';s.approvalSignature=null;el('editableInterestError').textContent='';editableInterestSync();}
function cancelInterestCard(){const s=editableInterestState;Object.assign(s,s.beforeEdit);s.editing=false;s.manualWarning=false;s.validationMessage='';el('editableInterestError').textContent='';editableInterestSync();el('editableInterestEdit').focus({preventScroll:true});}
function confirmInterestCard(){const s=editableInterestState;try{s.current=editableInterestParse();s.reason=el('editableInterestReason').value.trim();InterestCardCore.review(s.defaults,s.current,{reason:s.reason,manual_amount:s.manual,recorded_interest_cents:s.current.amount_cents});s.editing=false;s.manualWarning=false;s.validationMessage='';el('editableInterestError').textContent='';editableInterestSync();el('editableInterestEdit').focus({preventScroll:true});}catch(error){el('editableInterestError').textContent=error.message;}}
function useCalculatedInterest(){const s=editableInterestState;try{s.current=editableInterestParse();s.reason=el('editableInterestReason').value.trim();s.current.amount_cents=InterestCore.estimate({base_cents:s.current.base_cents,rate:s.current.rate,days:s.current.days,period:s.defaults.period,day_count:s.defaults.day_count,as_of:s.defaults.date})??0;s.manual=false;s.manualWarning=false;editableInterestSync();}catch(error){el('editableInterestError').textContent=error.message;}}
function editableInterestPayment({confirm=false}={}){
  const s=editableInterestState;if(!s||el('transactionType').value!=='payment')return {amount:'0',card:null,confirmed:false};
  return {amount:String(s.current.amount_cents/100),confirmed:confirm,card:{adjusted_days:s.current.days,rate:s.current.rate,base_amount:String(s.current.base_cents/100),manual_amount:s.manual,reason:s.reason,confirmed:confirm,receivable_confirmed:editableInterestIsConfirmed(),allocation_order:editableInterestOrder()}};
}
const editableOldUpdate=updatePaymentOverdue;
updatePaymentOverdue=function(){editableOldUpdate();if(quickPaymentState?.transactionId)return;if(editableInterestState)editableInterestSync();else{el('paymentInterestField').hidden=true;editableInterestFooter();}};
const editableOldPrepare=backendPreparePayment;
backendPreparePayment=function(...args){editableInterestReset();editableOldPrepare(...args);el('editableInterestParking').append(el('paymentInterestField'));};
const editableOldFill=fillPaymentContract;
fillPaymentContract=function(...args){editableInterestReset();return editableOldFill(...args);};
const editableOldSave=savePayment;
savePayment=function(event){
  if(editableInterestState&&el('transactionType').value==='payment'){
    const s=editableInterestState;let error='';
    if(s.editing){try{s.current=editableInterestParse();s.reason=el('editableInterestReason').value.trim();}catch(problem){error=problem.message;}}
    if(!error&&backendActive()&&editableInterestNeedsConfirmation()&&!editableInterestIsConfirmed())error='กรุณากดยืนยันดอกเบี้ยในการ์ด หรือปรับดอกเบี้ยเป็น 0 บาท';
    if(error){event.preventDefault();el('paymentError').textContent=error;return;}
  }
  return editableOldSave(event);
};
(function initializeEditableInterest(){
  const parking=document.createElement('div');parking.id='editableInterestParking';parking.hidden=true;el('paymentForm').append(parking);parking.append(el('paymentInterestField'));
  const totals=document.createElement('div');totals.className='editable-payment-totals';el('paymentFooter').prepend(totals);totals.append(el('quickPaymentRemaining'));
  const received=document.createElement('div');received.className='editable-payment-received';received.innerHTML='<span class="muted">ยอดรับเงินจริงครั้งนี้</span><br><output id="editablePaymentTotal" aria-live="polite">฿0</output>';totals.append(received);
  el('paymentOverdueCard').addEventListener('input',event=>{
    const s=editableInterestState;if(!s?.editing)return;
    el('paymentError').textContent='';
    s.validationMessage='';
    if(event.target.id==='editableInterestReason'){s.reason=event.target.value;editableInterestSync();return;}
    if(!['editableInterestDays','editableInterestRate','editableInterestBase','paymentInterestAmount'].includes(event.target.id))return;
    try{s.current=editableInterestParse();s.reason=el('editableInterestReason').value.trim();
      if(event.target.id==='paymentInterestAmount')s.manual=true;
      else if(s.manual)s.manualWarning=true;
      else s.current.amount_cents=InterestCore.estimate({base_cents:s.current.base_cents,rate:s.current.rate,days:s.current.days,period:s.defaults.period,day_count:s.defaults.day_count,as_of:s.defaults.date})??0;
      el('editableInterestError').textContent='';editableInterestSync();
    }catch(error){el('editableInterestError').textContent=error.message;}
  });
})();
