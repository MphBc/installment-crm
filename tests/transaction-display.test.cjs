const {test}=require('node:test'),assert=require('node:assert/strict'),Display=require('../transaction-display-core.js');
const contract={id:'C1',sale_price:1000,frequency:'daily',interest_accounting_mode:'recorded'};
const tx=(id,type,amount,date='2026-12-01',extra={})=>({id,contract_id:'C1',transaction_type:type,amount,transaction_date:date,transaction_time:'10:00',payment_method:'cash',...extra});
test('unified display folds fee, partial interest, promotion, waiver and payment without changing cash or sources',()=>{
 const list=[tx('T1','payment',20,'2026-12-01',{interest_amount:20,payment_gap:{missedDays:3},interest_records:[{id:'I1',amount_cents:5000}]}),tx('T2','discount',100,'2026-12-02',{discount_kind:'promotion',note:'Promotion\nlong remark'}),tx('T3','interest_waiver',10,'2026-12-03',{note:'Waive fee'}),tx('T4','payment',100,'2026-12-04',{interest_amount:20})],before=JSON.stringify(list),rows=Display.build(contract,list,{methods:{cash:'Cash'}});
 assert.deepEqual(rows.map(r=>r.rowType),['overdue','interest','payment','promotion','interest_waiver','payment']);assert.deepEqual(rows.map(r=>r.balanceAfter),[1000,1050,1030,930,920,820]);assert.deepEqual(rows.map(r=>r.displayAmount),[null,-50,20,100,10,100]);assert.deepEqual(rows.map(r=>r.paymentMethod),['-','-','Cash','-','-','Cash']);assert.equal(rows[3].displayLabel,'Promotion\nlong remark');assert.equal(rows[0].editable,true);assert.equal(rows[0].deletable,true);assert.equal(rows[2].transactionId,'T1');assert.equal(rows[1].recordId,'I1');assert.equal(JSON.stringify(list),before);
});
test('independent fee timestamp sorts at its own date while retaining original source and group',()=>{
 const list=[tx('T1','payment',100,'2026-12-01',{interest_records:[{id:'I1',amount_cents:5000,transaction_date:'2026-12-02',transaction_time:'09:00'}]}),tx('T2','payment',50,'2026-12-03',{interest_amount:50})];const rows=Display.build(contract,list);assert.deepEqual(rows.map(r=>r.rowType),['payment','interest','payment']);assert.deepEqual(rows.map(r=>r.balanceAfter),[900,950,900]);assert.equal(rows[1].transactionId,'T1');assert.equal(rows[1].groupId,'T1');assert.equal(rows[1].dateTime,'2026-12-02 09:00');
});
test('voided payment anchors expose only the retained real fee and ignore audit snapshots',()=>{
 const rows=Display.build(contract,[tx('T1','interest_adjustment',0,'2026-12-01',{entry_mode:'interest_anchor',interest_records:[{id:'I1',amount_cents:5000}],voided_payment:{amount:100},voided_interest_records:[{id:'I2',amount_cents:2000}]})]);assert.equal(rows.length,1);assert.equal(rows[0].rowType,'interest');assert.equal(rows[0].displayAmount,-50);assert.equal(rows[0].balanceAfter,1050);
});
test('summary selects complete latest groups only after full debt replay; full history is unbounded',()=>{
 const list=Array.from({length:20},(_,i)=>tx('T'+(i+1),'payment',10,'2026-12-'+String(i+1).padStart(2,'0')));list.at(-1).interest_records=[{id:'I1',amount_cents:500}];list.at(-1).payment_gap={missedDays:2};const rows=Display.build(contract,list),latest=Display.latest(rows,15);assert.equal(rows.length,22);assert.equal(latest.length,15);assert.equal(latest[0].transactionId,'T8');assert.equal(latest.at(-1).balanceAfter,805);assert.equal(latest.filter(r=>r.groupId==='T20').length,3);assert.equal(Display.latest(rows,2).length,0);
});
test('numeric timestamp ties remain stable and contract scopes do not share balances',()=>{
 const list=[tx('T10','payment',10),tx('T2','payment',20),{...tx('T1','payment',999),contract_id:'C2'}],rows=Display.build(contract,list);assert.deepEqual(rows.map(r=>r.transactionId),['T2','T10']);assert.deepEqual(rows.map(r=>r.balanceAfter),[980,970]);
});
