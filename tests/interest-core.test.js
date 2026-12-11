const {test}=require('node:test'),assert=require('node:assert/strict'),Core=require('../interest-core.js'),Gap=require('../payment-gap-core.js');
const caps={persistent_storage:true,atomic_transactions:true,server_authorization:true};
const policy=(changes={})=>({id:'P1',version:1,status:'active',rate:1.25,period:'daily',day_count:'actual_calendar',basis:'overdue_installment_principal',effective_date:'2020-01-01',approved_by:'admin',approved_at:'2020-01-01T00:00:00Z',contract_type:'test',contract_type_confirmed:true,rate_confirmed:true,basis_confirmed:true,default_confirmed:true,allocation_confirmed:true,legal_review_reference:'TEST-ONLY',allocation_order:'principal_plus_optional_interest',...changes});
const contract=(changes={})=>({id:'C1',sale_price:30000,start_date:'2026-01-01',frequency:'daily',due_day:null,minimum_payment:200,legal_interest_terms:{approved_by:'admin',approved_at:'2020-01-01',evidence:'TEST-ONLY',default_rule:'verified_intervals',installments:[{id:'I1',principal_cents:20000,due_date:'2026-01-01'},{id:'I2',principal_cents:2980000,due_date:'2027-01-01'}],default_intervals:[{id:'D1',installment_id:'I1',start:'2026-01-02',end:null,evidence:'TEST-ONLY'}]},...changes});
const calculate=(c=contract(),p=[policy()],transactions=[],asOf='2026-01-07')=>Core.calculate({contract:c,policies:p,transactions,asOf,capabilities:caps});
test('on-time/one-day/five-day interest uses only legally identified overdue installment, never total principal',()=>{
 assert.equal(calculate(undefined,undefined,undefined,'2026-01-02').accrued_cents,0);assert.equal(calculate(undefined,undefined,undefined,'2026-01-03').accrued_cents,250);assert.equal(calculate().accrued_cents,1250);assert.equal(calculate().segments[0].principal_cents,20000);
 const c=contract();delete c.legal_interest_terms;const blocked=calculate(c);assert.equal(blocked.collectible,false);assert.ok(blocked.errors.length);assert.equal(blocked.outstanding_cents,0);
});
test('automatic legal default is separate from payment-gap operational resets and future installments do not accrue',()=>{
 const c=contract();c.legal_interest_terms.default_rule='day_after_due';c.legal_interest_terms.default_intervals=[];
 const payment={id:'T1',contract_id:'C1',transaction_date:'2026-01-03',transaction_type:'payment',amount:100,interest_amount:0,principal_allocations:[{installment_id:'I1',cents:10000}]};
 assert.equal(Gap.calculate(c,'2026-01-03',[payment]).currentMissedDays,0);const a=calculate(c,undefined,[payment],'2026-01-04');assert.equal(a.accrued_cents,375);assert.equal(a.segments.length,2);assert.equal(a.segments[1].principal_cents,10000);assert.ok(a.segments.every(s=>s.installment_id==='I1'));
});
test('multiple verified periods, actual cash, discounts, interest payments and waivers never compound or duplicate accrual',()=>{
 const c=contract();c.legal_interest_terms.default_intervals=[{id:'D1',installment_id:'I1',start:'2026-01-02',end:'2026-01-07',evidence:'t'},{id:'D2',installment_id:'I1',start:'2026-01-17',end:'2026-01-19',evidence:'t'}];
 const a=calculate(c,undefined,[],'2026-01-20');assert.equal(a.accrued_cents,1750);
 const cash={id:'T1',contract_id:'C1',transaction_date:'2026-01-07',transaction_type:'payment',amount:5,interest_amount:5};
 const waiver={id:'T2',contract_id:'C1',transaction_date:'2026-01-08',transaction_type:'interest_waiver',amount:2};
 const b=calculate(c,undefined,[cash,waiver],'2026-01-20');assert.equal(b.accrued_cents,1750);assert.equal(b.outstanding_cents,1050);assert.equal(b.paid_cents,500);assert.equal(b.waived_cents,200);
 const discount={id:'T3',contract_id:'C1',transaction_date:'2026-01-17',transaction_type:'discount',amount:100,principal_allocations:[{installment_id:'I1',cents:10000}]};const d=calculate(c,undefined,[cash,waiver,discount],'2026-01-20');assert.equal(d.accrued_cents,1500);assert.equal(d.paid_cents,500);assert.equal(Core.principalCents(discount),10000);
});
test('monthly actual days, fixed thirty, leap year and effective-rate changes use exact rational cents',()=>{
 const c=contract({start_date:'2024-02-01'});c.legal_interest_terms.installments[0].due_date='2024-02-01';c.legal_interest_terms.default_intervals[0].start='2024-02-01';
 assert.equal(calculate(c,[policy({period:'monthly'})],[],'2024-03-01').accrued_cents,250);
 assert.equal(calculate(c,[policy({period:'monthly',day_count:'fixed_30'})],[],'2024-03-01').accrued_cents,242);
 assert.equal(calculate(c,[policy({period:'yearly',rate:36.6})],[],'2024-02-02').accrued_cents,20);
 c.legal_interest_terms.default_intervals[0].start='2026-01-02';const changed=calculate(c,[policy({rate:1}),policy({id:'P2',version:2,rate:2,effective_date:'2026-01-04'})],[],'2026-01-06');assert.equal(changed.accrued_cents,1200);assert.equal(changed.segments.length,2);
});
test('disabled policy stops later accrual while retaining earned, paid and waived amounts',()=>{
 const a=calculate(contract(),[policy(),policy({id:'P2',version:2,status:'disabled',effective_date:'2026-01-04'})],[],'2026-01-10');assert.equal(a.accrued_cents,500);assert.equal(a.outstanding_cents,500);
});
test('full payoff, partial/full waivers, contract isolation and signed reconciliation preserve cash records',()=>{
 const c=contract(),p={id:'T1',contract_id:'C1',transaction_date:'2026-01-07',transaction_type:'payment',amount:30012.5,interest_amount:12.5,principal_allocations:[{installment_id:'I1',cents:20000},{installment_id:'I2',cents:2980000}]};const a=calculate(c,undefined,[p],'2026-02-01');assert.equal(a.outstanding_cents,0);assert.equal(a.accrued_cents,1250);
 const waiver={id:'W',contract_id:'C1',transaction_date:'2026-01-07',transaction_type:'interest_waiver',amount:12.5};assert.equal(calculate(c,undefined,[waiver],'2026-01-07').outstanding_cents,0);
 const clone=JSON.stringify(p),changed={...p,transaction_date:'2026-01-06'};const after=calculate(c,undefined,[changed],'2026-02-01'),diff=Core.reconciliation(a,after);assert.equal(diff.difference_cents,-250);assert.equal(diff.credit_cents,250);assert.equal(JSON.stringify(p),clone);
 const other={...p,id:'T2',contract_id:'OTHER'};assert.equal(calculate(c,undefined,[other]).paid_cents,0);
});
test('malformed schedules, missing allocations, duplicate/overlapping default periods and fake approval are blocked',()=>{
 const c=contract();c.legal_interest_terms.installments[0].principal_cents=19999;assert.equal(calculate(c).collectible,false);
 assert.equal(calculate(contract(),[policy({approved_by:null})]).collectible,false);assert.equal(Core.validatePolicy(policy(),{}).length>0,true);
 const d=contract();d.legal_interest_terms.default_intervals.push({...d.legal_interest_terms.default_intervals[0],id:'D2'});assert.equal(calculate(d).collectible,false);
 const t={id:'T1',contract_id:'C1',transaction_date:'2026-01-03',transaction_type:'payment',amount:100,interest_amount:0};assert.equal(calculate(contract(),undefined,[t]).collectible,false);
 assert.throws(()=>Core.cents('0.001'));assert.throws(()=>Core.cents('-1'));assert.throws(()=>Core.rateUnits('1.00001'));
});
test('daily/weekly/monthly calendar behavior remains correct across month-end and leap years',()=>{
 assert.equal(Gap.nextDue('2024-02-28','daily',null),'2024-02-29');assert.equal(Gap.nextDue('2024-01-31','monthly',31),'2024-02-29');assert.equal(Gap.nextDue('2025-01-31','monthly',31),'2025-02-28');assert.equal(Gap.nextDue('2026-12-31','weekly',4),'2027-01-07');
});