// Derived schedules and simple-interest calculations. No synthetic cash transactions.
// Interest collection stays locked in the UI until the contract/legal terms are confirmed.
const interestPeriods={daily:'รายวัน',weekly:'รายสัปดาห์',monthly:'รายเดือน',yearly:'รายปี'};
const interestSettings={enabled:false,rate:InterestCore.config.referenceRate,period:'',kind:'default',basis:'remaining_principal_preview',
  day_count:'actual_calendar',allocation_order:'',effective_date:todayBangkok(),collection_enabled:false,legal_confirmed:false,history:[]};
let interestPolicySequence=0;
const paymentGapCache=new Map();
const interestPreviewCache=new Map();
function invalidatePaymentGap(contractId){paymentGapCache.delete(contractId);interestPreviewCache.delete(contractId);}
function validLedgerDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function calendarDays(from,to){return Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);}
function shiftCalendarDay(value,days){const date=new Date(value+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);}
function transactionPrincipal(transaction){
  return transaction.transaction_type==='payment'?(moneyCents(transaction.amount)-moneyCents(transaction.interest_amount||0))/100:0;
}
function contractPayableBalance(contract,date=todayBangkok()){return (moneyCents(getContractBalance(contract))+moneyCents(calculateInterestAccount(contract,date).outstanding))/100;}
function customerPayableBalance(id){return contracts.filter(c=>c.customer_id===id).reduce((sum,c)=>sum+moneyCents(contractPayableBalance(c)),0)/100;}
function contractLedger(contract,asOf='9999-12-31',ledger=transactions){
  let source=ledger;if(ledger===transactions){contractLedgerFinancial(contract.id);source=contractFinancialLedgerCache.grouped.get(contract.id)||[];}
  return source.filter(t=>t.contract_id===contract.id&&t.transaction_date<=asOf).slice().sort((a,b)=>a.transaction_date.localeCompare(b.transaction_date)||(a.transaction_time||'').localeCompare(b.transaction_time||'')||a.id.localeCompare(b.id,undefined,{numeric:true}));
}
function ledgerBeforeEvent(contract,event,ledger=transactions){
  const ordered=contractLedger(contract,'9999-12-31',[...ledger.filter(t=>t.id!==event.id),event]);
  return ordered.slice(0,ordered.indexOf(event));
}
function principalBalanceAt(contract,asOf,ledger=transactions){
  const reduction=contractLedger(contract,asOf,ledger).reduce((sum,t)=>sum+(t.transaction_type==='payment'?moneyCents(transactionPrincipal(t)):t.transaction_type==='discount'?moneyCents(t.amount):0),0);
  return Math.max(0,moneyCents(contract.sale_price)-reduction)/100;
}
function scheduleSignature(contract){return [contract.start_date,contract.frequency,contract.due_day].join('|');}
function initializeContractSchedule(contract,legacy=false){
  if(contract.overdue_schedule)return;
  const anchor=legacy&&getContractBalance(contract)>0&&validLedgerDate(contract.next_due_date)?contract.next_due_date:null;
  contract.overdue_schedule={first_due_date:anchor||computeNextDueDate(contract.start_date,contract.frequency,contract.due_day),
    signature:scheduleSignature(contract),legacy_anchor:!!anchor,
    baseline:anchor?contractLedger(contract).filter(t=>t.transaction_type==='payment').map(t=>({id:t.id,date:t.transaction_date,count:t.installment_count??defaultInstallmentCredit(t,contract)})):[]};
}
function scheduledDueAt(contract,index){return PaymentGapCore.scheduledDueAt(contract,index);}
function defaultInstallmentCredit(transaction,contract){return transaction.transaction_type==='payment'&&transactionPrincipal(transaction)>0?1:0;}
// Calendar slots stay anchored to the contract, independently of arrears credits.
function scheduledIndexAfter(contract,date){return PaymentGapCore.scheduledIndexAfter(contract,date);}
function paymentGapState(contract,asOf=todayBangkok(),ledger=transactions){
  const ordered=contractLedger(contract,asOf,ledger),key=JSON.stringify([asOf,scheduleSignature(contract),contract.overdue_schedule,contract.sale_price,ordered.map(t=>[t.id,t.transaction_date,t.transaction_time,t.transaction_type,t.amount,t.interest_amount])]);
  if(ledger===transactions&&paymentGapCache.get(contract.id)?.key===key)return paymentGapCache.get(contract.id).state;
  const state=PaymentGapCore.calculate(contract,asOf,ledger);
  if(ledger===transactions)paymentGapCache.set(contract.id,{key,state});return state;
}
function installmentState(contract,asOf=todayBangkok(),ledger=transactions){
  const gap=paymentGapState(contract,asOf,ledger),balance=principalBalanceAt(contract,asOf,ledger);
  const next=gap.firstMissedDueDate||gap.nextScheduledDueDate;
  return {as_of:asOf,principal_remaining:balance,minimum:Number(contract.minimum_payment)||0,available:gap.available,
    next_due_date:balance>0?next:null,overdue_days:gap.currentMissedDays,overdue_installments:gap.currentMissedInstallments,
    // Compatibility fields only: there is no accumulated minimum-payment debt.
    overdue_principal:0,due_principal:0,credits:contractLedger(contract,asOf,ledger).filter(t=>transactionPrincipal(t)>0).length,
    status:balance<=0?'closed':!gap.available?'unconfigured':gap.currentMissedDays>0?'overdue':next===asOf?'due':'normal'};
}
function interestPolicySnapshot(source){
  return {id:'IR'+String(++interestPolicySequence).padStart(4,'0'),enabled:!!source.enabled,rate:Number(source.rate),period:source.period,
    kind:source.kind||'default',basis:'remaining_principal_preview',day_count:source.day_count||'actual_calendar',
    allocation_order:source.allocation_order||'',effective_date:source.effective_date||todayBangkok(),
    collection_enabled:false,legal_confirmed:false,created_at:new Date().toISOString()};
}
function initializeContractInterest(contract){
  if(!Array.isArray(contract.interest_policy_history))contract.interest_policy_history=interestSettings.history.map(p=>({...p,...(p.initial_default?{source_effective_date:p.effective_date,effective_date:contract.start_date}:{})}));
}
function initializeOverdueData(){
  paymentGapCache.clear();
  interestPreviewCache.clear();
  if(!interestSettings.history.length)interestSettings.history.push({...interestPolicySnapshot(interestSettings),initial_default:true});
  contracts.forEach(contract=>{initializeContractInterest(contract);initializeContractSchedule(contract,true);});
}
function activeInterestPolicy(contract,date,kind){
  return (contract.interest_policy_history||[]).filter(p=>p.kind===kind&&p.effective_date<=date).slice()
    .sort((a,b)=>b.effective_date.localeCompare(a.effective_date)||(b.version||0)-(a.version||0)||b.id.localeCompare(a.id))[0]||null;
}
function previewInterestPolicy(contract,date){
  const policies=['default','regular'].map(kind=>activeInterestPolicy(contract,date,kind));
  return policies.find(p=>p?.enabled&&interestPeriods[p.period]&&Number.isFinite(p.rate)&&p.rate>=0)||policies.find(Boolean)||null;
}
function policyCanCollect(policy){
  return typeof crmBackend!=='undefined'&&crmBackend.authenticated&&policy?.status==='active'&&InterestCore.validatePolicy(policy,crmBackend.capabilities).length===0;
}
function ratePeriodDays(day,period,dayCount='actual_calendar'){
  const date=new Date(day+'T00:00:00Z');
  if(period==='monthly'&&dayCount==='fixed_30')return 30;
  return period==='daily'?1:period==='weekly'?7:period==='monthly'?new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate():period==='yearly'?(new Date(Date.UTC(date.getUTCFullYear(),1,29)).getUTCMonth()===1?366:365):0;
}
function calculateInterestAccount(contract,asOf=todayBangkok(),ledger=transactions){
  const ordered=contractLedger(contract,asOf,ledger);
  const key=JSON.stringify([asOf,scheduleSignature(contract),contract.overdue_schedule,contract.sale_price,contract.legal_interest_terms,contract.interest_policy_history,contract.interest_accounting_mode,ordered.map(t=>[t.id,t.transaction_date,t.transaction_time,t.transaction_type,t.amount,t.interest_amount,t.principal_allocations,t.interest_records])]);
  if(interestPreviewCache.get(contract.id)?.key===key)return interestPreviewCache.get(contract.id).account;
  if(contract.interest_accounting_mode==='recorded'||typeof crmBackend!=='undefined'&&crmBackend.authenticated&&(contract.interest_policy_history||[]).some(p=>p.status==='active'&&p.effective_date<=asOf)){
    const a=InterestCore.calculate({contract,policies:contract.interest_policy_history,transactions:ledger,asOf,capabilities:typeof crmBackend!=='undefined'?crmBackend.capabilities:{}});
    const account={...a,accrued:a.accrued_cents/100,current_gap_interest:a.current_interest_cents/100,preview_outstanding:0,paid:a.paid_cents/100,waived:a.waived_cents/100,outstanding:a.outstanding_cents/100,collection_enabled:a.collectible,mode:'active'};
    interestPreviewCache.set(contract.id,{key,account});return account;
  }
  const gap=paymentGapState(contract,asOf,ledger),periods=[...gap.periods,...(gap.currentPeriod?[gap.currentPeriod]:[])];
  const segments=[];
  for(const period of periods){
    for(let day=period.firstMissedDueDate;day<period.endDate;day=shiftCalendarDay(day,1)){
      // A simulation only. Prefer default policy over regular policy, never charge both on the same base/day.
      const policy=previewInterestPolicy(contract,day);
      if(!policy?.enabled||!interestPeriods[policy.period]||!Number.isFinite(policy.rate)||policy.rate<0)continue;
      const base=principalBalanceAt(contract,day,ledger),denominator=ratePeriodDays(day,policy.period,policy.day_count);
      if(base<=0||!denominator)continue;
      const rawCents=moneyCents(base)*policy.rate/100/denominator,last=segments.at(-1);
      if(last&&last.policy_id===policy.id&&last.principal_base===base&&last.end===day&&last.gap_start===period.firstMissedDueDate&&last.period_days===denominator){last.end=shiftCalendarDay(day,1);last.days++;last.raw_cents+=rawCents;}
      else segments.push({policy_id:policy.id,start:day,end:shiftCalendarDay(day,1),days:1,kind:policy.kind,principal_base:base,
        rate:policy.rate,period:policy.period,period_days:denominator,day_count:policy.day_count||'actual_calendar',basis:'remaining_principal_preview',
        gap_start:period.firstMissedDueDate,gap_end:period.endDate,collectible:false,raw_cents:rawCents});
    }
  }
  const running=new Map();
  const rounded=segments.map(({raw_cents,...segment})=>{const prior=running.get(segment.gap_start)||0;running.set(segment.gap_start,prior+raw_cents);return {...segment,interest:(Math.round(prior+raw_cents)-Math.round(prior))/100};});
  const accrued=rounded.reduce((sum,s)=>sum+moneyCents(s.interest),0)/100;
  const current=rounded.filter(s=>s.gap_start===gap.currentPeriod?.firstMissedDueDate).reduce((sum,s)=>sum+moneyCents(s.interest),0)/100;
  const relevant=contractLedger(contract,asOf,ledger);
  const account={as_of:asOf,accrued,preview_outstanding:accrued,current_gap_interest:current,
    paid:relevant.reduce((sum,t)=>sum+(t.transaction_type==='payment'?moneyCents(t.interest_amount||0):0),0)/100,
    waived:relevant.reduce((sum,t)=>sum+(t.transaction_type==='interest_waiver'?moneyCents(t.amount):0),0)/100,
    outstanding:0,collection_enabled:false,segments:rounded};
  interestPreviewCache.set(contract.id,{key,account});return account;
}
function paymentAllocation(contract,type,amount,date,ledger=transactions){
  const account=calculateInterestAccount(contract,date,ledger),principal=principalBalanceAt(contract,date,ledger);
  let principalAmount=0,interestAmount=0;
  if(type==='payment'){
    const policy=['default','regular'].map(kind=>activeInterestPolicy(contract,date,kind)).find(policyCanCollect);
    if(policy?.allocation_order==='interest_first')interestAmount=Math.min(moneyCents(amount),moneyCents(account.outstanding))/100;
    else interestAmount=Math.max(0,moneyCents(amount)-moneyCents(principal))/100;
    principalAmount=(moneyCents(amount)-moneyCents(interestAmount))/100;
  }
  return {received:type==='payment'?amount:0,principal_amount:principalAmount,interest_amount:interestAmount,
    principal_after:Math.max(0,moneyCents(principal)-moneyCents(type==='discount'?amount:principalAmount))/100,
    interest_after:Math.max(0,moneyCents(account.outstanding)-moneyCents(type==='interest_waiver'?amount:interestAmount))/100,interest_account:account};
}
function transactionAutomaticRemark(transaction){
  const snapshot=transaction.overdue_snapshot;
  const gap=transaction.payment_gap,days=gap?.missedDays??snapshot?.overdue_days,installments=gap?.missedInstallments??snapshot?.overdue_installments;
  return days>0?`ขาดส่ง ${days} วัน${gap?.frequency==='daily'?'':` (${installments} งวด)`}`:'';
}
function transactionTypeLabel(type){return {payment:'ชำระเงิน',discount:'ส่วนลด',interest_waiver:'ยกเว้นดอกเบี้ย',interest_adjustment:'ปรับปรุงดอกเบี้ย'}[type]||type;}
function transactionNotes(transaction,financialDetails=true){
  if(transaction.transaction_type==='interest_adjustment')return [`ปรับดอกเบี้ย ${transaction.interest_delta_cents>=0?'+':''}฿${money((transaction.interest_delta_cents||0)/100)}`,transaction.interest_credit_cents>0?'ดอกเบี้ยรับ/ยกเว้นเกิน รอตรวจสอบ ฿'+money(transaction.interest_credit_cents/100):'',transaction.source_transaction_id?'อ้างอิง '+transaction.source_transaction_id:'',transaction.note,transaction.actor_name?'โดย '+transaction.actor_name:''].filter(Boolean).join('\n');
  const allocation=financialDetails&&transaction.transaction_type==='payment'&&transaction.interest_amount>0?
    `เงินต้น ฿${money(transactionPrincipal(transaction))} · ดอกเบี้ย ฿${money(transaction.interest_amount||0)} · เงินต้นคงเหลือ ฿${money(transaction.principal_remaining_after||0)}`:'';
  return [transaction.auto_note,transaction.installment_adjustment_reason?`นับ ${transaction.installment_count} งวด · ${transaction.installment_adjustment_reason}`:'',allocation,transaction.note].filter(Boolean).join('\n');
}
function rebuildContractOverdue(contract){
  const ordered=contractLedger(contract),timeline=paymentGapState(contract,ordered.at(-1)?.transaction_date||todayBangkok());
  const gapPeriods=new Map(timeline.periods.map(period=>[period.transactionId,period]));
  const before=[];contract.overdue_history=[];
  for(const transaction of ordered){
    if(transaction.transaction_type==='payment'){
      const state=installmentState(contract,transaction.transaction_date,before);
      const legacy=contract.overdue_schedule?.baseline?.some(t=>t.id===transaction.id);
      transaction.overdue_snapshot={as_of:transaction.transaction_date,overdue_days:legacy?0:state.overdue_days,overdue_installments:legacy?0:state.overdue_installments,overdue_principal:legacy?0:state.overdue_principal,legacy_history_unknown:!!legacy};
      transaction.principal_amount=transactionPrincipal(transaction);
      transaction.installment_count=transaction.installment_count??defaultInstallmentCredit(transaction,contract);
      const period=legacy?null:gapPeriods.get(transaction.id);
      transaction.payment_gap={frequency:contract.frequency,missedDays:period?.missedDays||0,missedInstallments:period?.missedInstallments||0,firstMissedDueDate:period?.firstMissedDueDate||null,endDate:transaction.transaction_date,legacy_history_unknown:!!legacy};
      transaction.auto_note=transactionAutomaticRemark(transaction);
      if(transaction.overdue_snapshot.overdue_days>0)contract.overdue_history.push({transaction_id:transaction.id,...transaction.overdue_snapshot});
    }else{transaction.auto_note='';delete transaction.payment_gap;}
    transaction.principal_balance_before=principalBalanceAt(contract,transaction.transaction_date,before);
    transaction.interest_snapshot=calculateInterestAccount(contract,transaction.transaction_date,before);
    before.push(transaction);
    transaction.principal_remaining_after=principalBalanceAt(contract,transaction.transaction_date,before);
    transaction.interest_remaining_after=calculateInterestAccount(contract,transaction.transaction_date,before).outstanding;
  }
  const state=installmentState(contract);
  contract.overdue_status=state.status;contract.overdue_days=state.overdue_days;contract.overdue_installments=state.overdue_installments;
  contract.payment_gap={...paymentGapState(contract),outstandingOverdueAmount:0};
  if(state.available||state.status==='closed')contract.next_due_date=state.next_due_date;
  contract.status=contractPayableBalance(contract)>0?'active':'closed';
  const financialAccount=calculateInterestAccount(contract);
  if(contract.status==='closed'&&financialAccount.mode==='active'&&(financialAccount.errors.length||financialAccount.credit_cents>0))contract.status='review_required';
  if(getContractBalance(contract)<=0)contract.next_due_date=null;
  if(contract.status==='closed'){contract.overdue_status='closed';contract.overdue_days=0;contract.overdue_installments=0;}
}
function contractPaymentLimit(contract,type,date,ledger=transactions){
  const account=calculateInterestAccount(contract,date,ledger),principal=principalBalanceAt(contract,'9999-12-31',ledger);
  return type==='interest_waiver'?account.outstanding:type==='payment'?(moneyCents(principal)+moneyCents(account.outstanding))/100:principal;
}
function transactionPaymentFields(contract,transaction,ledger=transactions){
  const allocation=paymentAllocation(contract,transaction.transaction_type,transaction.amount,transaction.transaction_date,ledgerBeforeEvent(contract,transaction,ledger));
  const original=transactions.find(t=>t.id===transaction.id);
  const historicalInterest=original?.transaction_type==='payment'?original.interest_amount||0:0;
  return {principal_amount:allocation.principal_amount,interest_amount:allocation.interest_amount,
    ...(historicalInterest>0?{principal_amount:(moneyCents(transaction.amount)-moneyCents(historicalInterest))/100,interest_amount:historicalInterest}:{}),
    principal_balance_before:principalBalanceAt(contract,transaction.transaction_date,ledgerBeforeEvent(contract,transaction,ledger)),
    interest_policy_at_save:transaction.interest_policy_at_save||previewInterestPolicy(contract,transaction.transaction_date),
    installment_count:transaction.transaction_type==='payment'?(transaction.installment_count??defaultInstallmentCredit({...transaction,interest_amount:allocation.interest_amount},contract)):0,
    installment_adjustment_reason:transaction.installment_adjustment_reason||'',interest_snapshot:allocation.interest_account,
    interest_snapshot_at_save:transaction.interest_snapshot_at_save||allocation.interest_account};
}
function validateInterestLedger(contract,ledger){
  for(const t of contractLedger(contract,'9999-12-31',ledger)){
    const original=transactions.find(old=>old.id===t.id);
    if(t.transaction_type==='payment'&&moneyCents(t.interest_amount||0)>0&&
      (!original||moneyCents(original.interest_amount||0)!==moneyCents(t.interest_amount)))return 'ดอกเบี้ยจริงเดิมต้องผ่านการตรวจสอบก่อนแก้ไข';
    if(t.transaction_type==='interest_waiver'&&(!original||moneyCents(original.amount)!==moneyCents(t.amount)))return 'ยังไม่เปิดบันทึกยกเว้นดอกเบี้ยใหม่';
  }
  return '';
}
function currentPaymentLedger(){return transactions.filter(t=>t.id!==editingTransactionId);}
function paymentOverdueState(){
  const contract=quickPaymentContract(),date=el('paymentDate').value;if(!contract||!validLedgerDate(date))return null;
  const pendingId=typeof crmBackend!=='undefined'&&crmBackend.authenticated?'ZZZ-PENDING':'TXN'+String(transactionSequence+1).padStart(3,'0');
  const ledger=currentPaymentLedger(),beforeLedger=ledgerBeforeEvent(contract,{id:editingTransactionId||pendingId,contract_id:contract.id,transaction_date:date,transaction_time:el('paymentTime').value||null},ledger);
  return {contract,date,ledger,beforeLedger,state:installmentState(contract,date,beforeLedger),gap:paymentGapState(contract,date,beforeLedger),account:calculateInterestAccount(contract,date,beforeLedger)};
}
function renderPaymentOverdue(data){
  const card=el('paymentOverdueCard'),remark=el('paymentAutoRemark'),overdue=!!data&&(data.gap.currentMissedDays>0||data.account.outstanding>0);
  el('paymentSummaryCards').classList.toggle('is-overdue',!!quickPaymentState&&overdue);
  el('paymentSummaryCards').classList.toggle('is-normal',!quickPaymentState||!overdue);
  card.hidden=!overdue;remark.hidden=!data?.gap.currentMissedDays||el('transactionType').value!=='payment';card.innerHTML='';remark.textContent='';
  if(!data)return;
  const {contract,date,state,gap,account}=data,badge=el('quickPaymentStatus');
  if(badge){badge.hidden=overdue;badge.textContent=state.status==='closed'?'ปิดยอดแล้ว':state.status==='due'?'ถึงกำหนดวันนี้':'กำลังผ่อน';badge.className='badge '+(state.status==='closed'?'gray':state.status==='due'?'amber':'green');}
  const due=el('quickPaymentDue');if(due)due.textContent=state.next_due_date?displayDate(state.next_due_date):'—';
  if(!overdue)return;
  const policy=previewInterestPolicy(contract,date),rate=policy?.rate??interestSettings.rate;
  const note=transactionAutomaticRemark({payment_gap:{missedDays:gap.currentMissedDays,missedInstallments:gap.currentMissedInstallments,frequency:contract.frequency}});
  remark.textContent=note;
  const preview=account.mode==='active'?(account.errors.length?'ยังเรียกเก็บไม่ได้':'฿'+money(account.current_gap_interest)):account.segments.some(s=>s.gap_start===gap.firstMissedDueDate)?'฿'+money(account.current_gap_interest)+' (จำลอง)':'รอยืนยันเงื่อนไข';
  const interestDue=contract.legal_interest_terms?.installments.find(row=>row.id===account.segments.find(s=>s.interest_cents>0)?.installment_id)?.due_date;
  card.innerHTML=`<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5m0 3v1"/></svg>${gap.currentMissedDays>0?'ขาดส่ง':'ดอกเบี้ยค้าง'}</h3><div class="payment-missed-days"${gap.currentMissedDays>0?'':' hidden'}>${gap.currentMissedDays} <span>วัน</span></div><dl><div><dt>${gap.currentMissedDays>0?'กำหนดชำระตามรอบ':'กำหนดงวดที่มีดอกเบี้ย'}</dt><dd>${displayDate(gap.firstMissedDueDate||interestDue)}</dd></div><div><dt>อัตราดอกเบี้ย</dt><dd>${Number.isFinite(rate)?escapeHtml(String(rate))+'%':''}${policy?.period?' / '+escapeHtml(interestPeriods[policy.period]||''):''}</dd></div><div><dt>${account.mode==='active'?'ดอกเบี้ยงวดผิดนัด':'ดอกเบี้ยจากช่วงขาดส่ง'}</dt><dd>${preview}</dd></div></dl>`;
  if(account.outstanding>0)card.querySelector('dl')?.insertAdjacentHTML('beforeend',`<div><dt>ดอกเบี้ยค้างรับ</dt><dd>฿${money(account.outstanding)}</dd></div>`);
  if(account.errors?.length)card.insertAdjacentHTML?.('beforeend',`<p class="field-error">${escapeHtml(account.errors.join(' · '))}</p>`);
}
function updatePaymentOverdue(){
  if(quickPaymentState?.transactionId)return;
  const data=paymentOverdueState();
  renderPaymentOverdue(data);
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated){updateBackendPaymentQuote(data);return;}
  if(!data){el('paymentAllocationPreview').hidden=true;return;}
  const {contract,date,ledger,beforeLedger,state,account}=data,type=el('transactionType').value;
  const amount=Number(el('paymentAmount').value),allocation=paymentAllocation(contract,type,Number.isFinite(amount)?amount:0,date,beforeLedger);
  el('interestWaiverOption').disabled=account.outstanding<=0&&type!=='interest_waiver';
  syncPaymentTypeSegments();
  const original=transactions.find(t=>t.id===editingTransactionId);
  const limit=contractPaymentLimit(contract,type,date,ledger)+(type==='payment'?(original?.interest_amount||0):0);
  const validAmount=Number.isFinite(amount)&&amount>0&&Number.isSafeInteger(moneyCents(amount))&&Math.abs(amount*100-moneyCents(amount))<=0.000001&&moneyCents(amount)<=moneyCents(limit);
  el('paymentAmount').max=String(limit);el('paymentBalance').value=money(limit);
  if(quickPaymentState)renderQuickPaymentAmounts(limit,data);
  el('paymentAllocationPreview').hidden=type!=='payment'||!el('paymentAmount').value||(!!quickPaymentState&&!(original?.interest_amount>0));
  const interest=original?.interest_amount||0,principal=(moneyCents(amount)-moneyCents(interest))/100;
  el('paymentAllocationPreview').innerHTML=validAmount?`<dl class="payment-customer-totals"><div><dt>เงินต้นที่ชำระครั้งนี้</dt><dd>฿${money(principal)}</dd></div>${interest>0?`<div><dt>ดอกเบี้ยรับจริงเดิม</dt><dd>฿${money(interest)}</dd></div>`:data.gap.currentMissedDays>0?'<div><dt>ดอกเบี้ยที่เรียกเก็บได้</dt><dd>฿0 · Preview Only</dd></div>':''}<div><dt>ยอดรับเงินจริงรวม</dt><dd>฿${money(amount)}</dd></div></dl>`:'<span class="muted">กรุณาตรวจสอบจำนวนเงิน</span>';
  if(quickPaymentState){
    el('quickPaymentAfter').textContent=el('paymentAmount').value?validAmount?'฿'+money((moneyCents(state.principal_remaining)-moneyCents(type==='payment'?principal:type==='discount'?amount:0))/100):'ตรวจสอบจำนวนเงิน':'฿'+money(state.principal_remaining);
  }
}
function overdueContractMarkup(contract){
  const state=installmentState(contract),gap=typeof paymentGapBehaviorState==='function'?paymentGapBehaviorState(contract):paymentGapState(contract),account=calculateInterestAccount(contract);
  if(account.mode==='active')return `<section class="card section"><div class="topbar"><h3 style="margin:0">กำหนดชำระและดอกเบี้ย</h3></div><dl class="detail-customer-info"><div><dt>ขาดส่งตาม Payment Gap</dt><dd>${gap.currentMissedDays} วัน</dd></div><div><dt>ดอกเบี้ยค้างรับ</dt><dd>฿${money(account.outstanding)}</dd></div><div><dt>ดอกเบี้ยรับจริง</dt><dd>฿${money(account.paid)}</dd></div><div><dt>ยกเว้นดอกเบี้ย</dt><dd>฿${money(account.waived)}</dd></div>${account.credit_cents>0?`<div><dt>ดอกเบี้ยรับ/ยกเว้นเกิน รอตรวจสอบ</dt><dd>฿${money(account.credit_cents/100)}</dd></div>`:''}</dl>${account.errors.length?`<p class="field-error">${escapeHtml(account.errors.join(' · '))}</p>`:''}</section>`;
  return `<section class="card section"><div class="topbar"><h3 style="margin:0">กำหนดชำระและดอกเบี้ยจำลอง</h3></div><dl class="detail-customer-info"><div><dt>สถานะกำหนด</dt><dd>${{normal:'ปกติ',due:'ถึงกำหนด',overdue:'เกินกำหนด',closed:'ปิดยอดแล้ว',unconfigured:'ต้องตรวจเงื่อนไขสัญญา'}[state.status]}</dd></div><div><dt>ขาดส่งช่วงปัจจุบัน</dt><dd>${gap.currentMissedDays} วัน</dd></div><div><dt>ช่วงขาดส่งทั้งหมด</dt><dd>${gap.overduePeriodCount} ครั้ง · ${gap.totalMissedDays} วัน</dd></div><div><dt>ดอกเบี้ยช่วงปัจจุบัน (จำลอง)</dt><dd>฿${money(account.current_gap_interest)}</dd></div><div><dt>ดอกเบี้ยจำลองทุกช่วง</dt><dd>฿${money(account.accrued)}</dd></div></dl><p class="muted">ดอกเบี้ยเป็นยอดจำลอง ไม่รวมในยอดรับเงินจริง</p></section>`;
}
function initializeInterestSettingsUI(selected='defaults'){
  const select=el('interestPolicyTarget'),current=selected||select.value||'defaults';
  select.replaceChildren(new Option('ค่าเริ่มต้นสำหรับสัญญาใหม่','defaults'));
  contracts.forEach(c=>select.add(new Option(`#${c.id} · ${customers.find(x=>x.id===c.customer_id)?.name||c.customer_id} · ${c.product_name}`,c.id)));
  select.value=current;loadInterestPolicyForm();
}
function openContractInterest(id){initializeInterestSettingsUI(id);go('settings');el('interestSettingsTitle').scrollIntoView?.({block:'start'});el('interestEnabled').focus();}
function loadInterestPolicyForm(){
  const contract=contracts.find(c=>c.id===el('interestPolicyTarget').value),history=contract?contract.interest_policy_history:interestSettings.history;
  const policy=history.at(-1)||interestSettings;
  el('interestEnabled').value=policy.enabled?'on':'off';el('interestRate').value=policy.rate;
  el('interestKind').value=policy.kind;el('interestPeriod').value=policy.period;
  el('interestDayCount').value=policy.day_count||'actual_calendar';
  el('interestEffectiveDate').value=policy.effective_date;el('interestAllocationOrder').value=policy.allocation_order;
  el('interestSettingsError').textContent='';el('interestSettingsStatus').textContent='';updateInterestBasisLabel();
  el('interestRateHistory').innerHTML=history.slice().reverse().map(p=>`<tr><td>${escapeHtml(displayDate(p.effective_date))}</td><td>${p.kind==='regular'?'ปกติ':'ผิดนัด'}</td><td>${escapeHtml(p.rate)}% / ${escapeHtml(interestPeriods[p.period]||'ยังไม่ยืนยัน')}</td><td>${p.status==='active'?'Active':p.enabled?'Preview':'Disabled'}</td><td>${policyCanCollect(p)?'เงื่อนไขที่ยืนยันแล้ว':'ปิดการเรียกเก็บ'}</td></tr>`).join('');
}
function updateInterestBasisLabel(){el('interestBasisHint').textContent=typeof crmBackend!=='undefined'&&crmBackend.authenticated?'Active ใช้เงินต้นเฉพาะงวดผิดนัด คิดวันเต็มไม่รวมวันทำรายการ · Preview ไม่ใช่ยอดเรียกเก็บ':'จำลองจากเงินต้นคงเหลือเฉพาะช่วงขาดส่ง ไม่รวมเป็นยอดรับเงินจริง; หากเปิดทั้งสองประเภท ใช้นโยบายผิดนัดก่อนโดยไม่คิดซ้ำ';}
function saveInterestPolicy(event){
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated){event.preventDefault();return saveBackendInterestPolicy();}
  if(el('interestEnabled').value==='active'){event.preventDefault();el('interestSettingsError').textContent='ต้องเข้าสู่ระบบ Server และมี Policy ที่อนุมัติก่อนเปิดเรียกเก็บจริง';return;}
  event.preventDefault();const enabled=el('interestEnabled').value==='on',rate=Number(el('interestRate').value),period=el('interestPeriod').value,kind=el('interestKind').value,date=el('interestEffectiveDate').value;
  el('interestSettingsError').textContent='';
  if(!el('interestRate').value||!Number.isFinite(rate)||rate<0||rate>100||Math.abs(rate*10000-Math.round(rate*10000))>0.000001||!validLedgerDate(date)||!['regular','default'].includes(kind)||enabled&&!interestPeriods[period]){
    el('interestSettingsError').textContent='กรุณาระบุอัตรา 0–100% ไม่เกิน 4 ทศนิยม วันที่ถูกต้อง และเลือกรอบอัตราก่อนเปิดคำนวณตัวอย่าง';return;
  }
  const target=el('interestPolicyTarget').value,contract=contracts.find(c=>c.id===target);
  const dayCount=el('interestDayCount').value||'actual_calendar';
  if(!['actual_calendar','fixed_30'].includes(dayCount)){el('interestSettingsError').textContent='กรุณาเลือกฐานวันคำนวณที่ถูกต้อง';return;}
  const policy=interestPolicySnapshot({enabled,rate,period,kind,day_count:dayCount,effective_date:date,allocation_order:el('interestAllocationOrder').value});
  if(contract){contract.interest_policy_history.push(policy);rebuildContractOverdue(contract);}
  else{Object.assign(interestSettings,{enabled,rate,period,kind,day_count:dayCount,effective_date:date,allocation_order:policy.allocation_order});interestSettings.history.push(policy);}
  loadInterestPolicyForm();el('interestSettingsStatus').textContent='บันทึกประวัติอัตราแล้ว การเรียกเก็บจริงยังปิดอยู่ และไม่เปลี่ยนอัตราสัญญาอื่น';
  renderCustomerRows();if(visibleContractDetailId)showContractDetails(visibleContractDetailId,false);
}
let overdueClockTimer=null;
function refreshOverdueViews(){
  refreshContractTotals();renderCustomerRows();renderContractRows();
  if(visibleProfileCustomerId)showCustomerProfile(visibleProfileCustomerId,false);
  if(visibleContractDetailId)showContractDetails(visibleContractDetailId,false);
}
function startOverdueClock(){
  clearTimeout(overdueClockTimer);
  const tomorrow=shiftCalendarDay(todayBangkok(),1),delay=Date.parse(tomorrow+'T00:00:00+07:00')-Date.now()+100;
  overdueClockTimer=setTimeout(()=>{refreshOverdueViews();startOverdueClock();},Math.max(1000,delay));
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshOverdueViews();startOverdueClock();}});
