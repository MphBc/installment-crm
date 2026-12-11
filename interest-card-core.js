(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./interest-core.js'),require('./payment-gap-core.js'));else root.InterestCardCore=factory(root.InterestCore,root.PaymentGapCore);})(globalThis,function(Core,Gap){
  'use strict';
  const same=(a,b)=>a.days===b.days&&Core.rateUnits(a.rate)===Core.rateUnits(b.rate)&&a.base_cents===b.base_cents&&a.amount_cents===b.amount_cents;
  function defaults(contract,ledger,date,capabilities={}){
    const prefix=Core.ordered(ledger.filter(t=>t.contract_id===contract.id&&t.transaction_date<=date)),gap=Gap.calculate(contract,date,prefix),account=Core.calculate({contract,transactions:prefix,policies:contract.interest_policy_history,asOf:date,capabilities});
    const policy=Core.policyAt(contract.interest_policy_history,date),approved=Core.policyAt(contract.interest_policy_history,date,'active');
    const confirmed=policy?.rate_confirmed||approved?.rate_confirmed,period=(confirmed&&(policy?.period||approved?.period))||Core.config.referencePeriod,dayCount=policy?.day_count||'actual_calendar';
    const balance=Math.max(0,Core.cents(contract.sale_price)-prefix.reduce((s,t)=>s+Core.principalCents(t),0)),days=gap.currentMissedDays,rate=confirmed?(policy?.rate??approved?.rate??Core.config.referenceRate):Core.config.referenceRate;
    const estimate=Core.estimate({base_cents:balance,rate,days,period,day_count:dayCount,as_of:date}),debtOnly=(!days||balance===0)&&account.outstanding_cents>0;
    const ids=new Set(account.segments.filter(s=>s.interest_cents>0).map(s=>s.installment_id));
    const legalBase=(contract.legal_interest_terms?.installments||[]).filter(row=>ids.has(row.id)).reduce((sum,row)=>sum+Math.max(0,row.principal_cents-prefix.reduce((s,t)=>s+(t.principal_allocations||[]).filter(a=>a.installment_id===row.id).reduce((s,a)=>s+a.cents,0),0)),0);
    return {days,rate,base_cents:balance,amount_cents:debtOnly?account.outstanding_cents:estimate??0,calculated_cents:estimate,period,day_count:dayCount,date,debt_only:debtOnly,legal_base_cents:legalBase,account,approved_policy:approved,gap};
  }
  function review(original,proposal,{confirmed=false,reason='',manual_amount=false,recorded_interest_cents=null}={}){
    if(!Number.isSafeInteger(proposal.days)||proposal.days<0||proposal.days>36600)throw Error('จำนวนวันต้องเป็นจำนวนเต็ม 0–36,600 วัน');
    Core.rateUnits(proposal.rate);if(!Number.isSafeInteger(proposal.base_cents)||proposal.base_cents<0||!Number.isSafeInteger(proposal.amount_cents)||proposal.amount_cents<0)throw Error('จำนวนเงินไม่ถูกต้อง');
    const adjusted=!same(original,proposal)||manual_amount;
    if(adjusted&&!String(reason).trim())throw Error('กรุณาระบุเหตุผลการปรับดอกเบี้ย');
    const calculated=Core.estimate({base_cents:proposal.base_cents,rate:proposal.rate,days:proposal.days,period:original.period,day_count:original.day_count,as_of:original.date});
    if(proposal.amount_cents>0&&proposal.amount_cents!==recorded_interest_cents){
      if(!confirmed)throw Error('กรุณายืนยันจำนวนเงินดอกเบี้ยที่จะรับจริง');
      if(!original.account.collectible||original.account.errors.length||!original.approved_policy)throw Error('ดอกเบี้ยนี้เป็นค่าประมาณการ ยังไม่มีเงื่อนไขที่อนุมัติให้เรียกเก็บจริง');
      if(proposal.amount_cents>original.account.outstanding_cents)throw Error('ดอกเบี้ยเกินยอดตามสัญญาที่เรียกเก็บได้');
      if(!original.debt_only){
        if(!original.period||proposal.days>original.days||proposal.base_cents>original.legal_base_cents||Core.rateUnits(proposal.rate)>Core.rateUnits(original.approved_policy.rate))throw Error('จำนวนวัน อัตรา หรือฐานเงินต้นเกินเงื่อนไขที่อนุมัติ ใช้เฉพาะเงินต้นงวดที่ผิดนัด');
        if(calculated===null||proposal.amount_cents>calculated)throw Error('ดอกเบี้ยเกินผลคำนวณจากค่าที่ระบุ');
      }
    }
    return {original_overdue_days:original.days,adjusted_overdue_days:proposal.days,original_outstanding_balance:original.base_cents/100,interest_calculation_base:proposal.base_cents/100,interest_rate:Number(proposal.rate),interest_rate_period:original.period||null,day_count:original.day_count,calculated_interest:calculated===null?null:calculated/100,confirmed_interest_amount:proposal.amount_cents/100,manual_override:adjusted,manual_amount:!!manual_amount,override_reason:adjusted?String(reason).trim():'',confirmed:!!confirmed};
  }
  return {defaults,review,same};
});
