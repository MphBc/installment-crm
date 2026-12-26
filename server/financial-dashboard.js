'use strict';
const F=require('./finance.js'),Financial=require('../contract-financial-core.js'),Gap=require('../payment-gap-core.js'),Override=require('../overdue-override-core.js');
const cents=F.Core.cents,signed=n=>Math.round(n*100),amount=n=>n/100;
function range(params,today){
 const from=params.get('from')||today.slice(0,8)+'01',to=params.get('to')||today;
 if(!F.Core.dateOK(from)||!F.Core.dateOK(to)||from>to||to>today||Number(to.slice(0,4))-Number(from.slice(0,4))>100)F.fail('ช่วงวันที่ไม่ถูกต้อง หรือเกินวันที่ปัจจุบัน');
 const days=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1,unit=days<=62?'day':days<=366?'week':days<=2192?'month':'year',buckets=[];
 for(let start=from;start<=to;){
  let end;if(unit==='day')end=start;else if(unit==='week'){const weekday=new Date(start+'T00:00:00Z').getUTCDay();end=F.Core.dayAfter(start,(7-weekday)%7);}else if(unit==='month')end=F.Core.dayAfter(new Date(Date.UTC(Number(start.slice(0,4)),Number(start.slice(5,7)),1)).toISOString().slice(0,10),-1);else end=start.slice(0,4)+'-12-31';
  end=end>to?to:end;buckets.push({from:start,to:end});start=F.Core.dayAfter(end,1);
 }
 return {from,to,unit,buckets};
}
const effective=t=>!t.deleted_at&&!t.deletedAt&&!t.voided_at&&!['void','voided','cancelled','canceled','deleted'].includes(t.status);
function contractAt(contract,all,date){
 const records=t=>(t.interest_records||[]).filter(r=>(r.transaction_date||t.transaction_date)<=date);
 const ledger=all.filter(t=>t.transaction_date<=date).map(t=>({...t,interest_records:records(t)}));
 // A charge may have its own effective date. Project only its noncash metadata, never future receipt cash.
 const charges=all.filter(t=>t.transaction_date>date&&records(t).length).map(t=>({...t,transaction_type:'interest_adjustment',amount:0,interest_amount:0,interest_records:records(t)}));
 const account=F.account(contract,all,date),value=Financial.calculate(contract,[...ledger,...charges],account);return {value,ledger,account};
}
function build(state,params,today,generatedAt){
 const period=range(params,today),metric=params.get('product_metric')||'contracts';if(!['contracts','cash','grossProfit'].includes(metric))F.fail('อันดับสินค้าไม่ถูกต้อง');
 const contracts=[...new Map(state.contracts.filter(c=>c.start_date<=period.to&&c.status!=='cancelled').map(c=>[c.id,c])).values()];
 const transactions=[...new Map(state.transactions.filter(t=>effective(t)).map(t=>[t.id,t])).values()],grouped=Financial.group(transactions);
 const totalsAt=date=>{let net=0,debt=0;const values=new Map();for(const c of contracts){if(c.start_date>date)continue;const result=contractAt(c,grouped.get(c.id)||[],date);net+=signed(result.value.netAmount);debt+=cents(result.value.outstandingBalance);values.set(c.id,result);}return {net:amount(net),debt:amount(debt),values};};
 const validContracts=new Set(contracts.map(c=>c.id)),inPeriod=transactions.filter(t=>validContracts.has(t.contract_id)&&t.transaction_date>=period.from&&t.transaction_date<=period.to);
 let cash=0,interest=0,discount=0,principal=0;const methods=new Map();
 for(const t of inPeriod){if(t.transaction_type==='payment'){const n=cents(t.amount);cash+=n;interest+=cents(t.interest_amount||0);principal+=F.Core.principalCents(t);const id=t.payment_method||'',name=state.payment_methods?.[id]||id||'ไม่ระบุช่องทาง',row=methods.get(id)||{id,name,cents:0};row.cents+=n;methods.set(id,row);}if(t.transaction_type==='discount')discount+=cents(t.amount);}
 const cohort=contracts.filter(c=>c.start_date>=period.from);let cost=0,gross=0,missing=0;
 const products=new Map();for(const c of contracts){const key=JSON.stringify([c.product_id,c.product_name,c.details||'']);if(!products.has(key))products.set(key,{id:key,name:[c.product_name,c.details].filter(Boolean).join(' · '),contracts:0,cash:0,grossProfit:0,missingCost:0});const row=products.get(key),financial=Financial.calculate(c,[]);
  if(c.start_date>=period.from){row.contracts++;if(!financial.costKnown){missing++;row.missingCost++;}else{cost+=cents(financial.totalCost);gross+=signed(financial.grossProfit);row.grossProfit+=signed(financial.grossProfit);}}
 }
 const productFor=new Map(contracts.map(c=>[c.id,JSON.stringify([c.product_id,c.product_name,c.details||''])]));for(const t of inPeriod)if(t.transaction_type==='payment')products.get(productFor.get(t.contract_id)).cash+=cents(t.amount);
 const snapshots=period.buckets.map(bucket=>{const sums={cash:0,interest:0,discount:0};for(const t of inPeriod){if(t.transaction_date<bucket.from||t.transaction_date>bucket.to)continue;if(t.transaction_type==='payment'){sums.cash+=cents(t.amount);sums.interest+=cents(t.interest_amount||0);}if(t.transaction_type==='discount')sums.discount+=cents(t.amount);}const at=totalsAt(bucket.to);return {...bucket,cash:amount(sums.cash),interest:amount(sums.interest),discount:amount(sums.discount),net:at.net,debt:at.debt,contractCount:at.values.size};});
 const end=totalsAt(period.to),status=[{id:'active',name:'กำลังผ่อนและไม่ขาดส่ง',count:0},{id:'overdue',name:'ขาดส่ง',count:0},{id:'closed',name:'ปิดยอดแล้ว',count:0}];
 for(const c of contracts){const {value,ledger}=end.values.get(c.id);let index;if(value.outstandingBalance<=0)index=2;else{const gap=state.overdue_overrides?.length?Override.behavior(c,ledger,state.overdue_overrides,period.to):Gap.calculate(c,period.to,ledger),current=gap.displayPeriods?.find(p=>!p.transactionId&&!p.closedByContract);index=(current?current.missedDays:gap.currentMissedDays)>0?1:0;}status[index].count++;}
 const total=contracts.length;for(const s of status)s.percent=total?s.count/total*100:0;
 const ranking=[...products.values()].map(p=>({...p,cash:amount(p.cash),grossProfit:p.missingCost?null:amount(p.grossProfit)})).filter(p=>metric==='cash'?p.cash>0:p.contracts>0).sort((a,b)=>(b[metric]??-Infinity)-(a[metric]??-Infinity)||a.name.localeCompare(b.name,'th')).slice(0,5);
 return {period:{from:period.from,to:period.to,unit:period.unit},generatedAt,revision:state.revision,kpis:{cash:amount(cash),debt:end.debt,grossProfit:missing?null:amount(gross),cost:missing?null:amount(cost),interest:amount(interest),discount:amount(discount)},principalReceived:amount(principal),missingCost:missing,openedContracts:cohort.length,totalContracts:total,series:snapshots,status,methods:[...methods.values()].sort((a,b)=>b.cents-a.cents||a.name.localeCompare(b.name,'th')).map(({cents:n,...r})=>({...r,amount:amount(n)})),products:ranking,productMetric:metric};
}
function exportRows(report){const money=n=>n===null?'ไม่พบข้อมูลต้นทุน':n,rows=[['Future AK One — รายงานการเงิน'],['ตั้งแต่',report.period.from,'ถึง',report.period.to],['จัดทำเมื่อ',new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'medium'}).format(new Date(report.generatedAt))+' (Asia/Bangkok)'],['ขอบเขต','รับเงิน/ดอกเบี้ย/ส่วนลด: ในช่วงที่เลือก; ลูกหนี้/สถานะ: ณ วันสิ้นสุด; ต้นทุน/กำไรขั้นต้น: สัญญาเปิดในช่วง'],['KPI','จำนวนเงิน']];for(const [key,label] of [['cash','ยอดรับเงินจริง'],['debt','ลูกหนี้คงเหลือ'],['grossProfit','กำไรขั้นต้นตามสัญญา'],['cost','ต้นทุนสินค้า'],['interest','ดอกเบี้ยที่ได้รับ'],['discount','ส่วนลดที่ให้']])rows.push([label,money(report.kpis[key])]);rows.push([],['ตั้งแต่','ถึง','รับเงินจริง','ยอดสุทธิสะสม','ลูกหนี้คงเหลือ','ดอกเบี้ยรับจริง','ส่วนลด']);for(const r of report.series)rows.push([r.from,r.to,r.cash,r.net,r.debt,r.interest,r.discount]);rows.push([],['สถานะสัญญา','จำนวน','เปอร์เซ็นต์']);for(const r of report.status)rows.push([r.name,r.count,r.percent]);rows.push([],['ช่องทางรับเงิน','ยอดรับเงินจริง']);for(const r of report.methods)rows.push([r.name,r.amount]);rows.push([],['อันดับสินค้า',report.productMetric,'จำนวนสัญญา','ยอดรับเงินจริง','กำไรขั้นต้น']);for(const r of report.products)rows.push([r.name,r[report.productMetric]??'ไม่พบข้อมูลต้นทุน',r.contracts,r.cash,money(r.grossProfit)]);return rows;}
function csv(report){return '\ufeff'+exportRows(report).map(row=>row.map(value=>'"'+String(typeof value==='string'&&/^(?:\s*[=+\-@]|[\t\r])/.test(value)?"'"+value:value).replace(/"/g,'""')+'"').join(',')).join('\r\n');}
module.exports={range,build,exportRows,csv,contractAt,effective};
