(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./payment-gap-core.js'),require('./interest-core.js'));else root.OverdueOverrideCore=factory(root.PaymentGapCore,root.InterestCore);})(globalThis,function(Gap,Money){
  'use strict';
  function snapshot(contract,transaction,gap=transaction.payment_gap){
    if(transaction.transaction_type!=='payment'||!gap?.missedDays)return null;
    const value={contract_id:contract.id,source_transaction_id:transaction.id,period_start:gap.firstMissedDueDate||null,period_end:transaction.transaction_date,original_days:gap.missedDays,original_periods:gap.missedInstallments||0,frequency:contract.frequency,due_day:contract.due_day??null};
    return {...value,gap_reference:JSON.stringify(value)};
  }
  function references(contract,transactions){
    const ordered=Money.ordered(transactions.filter(t=>t.contract_id===contract.id)),timeline=Gap.calculate(contract,'9999-01-01',ordered),periods=new Map(timeline.periods.map(p=>[p.transactionId,p])),result=new Map(),before=[];
    for(const t of ordered){if(t.transaction_type==='payment'){const needsCurrent=t.entry_mode==='total_received'&&!periods.has(t.id)&&(Money.principalCents(t)<=0||(contract.overdue_schedule?.baseline||[]).length>0),current=needsCurrent?Gap.calculate(contract,t.transaction_date,before):null,p=periods.get(t.id)||current&&{missedDays:current.currentMissedDays,missedInstallments:current.currentMissedInstallments,firstMissedDueDate:current.firstMissedDueDate},raw=p?.missedDays?snapshot(contract,t,p):null;if(raw)result.set(t.id,raw);}before.push(t);}return result;
  }
  function resolve(raw,override){
    if(!override||override.status==='restored')return {days:raw.original_days,periods:raw.original_periods,hidden:false,status:'system',override:override||null};
    if(override.gap_reference!==raw.gap_reference)return {days:raw.original_days,periods:raw.original_periods,hidden:false,status:'needs_review',override};
    return {days:override.adjusted_days,periods:override.adjusted_periods,hidden:override.action_type!=='edit',status:override.action_type,override};
  }
  function behavior(contract,transactions,overrides,asOf,referenceMap=null){
    const gap=Gap.calculate(contract,asOf,transactions),refs=referenceMap||references(contract,transactions),bySource=new Map(overrides.filter(o=>o.contract_id===contract.id).map(o=>[o.source_transaction_id,o]));
    const periods=[...gap.periods,...(gap.currentPeriod?[gap.currentPeriod]:[])].map(p=>{
      // Interest-only receipts do not close a gap. Apply one latest reviewed
      // prefix adjustment per real gap, preserving subsequent unadjusted days.
      const candidates=[...bySource.values()].filter(o=>o.status==='active'&&o.period_start===p.firstMissedDueDate&&o.period_end<=p.endDate&&refs.get(o.source_transaction_id)?.gap_reference===o.gap_reference).sort((a,b)=>a.period_end.localeCompare(b.period_end)||a.source_transaction_id.localeCompare(b.source_transaction_id,undefined,{numeric:true})),selected=candidates.at(-1),raw=selected?refs.get(selected.source_transaction_id):null,effective=raw?resolve(raw,selected):null;
      const days=effective?Math.max(0,p.missedDays-raw.original_days+(effective.hidden?0:effective.days)):p.missedDays,periods=effective?Math.max(0,p.missedInstallments-raw.original_periods+(effective.hidden?0:effective.periods)):p.missedInstallments;
      return {...p,rawDays:p.missedDays,rawPeriods:p.missedInstallments,missedDays:days,missedInstallments:periods,waivedDays:effective?.status==='waive'?raw.original_days:0,overrideStatus:effective?.status||'system',override:effective?.override||null};
    });
    return {...gap,rawTotalMissedDays:gap.totalMissedDays,rawOverduePeriodCount:gap.overduePeriodCount,rawLongestMissedDays:Math.max(0,...periods.map(p=>p.rawDays)),totalMissedDays:periods.reduce((s,p)=>s+p.missedDays,0),totalMissedInstallments:periods.reduce((s,p)=>s+p.missedInstallments,0),overduePeriodCount:periods.filter(p=>p.missedDays>0||p.missedInstallments>0).length,longestMissedDays:Math.max(0,...periods.map(p=>p.missedDays)),waivedDays:periods.reduce((s,p)=>s+p.waivedDays,0),waivedPeriodCount:periods.filter(p=>p.overrideStatus==='waive').length,needsReview:overrides.filter(o=>o.contract_id===contract.id&&o.status==='active'&&o.gap_reference!==refs.get(o.source_transaction_id)?.gap_reference).length,displayPeriods:periods};
  }
  return {snapshot,references,resolve,behavior};
});
