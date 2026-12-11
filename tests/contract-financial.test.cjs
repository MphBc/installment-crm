const {test}=require('node:test'),assert=require('node:assert/strict'),Financial=require('../contract-financial-core.js');
const c={id:'C1',sale_price:24900,cost_snapshot:18000,interest_accounting_mode:'recorded'};
const payment=(id,amount,interest=0,records=[])=>({id,contract_id:'C1',transaction_type:'payment',amount,interest_amount:interest,interest_records:records});
const discount=(id,amount)=>({id,contract_id:'C1',transaction_type:'discount',amount});
const charge={id:'I1',amount_cents:170700};
test('confirmed shop example uses actual cash as total payment, reports 18700/75.1/7457 without changing real debt',()=>{
 const f=Financial.calculate(c,[payment('P1',18143,700,[charge]),discount('D1',1150)]);assert.equal(f.netAmount,18700);assert.equal(f.netProgress.toFixed(1),'75.1');assert.equal(f.expectedProfit,7457);assert.equal(f.cashSurplus,143);assert.equal(f.cashRecovery.toFixed(1),'100.8');assert.equal(f.grossProfit,6900);assert.equal(f.adjustedExpectedProfit,5750);assert.equal(f.actualCashReceived,18143);assert.equal(f.outstandingPrincipal,6307);assert.equal(f.outstandingInterest,1007);assert.equal(f.outstandingBalance,7314);
});
test('multiple discounts/promotions, waivers, duplicate receipt/charge and estimates do not inflate sums',()=>{
 const p=payment('P1',18143,700,[charge]),f=Financial.calculate(c,[p,p,payment('P2',100,0,[charge]),discount('D1',1000),discount('D2',150),{id:'W1',contract_id:'C1',transaction_type:'interest_waiver',amount:200},{id:'A1',contract_id:'C1',transaction_type:'interest_adjustment',amount:99999,interest_calculation:{calculated_interest:99999}}]);assert.equal(f.actualCashReceived,18243);assert.equal(f.totalInterest,1507);assert.equal(f.netAmount,18600);assert.equal(f.outstandingInterest,807);assert.equal(f.expectedProfit,7257);
});
test('progress can exceed one hundred or be negative while only bar width is clamped; closing follows debt',()=>{
 const over=Financial.calculate({...c,sale_price:1000},[payment('P1',900,0,[{id:'I1',amount_cents:50000}])]);assert.equal(over.netProgress,140);assert.equal(over.progressWidth,100);assert.equal(over.outstandingBalance,600);
 const negative=Financial.calculate({...c,sale_price:1000},[payment('P1',100),discount('D1',900)]);assert.equal(negative.netAmount,-800);assert.equal(negative.netProgress,-80);assert.equal(negative.progressWidth,0);assert.equal(negative.outstandingBalance,0);
});
test('cost uses only contract snapshot, missing stays unknown, zero cost prevents division and master edits do not change profit',()=>{
 const f=Financial.calculate(c,[]);assert.equal(f.totalCost,18000);for(const absent of [undefined,null,'']){const x=Financial.calculate({...c,cost_snapshot:absent},[]);assert.equal(x.totalCost,null);assert.equal(x.expectedProfit,null);assert.equal(x.cashSurplus,null);assert.equal(x.cashRecovery,null);}
 const zero=Financial.calculate({...c,cost_snapshot:0},[payment('P1',100)]);assert.equal(zero.cashRecovery,null);assert.equal(zero.expectedProfit,24900);assert.equal(Financial.calculate({...c,product:{totalCost:999}},[]).totalCost,18000);
});
test('aggregated contracts remain isolated and milestones use net against real debt; updates/deletes/backdates are replayable',()=>{
 const data=[payment('P1',100),discount('D1',50)],contracts=[{...c,sale_price:1000},{...c,id:'C2',sale_price:2000}];let grouped=Financial.aggregate(contracts,data);assert.equal(grouped.get('C1').netAmount,50);assert.equal(grouped.get('C2').netAmount,0);
 let rows=Financial.milestones(grouped.get('C1'),[30,35,40,45,50,55,60]);assert.equal(rows[0].additionalPayment,250);assert.equal(rows[0].targetBalance,600);
 data[0].amount=200;assert.equal(Financial.aggregate(contracts,data).get('C1').netAmount,150);data.pop();assert.equal(Financial.aggregate(contracts,data.reverse()).get('C1').netAmount,200);
 const closed=Financial.calculate({...c,sale_price:1000},[payment('P1',100),discount('D1',900)]);rows=Financial.milestones(closed,[30]);assert.equal(rows[0].attainable,false);assert.equal(rows[0].reached,false);
});
test('cash recovery distinguishes not recovered, equal and over; real interest paid does not reduce principal twice',()=>{
 assert.equal(Financial.calculate(c,[payment('P1',17999)]).recoveryStatus,'below');assert.equal(Financial.calculate(c,[payment('P1',18000)]).recoveryStatus,'recovered');assert.equal(Financial.calculate(c,[payment('P1',18001)]).recoveryStatus,'above');assert.equal(Financial.calculate(c,[payment('P1',1000,200)]).principalPaid,800);assert.equal(Financial.calculate({...c,sale_price:0},[]).netProgress,0);
});
test('cost components use integer cents and report filters share search/date/status/recovery/sort rules',()=>{
 const cost=Financial.costSnapshot({purchasePrice:600,shippingCost:100,otherCost:150,supplierDiscount:50,totalCost:800});assert.equal(cost.totalCost,800);assert.equal(cost.breakdown.supplierDiscount,50);assert.equal(Financial.costSnapshot({}).totalCost,null);assert.equal(Financial.costSnapshot({totalCost:700}).totalCost,700);
 const rows=[{contractId:'C1',customerId:'2501',customerName:'Example',productName:'Phone',startDate:'2026-12-01',status:'active',recoveryStatus:'below',expectedProfit:100,totalCost:200,cashRecovery:50},{contractId:'C2',customerId:'2502',customerName:'Other',productName:'Tablet',startDate:'2026-12-08',status:'closed',recoveryStatus:'above',expectedProfit:200,totalCost:300,cashRecovery:150}];assert.equal(Financial.filterReports(rows,{search:'2501'})[0].contractId,'C1');assert.equal(Financial.filterReports(rows,{from:'2026-12-05',status:'closed',recovery:'above'})[0].contractId,'C2');assert.equal(Financial.filterReports(rows,{sort:'cashRecovery'})[0].contractId,'C2');
});
