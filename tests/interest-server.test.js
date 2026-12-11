const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {createApplication}=require('../server/app.js');
const policy={status:'active',rate:1,period:'daily',day_count:'actual_calendar',basis:'overdue_installment_principal',allocation_order:'principal_plus_optional_interest',effective_date:'2026-01-01',contract_type:'installment_sale',legal_review_reference:'TEST-LEGAL-ONLY',contract_type_confirmed:true,rate_confirmed:true,basis_confirmed:true,default_confirmed:true,allocation_confirmed:true};
const terms={evidence:'TEST-SCHEDULE-ONLY',installments:[{id:'I1',due_date:'2026-01-02',principal_cents:20000},{id:'I2',due_date:'2027-01-02',principal_cents:80000}],default_intervals:[{id:'D1',installment_id:'I1',start:'2026-01-03',end:'2026-01-08',evidence:'TEST-DEFAULT-ONLY'}]};
function seed(){return {products:[{id:'P1',name:'Test product',status:'available',prices:[{id:'PR1',name:'Normal',price:1000,totalCost:700,active:true}]}],customers:[{id:'2501',name:'Test Customer'}],contracts:[{id:'C1',customer_id:'2501',product_id:'P1',price_id:'PR1',product_name:'Test product',price_name_snapshot:'Normal',base_price_snapshot:1000,sale_price:1000,cost_snapshot:700,start_date:'2026-01-01',frequency:'daily',due_day:null,minimum_payment:200,interest_policy_history:[]}],transactions:[],payment_methods:{cash:'เงินสด'}};}
function receivedInput(overrides={}){return {contract_id:'C1',transaction_type:'payment',received_amount:100,proposed_interest_amount:6,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash',interest_card:{adjusted_days:3,rate:1,base_amount:200,manual_amount:false,reason:'Test approved overdue installment only',confirmed:true},...overrides};}
function cardInput(overrides={}){return receivedInput({received_amount:500,proposed_interest_amount:246.25,require_interest_confirmation:true,interest_card:{adjusted_days:1,rate:1.25,base_amount:19700,manual_amount:false,reason:'',receivable_confirmed:true,allocation_order:'interest_first'},...overrides});}
async function cardSetup(){const a=await setup(),state=seed();Object.assign(state.contracts[0],{sale_price:19700,base_price_snapshot:19700,start_date:'2026-01-04'});assert.equal((await a.admin.req('/api/import','POST',{state})).status,200);a.now('2026-01-06T05:00:00Z');return a;}

test('persistent overdue edit, void, waive and restore preserve every financial transaction and approved fee',async()=>{
 const a=await cardSetup(),O=require('../overdue-override-core.js'),D=require('../transaction-display-core.js');try{
  const saved=await a.admin.req('/api/transactions','POST',cardInput()),t=saved.transaction,c=saved.state.contracts[0],ref=O.references(c,saved.state.transactions).get(t.id),route='/api/contracts/C1/overdue/'+t.id,before=JSON.stringify(saved.state.transactions);
  const edit=await a.admin.req(route,'PATCH',{action_type:'edit',adjusted_days:5,reason:'Correct operational display',expected_revision:saved.state.revision,expected_gap_reference:ref.gap_reference});assert.equal(edit.status,200,edit.error);assert.equal(JSON.stringify(edit.state.transactions),before);assert.equal(edit.related_interest[0].amount,246.25);assert.equal(edit.override.original_days,1);assert.equal(edit.override.adjusted_periods,5);assert.equal(edit.state.overdue_overrides[0].relationship_status,'matched');
  const rows=D.build(c,edit.state.transactions,{overrides:edit.state.overdue_overrides});assert.equal(rows[0].displayLabel,'ขาดส่ง 5 วัน');assert.equal(rows.at(-1).balanceAfter,19446.25);assert.equal(O.behavior(c,edit.state.transactions,edit.state.overdue_overrides,'2026-01-06').totalMissedDays,5);
  const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(a.filename,{readOnly:true});assert.equal(db.prepare('SELECT adjusted_days FROM overdue_overrides').get().adjusted_days,5);db.close();
  const deleted=await a.admin.req(route,'DELETE',{reason:'Hide incorrect overdue row',expected_revision:edit.state.revision,expected_gap_reference:ref.gap_reference});assert.equal(deleted.status,200,deleted.error);assert.equal(JSON.stringify(deleted.state.transactions),before);assert.equal(D.build(c,deleted.state.transactions,{overrides:deleted.state.overdue_overrides}).filter(r=>r.rowType==='overdue').length,0);assert.equal(O.behavior(c,deleted.state.transactions,deleted.state.overdue_overrides,'2026-01-06').overduePeriodCount,0);
  const restore=await a.admin.req(route,'PATCH',{action_type:'restore',reason:'Restore computed gap',expected_revision:deleted.state.revision});assert.equal(restore.status,200,restore.error);assert.equal(D.build(c,restore.state.transactions,{overrides:restore.state.overdue_overrides})[0].displayLabel,'ขาดส่ง 1 วัน');
  const waive=await a.admin.req(route,'PATCH',{action_type:'waive',reason:'Shop waived collection',expected_revision:restore.state.revision,expected_gap_reference:ref.gap_reference});assert.equal(waive.status,200,waive.error);const behavior=O.behavior(c,waive.state.transactions,waive.state.overdue_overrides,'2026-01-06');assert.equal(behavior.waivedDays,1);assert.equal(behavior.waivedPeriodCount,1);assert.equal(behavior.rawTotalMissedDays,1);assert.equal(behavior.totalMissedDays,0);assert.equal(JSON.stringify(waive.state.transactions),before);
  for(const action of ['edit','void','restore','waive'])assert.ok(a.app.store.db.prepare('SELECT 1 FROM audit_events WHERE action=?').get('overdue.'+action));
  await a.app.close();const reopened=createApplication({filename:a.filename,clock:()=> '2026-01-06T05:00:00Z'});try{assert.equal(reopened.store.state().overdue_overrides[0].action_type,'waive');assert.equal(JSON.stringify(reopened.store.state().transactions),before);}finally{await reopened.close();}
 }finally{await a.close();}
});
test('overdue overrides reject stale versions, bad counts, wrong references and unauthorized actors; backdates require relationship review',async()=>{
 const a=await setup(),O=require('../overdue-override-core.js'),D=require('../transaction-display-core.js');try{
  await a.admin.req('/api/import','POST',{state:seed()});a.now('2026-01-06T05:00:00Z');const paid=await a.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:0,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash'}),t=paid.transaction,ref=O.references(paid.state.contracts[0],paid.state.transactions).get(t.id),route='/api/contracts/C1/overdue/'+t.id,input={action_type:'edit',adjusted_days:1,reason:'Correct count',expected_revision:paid.state.revision,expected_gap_reference:ref.gap_reference};
  for(const adjusted_days of [-1,1.5,'1',1000001])assert.equal((await a.admin.req(route,'PATCH',{...input,adjusted_days})).status,400);
  assert.equal((await a.admin.req(route,'PATCH',{...input,reason:''})).status,400);assert.equal((await a.admin.req(route,'PATCH',{...input,expected_gap_reference:'stale'})).code,'GAP_CHANGED');assert.equal((await a.admin.req(route,'PATCH',{...input,expected_revision:-1})).code,'STALE_STATE');
  await a.admin.req('/api/users','POST',{username:'overdue-cashier',password:'test-password',role:'cashier'});const staff=a.client();await staff.login('overdue-cashier','test-password');assert.equal((await staff.req(route,'PATCH',input)).status,403);assert.equal((await staff.req(route,'DELETE',input)).status,403);
  const key=crypto.randomUUID(),edited=await a.admin.req(route,'PATCH',input,key);assert.equal(edited.status,200,edited.error);assert.equal((await a.admin.req(route,'PATCH',input,key)).replayed,true);
  const backdated=await reviewed(a,'/api/transactions/'+t.id,'PATCH',{contract_id:'C1',transaction_type:'payment',received_amount:100,transaction_date:'2026-01-05',transaction_time:'10:00',payment_method:'cash',revision_reason:'Backdate actual payment',manage_independently:true,expected_revision:edited.state.revision});assert.equal(backdated.state.overdue_overrides[0].relationship_status,'needs_review');const rows=D.build(backdated.state.contracts[0],backdated.state.transactions,{overrides:backdated.state.overdue_overrides});assert.equal(rows[0].displayLabel,'ขาดส่ง 3 วัน');assert.equal(rows[0].overdue.status,'needs_review');assert.equal(backdated.state.overdue_overrides[0].original_days,4);
  const freshRef=O.references(backdated.state.contracts[0],backdated.state.transactions).get(t.id),revised=await a.admin.req(route,'PATCH',{...input,reason:'Reviewed new period',expected_revision:backdated.state.revision,expected_gap_reference:freshRef.gap_reference});assert.equal(revised.status,200,revised.error);assert.equal(revised.override.original_days,3);assert.equal(revised.override.id,edited.override.id);assert.equal(revised.state.overdue_overrides[0].relationship_status,'matched');
  const deleted=await reviewed(a,'/api/transactions/'+t.id,'DELETE',{manage_independently:true,revision_reason:'Remove receipt',expected_revision:revised.state.revision});assert.equal(deleted.state.transactions.length,0);assert.equal(deleted.state.overdue_overrides[0].relationship_status,'needs_review');const restored=await a.admin.req(route,'PATCH',{action_type:'restore',reason:'Retire orphan override',expected_revision:deleted.state.revision});assert.equal(restored.status,200,restored.error);assert.equal(restored.state.overdue_overrides[0].status,'restored');
 }finally{await a.close();}
});
test('weekly and month-end overdue overrides keep original calendar periods and adjust display statistics only',async()=>{
 for(const frequency of ['weekly','monthly']){const a=await setup(),O=require('../overdue-override-core.js');try{const state=seed();Object.assign(state.contracts[0],{frequency,due_day:frequency==='weekly'?4:31});await a.admin.req('/api/import','POST',{state});a.now('2026-03-15T05:00:00Z');const paid=await a.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:0,transaction_date:'2026-03-15',transaction_time:'10:00',payment_method:'cash'});assert.equal(paid.status,200,paid.error);const c=paid.state.contracts[0],ref=O.references(c,paid.state.transactions).get(paid.transaction.id);assert.ok(ref.original_periods>1);const edited=await a.admin.req('/api/contracts/C1/overdue/'+paid.transaction.id,'PATCH',{action_type:'edit',adjusted_days:2,adjusted_periods:1,reason:'Correct calendar display',expected_revision:paid.state.revision,expected_gap_reference:ref.gap_reference});assert.equal(edited.status,200,edited.error);const rows=require('../transaction-display-core.js').build(c,edited.state.transactions,{overrides:edited.state.overdue_overrides});assert.equal(rows[0].displayLabel,'ขาดส่ง 2 วัน (1 งวด)');assert.deepEqual(edited.state.transactions,paid.state.transactions);const s=O.behavior(c,edited.state.transactions,edited.state.overdue_overrides,'2026-03-15');assert.equal(s.totalMissedDays,2);assert.equal(s.longestMissedDays,2);assert.equal(s.totalMissedInstallments,1);}finally{await a.close();}}
});
test('schema 2 migrates to overdue overrides without touching existing customer, contract, cash and fee snapshots',async()=>{
 const a=await cardSetup();let reopened;try{const saved=await a.admin.req('/api/transactions','POST',cardInput()),stored=JSON.stringify(a.app.store.db.prepare('SELECT * FROM transactions ORDER BY id').all());a.app.store.db.exec('DROP TABLE overdue_overrides; DELETE FROM schema_migrations WHERE version=3;');await a.app.close();reopened=createApplication({filename:a.filename,clock:()=> '2026-01-06T05:00:00Z'});assert.equal(reopened.store.db.prepare('SELECT MAX(version) v FROM schema_migrations').get().v,3);assert.equal(JSON.stringify(reopened.store.db.prepare('SELECT * FROM transactions ORDER BY id').all()),stored);assert.deepEqual(reopened.store.state().overdue_overrides,[]);assert.equal(reopened.store.state().customers.length,saved.state.customers.length);assert.equal(reopened.store.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');}finally{if(reopened)await reopened.close();await a.close();}
});

async function reviewed(a,path,method,input){const preview=await a.admin.req(path,method,input);assert.equal(preview.code,'EFFECTS_REVIEW_REQUIRED',JSON.stringify(preview));const result=await a.admin.req(path,method,{...input,confirm_effects:true,effects_token:preview.adjustment.review_token});assert.equal(result.status,200,JSON.stringify(result));return result;}
test('independent fee edit and void preserve gross cash, reallocate interest first, review effects, audit and reject stale state',async()=>{
 const a=await cardSetup();try{
  const saved=await a.admin.req('/api/transactions','POST',cardInput()),t=saved.transaction,r=t.interest_records[0],path='/api/transactions/'+t.id+'/interest/'+r.id;
  const input={amount:150,transaction_date:t.transaction_date,transaction_time:t.transaction_time,adjusted_days:1,rate:1.25,base_amount:19700,note:'Adjusted fee',revision_reason:'Review fee',expected_revision:saved.state.revision};
  const preview=await a.admin.req(path,'PATCH',input);assert.equal(preview.code,'EFFECTS_REVIEW_REQUIRED',JSON.stringify(preview));assert.equal(preview.adjustment.after_balance,19350);assert.equal((await a.admin.req('/api/state')).state.transactions[0].interest_amount,246.25);
  const edit=await reviewed(a,path,'PATCH',input);assert.equal(edit.transaction.amount,500);assert.equal(edit.transaction.interest_amount,150);assert.equal(edit.transaction.principal_amount,350);assert.equal(edit.state.transactions.length,1);
  assert.equal((await a.admin.req(path,'PATCH',input)).code,'STALE_STATE');
  const removed=await reviewed(a,path,'DELETE',{revision_reason:'Remove fee only',expected_revision:edit.state.revision});assert.equal(removed.transaction.amount,500);assert.equal(removed.transaction.principal_amount,500);assert.equal(removed.transaction.interest_amount,0);assert.equal(removed.transaction.interest_records.length,0);assert.equal(removed.transaction.voided_interest_records.length,1);assert.equal(removed.state.contracts[0].principal_remaining_cents,1920000);assert.ok(a.app.store.db.prepare("SELECT 1 FROM audit_events WHERE action='interest.void'").get());
 }finally{await a.close();}
});
test('independent receipt edit and deletion keep fee identity, amount, date and an auditable noncash anchor',async()=>{
 const a=await cardSetup();try{
  const saved=await a.admin.req('/api/transactions','POST',cardInput()),t=saved.transaction,path='/api/transactions/'+t.id;
  const crossType=await a.admin.req(path,'PATCH',{transaction_type:'discount',amount:10,manage_independently:true,expected_revision:saved.state.revision,revision_reason:'Invalid type change'});assert.equal(crossType.status,400);assert.deepEqual((await a.admin.req('/api/state')).state.transactions,saved.state.transactions);
  const edit=await reviewed(a,path,'PATCH',{contract_id:'C1',transaction_type:'payment',received_amount:600,preserve_interest_records:false,interest_card:{receivable_confirmed:false},manage_independently:true,expected_revision:saved.state.revision,transaction_date:t.transaction_date,transaction_time:t.transaction_time,payment_method:'cash',note:'Correct cash',revision_reason:'Correct receipt'});assert.equal(edit.transaction.amount,600);assert.equal(edit.transaction.interest_amount,246.25);assert.equal(edit.transaction.interest_records[0].id,t.interest_records[0].id);
  const removed=await reviewed(a,path,'DELETE',{manage_independently:true,expected_revision:edit.state.revision,revision_reason:'Remove cash only'});const anchor=removed.state.transactions[0];assert.equal(anchor.entry_mode,'interest_anchor');assert.equal(anchor.amount,0);assert.equal(anchor.interest_records[0].amount_cents,24625);assert.equal(anchor.voided_payment.amount,600);assert.equal(removed.state.contracts[0].principal_remaining_cents,1970000);assert.equal(removed.state.contracts[0].interest_outstanding_cents,24625);
  const display=require('../transaction-display-core.js').build(removed.state.contracts[0],removed.state.transactions);assert.deepEqual(display.map(r=>r.rowType),['interest']);assert.equal(display[0].balanceAfter,19946.25);
 }finally{await a.close();}
});
test('unsafe fee removal is atomic, zero edits void fees, unauthorized staff cannot manage them',async()=>{
 const a=await cardSetup();try{
  const saved=await a.admin.req('/api/transactions','POST',cardInput({received_amount:19946.25})),t=saved.transaction,path='/api/transactions/'+t.id+'/interest/'+t.interest_records[0].id,input={revision_reason:'Cannot erase paid debt',expected_revision:saved.state.revision};
  const rejected=await a.admin.req(path,'DELETE',input);assert.equal(rejected.status,400,JSON.stringify(rejected));assert.deepEqual((await a.admin.req('/api/state')).state.transactions,saved.state.transactions);
  await a.admin.req('/api/users','POST',{username:'fee-cashier',password:'test-password',role:'cashier'});const staff=a.client();await staff.login('fee-cashier','test-password');assert.equal((await staff.req(path,'DELETE',input)).status,403);
 }finally{await a.close();}
 const b=await cardSetup();try{const saved=await b.admin.req('/api/transactions','POST',cardInput()),t=saved.transaction;const zero=await reviewed(b,'/api/transactions/'+t.id+'/interest/'+t.interest_records[0].id,'PATCH',{amount:0,revision_reason:'No charge',expected_revision:saved.state.revision});assert.equal(zero.transaction.interest_records.length,0);assert.equal(zero.transaction.amount,500);}finally{await b.close();}
});

test('admin confirms the displayed card per receipt: 19700 + 246.25 - 500, interest is paid first and approval is audited',async()=>{
 const a=await cardSetup();try{
  const unsigned=cardInput();unsigned.interest_card.receivable_confirmed=false;
  assert.equal((await a.admin.req('/api/transactions','POST',unsigned)).status,400);assert.equal((await a.admin.req('/api/state')).state.transactions.length,0);
  const input=cardInput(),key=crypto.randomUUID(),saved=await a.admin.req('/api/transactions','POST',input,key);assert.equal(saved.status,200,saved.error);
  const t=saved.transaction,r=t.interest_records[0];assert.equal(t.amount,500);assert.equal(t.interest_amount,246.25);assert.equal(t.principal_amount,253.75);assert.equal(t.total_debt_before,19946.25);assert.equal(t.total_debt_after,19446.25);assert.equal(r.amount_cents,24625);assert.equal(r.approval_type,'manual_card');assert.equal(r.approval.approved_role,'admin');assert.equal(r.approval.allocation_order,'interest_first');assert.equal(r.calculation.interest_calculation_base,19700);assert.equal(saved.state.policies.filter(p=>p.status==='active').length,0);
  assert.equal((await a.admin.req('/api/transactions','POST',input,key)).replayed,true);
  const q=await a.admin.req('/api/contracts/C1/quote','POST',{date:'2026-01-06',time:'12:00'});assert.equal(q.interest.paid_cents,24625);assert.equal(q.interest.outstanding_cents,0);assert.equal(q.principal_remaining_cents,1944625);
  const edit=await a.admin.req('/api/transactions/'+t.id,'PATCH',{...input,note:'Note only',revision_reason:'Test note preservation'});assert.equal(edit.status,200,edit.error);assert.deepEqual(edit.transaction.interest_records,t.interest_records);
  const audit=JSON.parse(a.app.store.db.prepare("SELECT after_json FROM audit_events WHERE action='transaction.create' AND entity_id=?").get(t.id).after_json);assert.equal(audit.interest_records[0].approval.approved_by,r.approval.approved_by);
 }finally{await a.close();}
});

test('card confirmation rejects unauthorized actors, excess days/base/formula, missing order and preserves zero receipts',async()=>{
 const a=await cardSetup();try{
  await a.admin.req('/api/users','POST',{username:'cashier',password:'test-password',role:'cashier'});const staff=a.client();await staff.login('cashier','test-password');assert.equal((await staff.req('/api/transactions','POST',cardInput())).status,403);
  for(const change of [{adjusted_days:2,reason:'Excess days'},{base_amount:19701,reason:'Excess base'},{allocation_order:''}]){const input=cardInput();Object.assign(input.interest_card,change);const result=await a.admin.req('/api/transactions','POST',input);assert.equal(result.status,400,result.error);}
  assert.equal((await a.admin.req('/api/transactions','POST',cardInput({proposed_interest_amount:246.26}))).status,400);
  assert.equal((await a.admin.req('/api/state')).state.transactions.length,0);
  const zero=cardInput({proposed_interest_amount:0});Object.assign(zero.interest_card,{manual_amount:true,reason:'No charge',receivable_confirmed:false});const paid=await staff.req('/api/transactions','POST',zero);assert.equal(paid.status,200,paid.error);assert.equal(paid.transaction.amount,500);assert.equal(paid.transaction.principal_amount,500);assert.equal(paid.transaction.interest_records.length,0);
 }finally{await a.close();}
});

test('interest-only receipts leave the real gap intact and never book the same manually confirmed fee twice',async()=>{
 const a=await cardSetup();try{
  const first=await a.admin.req('/api/transactions','POST',cardInput({received_amount:100}));assert.equal(first.status,200,first.error);assert.equal(first.transaction.principal_amount,0);assert.equal(first.transaction.interest_amount,100);
  const second=await a.admin.req('/api/transactions','POST',cardInput({received_amount:100,transaction_time:'11:00'}));assert.equal(second.status,200,second.error);assert.equal(second.transaction.principal_amount,0);assert.equal(second.transaction.interest_amount,100);assert.equal(second.transaction.interest_records.length,0);assert.equal(second.state.transactions.flatMap(t=>t.interest_records||[]).length,1);
  const q=await a.admin.req('/api/contracts/C1/quote','POST',{date:'2026-01-06',time:'12:00'});assert.equal(q.principal_remaining_cents,1970000);assert.equal(q.interest.outstanding_cents,4625);assert.equal(q.payment_gap.currentMissedDays,1);
 }finally{await a.close();}
});
async function recordedSetup(order='principal_first'){
 const a=await setup(),state=seed();state.contracts[0].interest_accounting_mode='recorded';
 assert.equal((await a.admin.req('/api/import','POST',{state})).status,200);
 assert.equal((await a.admin.req('/api/policies','POST',{contract_id:'C1',policy:{...policy,allocation_order:order}})).status,200);
 assert.equal((await a.admin.req('/api/contracts/C1/terms','POST',{terms})).status,200);
 a.now('2026-01-06T05:00:00Z');return a;
}

test('managed promotion and waiver edit/delete replay all debt balances without cash loss or unrelated contract changes',async()=>{
 const a=await recordedSetup('principal_first');try{
  const cash=await a.admin.req('/api/transactions','POST',receivedInput());assert.equal(cash.status,200,cash.error);
  const promotion=await a.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'discount',discount_kind:'promotion',amount:50,transaction_date:'2026-01-06',transaction_time:'11:00',note:'Promotion'});assert.equal(promotion.status,200,promotion.error);
  const waiver=await a.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'interest_waiver',amount:2,transaction_date:'2026-01-06',transaction_time:'12:00',note:'Waive partial fee'});assert.equal(waiver.status,200,waiver.error);
  const editPromotion=await reviewed(a,'/api/transactions/'+promotion.transaction.id,'PATCH',{contract_id:'C1',transaction_type:'discount',discount_kind:'promotion',amount:40,transaction_date:'2026-01-06',transaction_time:'11:00',note:'Corrected promotion',revision_reason:'Correct amount',manage_independently:true,expected_revision:waiver.state.revision});assert.equal(editPromotion.transaction.discount_kind,'promotion');assert.equal(editPromotion.state.contracts[0].principal_remaining_cents,86000);
  const editWaiver=await reviewed(a,'/api/transactions/'+waiver.transaction.id,'PATCH',{contract_id:'C1',transaction_type:'interest_waiver',amount:1,transaction_date:'2026-01-06',transaction_time:'12:00',note:'Corrected waiver',revision_reason:'Correct waiver',manage_independently:true,expected_revision:editPromotion.state.revision});assert.equal(editWaiver.state.contracts[0].interest_outstanding_cents,500);
  const noWaiver=await reviewed(a,'/api/transactions/'+waiver.transaction.id,'DELETE',{revision_reason:'Cancel waiver',manage_independently:true,expected_revision:editWaiver.state.revision});assert.equal(noWaiver.state.contracts[0].interest_outstanding_cents,600);
  const noPromotion=await reviewed(a,'/api/transactions/'+promotion.transaction.id,'DELETE',{revision_reason:'Cancel promotion',manage_independently:true,expected_revision:noWaiver.state.revision});assert.equal(noPromotion.state.contracts[0].principal_remaining_cents,90000);assert.equal(noPromotion.state.transactions.filter(t=>t.transaction_type==='payment').reduce((s,t)=>s+t.amount,0),100);
  const display=require('../transaction-display-core.js').build(noPromotion.state.contracts[0],noPromotion.state.transactions);assert.equal(display.at(-1).balanceAfter,906);assert.equal(noPromotion.state.transactions[0].total_debt_after,906);
 }finally{await a.close();}
});

test('total received books a noncash receivable atomically and obeys both explicitly approved allocation orders',async()=>{
 for(const order of ['principal_first','interest_first']){const a=await recordedSetup(order);try{
  const key=crypto.randomUUID(),input=receivedInput(),result=await a.admin.req('/api/transactions','POST',input,key);assert.equal(result.status,200,result.error);
  const t=result.transaction;assert.equal(t.amount,100);assert.equal(t.interest_records.length,1);assert.equal(t.interest_records[0].amount_cents,600);assert.equal(t.interest_records[0].source_transaction_id,t.id);
  assert.equal(t.principal_amount,order==='principal_first'?100:94);assert.equal(t.interest_amount,order==='principal_first'?0:6);assert.equal(t.total_debt_before,1006);assert.equal(t.total_debt_after,906);
  assert.equal(result.state.transactions.length,1);assert.equal(t.payment_gap.missedDays,4);assert.equal(t.interest_calculation.adjusted_overdue_days,3);
  const q=await a.admin.req('/api/contracts/C1/quote','POST',{date:'2026-01-06',time:'12:00'});assert.equal(q.interest.accrued_cents,600);assert.equal(q.interest.outstanding_cents,order==='principal_first'?600:0);
  const duplicate=await a.admin.req('/api/transactions','POST',input,key);assert.equal(duplicate.replayed,true);assert.equal(duplicate.state.transactions.length,1);
  const edit=await a.admin.req('/api/transactions/'+t.id,'PATCH',{...input,note:'Only edit note',revision_reason:'Correct note'});assert.equal(edit.status,200,edit.error);assert.deepEqual(edit.transaction.interest_records,t.interest_records);assert.deepEqual(edit.transaction.interest_calculation,t.interest_calculation);
  const stored=JSON.parse(a.app.store.db.prepare('SELECT data_json FROM transactions WHERE id=?').get(t.id).data_json);assert.equal(stored.amount,100);assert.equal(stored.interest_records.length,1);
 }finally{await a.close();}}
});

test('unapproved proposed interest never becomes debt or income and does not block an ordinary cash receipt',async()=>{
 const a=await setup();try{
  await a.admin.req('/api/import','POST',{state:seed()});a.now('2026-01-06T05:00:00Z');
  const input=receivedInput({proposed_interest_amount:50,interest_card:{adjusted_days:4,rate:1.25,base_amount:1000,manual_amount:false,reason:'',confirmed:true}});
  const result=await a.admin.req('/api/transactions','POST',input);assert.equal(result.status,200,result.error);assert.equal(result.transaction.amount,100);assert.equal(result.transaction.principal_amount,100);assert.equal(result.transaction.interest_amount,0);assert.equal(result.transaction.interest_records.length,0);assert.ok(result.transaction.interest_booking_notice);
  assert.equal(result.transaction.total_debt_after,900);const q=await a.admin.req('/api/contracts/C1/quote','POST',{date:'2026-01-06',time:'12:00'});assert.equal(q.interest.accrued_cents,0);
  const edit=await a.admin.req('/api/transactions/'+result.transaction.id,'PATCH',{...input,proposed_interest_amount:0,note:'Note edit after skipped estimate',revision_reason:'Correct note'});assert.equal(edit.status,200,edit.error);assert.equal(edit.transaction.amount,100);assert.equal(edit.transaction.interest_records.length,0);
 }finally{await a.close();}
});

test('recorded interest rejects invalid legal bases and overpayments, permits zero and prevents duplicate gaps',async()=>{
 const a=await recordedSetup('interest_first');try{
  const bad=await a.admin.req('/api/transactions','POST',receivedInput({interest_card:{adjusted_days:3,rate:1,base_amount:1000,manual_amount:true,reason:'Unsafe full principal'}}));assert.equal(bad.status,400);assert.equal((await a.admin.req('/api/state')).state.transactions.length,0);
  assert.equal((await a.admin.req('/api/transactions','POST',receivedInput({received_amount:1006.01}))).status,400);
  const first=await a.admin.req('/api/transactions','POST',receivedInput({received_amount:1}));assert.equal(first.status,200,first.error);assert.equal(first.transaction.principal_amount,0);assert.equal(first.transaction.interest_amount,1);assert.equal(first.transaction.payment_gap.missedDays,4);
  const second=await a.admin.req('/api/transactions','POST',receivedInput({received_amount:1,transaction_time:'11:00'}));assert.equal(second.status,200,second.error);assert.equal(second.transaction.interest_records.length,0);assert.equal(second.transaction.interest_amount,1);assert.equal(second.state.transactions.flatMap(t=>t.interest_records||[]).length,1);
  const zero=await a.admin.req('/api/transactions','POST',receivedInput({received_amount:10,transaction_time:'12:00',proposed_interest_amount:0}));assert.equal(zero.status,200,zero.error);assert.equal(zero.transaction.interest_records.length,0);assert.equal(zero.transaction.amount,10);assert.equal(zero.transaction.interest_amount,4);assert.equal(zero.transaction.principal_amount,6);
  const late=await a.admin.req('/api/contracts/C1/quote','POST',{date:'2026-02-06',time:'12:00'});assert.equal(late.interest.accrued_cents,600);assert.equal(late.interest.outstanding_cents,0); // No automatic receivable or compound growth.
 }finally{await a.close();}
});

test('deleting a booked charge requires impact review and retains its complete audit without repricing later cash',async()=>{
 const a=await recordedSetup();try{
  const first=await a.admin.req('/api/transactions','POST',receivedInput());assert.equal(first.status,200,first.error);a.now('2026-01-08T05:00:00Z');
  const id=first.transaction.id,review=await a.admin.req('/api/transactions/'+id,'DELETE',{revision_reason:'Test correction'});assert.equal(review.status,409);assert.equal(review.code,'ADJUSTMENT_REQUIRED');assert.ok(review.adjustment.review_token);
  assert.equal((await a.admin.req('/api/state')).state.transactions.filter(t=>t.transaction_type==='payment').length,1);
  const removed=await a.admin.req('/api/transactions/'+id,'DELETE',{revision_reason:'Test correction',confirm_adjustment:true,adjustment_token:review.adjustment.review_token,adjustment_reason:'Reviewed removal of attached receivable'});assert.equal(removed.status,200,removed.error);assert.equal(removed.state.transactions.filter(t=>t.transaction_type==='payment').length,0);
  const audit=JSON.parse(a.app.store.db.prepare("SELECT before_json FROM audit_events WHERE action='transaction.delete' AND entity_id=?").get(id).before_json);assert.equal(audit.interest_records[0].amount_cents,600);assert.ok(a.app.store.db.prepare('SELECT deleted_at FROM transactions WHERE id=?').get(id).deleted_at);
 }finally{await a.close();}
});

test('recorded full payoff includes only approved debt while zero fees and backdated conflicts stay separate',async()=>{
 const a=await recordedSetup();try{
  const paid=await a.admin.req('/api/transactions','POST',receivedInput({received_amount:1006}));assert.equal(paid.status,200,paid.error);assert.equal(paid.transaction.principal_amount,1000);assert.equal(paid.transaction.interest_amount,6);assert.equal(paid.transaction.total_debt_after,0);
  const q=await a.admin.req('/api/contracts/C1/quote','POST',{date:'2026-01-07',time:'10:00'});assert.equal(q.principal_remaining_cents,0);assert.equal(q.interest.outstanding_cents,0);
 }finally{await a.close();}
 const b=await recordedSetup();try{
  const zero=await b.admin.req('/api/transactions','POST',receivedInput({proposed_interest_amount:0}));assert.equal(zero.status,200,zero.error);assert.equal(zero.transaction.interest_records.length,0);assert.equal(zero.transaction.interest_amount,0);assert.equal(zero.transaction.total_debt_after,900);
 }finally{await b.close();}
 const c=await recordedSetup();try{
  const paid=await c.admin.req('/api/transactions','POST',receivedInput());assert.equal(paid.status,200,paid.error);const before=(await c.admin.req('/api/state')).state;
  const prior=await c.admin.req('/api/transactions','POST',receivedInput({received_amount:10,proposed_interest_amount:0,transaction_date:'2026-01-03',interest_card:{adjusted_days:1,rate:1,base_amount:1000,reason:'Test zero on earlier receipt',manual_amount:true}}));assert.equal(prior.status,409);assert.equal(prior.code,'INTEREST_REVIEW_REQUIRED');assert.deepEqual((await c.admin.req('/api/state')).state.transactions,before.transactions);
 }finally{await c.close();}
});
async function setup(){const directory=fs.mkdtempSync(path.join(os.tmpdir(),'crm-interest-')),filename=path.join(directory,'crm.sqlite');let now='2026-01-01T03:00:00.000Z';const app=createApplication({filename,clock:()=>now});await app.createAdmin('administrator','Test-password-123!');await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);const clients=[];
function client(){let cookie='',csrf='';const object={async req(route,method='GET',input,key=crypto.randomUUID(),extra={}){if(route.startsWith('/api/transactions')&&['POST','PATCH'].includes(method)&&Number(input?.interest_amount)>0&&input.interest_confirmation===undefined)input={...input,interest_confirmation:true};const r=await fetch(origin+route,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method!=='GET'?{Origin:origin,'Content-Type':'application/json','X-CSRF-Token':csrf,'Idempotency-Key':key}:{}),...extra},...(input===undefined?{}:{body:JSON.stringify(input)})});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const data=r.headers.get('content-type')?.includes('application/vnd.sqlite3')?{binary:Buffer.from(await r.arrayBuffer())}:await r.json();if(data.csrf)csrf=data.csrf;return {status:r.status,...data};},async login(name='administrator',password='Test-password-123!'){return this.req('/api/login','POST',{username:name,password});}};clients.push(object);return object;}
const admin=client();assert.equal((await admin.login()).status,200);return {app,admin,client,filename,now:value=>{now=value},async close(){await app.close();fs.rmSync(directory,{recursive:true,force:true});}};}

test('profit report is restricted and snapshot costs are redacted from cashier/viewer state and preserved on contract creation',async()=>{
 const a=await setup();try{
  await a.admin.req('/api/import','POST',{state:seed()});
  for(const role of ['cashier','viewer','manager']){await a.admin.req('/api/users','POST',{username:role,password:'test-password',role});const user=a.client(),login=await user.login(role,'test-password');const canView=role==='manager';assert.equal(Object.hasOwn(login.state.contracts[0],'cost_snapshot'),canView);assert.equal(Object.hasOwn(login.state.products[0].prices[0],'totalCost'),canView);const report=await user.req('/api/reports/contracts');assert.equal(report.status,canView?200:403);assert.equal((await user.req('/api/reports/contracts/C1')).status,canView?200:403);}
  const report=await a.admin.req('/api/reports/contracts');assert.equal(report.status,200);assert.equal(report.rows[0].totalCost,700);assert.equal(report.rows[0].expectedProfit,300);
  const detail=await a.admin.req('/api/reports/contracts/C1');assert.equal(detail.financial.contractId,'C1');
  const XLSX=require('../server/profit-report.js').xlsx([{...report.rows[0],customerName:'=1+1<&ไทย'}]);assert.equal(XLSX.readUInt32LE(0),0x04034b50);assert.ok(XLSX.includes(Buffer.from('xl/worksheets/sheet1.xml')));assert.ok(XLSX.includes(Buffer.from('=1+1&lt;&amp;ไทย')));assert.ok(!XLSX.includes(Buffer.from('<f>')));
  let state=(await a.admin.req('/api/state')).state;Object.assign(state.products[0].prices[0],{purchasePrice:600,shippingCost:100,otherCost:150,supplierDiscount:50,totalCost:800});let changed=await a.admin.req('/api/catalog','POST',{revision:state.revision,products:state.products});assert.equal(changed.status,200,changed.error);assert.equal(changed.state.contracts[0].cost_snapshot,700);
  state=changed.state;const contract={...state.contracts[0],id:'C2',customer_id:'2502',cost_snapshot:800},created=await a.admin.req('/api/catalog','POST',{revision:state.revision,customers:[...state.customers,{id:'2502',name:'Second'}],contracts:[...state.contracts,contract]});assert.equal(created.status,200,created.error);assert.deepEqual(created.state.contracts[1].cost_breakdown_snapshot,{purchasePrice:600,shippingCost:100,otherCost:150,supplierDiscount:50});
  const staff=a.client();await staff.login('cashier','test-password');const staffState=(await staff.req('/api/state')).state,third={...staffState.contracts[0],id:'C3',customer_id:'2503'};const saved=await staff.req('/api/catalog','POST',{revision:staffState.revision,customers:[...staffState.customers,{id:'2503',name:'Third'}],contracts:[...staffState.contracts,third]});assert.equal(saved.status,200,saved.error);assert.ok(saved.state.contracts.every(c=>!Object.hasOwn(c,'cost_snapshot')));assert.equal((await a.admin.req('/api/state')).state.contracts.find(c=>c.id==='C3').cost_snapshot,800);
 }finally{await a.close();}
});

test('policy settings deduplicate normalized data and edit/delete only unused rows with audit and stale checks',async()=>{
 const a=await setup(),P=require('../policy-settings-core.js');try{
  const draft={...policy,status:'preview',period:'monthly'};
  const created=await a.admin.req('/api/policies','POST',{policy:draft});assert.equal(created.status,200,created.error);const id=created.policy.id,version=created.policy.version;
  const duplicate=await a.admin.req('/api/policies','POST',{policy:{...draft,rate:draft.rate.toFixed(4)}});assert.equal(duplicate.status,200);assert.equal(duplicate.unchanged,true);assert.equal(duplicate.state.policies.length,created.state.policies.length);assert.equal(duplicate.state.revision,created.state.revision);
  const changed={...draft,rate:1.5},edited=await a.admin.req('/api/policies/'+id,'PATCH',{policy:changed,expected_fingerprint:P.fingerprint(created.policy)});assert.equal(edited.status,200,edited.error);assert.equal(edited.policy.id,id);assert.equal(edited.policy.version,version);
  assert.equal((await a.admin.req('/api/policies/'+id,'PATCH',{policy:{...draft,rate:2},expected_fingerprint:P.fingerprint(created.policy)})).status,409);
  const current=await a.admin.req('/api/policies/'+id,'DELETE',{expected_fingerprint:P.fingerprint(edited.policy)});assert.equal(current.status,409);
  const off=await a.admin.req('/api/policies','POST',{policy:{...changed,status:'disabled'}});assert.equal(off.status,200);
  const deleted=await a.admin.req('/api/policies/'+id,'DELETE',{expected_fingerprint:P.fingerprint(edited.policy)});assert.equal(deleted.status,200,deleted.error);assert.ok(!deleted.state.policies.some(p=>p.id===id));
  assert.ok(a.app.store.db.prepare("SELECT 1 FROM audit_events WHERE action='policy.update' AND entity_id=?").get(id));assert.ok(a.app.store.db.prepare("SELECT 1 FROM audit_events WHERE action='policy.delete' AND entity_id=?").get(id));
  const history=await a.admin.req('/api/policies');assert.ok(history.policies.every(p=>typeof p.can_delete==='boolean'));
  const next=await a.admin.req('/api/policies','POST',{policy:{...draft,rate:2}});assert.ok(next.policy.version>off.policy.version);
 }finally{await a.close();}
});

test('policy references and permissions protect contract snapshots and financial revision records',async()=>{
 const a=await setup(),P=require('../policy-settings-core.js');try{
  await a.admin.req('/api/import','POST',{state:seed()});const created=await a.admin.req('/api/policies','POST',{contract_id:'C1',policy});assert.equal(created.status,200);
  const history=await a.admin.req('/api/policies?contract_id=C1');assert.equal(history.policies[0].referenced,true);assert.equal(history.policies[0].can_delete,false);
  const input={expected_fingerprint:P.fingerprint(created.policy),policy:{...policy,rate:2}};
  assert.equal((await a.admin.req('/api/policies/'+created.policy.id,'PATCH',input)).status,409);assert.equal((await a.admin.req('/api/policies/'+created.policy.id,'DELETE',input)).status,409);
  assert.throws(()=>a.app.store.db.prepare('DELETE FROM interest_policies WHERE id=?').run(created.policy.id),/Referenced/);
  const newer=await a.admin.req('/api/policies','POST',{contract_id:'C1',policy:{...policy,rate:2}});assert.equal(newer.status,200);assert.equal(newer.state.contracts[0].interest_policy_history[0].rate,created.policy.rate);assert.equal(newer.state.contracts[0].interest_policy_history.length,2);
  await a.admin.req('/api/users','POST',{username:'cashier',password:'test-password',role:'cashier'});const staff=a.client();await staff.login('cashier','test-password');assert.equal((await staff.req('/api/policies/'+created.policy.id,'PATCH',input)).status,403);assert.equal((await staff.req('/api/policies/'+created.policy.id,'DELETE',input)).status,403);
  const unused=await a.admin.req('/api/policies','POST',{policy:{...policy,status:'disabled'}}),actor=a.app.store.db.prepare('SELECT id FROM users WHERE username=?').get('administrator');
  a.app.store.db.prepare('INSERT INTO transaction_revisions(transaction_id,before_json,after_json,reason,actor_id,created_at) VALUES(?,?,?,?,?,?)').run('legacy',JSON.stringify({interest_policy_at_save:unused.policy}),'{}','test revision reference',actor.id,'2026-01-01T03:00:00Z');
  assert.equal((await a.admin.req('/api/policies/'+unused.policy.id,'DELETE',{expected_fingerprint:P.fingerprint(unused.policy)})).status,409);
 }finally{await a.close();}
});

test('schema v1 upgrades without losing records and deleting unused defaults does not recreate them on restart',async()=>{
 const a=await setup();let reopened;try{
  await a.admin.req('/api/import','POST',{state:seed()});
  a.app.store.db.exec('DROP TRIGGER immutable_policy_update; DROP TRIGGER immutable_policy_delete; DELETE FROM schema_migrations WHERE version=2;');
  a.app.store.db.exec(fs.readFileSync(path.join(__dirname,'../server/schema.sql'),'utf8'));await a.app.close();
  reopened=createApplication({filename:a.filename});assert.equal(reopened.store.db.prepare('SELECT MAX(version) v FROM schema_migrations').get().v,3);assert.equal(reopened.store.state().customers.length,1);
  const unused=reopened.store.state().policies[0];reopened.store.db.prepare('DELETE FROM interest_policies WHERE id=?').run(unused.id);await reopened.close();
  reopened=createApplication({filename:a.filename});assert.equal(reopened.store.state().policies.length,0);assert.equal(reopened.store.state().contracts.length,1);
 }finally{if(reopened)await reopened.close();await a.close();}
});

test('editable card stores server-derived original values, confirmed cash and reason without changing real gap or principal',async()=>{
 const a=await setup();try{
  await a.admin.req('/api/import','POST',{state:seed()});await a.admin.req('/api/policies','POST',{contract_id:'C1',policy});await a.admin.req('/api/contracts/C1/terms','POST',{terms});a.now('2026-01-06T05:00:00Z');
  const input={contract_id:'C1',transaction_type:'payment',principal_amount:200,interest_amount:2,interest_confirmation:true,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash',interest_card:{adjusted_days:3,rate:1,base_amount:200,manual_amount:true,reason:'approved partial collection',confirmed:true,original_overdue_days:999}};
  const missing=await a.admin.req('/api/transactions','POST',{...input,interest_confirmation:false,interest_card:{...input.interest_card,confirmed:false}});assert.equal(missing.status,400);
  const illegal=await a.admin.req('/api/transactions','POST',{...input,interest_card:{...input.interest_card,base_amount:1000}});assert.equal(illegal.status,400);
  const key=crypto.randomUUID(),result=await a.admin.req('/api/transactions','POST',input,key);assert.equal(result.status,200,result.error);const t=result.transaction,m=t.interest_calculation;
  assert.equal(t.amount,202);assert.equal(t.principal_amount,200);assert.equal(m.original_overdue_days,4);assert.equal(m.adjusted_overdue_days,3);assert.equal(m.original_outstanding_balance,1000);assert.equal(m.interest_calculation_base,200);assert.equal(m.calculated_interest,6);assert.equal(m.confirmed_interest_amount,2);assert.equal(m.total_received,202);assert.ok(m.confirmed_by);assert.equal(t.payment_gap.missedDays,4);assert.match(t.auto_note,/4/);assert.equal(result.state.contracts[0].principal_remaining_cents,80000);
  const repeated=await a.admin.req('/api/transactions','POST',input,key);assert.equal(repeated.replayed,true);assert.equal(repeated.state.transactions.length,1);
  const edited=await a.admin.req('/api/transactions/'+t.id,'PATCH',{...input,note:'note only',revision_reason:'correct note'});assert.equal(edited.status,200,edited.error);assert.deepEqual(edited.transaction.interest_calculation,m);
  assert.ok(a.app.store.db.prepare("SELECT 1 FROM audit_events WHERE action='transaction.create' AND entity_id=? AND after_json LIKE '%interest_calculation%'").get(t.id));
 }finally{await a.close();}
});

test('unconfirmed manual estimates cannot collect cash and zero overrides do not waive accrued interest',async()=>{
 const a=await setup();try{
  await a.admin.req('/api/import','POST',{state:seed()});a.now('2026-01-06T05:00:00Z');
  const row={contract_id:'C1',transaction_type:'payment',principal_amount:200,interest_amount:50,interest_confirmation:true,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash',interest_card:{adjusted_days:4,rate:1.25,base_amount:1000,manual_amount:true,reason:'test manual amount',confirmed:true}};
  assert.equal((await a.admin.req('/api/transactions','POST',row)).status,400);
  const zero=await a.admin.req('/api/transactions','POST',{...row,interest_amount:0,interest_card:{...row.interest_card,adjusted_days:99,confirmed:false,reason:'do not collect interest'}});assert.equal(zero.status,200,zero.error);assert.equal(zero.transaction.amount,200);assert.equal(zero.transaction.interest_amount,0);assert.equal(zero.transaction.interest_calculation.interest_rate_period,'daily');assert.equal(zero.transaction.interest_calculation.calculated_interest,1237.5);assert.equal(zero.transaction.payment_gap.missedDays,4);assert.equal(zero.transaction.interest_calculation.adjusted_overdue_days,99);assert.equal(zero.state.transactions.length,1);
 }finally{await a.close();}
});
test('SQLite API authenticates roles/CSRF, blocks incomplete or unsafe Active policies and preserves imported cash',async()=>{
const a=await setup();try{
assert.equal((await a.client().req('/api/state')).status,401);assert.equal((await a.admin.req('/api/users','POST',{username:'cashier',password:'Test-password-123!',role:'cashier'})).status,201);
const cashier=a.client();await cashier.login('cashier');assert.equal((await cashier.req('/api/backup')).status,403);assert.equal((await cashier.req('/api/policies','POST',{policy})).status,403);
assert.equal((await a.admin.req('/api/policies','POST',{policy:{...policy,basis:'remaining_principal_preview'}})).status,400);
assert.equal((await a.admin.req('/api/policies','POST',{policy:{...policy,rate_confirmed:false}})).status,400);
assert.equal((await a.admin.req('/api/import','POST',{state:seed()},undefined,{'X-CSRF-Token':'invalid'})).status,403);
assert.equal((await a.admin.req('/api/import','POST',{state:seed()})).status,200);
const p=await a.admin.req('/api/policies','POST',{contract_id:'C1',policy});assert.equal(p.status,200);
const q=await cashier.req('/api/contracts/C1/quote','POST',{date:'2026-01-06',time:'10:00'});assert.equal(q.interest.collectible,false);assert.ok(q.interest.errors.length);
assert.equal((await cashier.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:1,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash'})).status,400);
assert.equal((await a.admin.req('/api/contracts/C1/terms','POST',{terms})).status,200);
const q2=await cashier.req('/api/contracts/C1/quote','POST',{date:'2026-01-06',time:'10:00'});assert.equal(q2.interest.accrued_cents,600);assert.equal(q2.interest.outstanding_cents,600);
}finally{await a.close();}});
test('atomic receipts, partial interest, waiver, idempotency, reconciliation, tombstones and reopen persistence',async()=>{
const a=await setup();try{
await a.admin.req('/api/import','POST',{state:seed()});await a.admin.req('/api/policies','POST',{contract_id:'C1',policy});await a.admin.req('/api/contracts/C1/terms','POST',{terms});a.now('2026-01-06T05:00:00Z');
const input={contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:3,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash',note:'partial interest'};const key=crypto.randomUUID();
const paid=await a.admin.req('/api/transactions','POST',input,key);assert.equal(paid.status,200,paid.error);assert.equal(paid.transaction.amount,103);assert.equal(paid.transaction.principal_amount,100);assert.equal(paid.transaction.interest_amount,3);assert.equal(paid.state.transactions.length,1);
const duplicate=await a.admin.req('/api/transactions','POST',input,key);assert.equal(duplicate.status,200);assert.equal(duplicate.replayed,true);assert.equal(duplicate.state.transactions.length,1);
assert.equal((await a.admin.req('/api/transactions','POST',{...input,principal_amount:101},key)).status,409);
const waiver=await a.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'interest_waiver',amount:1,transaction_date:'2026-01-06',transaction_time:'11:00',note:'approved partial waiver'});assert.equal(waiver.status,200,waiver.error);assert.equal(waiver.state.transactions.filter(t=>t.transaction_type==='payment').reduce((s,t)=>s+t.amount,0),103);
a.now('2026-01-08T05:00:00Z');const before=await a.admin.req('/api/state');const id=paid.transaction.id;
const edit={...input,principal_amount:50,interest_amount:3,revision_reason:'correct principal'};const review=await a.admin.req('/api/transactions/'+id,'PATCH',edit);assert.equal(review.status,409,JSON.stringify(review));assert.equal(review.code,'ADJUSTMENT_REQUIRED');assert.ok(review.adjustment.difference_cents>0);
const unchanged=await a.admin.req('/api/state');assert.equal(unchanged.state.transactions.find(t=>t.id===id).amount,103);
const adjusted=await a.admin.req('/api/transactions/'+id,'PATCH',{...edit,confirm_adjustment:true,adjustment_token:review.adjustment.review_token,adjustment_reason:'approved recalculation'});assert.equal(adjusted.status,200,adjusted.error);assert.equal(adjusted.transaction.amount,53);assert.ok(adjusted.state.transactions.some(t=>t.transaction_type==='interest_adjustment'));
const cashBefore=adjusted.state.transactions.filter(t=>t.transaction_type==='payment').reduce((s,t)=>s+t.amount,0);assert.equal(cashBefore,53);
assert.ok(a.app.store.db.prepare('SELECT count(*) AS n FROM audit_events').get().n>0);assert.ok(a.app.store.db.prepare('SELECT count(*) AS n FROM transaction_revisions').get().n>0);assert.ok(a.app.store.db.prepare('SELECT count(*) AS n FROM interest_assessments').get().n>0);
assert.throws(()=>a.app.store.db.prepare('UPDATE interest_policies SET status=\'active\'').run(),/immutable/);
const {DatabaseSync}=require('node:sqlite'),reopened=new DatabaseSync(a.filename,{readOnly:true});assert.equal(reopened.prepare('SELECT count(*) AS n FROM transactions WHERE deleted_at IS NULL').get().n,adjusted.state.transactions.length);reopened.close();
const unauthorized=a.client();await a.admin.req('/api/users','POST',{username:'cashier',password:'Test-password-123!',role:'cashier'});await unauthorized.login('cashier');assert.equal((await unauthorized.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'interest_waiver',amount:1,transaction_date:'2026-01-08',transaction_time:'11:00',note:'not allowed'})).status,403);
}finally{await a.close();}});
test('backup/restore and restart retain SQLite financial records; deleted rows remain auditable',async()=>{
 const a=await setup();const {spawnSync}=require('node:child_process');
 try{
  await a.admin.req('/api/import','POST',{state:seed()});
  const cash={contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:0,transaction_date:'2026-01-01',transaction_time:'10:00',payment_method:'cash'};
  const first=await a.admin.req('/api/transactions','POST',cash);assert.equal(first.status,200,first.error);
  const onlineBackup=await a.admin.req('/api/backup');assert.equal(onlineBackup.status,200,onlineBackup.error);assert.equal(onlineBackup.binary.subarray(0,15).toString(),'SQLite format 3');
  const backupFile=path.join(path.dirname(a.filename),'test-backup.sqlite');
  const run=(...args)=>spawnSync(process.execPath,[path.join(__dirname,'../server.js'),...args],{env:{...process.env,CRM_DATA_DIR:path.dirname(a.filename)},encoding:'utf8'});
  const saved=run('backup',backupFile);assert.equal(saved.status,0,saved.stderr);
  const deleted=await a.admin.req('/api/transactions/'+first.transaction.id,'DELETE',{revision_reason:'correct mistaken receipt'});assert.equal(deleted.status,200,deleted.error);assert.equal(deleted.state.transactions.length,0);assert.ok(a.app.store.db.prepare('SELECT deleted_at FROM transactions WHERE id=?').get(first.transaction.id).deleted_at);
  const next=await a.admin.req('/api/transactions','POST',cash);assert.equal(next.status,200,next.error);assert.notEqual(next.transaction.id,first.transaction.id);
  await a.app.close();const restored=run('restore',backupFile);assert.equal(restored.status,0,restored.stderr);
  const restarted=createApplication({filename:a.filename,clock:()=> '2026-01-01T03:00:00Z'});try{assert.equal(restarted.store.state().transactions.length,1);assert.equal(restarted.store.state().transactions[0].id,first.transaction.id);assert.equal(restarted.store.state().transactions[0].amount,100);assert.equal(restarted.store.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');}finally{restarted.store.close();}
 }finally{await a.close();}
});
test('central policies affect new contracts only; stale metadata, invalid precision and expired permissions cannot mutate money',async()=>{
 const a=await setup();try{
  await a.admin.req('/api/import','POST',{state:seed()});const before=(await a.admin.req('/api/state')).state;
  const approved=await a.admin.req('/api/policies','POST',{policy});assert.equal(approved.status,200,approved.error);
  assert.equal(approved.state.contracts[0].interest_policy_history.length,0);
  const contract2={...approved.state.contracts[0],id:'C2'};
  const newer=await a.admin.req('/api/catalog','POST',{revision:approved.state.revision,contracts:[approved.state.contracts[0],contract2]});assert.equal(newer.status,200,newer.error);assert.ok(newer.state.contracts.find(c=>c.id==='C2').interest_policy_history.some(p=>p.status==='active'));
  assert.equal((await a.admin.req('/api/catalog','POST',{revision:before.revision,contracts:newer.state.contracts})).status,409);
  assert.equal((await a.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:'1.001',interest_amount:0,transaction_date:'2026-01-01',transaction_time:'10:00',payment_method:'cash'})).status,400);
  const user=await a.admin.req('/api/users','POST',{username:'cashier',password:'Test-password-123!',role:'cashier'});const staff=a.client();await staff.login('cashier');assert.equal((await a.admin.req('/api/users/'+user.id,'PATCH',{disabled:true})).status,200);assert.equal((await staff.req('/api/state')).status,401);
  assert.equal((await a.admin.req('/api/users/'+(await a.admin.req('/api/users')).users.find(u=>u.username==='administrator').id,'PATCH',{disabled:true})).status,400);
  assert.equal(a.app.store.state().transactions.length,0);
 }finally{await a.close();}
});
test('concurrent overpayment is rejected atomically and a payoff with remaining interest stays active',async()=>{
 const a=await setup();try{
  await a.admin.req('/api/import','POST',{state:seed()});
  const row={contract_id:'C1',transaction_type:'payment',principal_amount:1000,interest_amount:0,transaction_date:'2026-01-01',transaction_time:'10:00',payment_method:'cash'};
  const results=await Promise.all([a.admin.req('/api/transactions','POST',row),a.admin.req('/api/transactions','POST',row)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
  const state=(await a.admin.req('/api/state')).state;assert.equal(state.transactions.length,1);assert.equal(state.contracts[0].status,'closed');assert.equal(state.contracts[0].principal_remaining_cents,0);
 }finally{await a.close();}
 const b=await setup();try{
  await b.admin.req('/api/import','POST',{state:seed()});await b.admin.req('/api/policies','POST',{contract_id:'C1',policy});await b.admin.req('/api/contracts/C1/terms','POST',{terms});b.now('2026-01-06T05:00:00Z');
  const paid=await b.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:1000,interest_amount:0,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash'});assert.equal(paid.status,200,paid.error);assert.equal(paid.state.contracts[0].status,'active');assert.equal(paid.state.contracts[0].interest_outstanding_cents,600);
  const interestOnly=await b.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:0,interest_amount:2,transaction_date:'2026-01-06',transaction_time:'10:30',payment_method:'cash'});assert.equal(interestOnly.status,200,interestOnly.error);assert.equal(interestOnly.transaction.principal_amount,0);assert.equal(interestOnly.state.contracts[0].status,'active');
  const waived=await b.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'interest_waiver',amount:4,transaction_date:'2026-01-06',transaction_time:'11:00',note:'approved full waiver'});assert.equal(waived.status,200,waived.error);assert.equal(waived.state.contracts[0].status,'closed');assert.equal(waived.state.transactions.filter(t=>t.transaction_type==='payment').reduce((s,t)=>s+t.amount,0),1002);
 }finally{await b.close();}
});
test('legacy actual interest and unknown time survive note edits without enabling new collection',async()=>{
 const a=await setup();try{
  const data=seed();data.transactions=[{id:'PAY001',contract_id:'C1',customer_id:'2501',transaction_type:'payment',transaction_date:'2026-01-01',transaction_time:null,amount:103,interest_amount:3,payment_method:'cash',note:'first\nsecond'}];
  assert.equal((await a.admin.req('/api/import','POST',{state:data})).status,200);
  const edited=await a.admin.req('/api/transactions/PAY001','PATCH',{contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:3,transaction_date:'2026-01-01',transaction_time:'',payment_method:'cash',note:'corrected note',revision_reason:'note correction'});assert.equal(edited.status,200,edited.error);assert.equal(edited.transaction.amount,103);assert.equal(edited.transaction.interest_amount,3);assert.equal(edited.transaction.transaction_time,null);
  const rejected=await a.admin.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:3,transaction_date:'2026-01-02',transaction_time:'10:00',payment_method:'cash'});assert.equal(rejected.status,400);assert.equal(a.app.store.state().transactions.length,1);
  const cardEdit=await a.admin.req('/api/transactions/PAY001','PATCH',{contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:3,transaction_date:'2026-01-01',transaction_time:'',payment_method:'cash',note:'card note edit',revision_reason:'note correction',interest_card:{adjusted_days:0,rate:1.25,base_amount:1000,manual_amount:false,reason:'',confirmed:true}});assert.equal(cardEdit.status,200,cardEdit.error);assert.equal(cardEdit.transaction.amount,103);assert.equal(cardEdit.transaction.interest_amount,3);assert.equal(cardEdit.transaction.transaction_time,null);assert.equal(cardEdit.transaction.interest_calculation,undefined);
 }finally{await a.close();}
});
test('negative backdated adjustment preserves actual cash and records overcollection for review',async()=>{
 const a=await setup();try{
  await a.admin.req('/api/import','POST',{state:seed()});await a.admin.req('/api/policies','POST',{contract_id:'C1',policy});await a.admin.req('/api/contracts/C1/terms','POST',{terms});a.now('2026-01-06T05:00:00Z');
  const input={contract_id:'C1',transaction_type:'payment',principal_amount:1000,interest_amount:6,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash'};
  const original=await a.admin.req('/api/transactions','POST',input);assert.equal(original.status,200,original.error);a.now('2026-01-08T05:00:00Z');
  const edited={...input,transaction_date:'2026-01-04',revision_reason:'correct historical date'};
  const review=await a.admin.req('/api/transactions/'+original.transaction.id,'PATCH',edited);assert.equal(review.status,409);assert.equal(review.adjustment.difference_cents,-400);assert.equal(review.adjustment.credit_cents,400);
  const result=await a.admin.req('/api/transactions/'+original.transaction.id,'PATCH',{...edited,confirm_adjustment:true,adjustment_token:review.adjustment.review_token,adjustment_reason:'review overcollection against original receipt'});assert.equal(result.status,200,result.error);assert.equal(result.transaction.amount,1006);assert.equal(result.transaction.interest_amount,6);assert.equal(result.adjustment.interest_delta_cents,-400);assert.equal(result.adjustment.interest_credit_cents,400);
  assert.equal(result.state.transactions.filter(t=>t.transaction_type==='payment').reduce((s,t)=>s+t.amount,0),1006);
 }finally{await a.close();}
});
