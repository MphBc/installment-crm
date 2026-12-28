/* Recorded receivables are noncash metadata on an actual receipt, committed with it. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./interest-core.js'),require('./payment-gap-core.js'));else root.InterestBookingCore=factory(root.InterestCore,root.PaymentGapCore);})(globalThis,function(Core,Gap){
  'use strict';
  function records(contract,ledger){return ledger.filter(t=>t.contract_id===contract.id).flatMap(t=>(t.interest_records||[]).map(record=>({...record,source_transaction_id:t.id,transaction_date:record.transaction_date||t.transaction_date,transaction_time:record.transaction_time??t.transaction_time??null})));}
  function gapKey(contract,gap){return gap.currentMissedDays>0?contract.id+':'+gap.firstMissedDueDate:'';}
  function receiptOrder(contract,ledger,date,record=null){const policy=Core.policyAt(contract.interest_policy_history,date,'active'),last=records(contract,ledger).filter(r=>r.approval?.allocation_order).at(-1)?.approval;return record?.approval?.allocation_order||(['principal_first','interest_first'].includes(policy?.allocation_order)?policy.allocation_order:policy?.allocation_order==='principal_plus_all_interest'?'interest_first':last?.allocation_order||'principal_first');}
  function allocate(received,principal,interest,order){
    if(![received,principal,interest].every(n=>Number.isSafeInteger(n)&&n>=0)||received<=0)throw Error('ยอดรับเงินจริงไม่ถูกต้อง');
    if(received>principal+interest)throw Error('ยอดรับเงินจริงเกินยอดหนี้คงเหลือ');
    if(!['principal_first','interest_first'].includes(order))throw Error('ยังไม่ยืนยันลำดับตัดชำระสำหรับยอดรับรวม');
    const interestPaid=order==='interest_first'?Math.min(received,interest):Math.max(0,received-principal);
    return {principal_cents:received-interestPaid,interest_cents:interestPaid,total_cents:received};
  }
  function account({contract,transactions=[],asOf,capabilities={}}){
    const ledger=Core.ordered(transactions.filter(t=>t.contract_id===contract.id&&t.transaction_date<=asOf)),list=records(contract,transactions).filter(r=>r.transaction_date<=asOf);
    const paid=ledger.filter(t=>t.transaction_type==='payment').reduce((s,t)=>s+Core.cents(t.interest_amount||0),0),waived=ledger.filter(t=>t.transaction_type==='interest_waiver').reduce((s,t)=>s+Core.cents(t.amount),0),accrued=list.reduce((s,r)=>s+r.amount_cents,0);
    const active=Core.policyAt(contract.interest_policy_history,asOf,'active'),errors=active?[...Core.validatePolicy(active,capabilities),...Core.validateTerms(contract,ledger)]:[];
    const net=accrued-paid-waived;
    return {as_of:asOf,accrued_cents:accrued,current_interest_cents:0,paid_cents:paid,waived_cents:waived,outstanding_cents:Math.max(0,net),credit_cents:Math.max(0,-net),collectible:list.length>0||!!active&&!errors.length,segments:list.flatMap(r=>r.segments||[]),errors:[...new Set(errors)],records:list};
  }
  function proposal(contract,ledger,date,amountCents,card,capabilities){
    const prefix=ledger.filter(t=>t.contract_id===contract.id&&t.transaction_date<=date),gap=Gap.calculate(contract,date,prefix),key=gapKey(contract,gap);
    if(!amountCents||!key)return {record:null,reason:''};
    if(records(contract,prefix).some(r=>r.gap_key===key))return {record:null,reason:'ช่วงขาดส่งนี้บันทึกดอกเบี้ยแล้ว'};
    const policy=Core.policyAt(contract.interest_policy_history,date,'active'),raw=Core.calculate({contract:{...contract,interest_accounting_mode:'legacy'},transactions:prefix,asOf:date,capabilities,policies:contract.interest_policy_history});
    if(!policy||!raw.collectible||raw.errors.length)return {record:null,reason:'ยังไม่เพิ่มดอกเบี้ยเป็นหนี้ เพราะเงื่อนไขสัญญายังไม่ครบ'};
    if(!['principal_first','interest_first'].includes(policy.allocation_order))return {record:null,reason:'ยังไม่เพิ่มดอกเบี้ยเป็นหนี้ เพราะยังไม่ยืนยันลำดับตัดยอดรับรวม'};
    const booked=records(contract,prefix).reduce((s,r)=>s+r.amount_cents,0),budget=Math.max(0,raw.accrued_cents-booked);
    if(amountCents>budget)throw Error('ดอกเบี้ยใหม่เกินยอดตามเงื่อนไขที่อนุมัติ หรือซ้ำกับหนี้เดิม');
    const IC=typeof module==='object'&&module.exports?require('./interest-card-core.js'):globalThis.InterestCardCore;
    const initial=IC.defaults({...contract,interest_accounting_mode:'legacy'},prefix,date,capabilities);initial.account={...raw,outstanding_cents:budget};
    const input={days:card.adjusted_days,rate:card.rate,base_cents:Core.cents(card.base_amount),amount_cents:amountCents};
    const calculation=IC.review(initial,input,{confirmed:true,reason:card.reason||'',manual_amount:!!card.manual_amount});
    return {record:{gap_key:key,amount_cents:amountCents,period_start:gap.firstMissedDueDate,period_end:date,original_overdue_days:gap.currentMissedDays,policy_id:policy.id,policy_version:policy.version,policy_snapshot:JSON.parse(JSON.stringify(policy)),policy_history_snapshot:JSON.parse(JSON.stringify(contract.interest_policy_history)),legal_terms_snapshot:JSON.parse(JSON.stringify(contract.legal_interest_terms)),calculation,segments:raw.segments},reason:''};
  }
  function cardProposal(contract,ledger,date,amountCents,card,{actor,now}={}){
    if(actor?.role!=='admin')throw Object.assign(Error('เฉพาะผู้ดูแลระบบเท่านั้นที่ยืนยันดอกเบี้ยรายรายการได้'),{status:403});
    if(card?.receivable_confirmed!==true)throw Error('กรุณากดยืนยันดอกเบี้ยในการ์ดก่อนบันทึก');
    if(!['principal_first','interest_first'].includes(card.allocation_order))throw Error('กรุณาเลือกลำดับตัดชำระ');
    const gap=Gap.calculate(contract,date,ledger),key=gapKey(contract,gap),balance=Core.cents(contract.sale_price)-ledger.filter(t=>t.contract_id===contract.id).reduce((s,t)=>s+Core.principalCents(t),0);
    if(!key)throw Error('รายการนี้ไม่มีช่วงขาดส่งให้ยืนยันดอกเบี้ยใหม่');
    if(records(contract,ledger).some(r=>r.gap_key===key))return {record:null,reason:'ช่วงขาดส่งนี้บันทึกดอกเบี้ยแล้ว'};
    const IC=typeof module==='object'&&module.exports?require('./interest-card-core.js'):globalThis.InterestCardCore,initial=IC.defaults(contract,ledger,date);
    const input={days:card.adjusted_days,rate:card.rate,base_cents:Core.cents(card.base_amount),amount_cents:amountCents};
    const calculation=IC.review(initial,input,{reason:card.reason||'',manual_amount:!!card.manual_amount,recorded_interest_cents:amountCents,confirmed:true});
    const estimate=Core.estimate({base_cents:input.base_cents,rate:input.rate,days:input.days,period:initial.period,day_count:initial.day_count,as_of:date});
    if(input.days>gap.currentMissedDays||input.base_cents>balance||estimate===null||amountCents>estimate)throw Error('ดอกเบี้ยเกินวันขาดส่ง ฐานเงินต้น หรือผลคำนวณที่ยืนยันได้');
    return {record:{approval_type:'manual_card',gap_key:key,amount_cents:amountCents,period_start:gap.firstMissedDueDate,period_end:date,original_overdue_days:gap.currentMissedDays,calculation,segments:[],approval:{approved_by:actor.id,approved_name:actor.username,approved_role:actor.role,approved_at:now,allocation_order:card.allocation_order,period:initial.period,day_count:initial.day_count,scope:'this_receipt'}},reason:''};
  }
  return {records,gapKey,allocate,account,proposal,cardProposal,receiptOrder};
});
