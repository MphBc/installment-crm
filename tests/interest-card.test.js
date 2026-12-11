'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),Core=require('../interest-core.js'),Card=require('../interest-card-core.js');
const caps={persistent_storage:true,atomic_transactions:true,server_authorization:true};
function fixture(){return {id:'C1',sale_price:1000,start_date:'2026-01-01',frequency:'daily',due_day:null,interest_policy_history:[{id:'P1',version:1,status:'active',rate:1,period:'daily',day_count:'actual_calendar',basis:'overdue_installment_principal',allocation_order:'principal_plus_optional_interest',effective_date:'2026-01-01',contract_type:'test',legal_review_reference:'TEST',contract_type_confirmed:true,rate_confirmed:true,basis_confirmed:true,default_confirmed:true,allocation_confirmed:true,approved_by:'admin',approved_at:'2026-01-01T00:00:00Z'}],legal_interest_terms:{approved_by:'admin',approved_at:'2026-01-01T00:00:00Z',evidence:'TEST',installments:[{id:'I1',due_date:'2026-01-02',principal_cents:20000},{id:'I2',due_date:'2027-01-01',principal_cents:80000}],default_intervals:[{id:'D1',installment_id:'I1',start:'2026-01-03',end:null,evidence:'TEST'}]}};}
test('shared exact estimator returns 67.71 only when monthly fixed-30 is explicitly provided',()=>{
 const input={base_cents:3250000,rate:Core.config.referenceRate,days:5,period:'monthly',day_count:'fixed_30',as_of:'2026-12-07'};
 assert.equal(Core.estimate(input),6771);assert.equal(Core.estimate({...input,period:''}),null);assert.equal(Core.estimate({...input,days:0}),0);assert.equal(Core.estimate({...input,base_cents:0}),0);
 assert.equal(Core.estimate({...input,base_cents:100000,rate:1,period:'monthly',day_count:'actual_calendar',days:29,as_of:'2024-03-01'}),1000);
 for(const patch of [{days:-1},{days:1.5},{days:36601},{rate:'-1'},{base_cents:-1}])assert.throws(()=>Core.estimate({...input,...patch}));
});
test('defaults use the explicitly requested daily reference formula without approving collection',()=>{
 const c=fixture();c.interest_policy_history=[];const d=Card.defaults(c,[],'2026-01-08',caps);assert.equal(d.rate,Core.config.referenceRate);assert.equal(d.period,'daily');assert.equal(d.calculated_cents,7500);assert.equal(d.amount_cents,7500);
 const example={...c,sale_price:14900,start_date:Core.dayAfter('2026-12-08',-51)};delete example.legal_interest_terms;const e=Card.defaults(example,[],'2026-12-08',caps);assert.equal(e.days,50);assert.equal(e.amount_cents,931250);
 assert.throws(()=>Card.review(d,{days:d.days,rate:d.rate,base_cents:d.base_cents,amount_cents:100},{confirmed:true,reason:'test',manual_amount:true}),/ประมาณการ/);
 c.interest_policy_history=fixture().interest_policy_history;c.interest_policy_history[0]={...c.interest_policy_history[0],rate:2,period:'monthly',day_count:'fixed_30'};const prior=JSON.stringify(c);const agreed=Card.defaults(c,[],'2026-01-08',caps);assert.equal(agreed.period,'monthly');assert.equal(agreed.rate,2);assert.equal(agreed.amount_cents,400);assert.equal(JSON.stringify(c),prior);
});
test('editable estimates cannot use future installment principal, excess days/rates or unconfirmed cash',()=>{
 const d=Card.defaults(fixture(),[],'2026-01-08',caps),p={days:5,rate:1,base_cents:20000,amount_cents:1000};
 assert.equal(d.base_cents,100000);assert.equal(d.legal_base_cents,20000);assert.throws(()=>Card.review(d,p,{reason:'test'}),/ยืนยัน/);
 assert.throws(()=>Card.review(d,{...p,base_cents:100000},{reason:'test',confirmed:true}),/ฐานเงินต้น/);
 assert.throws(()=>Card.review(d,{...p,days:99},{reason:'test',confirmed:true}),/จำนวนวัน/);
 assert.throws(()=>Card.review(d,{...p,rate:2},{reason:'test',confirmed:true}),/อัตรา/);
 assert.throws(()=>Card.review(d,{...p,amount_cents:1001},{reason:'test',confirmed:true}),/เกิน/);
 const result=Card.review(d,{...p,amount_cents:500},{reason:'approved partial collection',manual_amount:true,confirmed:true});assert.equal(result.confirmed_interest_amount,5);assert.equal(result.calculated_interest,10);assert.equal(result.manual_override,true);
});
test('zero overrides require a reason and retain real balance/gap independently from edited estimates',()=>{
 const c=fixture(),before=JSON.stringify(c),d=Card.defaults(c,[],'2026-01-08',caps),p={days:99,rate:0,base_cents:100,amount_cents:0};assert.throws(()=>Card.review(d,p,{manual_amount:true}),/เหตุผล/);
 const result=Card.review(d,p,{reason:'do not collect',manual_amount:true});assert.equal(result.original_overdue_days,6);assert.equal(result.adjusted_overdue_days,99);assert.equal(result.original_outstanding_balance,1000);assert.equal(result.interest_calculation_base,1);assert.equal(result.confirmed_interest_amount,0);assert.equal(JSON.stringify(c),before);
});
