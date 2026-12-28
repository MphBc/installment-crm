(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./interest-core.js'),require('./interest-booking-core.js'));else root.ContractFinancialCore=factory(root.InterestCore,root.InterestBookingCore);})(globalThis,function(Core,Booking){
  'use strict';
  const progressDescription='เปอร์เซ็นต์ผ่อน = (เงินต้นที่ชำระแล้ว + ส่วนลดหรือโปรโมชั่นที่ลดเงินต้น) ÷ ราคาผ่อนตามสัญญา × 100 ไม่รวมดอกเบี้ย';
  const active=t=>!t.deleted_at&&!t.voided_at&&!t.deletedAt&&!['void','cancelled','canceled'].includes(t.status);
  const clamp=value=>Math.min(100,Math.max(0,value));
  function group(transactions){const grouped=new Map(),ids=new Set();for(const t of transactions){if(!active(t)||ids.has(t.id))continue;ids.add(t.id);if(!grouped.has(t.contract_id))grouped.set(t.contract_id,[]);grouped.get(t.contract_id).push(t);}return grouped;}
  function calculate(contract,ledger=[],account=null){
    let cash=0,principal=0,discount=0,paidInterest=0,waived=0,booked=0;const ids=new Set(),charges=new Set();
    ledger=ledger.filter(active);for(const t of ledger){if(t.contract_id!==contract.id||ids.has(t.id))continue;ids.add(t.id);
      if(t.transaction_type==='payment'){cash+=Core.cents(t.amount);paidInterest+=Core.cents(t.interest_amount||0);principal+=Core.principalCents(t);}
      if(t.transaction_type==='discount')discount+=Core.cents(t.amount);
      if(t.transaction_type==='interest_waiver')waived+=Core.cents(t.amount);
      for(const r of t.interest_records||[]){if(!active(r)||charges.has(r.id))continue;charges.add(r.id);if(Number.isSafeInteger(r.amount_cents)&&r.amount_cents>0)booked+=r.amount_cents;}
    }
    let sale=0;try{sale=Core.cents(contract.sale_price||0);}catch{}const interest=Math.max(paidInterest,booked-waived),net=principal+discount,legacyDelivery=cash-discount+interest;
    const outstandingPrincipal=sale-principal-discount,outstandingInterest=account?.outstanding_cents??Math.max(0,booked-paidInterest-waived),balance=outstandingPrincipal+outstandingInterest;
    const collectible=account?.collectible?paidInterest+outstandingInterest:interest;
    let cost=null;try{if(contract.cost_snapshot!==null&&contract.cost_snapshot!==undefined&&contract.cost_snapshot!=='')cost=Core.cents(contract.cost_snapshot);}catch{}
    const result={contractId:contract.id,salePrice:sale/100,totalPayment:cash/100,actualCashReceived:cash/100,principalPaid:principal/100,totalDiscount:discount/100,recordedInterest:booked/100,totalInterest:interest/100,interestPaid:paidInterest/100,interestWaived:waived/100,collectibleInterest:collectible/100,netAmount:net/100,netProgress:sale>0?net/sale*100:0,progressWidth:sale>0?clamp(net/sale*100):0,outstandingPrincipal:outstandingPrincipal/100,outstandingInterest:outstandingInterest/100,outstandingBalance:balance/100,costKnown:cost!==null,totalCost:cost===null?null:cost/100,grossProfit:cost===null?null:(sale-cost)/100,adjustedExpectedProfit:cost===null?null:(sale-discount-cost)/100,expectedProfit:cost===null?null:(sale-discount+collectible-cost)/100,cashSurplus:cost===null?null:(cash-cost)/100,cashRecovery:cost>0?cash/cost*100:null};
    const date=account?.as_of||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());result.receiptAllocationOrder=Booking?.receiptOrder(contract,Core.ordered(ledger.filter(t=>t.contract_id===contract.id&&typeof t.transaction_date==='string')),date)||'principal_first';result.deliveryProgress=sale>0?legacyDelivery/sale*100:0;
    result.costBreakdown=contract.cost_breakdown_snapshot||null;result.recoveryStatus=cost===null?'unknown':cash<cost?'below':cash===cost?'recovered':'above';return result;
  }
  function aggregate(contracts,transactions,interestFor){const grouped=group(transactions);return new Map(contracts.map(c=>{const ledger=grouped.get(c.id)||[];return [c.id,calculate(c,ledger,interestFor?.(c,ledger))];}));}
  function milestones(financial,targets){const rows=[...new Set(targets)].filter(p=>Number.isFinite(p)&&p>=0&&p<=100).sort((a,b)=>a-b).map(percent=>{const exact=Core.cents(financial.salePrice)*percent/100,principalNeeded=Math.max(0,Math.ceil(exact-Core.cents(financial.netAmount))),interest=principalNeeded>0&&financial.receiptAllocationOrder==='interest_first'?Core.cents(Math.max(0,financial.outstandingInterest)):0,additional=principalNeeded+interest,balance=Core.cents(Math.max(0,financial.outstandingBalance));return {percent,targetAmount:Math.round(exact)/100,additionalPayment:additional/100,targetBalance:Math.max(0,balance-additional)/100,reached:principalNeeded===0,attainable:principalNeeded<=Core.cents(Math.max(0,financial.outstandingPrincipal)),isNext:false,isHighestReached:false};});const highest=rows.filter(row=>row.reached).at(-1);if(highest)highest.isHighestReached=true;return rows;}
  function costSnapshot(price){
    if(!Object.hasOwn(price,'purchasePrice'))return {totalCost:price.totalCost??null,breakdown:null};
    const breakdown={},fields=['purchasePrice','shippingCost','otherCost','supplierDiscount'];for(const key of fields)breakdown[key]=Core.cents(price[key]??0)/100;
    const total=fields.reduce((s,key)=>s+(key==='supplierDiscount'?-1:1)*Core.cents(breakdown[key]),0);if(total<0)throw Error('ต้นทุนรวมต้องไม่ติดลบ');return {totalCost:total/100,breakdown};
  }
  function filterReports(rows,{search='',status='',recovery='',from='',to='',sort='expectedProfit'}={}){search=String(search).trim().toLocaleLowerCase();sort=['expectedProfit','totalCost','cashRecovery'].includes(sort)?sort:'expectedProfit';return rows.filter(r=>(!search||[r.customerId,r.customerName,r.productName,r.contractId].some(s=>String(s).toLocaleLowerCase().includes(search)))&&(!status||r.status===status)&&(!recovery||r.recoveryStatus===recovery)&&(!from||r.startDate>=from)&&(!to||r.startDate<=to)).sort((a,b)=>(b[sort]??-Infinity)-(a[sort]??-Infinity)||a.contractId.localeCompare(b.contractId));}
  return {calculate,aggregate,group,milestones,costSnapshot,filterReports,clamp,progressDescription};
});
