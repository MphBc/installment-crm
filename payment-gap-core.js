/* Shared Payment Gap calendar. Extracted unchanged from the existing operational engine. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PaymentGapCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const moneyCents=value=>Math.round(Number(value)*100);
function transactionPrincipal(t){return t.transaction_type==='payment'?(moneyCents(t.amount)-moneyCents(t.interest_amount||0))/100:0;}
function contractLedger(contract,asOf,ledger){return ledger.filter(t=>t.contract_id===contract.id&&t.transaction_date<=asOf).slice().sort((a,b)=>a.transaction_date.localeCompare(b.transaction_date)||(a.transaction_time||'').localeCompare(b.transaction_time||'')||a.id.localeCompare(b.id,undefined,{numeric:true}));}
function principalBalanceAt(contract,asOf,ledger){return Math.max(0,moneyCents(contract.sale_price)-contractLedger(contract,asOf,ledger).reduce((s,t)=>s+(t.transaction_type==='payment'?moneyCents(transactionPrincipal(t)):t.transaction_type==='discount'?moneyCents(t.amount):0),0))/100;}
function computeNextDueDate(value,frequency,day){
 if(!validLedgerDate(value))return '';const d=new Date(value+'T00:00:00Z');
 if(frequency==='daily')return shiftCalendarDay(value,1);
 if(frequency==='weekly')return Number.isInteger(day)&&day>=0&&day<=6?shiftCalendarDay(value,(day-d.getUTCDay()+7)%7||7):'';
 if(frequency!=='monthly'||!Number.isInteger(day)||day<1||day>31)return '';
 const make=(year,month)=>new Date(Date.UTC(year,month,Math.min(day,new Date(Date.UTC(year,month+1,0)).getUTCDate())));
 let next=make(d.getUTCFullYear(),d.getUTCMonth());if(next<=d)next=make(d.getUTCFullYear(),d.getUTCMonth()+1);return next.toISOString().slice(0,10);
}
function validLedgerDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}

function calendarDays(from,to){return Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);}

function shiftCalendarDay(value,days){const date=new Date(value+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);}

function scheduleSignature(contract){return [contract.start_date,contract.frequency,contract.due_day].join('|');}

function scheduledDueAt(contract,index){
  const saved=contract.overdue_schedule,first=saved?.signature===scheduleSignature(contract)?saved.first_due_date:computeNextDueDate(contract.start_date,contract.frequency,contract.due_day);
  if(!validLedgerDate(first)||!Number.isSafeInteger(index))return '';
  if(contract.frequency!=='monthly'){
    const date=new Date(first+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+index*(contract.frequency==='weekly'?7:1));
    return Number.isFinite(date.getTime())&&date.getUTCFullYear()<=9999?date.toISOString().slice(0,10):'';
  }
  const date=new Date(first+'T00:00:00Z'),month=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+index,1));
  if(!Number.isFinite(month.getTime())||month.getUTCFullYear()>9999)return '';
  month.setUTCDate(Math.min(contract.due_day,new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate()));
  return month.toISOString().slice(0,10);
}

function scheduledIndexAfter(contract,date){
  const first=scheduledDueAt(contract,0);if(!validLedgerDate(first)||!validLedgerDate(date))return null;
  if(date<first)return 0;
  if(contract.frequency!=='monthly')return Math.floor(calendarDays(first,date)/(contract.frequency==='weekly'?7:1))+1;
  const a=new Date(first+'T00:00:00Z'),b=new Date(date+'T00:00:00Z');
  const index=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth();
  return index+(scheduledDueAt(contract,index)<=date?1:0);
}

function paymentGapState(contract,asOf,ledger){
  const first=scheduledDueAt(contract,0),available=validLedgerDate(first)&&validLedgerDate(asOf);
  const ordered=contractLedger(contract,asOf,ledger);
  const payments=ordered.filter(t=>transactionPrincipal(t)>0);
  const baselineIds=new Set((contract.overdue_schedule?.signature===scheduleSignature(contract)?contract.overdue_schedule.baseline||[]:[]).map(t=>t.id));
  const periods=[];let nextIndex=0,lastPaymentDate=null;
  const makePeriod=(date,transactionId=null)=>{
    const endIndex=scheduledIndexAfter(contract,shiftCalendarDay(date,-1));
    const installments=available&&endIndex!=null?Math.max(0,endIndex-nextIndex):0;
    const due=scheduledDueAt(contract,nextIndex);
    return installments>0?{firstMissedDueDate:due,endDate:date,missedDays:calendarDays(due,date),missedInstallments:installments,transactionId,lastPaymentDate}:null;
  };
  if(available)for(const payment of payments){
    if(payment.transaction_date===lastPaymentDate)continue;
    if(baselineIds.has(payment.id)){lastPaymentDate=payment.transaction_date;continue;}
    const period=makePeriod(payment.transaction_date,payment.id);if(period)periods.push(period);
    lastPaymentDate=payment.transaction_date;
    nextIndex=scheduledIndexAfter(contract,lastPaymentDate);
  }
  const principal=principalBalanceAt(contract,asOf,ledger);
  // A full discount closes the contract, but is not a returning payment.
  // Preserve the elapsed historical gap up to closure without adding a receipt or remark.
  if(available&&principal<=0){
    let remaining=moneyCents(contract.sale_price);
    const closing=ordered.find(t=>{remaining-=t.transaction_type==='payment'?moneyCents(transactionPrincipal(t)):t.transaction_type==='discount'?moneyCents(t.amount):0;return remaining<=0;});
    const closed=closing?makePeriod(closing.transaction_date):null;
    if(closed)periods.push({...closed,closedByContract:true});
  }
  const current=available&&principal>0?makePeriod(asOf):null;
  const all=current?[...periods,current]:periods;
  const state={available,currentMissedDays:current?.missedDays||0,currentMissedInstallments:current?.missedInstallments||0,
    totalMissedDays:all.reduce((sum,p)=>sum+p.missedDays,0),totalMissedInstallments:all.reduce((sum,p)=>sum+p.missedInstallments,0),
    overduePeriodCount:all.length,lastPaymentDate:payments.at(-1)?.transaction_date||null,
    firstMissedDueDate:current?.firstMissedDueDate||null,nextScheduledDueDate:principal>0&&available?scheduledDueAt(contract,Math.max(nextIndex,scheduledIndexAfter(contract,shiftCalendarDay(asOf,-1)))):null,
    periods,currentPeriod:current};
  return state;
}

return {calculate:paymentGapState,nextDue:computeNextDueDate,scheduledDueAt,scheduledIndexAfter};
});
