'use strict';
// Classify effects of the existing replay. This module does not mutate a ledger.
const F=require('./finance.js'),Display=require('../transaction-display-core.js'),Override=require('../overdue-override-core.js');
function inspect(contract,before,after,{sourceId,recordId=null,asOf,overrides=[]}){
 const prior=new Map(Display.build(contract,before).map(row=>[row.id,row]));
 const related=new Map(),target=recordId?'interest:'+recordId:'transaction:'+sourceId;
 for(const row of Display.build(contract,after)){
  if(row.id===target||row.rowType==='overdue')continue;
  const old=prior.get(row.id);if(!old)continue;
  const view=r=>[r.balanceBefore,r.balanceAfter,r.displayAmount,F.Core.principalCents(r.transaction),F.Core.cents(r.transaction.interest_amount||0),r.transaction.principal_allocations||null,r.transaction.payment_gap||null];
  if(JSON.stringify(view(old))!==JSON.stringify(view(row)))related.set(row.transactionId,row.transactionId);
 }
 const status=list=>{
  const account=F.account(contract,list,asOf);
  return F.remaining(contract,list)>0||account.outstanding_cents>0?'active':account.errors.length||account.credit_cents>0?'review_required':'closed';
 };
 const beforeStatus=status(before),afterStatus=status(after),difference=F.reconciliation(contract,before,after,asOf);
 // Removing the selected recorded charge itself is not a historical repricing.
 const historicalInterestChanged=contract.interest_accounting_mode!=='recorded'&&difference.requires_adjustment;
 let overrideChanges=0;
 const active=overrides.filter(o=>o.contract_id===contract.id&&o.status!=='restored');
 if(active.length){const oldRefs=Override.references(contract,before),newRefs=Override.references(contract,after);for(const o of active)if(oldRefs.get(o.source_transaction_id)?.gap_reference!==newRefs.get(o.source_transaction_id)?.gap_reference)overrideChanges++;}
 const reasons=[];
 if(related.size)reasons.push(`กระทบธุรกรรมที่เกี่ยวข้อง ${related.size} รายการ`);
 if(historicalInterestChanged)reasons.push('ผลคำนวณดอกเบี้ยย้อนหลังเปลี่ยน');
 if(beforeStatus!==afterStatus){const labels={active:'กำลังผ่อน',closed:'ปิดยอดแล้ว',review_required:'รอตรวจสอบ'};reasons.push(`สถานะสัญญา: ${labels[beforeStatus]} → ${labels[afterStatus]}`);}
 if(overrideChanges)reasons.push(`ความสัมพันธ์รายการขาดส่งเปลี่ยน ${overrideChanges} รายการ`);
 return {requires_extra_confirmation:reasons.length>0,confirmations_required:reasons.length?2:1,impact_reasons:reasons,related_transaction_ids:[...related.values()],before_status:beforeStatus,after_status:afterStatus,historical_interest_changed:historicalInterestChanged,override_changes:overrideChanges};
}
module.exports={inspect};
