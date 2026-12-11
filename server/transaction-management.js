'use strict';
const F=require('./finance.js'),Core=F.Core,Booking=require('../interest-booking-core.js'),Display=require('../transaction-display-core.js'),IC=require('../interest-card-core.js');
function orderOf(record,contract,date){const policy=Core.policyAt(contract.interest_policy_history,date,'active'),order=record?.approval?.allocation_order||record?.policy_snapshot?.allocation_order||policy?.allocation_order||Core.config.receiptAllocationOrder;return order==='principal_plus_all_interest'?'interest_first':order==='principal_plus_optional_interest'?'principal_first':order;}
function reallocate(contract,transactions){
  if(contract.interest_accounting_mode!=='recorded')F.fail('บัญชีเดิมต้องทบทวนก่อนจัดสรรใหม่',409);
  let principal=Core.cents(contract.sale_price),interest=0,order=Core.config.receiptAllocationOrder;const changed=[];
  for(const event of Display.events(contract,transactions)){
    const t=event.transaction;
    if(event.rowType==='interest'){interest+=event.record.amount_cents;order=orderOf(event.record,contract,event.dateTime.slice(0,10));}
    else if(event.rowType==='payment'){
      const required=Core.policyAt(contract.interest_policy_history,t.transaction_date,'active');if(required?.allocation_order==='principal_plus_all_interest'&&Core.cents(t.amount)<interest)F.fail('ยอดรับเดิมไม่พอรับดอกเบี้ยทั้งหมดตามเงื่อนไข กรุณาทบทวนรายการที่เกี่ยวข้อง',409);
      const policy=Core.policyAt(contract.interest_policy_history,t.transaction_date,'active'),split=Booking.allocate(Core.cents(t.amount),principal,Math.max(0,interest),policy?orderOf(null,contract,t.transaction_date):order);
      if(Core.cents(t.interest_amount||0)!==split.interest_cents)changed.push({id:t.id,before_principal:Core.principalCents(t)/100,after_principal:split.principal_cents/100,before_interest:t.interest_amount||0,after_interest:split.interest_cents/100,cash:t.amount});
      t.interest_amount=split.interest_cents/100;t.principal_amount=split.principal_cents/100;
      if(t.interest_calculation){t.interest_calculation.confirmed_interest_amount=t.interest_amount;t.interest_calculation.principal_payment=t.principal_amount;t.interest_calculation.total_received=t.amount;}
      principal-=split.principal_cents;interest-=split.interest_cents;
    }else if(event.rowType==='discount'||event.rowType==='promotion'){principal-=Core.cents(t.amount);if(principal<0)F.fail('รายการที่สัมพันธ์กันทำให้ส่วนลดเกินเงินต้นคงเหลือ');}
    else if(event.rowType==='interest_waiver'){const amount=Core.cents(t.amount);if(amount>interest)F.fail('ดอกเบี้ยที่เหลือไม่พอสำหรับรายการยกเว้น กรุณาทบทวนรายการยกเว้นที่เกี่ยวข้อง',409);interest-=amount;}
  }
  return changed;
}
function mutateInterest({contract,transactions,sourceId,recordId,input,method,actor,now}){
  const source=transactions.find(t=>t.id===sourceId&&t.contract_id===contract.id),record=source?.interest_records?.find(r=>r.id===recordId);if(!record)F.fail('ไม่พบรายการดอกเบี้ย',404);
  const reason=String(input.revision_reason||'').trim();if(!reason||reason.length>1000)F.fail('กรุณาระบุเหตุผลไม่เกิน 1,000 ตัวอักษร');
  if(String(input.note||'').length>1000)F.fail('หมายเหตุยาวเกิน 1,000 ตัวอักษร');
  const before=F.copy(record),amount=method==='DELETE'?0:Core.cents(input.amount),date=input.transaction_date||record.transaction_date||source.transaction_date,time=input.transaction_time??record.transaction_time??source.transaction_time??'00:00';
  if(!Core.dateOK(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))F.fail('วันที่หรือเวลาไม่ถูกต้อง');
  source.interest_records=source.interest_records.filter(r=>r.id!==recordId);
  if(amount){
    const probe={id:sourceId,contract_id:contract.id,transaction_date:date,transaction_time:time,transaction_type:'interest_adjustment',entry_mode:'interest_anchor',amount:0,interest_records:[{...record,transaction_date:date,transaction_time:time}]},events=Display.events(contract,[...transactions,probe]),point=events.findIndex(e=>e.transaction===probe),prefix=events.slice(0,point).filter(e=>!['interest','overdue'].includes(e.rowType)).map(e=>e.transaction);
    const initial=IC.defaults(contract,prefix,date,F.capabilities),card={adjusted_days:Number(input.adjusted_days),rate:input.rate,base_amount:input.base_amount,manual_amount:true,reason,receivable_confirmed:true,allocation_order:orderOf(record,contract,date)};
    const candidate=record.approval_type==='manual_card'?Booking.cardProposal(contract,prefix,date,amount,card,{actor,now}):Booking.proposal(contract,prefix,date,amount,card,F.capabilities);
    if(!candidate.record)F.fail(candidate.reason||'ไม่สามารถปรับดอกเบี้ยได้');
    source.interest_records.push({...candidate.record,id:record.id,source_transaction_id:source.id,created_by:record.created_by,created_at:record.created_at,transaction_date:date,transaction_time:time,note:String(input.note||'').trim(),updated_by:actor.id,updated_at:now});
  }else{source.voided_interest_records=[...(source.voided_interest_records||[]),{...record,voided_at:now,voided_by:actor.id,void_reason:reason}];}
  source.interest_calculation={...source.interest_calculation,approved_charge_amount:source.interest_records.reduce((s,r)=>s+r.amount_cents,0)/100};
  const allocations=reallocate(contract,transactions);return {source,before,after:source.interest_records.find(r=>r.id===recordId)||null,allocations};
}
module.exports={reallocate,mutateInterest};
