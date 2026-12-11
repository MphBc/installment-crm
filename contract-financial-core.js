(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./interest-core.js'));else root.ContractFinancialCore=factory(root.InterestCore);})(globalThis,function(Core){
  'use strict';
  const progressDescription='เปอร์เซ็นต์ผ่อนสุทธิ = (เงินจริงส่งสะสม − ส่วนลด + ดอกเบี้ยที่บันทึกจริงหลังยกเว้น) ÷ ราคาผ่อนตามสัญญา × 100';
  const clamp=value=>Math.min(100,Math.max(0,value));
  function group(transactions){const grouped=new Map(),ids=new Set();for(const t of transactions){if(ids.has(t.id))continue;ids.add(t.id);if(!grouped.has(t.contract_id))grouped.set(t.contract_id,[]);grouped.get(t.contract_id).push(t);}return grouped;}
  function calculate(contract,ledger=[],account=null){
    let cash=0,principal=0,discount=0,paidInterest=0,waived=0,booked=0;const ids=new Set(),charges=new Set();
    for(const t of ledger){if(t.contract_id!==contract.id||ids.has(t.id))continue;ids.add(t.id);
      if(t.transaction_type==='payment'){cash+=Core.cents(t.amount);paidInterest+=Core.cents(t.interest_amount||0);principal+=Core.principalCents(t);}
      if(t.transaction_type==='discount')discount+=Core.cents(t.amount);
      if(t.transaction_type==='interest_waiver')waived+=Core.cents(t.amount);
      for(const r of t.interest_records||[]){if(charges.has(r.id))continue;charges.add(r.id);if(Number.isSafeInteger(r.amount_cents)&&r.amount_cents>0)booked+=r.amount_cents;}
    }
    let sale=0;try{sale=Core.cents(contract.sale_price||0);}catch{}const interest=Math.max(paidInterest,booked-waived),net=cash-discount+interest;
    const outstandingPrincipal=sale-principal-discount,outstandingInterest=account?.outstanding_cents??Math.max(0,booked-paidInterest-waived),balance=outstandingPrincipal+outstandingInterest;
    const collectible=account?.collectible?paidInterest+outstandingInterest:interest;
    let cost=null;try{if(contract.cost_snapshot!==null&&contract.cost_snapshot!==undefined&&contract.cost_snapshot!=='')cost=Core.cents(contract.cost_snapshot);}catch{}
    const result={contractId:contract.id,salePrice:sale/100,totalPayment:cash/100,actualCashReceived:cash/100,principalPaid:principal/100,totalDiscount:discount/100,recordedInterest:booked/100,totalInterest:interest/100,interestPaid:paidInterest/100,interestWaived:waived/100,collectibleInterest:collectible/100,netAmount:net/100,netProgress:sale>0?net/sale*100:0,progressWidth:sale>0?clamp(net/sale*100):0,outstandingPrincipal:outstandingPrincipal/100,outstandingInterest:outstandingInterest/100,outstandingBalance:balance/100,costKnown:cost!==null,totalCost:cost===null?null:cost/100,grossProfit:cost===null?null:(sale-cost)/100,adjustedExpectedProfit:cost===null?null:(sale-discount-cost)/100,expectedProfit:cost===null?null:(sale-discount+collectible-cost)/100,cashSurplus:cost===null?null:(cash-cost)/100,cashRecovery:cost>0?cash/cost*100:null};
    result.costBreakdown=contract.cost_breakdown_snapshot||null;result.recoveryStatus=cost===null?'unknown':cash<cost?'below':cash===cost?'recovered':'above';return result;
  }
  function aggregate(contracts,transactions,interestFor){const grouped=group(transactions);return new Map(contracts.map(c=>{const ledger=grouped.get(c.id)||[];return [c.id,calculate(c,ledger,interestFor?.(c,ledger))];}));}
  function milestones(financial,targets){return [...new Set(targets)].filter(p=>Number.isFinite(p)&&p>=0&&p<=100).sort((a,b)=>a-b).map(percent=>{const target=Math.round(Core.cents(financial.salePrice)*percent/100),additional=Math.max(0,target-Math.round(financial.netAmount*100)),balance=Core.cents(Math.max(0,financial.outstandingBalance));return {percent,targetAmount:target/100,additionalPayment:additional/100,targetBalance:Math.max(0,balance-additional)/100,reached:additional===0,attainable:additional<=balance,isNext:false};});}
  function costSnapshot(price){
    if(!Object.hasOwn(price,'purchasePrice'))return {totalCost:price.totalCost??null,breakdown:null};
    const breakdown={},fields=['purchasePrice','shippingCost','otherCost','supplierDiscount'];for(const key of fields)breakdown[key]=Core.cents(price[key]??0)/100;
    const total=fields.reduce((s,key)=>s+(key==='supplierDiscount'?-1:1)*Core.cents(breakdown[key]),0);if(total<0)throw Error('ต้นทุนรวมต้องไม่ติดลบ');return {totalCost:total/100,breakdown};
  }
  function filterReports(rows,{search='',status='',recovery='',from='',to='',sort='expectedProfit'}={}){search=String(search).trim().toLocaleLowerCase();sort=['expectedProfit','totalCost','cashRecovery'].includes(sort)?sort:'expectedProfit';return rows.filter(r=>(!search||[r.customerId,r.customerName,r.productName,r.contractId].some(s=>String(s).toLocaleLowerCase().includes(search)))&&(!status||r.status===status)&&(!recovery||r.recoveryStatus===recovery)&&(!from||r.startDate>=from)&&(!to||r.startDate<=to)).sort((a,b)=>(b[sort]??-Infinity)-(a[sort]??-Infinity)||a.contractId.localeCompare(b.contractId));}
  return {calculate,aggregate,group,milestones,costSnapshot,filterReports,clamp,progressDescription};
});
