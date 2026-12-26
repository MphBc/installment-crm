(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./interest-core.js'),require('./payment-gap-core.js'),require('./overdue-override-core.js'),require('./contract-financial-core.js'),require('./transaction-display-core.js'));else root.PaymentBehaviorCore=factory(root.InterestCore,root.PaymentGapCore,root.OverdueOverrideCore,root.ContractFinancialCore,root.TransactionDisplayCore);})(globalThis,function(Money,Gap,Override,Financial,Display){
  'use strict';
  const config={handoverTargetsByType:{}};
  function handoverTarget(contract){const target=Number.isFinite(contract.handover_progress_percent)?contract.handover_progress_percent:config.handoverTargetsByType[contract.installment_type];return Number.isFinite(target)&&target===30?target:null;}
  const days=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
  const shift=(date,amount)=>Money.dayAfter(date,amount);
  function addMonths(date,count){const d=new Date(date+'T00:00:00Z'),m=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+count,1));m.setUTCDate(Math.min(d.getUTCDate(),new Date(Date.UTC(m.getUTCFullYear(),m.getUTCMonth()+1,0)).getUTCDate()));return m.toISOString().slice(0,10);}
  function duration(start,end){let months=(Number(end.slice(0,4))-Number(start.slice(0,4)))*12+Number(end.slice(5,7))-Number(start.slice(5,7));if(addMonths(start,months)>end)months--;months=Math.max(0,months);return {years:Math.floor(months/12),months:months%12,days:days(addMonths(start,months),end),totalDays:days(start,end)};}
  const inRange=(date,interval)=>date>=interval.start&&date<interval.end;
  function calculate(contract,transactions,overrides=[],asOf,options={}){
    if(!contract||!Money.dateOK(asOf)||!Money.dateOK(contract.start_date)||contract.start_date>asOf)return {available:false,reason:'ไม่พบข้อมูลช่วงสัญญาที่วิเคราะห์ได้',slots:[],contractId:contract?.id};
    const seen=new Set(),ledger=Money.ordered(transactions.filter(t=>t.contract_id===contract.id&&t.transaction_date<=asOf&&!seen.has(t.id)&&seen.add(t.id)).map(t=>({...t,interest_records:(t.interest_records||[]).filter(r=>(r.transaction_date||t.transaction_date)<=asOf)}))),financial=Financial.calculate(contract,ledger,options.account);
    if(financial.salePrice<=0)return {available:false,reason:'ไม่พบราคาผ่อนตามสัญญาที่ตรวจสอบได้',contractId:contract.id,slots:[]};
    let closing=null,principalClosing=null;for(const row of Display.build(contract,ledger,{legacyInterest:options.legacyInterest})){if(row.rowType==='overdue')continue;if(row.balanceAfter<=0)closing??=row.dateTime.slice(0,10);else closing=null;if(row.remainingPrincipal<=0)principalClosing??=row.dateTime.slice(0,10);else principalClosing=null;}
    const end=financial.outstandingBalance<=0&&closing?closing:asOf,eligibleLedger=ledger.filter(t=>t.transaction_date<=end),activeOverrides=overrides.filter(o=>o.contract_id===contract.id&&o.period_end<=end),first=Gap.scheduledDueAt(contract,0),refs=Override.references(contract,eligibleLedger),behavior=Override.behavior(contract,eligibleLedger,activeOverrides,end,refs);
    if(!Money.dateOK(first)||!behavior.available)return {available:false,reason:'ไม่พบเงื่อนไขรอบส่งยอด',slots:[],contractId:contract.id,financial};
    const receiptDates=new Set(eligibleLedger.filter(t=>t.transaction_type==='payment'&&Money.principalCents(t)>0).map(t=>t.transaction_date)),intervals=behavior.displayPeriods.map(p=>({start:p.firstMissedDueDate,end:p.endDate})).sort((a,b)=>a.start.localeCompare(b.start));
    const changes=[],issues=[];
    for(const period of behavior.displayPeriods){const o=period.override;if(!o)continue;const raw=refs.get(o.source_transaction_id);if(!raw)continue;
      const uncertain=o.action_type==='edit'&&o.adjusted_periods!==raw.original_periods;
      changes.push({start:raw.period_start,end:raw.period_end,status:uncertain?'unknown':o.action_type==='waive'?'waived':o.action_type==='void'?'excluded':null});
      if(uncertain)issues.push({start:raw.period_start,end:raw.period_end,reason:'รายการแก้ไขขาดส่งยังไม่ระบุรอบที่ปรับแน่นอน'});
    }
    for(const o of activeOverrides.filter(o=>o.status==='active')){const raw=refs.get(o.source_transaction_id);if(raw?.gap_reference===o.gap_reference)continue;const issue={start:raw?.period_start||o.period_start,end:raw?.period_end||o.period_end,reason:'มีรายการปรับขาดส่งที่ต้องทบทวนความสัมพันธ์'};if(issue.start&&issue.end){issues.push(issue);changes.push({...issue,status:'unknown'});}}
    const dueEnd=financial.outstandingPrincipal<=0&&principalClosing?principalClosing:end,slots=[],count=Gap.scheduledIndexAfter(contract,dueEnd)||0;let pointer=0;
    for(let index=0;index<count;index++){
      const date=Gap.scheduledDueAt(contract,index);if(date<contract.start_date||date===dueEnd&&!receiptDates.has(date))continue;
      while(pointer<intervals.length&&intervals[pointer].end<=date)pointer++;
      let status=receiptDates.has(date)?'ontime':intervals[pointer]&&inRange(date,intervals[pointer])?'missed':'unknown';
      const change=changes.find(c=>c.status&&inRange(date,c));if(change)status=change.status;
      slots.push({date,status});
    }
    const counts=countSlots(slots),known=counts.unknown===0,eligible=counts.ontime+counts.missed+counts.unknown;
    return {available:true,contractId:contract.id,frequency:contract.frequency,start:contract.start_date,end,asOf,closed:!!closing&&end===closing,knownFrom:first,duration:duration(contract.start_date,end),financial,slots,issues,statisticsAvailable:known,totalDueInstallments:eligible+counts.waived,calendarDueInstallments:slots.length,eligibleDueInstallments:eligible,onTimeInstallments:counts.ontime,missedInstallments:counts.missed,waivedInstallments:counts.waived,excludedInstallments:counts.excluded,unknownInstallments:counts.unknown,onTimePaymentRate:known&&eligible?counts.ontime/eligible*100:null,missedPaymentRate:known&&eligible?counts.missed/eligible*100:null,totalOverdueDays:behavior.totalMissedDays,totalOverdueInstallments:behavior.totalMissedInstallments,overdueOccurrences:behavior.overduePeriodCount,longestOverdueDays:behavior.longestMissedDays,longestOverdueStreak:Math.max(0,...behavior.displayPeriods.map(p=>p.missedInstallments)),rawBehavior:behavior,handoverTarget:handoverTarget(contract),notes:[...(first>Gap.nextDue(contract.start_date,contract.frequency,contract.due_day)?['มีข้อมูลปฏิทินเฉพาะตั้งแต่ '+first]:[]),...new Set(issues.map(i=>i.reason)),...(counts.excluded?['ไม่นับงวดจากรายการขาดส่งที่ลบ '+counts.excluded+' งวด']:[])]};
  }
  function countSlots(slots){return slots.reduce((result,s)=>{result[s.status]=(result[s.status]||0)+1;return result;},{ontime:0,missed:0,waived:0,excluded:0,unknown:0});}
  function range(analysis,preset='all',custom={}){
    const end=analysis.end,start=analysis.start;let from=start,to=end;
    if(preset==='today')from=analysis.asOf,to=analysis.asOf;
    if(preset==='7'||preset==='30')from=shift(analysis.asOf,-(Number(preset)-1)),to=analysis.asOf;
    if(preset==='month')from=analysis.asOf.slice(0,7)+'-01',to=analysis.asOf;
    if(preset==='year')from=analysis.asOf.slice(0,4)+'-01-01',to=analysis.asOf;
    if(preset==='custom'){from=custom.from;to=custom.to;if(!Money.dateOK(from)||!Money.dateOK(to)||from>to||from<start||to>end)return {valid:false,error:'เลือกวันที่ภายในอายุสัญญา โดยวันที่เริ่มไม่เกินวันที่สิ้นสุด'};}
    from=from<start?start:from;to=to>end?end:to;return {valid:true,from,to,empty:from>to};
  }
  function granularity(from,to,frequency){const length=days(from,to)+1;let result=length<=31?'day':length<=90?'week':to<addMonths(from,12)?'month':'year';if(frequency==='weekly'&&result==='day')result='week';if(frequency==='monthly'&&['day','week'].includes(result))result='month';return result;}
  function bucketStart(date,unit){if(unit==='year')return date.slice(0,4)+'-01-01';if(unit==='month')return date.slice(0,7)+'-01';if(unit==='week'){const day=new Date(date+'T00:00:00Z').getUTCDay();return shift(date,-((day+6)%7));}return date;}
  function nextBucket(date,unit){return unit==='year'?addMonths(date,12):unit==='month'?addMonths(date,1):shift(date,unit==='week'?7:1);}
  function trend(analysis,dateRange){
    if(!analysis.available||!dateRange?.valid||dateRange.empty)return {available:false,reason:dateRange?.error||'ไม่มีงวดที่ถึงกำหนดในช่วงเวลานี้',points:[]};
    const {from,to}=dateRange,unit=granularity(from,to,analysis.rawBehavior?.frequency||analysis.frequency),map=new Map();
    for(let start=bucketStart(from,unit);start<=to;start=nextBucket(start,unit)){const end=shift(nextBucket(start,unit),-1);map.set(start,{key:start,start:start<from?from:start,end:end>to?to:end,slots:[]});}
    for(const slot of analysis.slots){if(slot.date<from||slot.date>to)continue;map.get(bucketStart(slot.date,unit))?.slots.push(slot);}
    const points=[...map.values()].map(point=>{const c=countSlots(point.slots),eligible=c.ontime+c.missed+c.unknown,total=eligible+c.waived,valid=c.unknown===0;return {key:point.key,start:point.start,end:point.end,totalDueInstallments:total,eligibleDueInstallments:eligible,onTimeInstallments:c.ontime,missedInstallments:c.missed,waivedInstallments:c.waived,excludedInstallments:c.excluded,unknownInstallments:c.unknown,available:valid&&total>0,onTimePaymentRate:valid&&eligible?c.ontime/eligible*100:null,missedPaymentRate:valid&&eligible?c.missed/eligible*100:null,stacked:valid&&total?{ontime:c.ontime/total*100,missed:c.missed/total*100,waived:c.waived/total*100}:null};});
    return {available:points.some(p=>p.available),reason:points.some(p=>p.unknownInstallments)?'ตรวจสอบรอบที่ปรับขาดส่งก่อนแสดงกราฟช่วงนั้น':'ไม่มีงวดที่ถึงกำหนดในช่วงเวลานี้',from,to,unit,points};
  }
  return {config,calculate,range,trend,duration,granularity,handoverTarget};
});
