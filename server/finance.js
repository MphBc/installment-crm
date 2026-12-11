'use strict';
const Core=require('../interest-core.js'),Gap=require('../payment-gap-core.js');
const capabilities=Object.freeze({persistent_storage:true,atomic_transactions:true,server_authorization:true});
const copy=value=>JSON.parse(JSON.stringify(value));
function fail(message,status=400,details={}){throw Object.assign(Error(message),{status,...details});}
function account(contract,transactions,date){return Core.calculate({contract,transactions,policies:contract.interest_policy_history||[],asOf:date,capabilities});}
function remaining(contract,transactions){return Core.cents(contract.sale_price)-transactions.filter(t=>t.contract_id===contract.id).reduce((sum,t)=>sum+Core.principalCents(t),0);}
function nextId(prefix,list){return prefix+String(Math.max(0,...list.map(item=>Number(String(item.id).replace(/\D/g,''))||0))+1).padStart(6,'0');}
function normalizePolicy(source,id,version,actor,now){
  const p={...copy(source),id,version,rate:Core.rateUnits(source.rate)/10000,day_count:source.day_count||'actual_calendar',kind:'default',created_at:now};
  // Approval identity/time can only originate from the authenticated server context.
  p.approved_by=p.status==='active'?actor.id:null;p.approved_at=p.status==='active'?now:null;
  p.approved_name=p.status==='active'?actor.username:null;
  p.enabled=p.status!=='disabled';p.collection_enabled=p.status==='active';
  p.day_inclusion=p.day_inclusion||'exclude_event_date';
  const errors=Core.validatePolicy(p,capabilities);if(errors.length)fail(errors.join(' · '));
  if(p.status==='active'&&p.effective_date<new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date(now)))fail('Active Policy ใหม่ต้องไม่เริ่มก่อนวันที่อนุมัติ');
  return p;
}
function validateBusinessState(state){
  const customers=new Set(),products=new Set(),contracts=new Set(),txIDs=new Set();
  for(const p of state.products||[]){
    if(typeof p.id!=='string'||!/^P\d+$/.test(p.id)||products.has(p.id)||typeof p.name!=='string'||!p.name.trim()||!Array.isArray(p.prices)||!['available','reserved','sold','cancelled'].includes(p.status))fail('ข้อมูลสินค้าไม่ถูกต้อง');products.add(p.id);const priceIDs=new Set();
    for(const price of p.prices){if(typeof price.id!=='string'||!/^PR\d+$/.test(price.id)||priceIDs.has(price.id)||typeof price.name!=='string'||!price.name.trim()||Core.cents(price.price)<=0)fail('รายการราคาไม่ถูกต้อง');priceIDs.add(price.id);}
  }
  for(const c of state.customers||[]){if(typeof c.id!=='string'||!/^\d{1,30}$/.test(c.id)||customers.has(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>200||c.age!=null&&(!Number.isInteger(c.age)||c.age<0||c.age>120)||c.phone!=null&&(typeof c.phone!=='string'||c.phone.length>100)||c.nationality!=null&&(typeof c.nationality!=='string'||c.nationality.length>100))fail('ข้อมูลลูกค้าไม่ถูกต้อง');customers.add(c.id);}
  for(const c of state.contracts||[]){if(typeof c.id!=='string'||!/^C\d+$/.test(c.id)||contracts.has(c.id)||!customers.has(c.customer_id)||Core.cents(c.sale_price)<=0||!Core.dateOK(c.start_date)||!Gap.nextDue(c.start_date,c.frequency,c.due_day))fail('ข้อมูลสัญญาไม่ถูกต้อง');Core.cents(c.minimum_payment||0);contracts.add(c.id);}
  const running=new Map(state.contracts.map(c=>[c.id,Core.cents(c.sale_price)])),interestGaps=new Set(),interestIDs=new Set();
  for(const t of Core.ordered(state.transactions||[])){
    if(typeof t.id!=='string'||!t.id||t.id.length>100||txIDs.has(t.id)||!contracts.has(t.contract_id)||!Core.dateOK(t.transaction_date)||!['payment','discount','interest_waiver','interest_adjustment'].includes(t.transaction_type))fail('ข้อมูลธุรกรรมไม่ถูกต้อง');txIDs.add(t.id);
    const principal=Core.principalCents(t);if(principal<0)fail('ดอกเบี้ยมากกว่ายอดรับจริง');if(t.transaction_type!=='interest_adjustment'&&Core.cents(t.amount)<=0)fail('จำนวนเงินต้องมากกว่า 0');
    running.set(t.contract_id,running.get(t.contract_id)-principal);if(running.get(t.contract_id)<0)fail('รายการทำให้เงินต้นคงเหลือติดลบ');
    const c=state.contracts.find(c=>c.id===t.contract_id);if(t.customer_id&&t.customer_id!==c.customer_id)fail('ลูกค้าของธุรกรรมไม่ตรงสัญญา');
    for(const r of t.interest_records||[]){const key=t.contract_id+'|'+r.gap_key,manual=r.approval_type==='manual_card',approved=manual?r.approval?.approved_role==='admin'&&r.approval.approved_by&&Number.isFinite(Date.parse(r.approval.approved_at))&&['principal_first','interest_first'].includes(r.approval.allocation_order):r.policy_snapshot&&!Core.validatePolicy(r.policy_snapshot,capabilities).length;if((t.transaction_type!=='payment'&&t.entry_mode!=='interest_anchor')||c.interest_accounting_mode!=='recorded'||!r.id||interestIDs.has(r.id)||interestGaps.has(key)||!Number.isSafeInteger(r.amount_cents)||r.amount_cents<=0||r.source_transaction_id!==t.id||!approved)fail('รายการหนี้ดอกเบี้ยไม่ถูกต้องหรือซ้ำช่วงเดิม');interestGaps.add(key);interestIDs.add(r.id);}
  }
  for(const c of state.contracts.filter(c=>c.interest_accounting_mode==='recorded')){
    const prefix=[];let booked=0;
    for(const event of require('../transaction-display-core.js').events(c,state.transactions)){
      const t=event.transaction,date=event.dateTime.slice(0,10);
      if(event.rowType==='interest'){const r=event.record;
        const gap=Gap.calculate(c,date,prefix),key=require('../interest-booking-core.js').gapKey(c,gap);
        if(r.approval_type==='manual_card'){
          const x=r.calculation,base=remaining(c,prefix),estimate=Core.estimate({base_cents:Core.cents(x.interest_calculation_base),rate:x.interest_rate,days:x.adjusted_overdue_days,period:r.approval.period,day_count:r.approval.day_count,as_of:date});
          if(r.period_end!==date||r.gap_key!==key||!Number.isSafeInteger(x.adjusted_overdue_days)||x.adjusted_overdue_days<0||x.adjusted_overdue_days>gap.currentMissedDays||Core.cents(x.interest_calculation_base)>base||estimate===null||r.amount_cents>estimate)fail('การแก้ไขกระทบดอกเบี้ยที่ยืนยันไว้ กรุณาทบทวนรายการต้นทางก่อน',409,{code:'INTEREST_REVIEW_REQUIRED'});
          booked+=r.amount_cents;continue;
        }
        const limit=Core.calculate({contract:{...c,interest_accounting_mode:'legacy',legal_interest_terms:r.legal_terms_snapshot||c.legal_interest_terms},transactions:prefix,policies:r.policy_history_snapshot||[r.policy_snapshot],asOf:date,capabilities});
        if(r.period_end!==date||r.gap_key!==key||limit.errors.length||booked+r.amount_cents>limit.accrued_cents)fail('การแก้ไขกระทบหนี้ดอกเบี้ยที่บันทึกแล้ว กรุณาทบทวนรายการดอกเบี้ยที่เกี่ยวข้องก่อน',409,{code:'INTEREST_REVIEW_REQUIRED'});
        booked+=r.amount_cents;
      }
      if(!['interest','overdue'].includes(event.rowType))prefix.push(t);
    }
  }
}
function attachPrincipalAllocations(contract,transactions){
  const copyLedger=copy(transactions),before=[];
  for(const t of Core.ordered(copyLedger)){if(t.contract_id===contract.id&&Core.principalCents(t)>0)t.principal_allocations=Core.allocatePrincipal(contract,before,Core.principalCents(t));before.push(t);}
  return copyLedger;
}
function replay(contract,transactions){
  const list=Core.ordered(transactions.filter(t=>t.contract_id===contract.id)),gap=Gap.calculate(contract,'9999-01-01',list),periods=new Map(gap.periods.map(p=>[p.transactionId,p]));
  let balance=Core.cents(contract.sale_price);const before=[];
  for(const t of list){balance-=Core.principalCents(t);t.principal_amount=t.transaction_type==='payment'?Core.principalCents(t)/100:0;t.principal_remaining_after=balance/100;
    if(t.transaction_type==='payment'){const current=t.entry_mode==='total_received'?Gap.calculate(contract,t.transaction_date,before):null,p=periods.get(t.id)||current&&{missedDays:current.currentMissedDays,missedInstallments:current.currentMissedInstallments,firstMissedDueDate:current.firstMissedDueDate};t.payment_gap={frequency:contract.frequency,missedDays:p?.missedDays||0,missedInstallments:p?.missedInstallments||0,firstMissedDueDate:p?.firstMissedDueDate||null,endDate:t.transaction_date};t.auto_note=p?.missedDays?`ขาดส่ง ${p.missedDays} วัน${contract.frequency==='daily'?'':` (${p.missedInstallments} งวด)`}`:'';}
    else t.auto_note='';
    before.push(t);
  }
  if(contract.interest_accounting_mode==='recorded')for(const row of require('../transaction-display-core.js').build(contract,list))if(!['interest','overdue'].includes(row.rowType)){row.transaction.total_debt_before=row.balanceBefore;row.transaction.total_debt_after=row.balanceAfter;}
}
function quote(contract,transactions,date,time='23:59',excludeId=null){
  if(!Core.dateOK(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))fail('วันที่หรือเวลาไม่ถูกต้อง');
  const prefix=Core.ordered(transactions.filter(t=>t.id!==excludeId&&t.contract_id===contract.id&&(t.transaction_date<date||t.transaction_date===date&&(t.transaction_time||'')<=time)));
  const a=account(contract,prefix,date);return {principal_remaining_cents:remaining(contract,transactions.filter(t=>t.id!==excludeId)),interest:a,payment_gap:Gap.calculate(contract,date,prefix)};
}
function candidateTransaction({contract,transactions,input,actor,id,now,original=null,methods}){
  if(input.transaction_type==='payment'&&Object.hasOwn(input,'received_amount'))return receivedTransaction({contract,transactions,input,actor,id,now,original,methods});
  const type=input.transaction_type,date=input.transaction_date,time=input.transaction_time;
  const legacyTime=!!original&&!original.transaction_time&&!time;
  if(!['payment','discount','interest_waiver'].includes(type)||!Core.dateOK(date)||!legacyTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))fail('กรุณาระบุประเภท วันที่ และเวลาที่ถูกต้อง');
  const other=transactions.filter(t=>t.id!==original?.id),q=quote(contract,other,date,time||'00:00'),note=String(input.note||'').trim();if(note.length>1000)fail('หมายเหตุยาวเกิน 1,000 ตัวอักษร');
  const approvedPolicy=Core.policyAt(contract.interest_policy_history,date,'active');
  let principal=0,interest=0,amount=0;
  if(type==='payment'){
    principal=Core.cents(input.principal_amount);interest=Core.cents(input.interest_amount||0);amount=principal+interest;
    if(!Object.hasOwn(methods,input.payment_method))fail('กรุณาเลือกช่องทางชำระที่ใช้งาน');
    if(principal>q.principal_remaining_cents)fail('จำนวนเงินเกินเงินต้นคงเหลือ');
    const preservesRecordedInterest=original?.transaction_type==='payment'&&interest===Core.cents(original.interest_amount||0);
    if(interest&&!preservesRecordedInterest&&input.interest_confirmation!==true&&input.interest_card?.confirmed!==true)fail('กรุณายืนยันจำนวนเงินดอกเบี้ยที่จะรับจริง');
    if(interest&&!preservesRecordedInterest){
      if(!q.interest.collectible||q.interest.errors.length)fail('ยังเรียกเก็บดอกเบี้ยจริงไม่ได้: '+q.interest.errors.join(' · '));
      const policy=approvedPolicy;
      if(policy?.allocation_order==='principal_plus_all_interest'&&interest!==q.interest.outstanding_cents)fail('Policy กำหนดให้รับดอกเบี้ยค้างทั้งหมด');
      if(interest>q.interest.outstanding_cents)fail('ดอกเบี้ยเกินยอดที่เรียกเก็บได้');
    }else if(!preservesRecordedInterest&&q.interest.collectible&&q.interest.outstanding_cents>0&&approvedPolicy?.allocation_order==='principal_plus_all_interest')fail('Policy กำหนดให้รับดอกเบี้ยค้างทั้งหมด');
  }else{
    amount=Core.cents(input.amount);if(!note)fail('กรุณาระบุเหตุผล');
    if(type==='discount'){principal=amount;if(principal>q.principal_remaining_cents)fail('ส่วนลดเกินเงินต้นคงเหลือ');}
    if(type==='interest_waiver'&&(!q.interest.collectible||amount>q.interest.outstanding_cents))fail('ยังยกเว้นไม่ได้ หรือจำนวนเงินเกินดอกเบี้ยค้าง');
  }
  if(!Number.isSafeInteger(amount)||amount<=0)fail('ยอดรายการต้องมากกว่า 0');
  const installmentCount=type==='payment'?(principal>0?Number(input.installment_count??original?.installment_count??1):original?.installment_count??0):0,installmentReason=String(input.installment_adjustment_reason??original?.installment_adjustment_reason??'').trim();
  if(!Number.isSafeInteger(installmentCount)||installmentCount<0||installmentCount>1000000||type==='payment'&&principal>0&&installmentCount!==1&&!installmentReason)fail('จำนวนงวดพิเศษต้องเป็นจำนวนเต็มพร้อมเหตุผล');
  const t={...(original||{}),id,transaction_id:id,contract_id:contract.id,customer_id:contract.customer_id,transaction_type:type,transaction_date:date,payment_date:date,date,transaction_time:time||null,amount:amount/100,principal_amount:type==='payment'?principal/100:0,interest_amount:type==='payment'?interest/100:0,payment_method:type==='payment'?input.payment_method:null,channel:type==='payment'?methods[input.payment_method]:'',note,actor_id:actor.id,actor_name:actor.username,created_at:original?.created_at||now,...(original?{updated_at:now}:{}),interest_policy_at_save:original?.interest_policy_at_save||copy(approvedPolicy||(contract.interest_policy_history||[]).filter(p=>p.effective_date<=date).at(-1)||null)};
  if(type==='payment'&&input.interest_card){
    const IC=require('../interest-card-core.js'),card=input.interest_card,old=original?.interest_calculation;
    if(typeof card.reason!=='string'||card.reason.length>1000||typeof card.manual_amount!=='boolean'||typeof card.confirmed!=='boolean')fail('ข้อมูลการยืนยันดอกเบี้ยไม่ถูกต้อง');
    const proposal={days:card.adjusted_days,rate:card.rate,base_cents:Core.cents(card.base_amount),amount_cents:interest};
    const unchanged=old&&original.transaction_type==='payment'&&original.transaction_date===date&&(original.transaction_time||'')===(time||'')&&interest===Core.cents(original.interest_amount||0)&&proposal.days===old.adjusted_overdue_days&&Core.rateUnits(proposal.rate)===Core.rateUnits(old.interest_rate)&&proposal.base_cents===Core.cents(old.interest_calculation_base)&&card.manual_amount===old.manual_amount&&card.reason===old.override_reason;
    if(unchanged)t.interest_calculation={...old,principal_payment:principal/100,total_received:amount/100};
    if(!unchanged){
      const prefix=Core.ordered(other.filter(row=>row.contract_id===contract.id&&(row.transaction_date<date||row.transaction_date===date&&(row.transaction_time||'')<=(time||''))));
      const initial=IC.defaults(contract,prefix,date,capabilities),preserved=original?.transaction_type==='payment'&&interest===Core.cents(original.interest_amount||0);
      const legacyUnchanged=preserved&&!old&&original.transaction_date===date&&(original.transaction_time||'')===(time||'')&&!card.manual_amount&&proposal.days===initial.days&&proposal.base_cents===initial.base_cents&&Core.rateUnits(proposal.rate)===Core.rateUnits(initial.rate);
      if(!legacyUnchanged)t.interest_calculation={version:1,...IC.review(initial,proposal,{confirmed:card.confirmed,reason:card.reason,manual_amount:card.manual_amount,recorded_interest_cents:preserved?interest:null}),contract_id:contract.id,principal_payment:principal/100,total_received:amount/100,transaction_date:date,transaction_time:time||null,confirmed_by:actor.id,confirmed_at:now,reference_rate:Core.config.referenceRate};
    }
  }
  if(type==='discount')t.discount_kind=input.discount_kind==='promotion'?'promotion':input.discount_kind==='discount'?'discount':original?.discount_kind||'discount';
  if(type!=='payment'){delete t.interest_calculation;delete t.interest_records;delete t.entry_mode;delete t.total_debt_before;delete t.total_debt_after;delete t.interest_booking_notice;}
  if(principal&&contract.legal_interest_terms)t.principal_allocations=Core.allocatePrincipal(contract,other,principal);else delete t.principal_allocations;
  t.installment_count=installmentCount;t.installment_adjustment_reason=installmentReason;
  if(original){t.actor_id=original.actor_id||null;t.actor_name=original.actor_name||'';t.updated_by=actor.id;t.updated_by_name=actor.username;}
  return t;
}
function reconciliation(contract,before,after,date){return Core.reconciliation(account(contract,before,date),account(contract,after,date));}
function receivedTransaction({contract,transactions,input,actor,id,now,original,methods}){
  const Booking=require('../interest-booking-core.js'),IC=require('../interest-card-core.js'),received=Core.cents(input.received_amount),date=input.transaction_date,time=input.transaction_time||'00:00';
  if(!Core.dateOK(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))fail('วันที่หรือเวลาไม่ถูกต้อง');
  const other=transactions.filter(t=>t.id!==original?.id),prefix=Core.ordered(other.filter(t=>t.contract_id===contract.id&&(t.transaction_date<date||t.transaction_date===date&&(t.transaction_time||'')<=time)));
  if(original&&input.preserve_interest_records===true){
    if(contract.interest_accounting_mode!=='recorded'){
      const paid=Core.cents(original.interest_amount||0);if(received<paid)fail('ยอดรับจริงต่ำกว่าดอกเบี้ยรับเดิม ต้องทบทวนบัญชีเดิมก่อน',409);
      const legacy={...input,principal_amount:(received-paid)/100,interest_amount:paid/100};delete legacy.received_amount;return candidateTransaction({contract,transactions,input:legacy,actor,id,now,original,methods});
    }
    const records=copy(original.interest_records||[]).map(r=>({...r,transaction_date:r.transaction_date||original.transaction_date,transaction_time:r.transaction_time??original.transaction_time??null})),pending={...original,amount:0,interest_amount:0,interest_records:records},due=account(contract,[...other,pending],date),policy=Core.policyAt(contract.interest_policy_history,date,'active'),order=records[0]?.approval?.allocation_order||policy?.allocation_order||Core.config.receiptAllocationOrder;
    const split=Booking.allocate(received,remaining(contract,other),due.outstanding_cents,['principal_first','interest_first'].includes(order)?order:order==='principal_plus_optional_interest'?'principal_first':'interest_first'),legacy={...input,principal_amount:split.principal_cents/100,interest_amount:split.interest_cents/100,interest_confirmation:true};delete legacy.received_amount;delete legacy.interest_card;
    const row=candidateTransaction({contract,transactions:[...other,pending],input:legacy,actor,id,now,original,methods});row.interest_records=records;return row;
  }
  const oldAccount=account(contract,prefix,date);
  // Existing financial accounts are not silently migrated or reallocated.
  if(!contract.interest_accounting_mode&&!(contract.interest_policy_history||[]).some(p=>p.status==='active')&&!transactions.some(t=>t.contract_id===contract.id&&(Core.cents(t.interest_amount||0)>0||t.transaction_type==='interest_waiver'))&&!oldAccount.accrued_cents&&!oldAccount.paid_cents&&!oldAccount.waived_cents)contract.interest_accounting_mode='recorded';
  const initial=IC.defaults(contract,prefix,date,capabilities),requested=Core.cents(input.proposed_interest_amount||0),card=input.interest_card||{adjusted_days:initial.days,rate:initial.rate,base_amount:initial.base_cents/100,reason:'',manual_amount:false};
  if(typeof card.reason!=='string'||card.reason.length>1000)fail('เหตุผลการปรับดอกเบี้ยไม่ถูกต้อง');
  const saved=original?.interest_calculation,originalCharge=original?.entry_mode==='total_received'?(original.interest_records||[]).reduce((s,r)=>s+r.amount_cents,0):Core.cents(original?.interest_amount||0);
  const sameCalculation=saved?card.adjusted_days===saved.adjusted_overdue_days&&Core.rateUnits(card.rate)===Core.rateUnits(saved.interest_rate)&&Core.cents(card.base_amount)===Core.cents(saved.interest_calculation_base)&&!!card.manual_amount===!!saved.manual_amount&&card.reason===(saved.override_reason||''):!card.manual_amount&&card.adjusted_days===initial.days&&Core.rateUnits(card.rate)===Core.rateUnits(initial.rate)&&Core.cents(card.base_amount)===initial.base_cents;
  const unchanged=original?.transaction_type==='payment'&&received===Core.cents(original.amount)&&date===original.transaction_date&&time===(original.transaction_time||'00:00')&&requested===originalCharge&&sameCalculation;
  if(unchanged){
    const legacyInput={...input,principal_amount:Core.principalCents(original)/100,interest_amount:original.interest_amount||0,interest_confirmation:true};delete legacyInput.received_amount;delete legacyInput.interest_card;
    return candidateTransaction({contract,transactions,input:legacyInput,actor,id,now,original,methods});
  }
  IC.review(initial,{days:card.adjusted_days,rate:card.rate,base_cents:Core.cents(card.base_amount),amount_cents:requested},{reason:card.reason,manual_amount:!!card.manual_amount,recorded_interest_cents:requested});
  let result={record:null,reason:''};
  if(contract.interest_accounting_mode==='recorded'){
    const gap=Gap.calculate(contract,date,prefix),newGap=requested>0&&gap.currentMissedDays>0&&!Booking.records(contract,prefix).some(r=>r.gap_key===Booking.gapKey(contract,gap));
    if(input.require_interest_confirmation===true&&newGap&&card.receivable_confirmed!==true)fail('กรุณายืนยันดอกเบี้ยในการ์ด หรือปรับเป็น 0 บาทก่อนบันทึก');
    if(newGap&&card.receivable_confirmed===true&&!Core.policyAt(contract.interest_policy_history,date,'active'))result=Booking.cardProposal(contract,prefix,date,requested,card,{actor,now});
    else result=Booking.proposal(contract,prefix,date,requested,card,capabilities);
    if(newGap&&card.receivable_confirmed===true&&!result.record)fail(result.reason||'ยังยืนยันดอกเบี้ยรายการนี้ไม่ได้');
  }
  else if(requested){result.reason='รักษาบัญชีดอกเบี้ยเดิม ไม่เพิ่มหนี้ซ้ำกับยอดเดิม';if(input.require_interest_confirmation===true&&card.receivable_confirmed===true)fail(result.reason+' กรุณาทบทวนบัญชีเดิมก่อน');}
  let record=result.record;
  if(record)record={...record,id:original?.interest_records?.[0]?.id||'INT-'+require('node:crypto').randomUUID(),source_transaction_id:id,created_by:original?.interest_records?.[0]?.created_by||actor.id,created_at:original?.interest_records?.[0]?.created_at||now};
  const pending={id:'PENDING-'+id,contract_id:contract.id,transaction_type:'payment',transaction_date:date,transaction_time:time,amount:0,interest_amount:0,interest_records:record?[record]:[]};
  const due=account(contract,[...prefix,pending],date),policy=Core.policyAt(contract.interest_policy_history,date,'active');
  const lastApproval=Booking.records(contract,prefix).filter(r=>r.approval?.allocation_order).at(-1)?.approval,order=record?.approval?.allocation_order||(['principal_first','interest_first'].includes(policy?.allocation_order)?policy.allocation_order:policy?.allocation_order==='principal_plus_all_interest'?'interest_first':lastApproval?.allocation_order||'principal_first');
  const split=Booking.allocate(received,remaining(contract,other),due.outstanding_cents,order);
  const legacyInput={...input,principal_amount:split.principal_cents/100,interest_amount:split.interest_cents/100,interest_confirmation:true};delete legacyInput.received_amount;delete legacyInput.interest_card;
  const row=candidateTransaction({contract,transactions:[...other,pending],input:legacyInput,actor,id,now,original,methods});
  row.entry_mode='total_received';row.interest_records=record?[record]:[];row.interest_booking_notice=result.reason;row.total_debt_before=(remaining(contract,other)+due.outstanding_cents)/100;row.total_debt_after=(remaining(contract,other)+due.outstanding_cents-received)/100;
  row.interest_calculation={version:1,original_overdue_days:initial.days,adjusted_overdue_days:card.adjusted_days,original_outstanding_balance:initial.base_cents/100,interest_calculation_base:Core.cents(card.base_amount)/100,interest_rate:Number(card.rate),interest_rate_period:initial.period,day_count:initial.day_count,calculated_interest:Core.estimate({base_cents:Core.cents(card.base_amount),rate:card.rate,days:card.adjusted_days,period:initial.period,day_count:initial.day_count,as_of:date})/100,proposed_interest_amount:requested/100,approved_charge_amount:(record?.amount_cents||0)/100,confirmed_interest_amount:split.interest_cents/100,manual_amount:!!card.manual_amount,manual_override:!!card.manual_amount||card.adjusted_days!==initial.days||Core.cents(card.base_amount)!==initial.base_cents||Core.rateUnits(card.rate)!==Core.rateUnits(initial.rate),override_reason:String(card.reason||'').trim(),principal_payment:split.principal_cents/100,total_received:received/100,confirmed:true,confirmed_by:actor.id,confirmed_at:now};
  return row;
}
module.exports={Core,Gap,capabilities,copy,fail,account,remaining,nextId,normalizePolicy,validateBusinessState,attachPrincipalAllocations,replay,quote,candidateTransaction,reconciliation};
