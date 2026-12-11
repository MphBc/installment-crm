/* Shared browser/server arithmetic. This module is not an authentication boundary. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.InterestCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const periods=['daily','weekly','monthly','yearly'];
  const config=Object.freeze({referenceRate:1.25,referencePeriod:'daily',receiptAllocationOrder:'interest_first'});
  const dateOK=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
  const dayAfter=(date,n=1)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  function cents(value){
    if(typeof value!=='number'&&typeof value!=='string')throw Error('จำนวนเงินไม่ถูกต้อง');
    const text=String(value);if(!/^\d+(?:\.\d{1,2})?$/.test(text))throw Error('จำนวนเงินต้องไม่ติดลบและมีทศนิยมไม่เกิน 2 ตำแหน่ง');
    const [whole,fraction='']=text.split('.'),n=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
    if(n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('จำนวนเงินเกินขอบเขต');
    const [rw,rf='']=String(Number(n)/100).split('.');
    if(rf.length>2||BigInt(rw)*100n+BigInt(rf.padEnd(2,'0'))!==n)throw Error('จำนวนเงินเกินความแม่นยำที่ระบบรองรับ');return Number(n);
  }
  function rateUnits(rate){const text=String(rate);if(!/^\d+(?:\.\d{1,4})?$/.test(text))throw Error('อัตราต้องมีทศนิยมไม่เกิน 4 ตำแหน่ง');const [a,b='']=text.split('.');const value=Number(a)*10000+Number(b.padEnd(4,'0'));if(!Number.isSafeInteger(value)||value>1000000)throw Error('อัตราต้องอยู่ในช่วง 0–100%');return value;}
  function denominator(day,period,convention='actual_calendar'){
    const d=new Date(day+'T00:00:00Z');return period==='daily'?1:period==='weekly'?7:period==='monthly'?(convention==='fixed_30'?30:new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()):period==='yearly'?(new Date(Date.UTC(d.getUTCFullYear(),1,29)).getUTCMonth()===1?366:365):0;
  }
  function validatePolicy(p,capabilities={}){
    const errors=[];if(!p||!['disabled','preview','active'].includes(p.status))return ['สถานะ Policy ไม่ถูกต้อง'];
    try{rateUnits(p.rate);}catch(error){errors.push(error.message);}
    if(!dateOK(p.effective_date))errors.push('ต้องระบุวันที่เริ่มใช้ที่ถูกต้อง');
    if(p.status!=='disabled'&&!periods.includes(p.period))errors.push('ยังไม่ยืนยันรอบอัตรา');
    if(!['actual_calendar','fixed_30'].includes(p.day_count||'actual_calendar'))errors.push('ฐานวันไม่ถูกต้อง');
    if(p.day_inclusion&&p.day_inclusion!=='exclude_event_date')errors.push('ยังไม่รองรับเงื่อนไขนับวันแบบนี้');
    if(p.status!=='active')return errors;
    for(const [key,label] of [['contract_type_confirmed','ประเภทสัญญา'],['rate_confirmed','อัตราและรอบ'],['basis_confirmed','ฐานคำนวณ'],['default_confirmed','เงื่อนไขผิดนัด'],['allocation_confirmed','ลำดับตัดชำระ']])if(p[key]!==true)errors.push('ยังไม่ยืนยัน'+label);
    if(!p.contract_type?.trim()||!p.legal_review_reference?.trim())errors.push('ต้องมีประเภทสัญญาและเอกสารอ้างอิงการตรวจเงื่อนไขกฎหมาย');
    if(p.basis!=='overdue_installment_principal')errors.push('Active ต้องใช้เงินต้นของงวดที่ผิดนัด ห้ามใช้เงินต้นคงเหลือทั้งหมด');
    if(!['principal_plus_all_interest','principal_plus_optional_interest','principal_first','interest_first'].includes(p.allocation_order))errors.push('ยังไม่รองรับลำดับตัดชำระนี้');
    if(!p.approved_by||!Number.isFinite(Date.parse(p.approved_at)))errors.push('ยังไม่มีผู้มีสิทธิ์อนุมัติ Policy');
    if(!capabilities.persistent_storage||!capabilities.atomic_transactions)errors.push('ยังไม่มี Persistent Storage และ Atomic Transaction');
    if(!capabilities.server_authorization)errors.push('ยังไม่มีการตรวจสิทธิ์ฝั่ง Server');
    return errors;
  }
  function ordered(list){return list.slice().sort((a,b)=>a.transaction_date.localeCompare(b.transaction_date)||(a.transaction_time||'').localeCompare(b.transaction_time||'')||a.id.localeCompare(b.id,undefined,{numeric:true}));}
  function policyAt(history,date,status=null){return (history||[]).filter(p=>p.effective_date<=date&&(!status||p.status===status)).slice().sort((a,b)=>a.effective_date.localeCompare(b.effective_date)||(a.version||0)-(b.version||0)).at(-1)||null;}
  function principalCents(t){return t.transaction_type==='payment'?cents(t.amount)-cents(t.interest_amount||0):t.transaction_type==='discount'?cents(t.amount):0;}
  function defaultIntervals(terms){
    return terms.default_rule==='day_after_due'?terms.installments.map(row=>({id:'auto:'+row.id,installment_id:row.id,start:dayAfter(row.due_date,1),end:null,evidence:terms.evidence})):terms.default_intervals;
  }
  function validateTerms(contract,ledger=[]){
    const terms=contract.legal_interest_terms,errors=[];
    if(!terms||!terms.approved_by||!terms.approved_at||!terms.evidence?.trim())return ['ยังไม่มีข้อมูลเงินต้นรายงวดและเงื่อนไขผิดนัดที่ได้รับการตรวจสอบ'];
    if(!Array.isArray(terms.installments)||!terms.installments.length)return ['ยังไม่มีตารางเงินต้นรายงวดตามสัญญา'];
    const ids=new Set();let sum=0;
    for(const row of terms.installments){if(!row.id||ids.has(row.id)||!dateOK(row.due_date)||row.due_date<contract.start_date||!Number.isSafeInteger(row.principal_cents)||row.principal_cents<=0)errors.push('ตารางเงินต้นรายงวดไม่ถูกต้อง');ids.add(row.id);sum+=row.principal_cents;}
    if(!Number.isSafeInteger(sum)||sum!==cents(contract.sale_price))errors.push('เงินต้นรายงวดรวมต้องเท่าราคาขายตามสัญญา');
    if(terms.default_rule&&!['verified_intervals','day_after_due'].includes(terms.default_rule))errors.push('เงื่อนไขเริ่มผิดนัดไม่ถูกต้อง');
    const intervals=defaultIntervals(terms);
    if(!Array.isArray(intervals))errors.push('ยังไม่มีการระบุช่วงผิดนัดตามเงื่อนไขสัญญา');
    const intervalIDs=new Set();
    for(const interval of intervals||[]){
      const row=terms.installments.find(row=>row.id===interval.installment_id);
      if(!interval.id||intervalIDs.has(interval.id)||!row||!dateOK(interval.start)||interval.start<row.due_date||interval.end&&(!dateOK(interval.end)||interval.end<=interval.start)||!interval.evidence?.trim())errors.push('ช่วงผิดนัดตามกฎหมายไม่ถูกต้อง');intervalIDs.add(interval.id);
    }
    for(const row of terms.installments){const list=(intervals||[]).filter(i=>i.installment_id===row.id).sort((a,b)=>a.start.localeCompare(b.start));for(let i=1;i<list.length;i++)if(!list[i-1].end||list[i].start<list[i-1].end)errors.push('ช่วงผิดนัดซ้ำกันในงวดเดียว');}
    const reduced=new Map(terms.installments.map(row=>[row.id,0]));
    for(const t of ordered(ledger.filter(t=>t.contract_id===contract.id))){
      const principal=principalCents(t);if(principal<0){errors.push('ดอกเบี้ยรับจริงมากกว่ายอดรับรวม');continue;}if(!principal)continue;
      if(!Array.isArray(t.principal_allocations)||t.principal_allocations.reduce((s,a)=>s+a.cents,0)!==principal){errors.push('ยังไม่ระบุการตัดเงินต้นรายงวดของรายการ '+t.id);continue;}
      for(const a of t.principal_allocations){if(!ids.has(a.installment_id)||!Number.isSafeInteger(a.cents)||a.cents<=0){errors.push('การตัดเงินต้นรายงวดไม่ถูกต้อง');continue;}reduced.set(a.installment_id,reduced.get(a.installment_id)+a.cents);}
    }
    for(const row of terms.installments)if(reduced.get(row.id)>row.principal_cents)errors.push('ตัดเงินต้นเกินงวด '+row.id);
    return [...new Set(errors)];
  }
  function allocatePrincipal(contract,ledger,amountCents){
    const rows=(contract.legal_interest_terms?.installments||[]).slice().sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.id.localeCompare(b.id));
    if(!rows.length)return [];
    let remaining=amountCents;const result=[];
    for(const row of rows){const used=ledger.filter(t=>t.contract_id===contract.id).reduce((sum,t)=>sum+(t.principal_allocations||[]).filter(a=>a.installment_id===row.id).reduce((s,a)=>s+a.cents,0),0),take=Math.min(remaining,Math.max(0,row.principal_cents-used));if(take){result.push({installment_id:row.id,cents:take});remaining-=take;}if(!remaining)break;}
    if(remaining)throw Error('จำนวนเงินเกินเงินต้นรายงวดที่เหลือ');return result;
  }
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function plusFraction(a,b){const g=gcd(a.d,b.d),n=a.n*(b.d/g)+b.n*(a.d/g),d=a.d*(b.d/g),g2=gcd(n,d);return {n:n/g2,d:d/g2};}
  const roundFraction=f=>{const n=(f.n*2n+f.d)/(f.d*2n);if(n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('ดอกเบี้ยเกินขอบเขตความแม่นยำ');return Number(n);};
  function estimate({base_cents,rate,days,period,day_count='actual_calendar',as_of}){
    if(!Number.isSafeInteger(base_cents)||base_cents<0||!Number.isSafeInteger(days)||days<0||days>36600||!dateOK(as_of)||!['actual_calendar','fixed_30'].includes(day_count))throw Error('ฐานเงินต้น จำนวนวัน หรือวันที่คำนวณไม่ถูกต้อง');
    const units=rateUnits(rate);if(!periods.includes(period))return null;
    let total={n:0n,d:1n};
    if(period==='daily'||period==='weekly'||period==='monthly'&&day_count==='fixed_30')return roundFraction({n:BigInt(base_cents)*BigInt(units)*BigInt(days),d:1000000n*BigInt(denominator(as_of,period,day_count))});
    for(let day=dayAfter(as_of,-days);day<as_of;day=dayAfter(day))total=plusFraction(total,{n:BigInt(base_cents)*BigInt(units),d:1000000n*BigInt(denominator(day,period,day_count))});
    return roundFraction(total);
  }
  function calculate({contract,policies,transactions=[],asOf,capabilities={}}){
    if(contract.interest_accounting_mode==='recorded'){
      const Booking=typeof module==='object'&&module.exports?require('./interest-booking-core.js'):globalThis.InterestBookingCore;
      return Booking.account({contract,transactions,asOf,capabilities});
    }
    const empty={as_of:asOf,accrued_cents:0,current_interest_cents:0,paid_cents:0,waived_cents:0,outstanding_cents:0,credit_cents:0,collectible:false,segments:[],errors:[]};
    if(!dateOK(asOf))return {...empty,errors:['วันที่คำนวณไม่ถูกต้อง']};
    const ledger=ordered(transactions.filter(t=>t.contract_id===contract.id&&t.transaction_date<=asOf));
    const history=(policies||[]).slice().sort((a,b)=>a.effective_date.localeCompare(b.effective_date)||(a.version||0)-(b.version||0));
    const relevant=history.filter(p=>p.effective_date<=asOf),active=relevant.some(p=>p.status==='active');
    empty.paid_cents=ledger.filter(t=>t.transaction_type==='payment').reduce((s,t)=>s+cents(t.interest_amount||0),0);
    empty.waived_cents=ledger.filter(t=>t.transaction_type==='interest_waiver').reduce((s,t)=>s+cents(t.amount),0);
    if(!active)return empty;
    const errors=[...new Set([...relevant.flatMap(p=>validatePolicy(p,capabilities)),...validateTerms(contract,ledger)])];
    if(errors.length)return {...empty,errors};
    const segments=[],terms=contract.legal_interest_terms,intervals=defaultIntervals(terms);
    for(const interval of intervals){
      const installment=terms.installments.find(row=>row.id===interval.installment_id),end=interval.end&&interval.end<asOf?interval.end:asOf;
      if(interval.start>=end)continue;
      if(Math.round((Date.parse(end)-Date.parse(interval.start))/86400000)>36600)return {...empty,errors:['ช่วงคำนวณยาวเกินขอบเขต 100 ปี']};
      for(let day=interval.start;day<end;day=dayAfter(day)){
        const policy=history.filter(p=>p.effective_date<=day).at(-1);if(policy?.status!=='active')continue;
        const reduction=ledger.filter(t=>t.transaction_date<=day).reduce((sum,t)=>sum+(t.principal_allocations||[]).filter(a=>a.installment_id===installment.id).reduce((s,a)=>s+a.cents,0),0);
        const base=installment.principal_cents-reduction;if(base<=0)continue;
        const days=denominator(day,policy.period,policy.day_count),last=segments.at(-1),units=rateUnits(policy.rate);
        if(last&&last.interval_id===interval.id&&last.policy_id===policy.id&&last.principal_cents===base&&last.end===day&&last.period_days===days){last.end=dayAfter(day);last.days++;}
        else segments.push({interval_id:interval.id,installment_id:installment.id,policy_id:policy.id,policy_version:policy.version,start:day,end:dayAfter(day),days:1,principal_cents:base,rate:policy.rate,rate_units:units,period:policy.period,period_days:days,basis:'overdue_installment_principal'});
      }
    }
    // Cumulative exact fractions within each legal default interval; rounding never compounds.
    const running=new Map();let current=0;
    let rounded;try{rounded=segments.map(segment=>{const prior=running.get(segment.interval_id)||{n:0n,d:1n},next=plusFraction(prior,{n:BigInt(segment.principal_cents)*BigInt(segment.rate_units)*BigInt(segment.days),d:1000000n*BigInt(segment.period_days)});running.set(segment.interval_id,next);const amount=roundFraction(next)-roundFraction(prior);if(!intervals.find(i=>i.id===segment.interval_id).end)current+=amount;return {...segment,interest_cents:amount};});}catch(error){return {...empty,errors:[error.message]};}
    const accrued=rounded.reduce((s,r)=>s+r.interest_cents,0),net=accrued-empty.paid_cents-empty.waived_cents;
    if(!Number.isSafeInteger(accrued)||!Number.isSafeInteger(net))return {...empty,errors:['ยอดดอกเบี้ยเกินความแม่นยำ']};
    return {...empty,accrued_cents:accrued,current_interest_cents:current,outstanding_cents:Math.max(0,net),credit_cents:Math.max(0,-net),collectible:true,segments:rounded};
  }
  function reconciliation(before,after){return {before_cents:before.accrued_cents,after_cents:after.accrued_cents,difference_cents:after.accrued_cents-before.accrued_cents,credit_cents:after.credit_cents,requires_adjustment:after.accrued_cents!==before.accrued_cents||after.credit_cents!==before.credit_cents};}
  return {config,estimate,cents,rateUnits,dateOK,dayAfter,denominator,validatePolicy,validateTerms,allocatePrincipal,principalCents,calculate,reconciliation,ordered,policyAt};
});
