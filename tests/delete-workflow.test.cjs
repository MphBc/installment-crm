'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {createApplication}=require('../server/app.js'),F=require('../server/finance.js');
function payment(id,date,amount,type='payment'){return {id,contract_id:'C1',customer_id:'2501',transaction_type:type,transaction_date:date,transaction_time:'10:00',amount,interest_amount:0,entry_mode:'total_received',payment_method:'cash',note:type==='payment'?'':'Adjustment fixture'};}
async function setup(ledger=[]){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'crm-delete-flow-')),app=createApplication({filename:path.join(folder,'test.sqlite'),supabaseEnv:{},clock:()=> '2026-01-10T05:00:00Z'});
 await app.createAdmin('administrator','Test-only-password!');
 const seed={products:[{id:'P1',name:'Product',status:'available',prices:[{id:'PR1',name:'Normal',price:1000,totalCost:700,active:true}]}],customers:[{id:'2501',name:'Customer'}],contracts:[{id:'C1',customer_id:'2501',product_id:'P1',price_id:'PR1',product_name:'Product',sale_price:1000,cost_snapshot:700,start_date:'2026-01-01',frequency:'daily',due_day:null,minimum_payment:200,interest_accounting_mode:'recorded',interest_policy_history:[]}],transactions:ledger,payment_methods:{cash:'Cash'}};
 F.replay(seed.contracts[0],seed.transactions);app.store.atomic(()=>app.store.writeState(seed));
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
 let cookie='',csrf='';
 const req=async(route,method='GET',body,key=crypto.randomUUID(),credentials=null)=>{
  const r=await fetch(origin+route,{method,headers:{Origin:origin,Cookie:credentials?.cookie??cookie,'X-CSRF-Token':credentials?.csrf??csrf,'Content-Type':'application/json','Idempotency-Key':key},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(r.headers.get('set-cookie')&&!credentials)cookie=r.headers.get('set-cookie').split(';')[0];const data=await r.json();if(data.csrf&&!credentials)csrf=data.csrf;return {status:r.status,...data};
 };
 assert.equal((await req('/api/login','POST',{username:'administrator',password:'Test-only-password!'})).status,200);
 return {app,req,async close(){await app.close();fs.rmSync(folder,{recursive:true,force:true});}};
}
const preview=(revision,extra={})=>({expected_revision:revision,manage_independently:true,delete_flow:'automatic',preview_only:true,...extra});
const confirm=(revision,impact,extra={})=>({expected_revision:revision,manage_independently:true,delete_flow:'automatic',revision_reason:'Remove mistaken transaction',confirm_effects:true,effects_token:impact.review_token,...extra});
test('automatic preview writes nothing; latest payment and discount need one confirmation with audited soft deletion',async()=>{
 for(const type of ['payment','discount']){
  const a=await setup([payment('T1','2026-01-02',100,type)]);try{
   const before=(await a.req('/api/state')).state,audits=a.app.store.db.prepare('SELECT COUNT(*) AS n FROM audit_events').get().n;
   const p=await a.req('/api/transactions/T1','DELETE',preview(before.revision));assert.equal(p.code,'EFFECTS_REVIEW_REQUIRED',JSON.stringify(p));assert.equal(p.adjustment.confirmations_required,1);assert.equal(p.adjustment.before_balance,900);assert.equal(p.adjustment.after_balance,1000);
   assert.deepEqual((await a.req('/api/state')).state,before);assert.equal(a.app.store.db.prepare('SELECT COUNT(*) AS n FROM audit_events').get().n,audits);
   assert.equal((await a.req('/api/transactions/T1','DELETE',confirm(before.revision,p.adjustment,{revision_reason:''}))).status,400);
   const key=crypto.randomUUID(),body=confirm(before.revision,p.adjustment),done=await a.req('/api/transactions/T1','DELETE',body,key);assert.equal(done.status,200,JSON.stringify(done));assert.equal(done.state.transactions.length,0);
   assert.ok(a.app.store.db.prepare('SELECT deleted_at FROM transactions WHERE id=?').get('T1').deleted_at);assert.ok(a.app.store.db.prepare('SELECT COUNT(*) AS n FROM audit_events').get().n>audits);
   const repeat=await a.req('/api/transactions/T1','DELETE',body,key);assert.equal(repeat.status,200);assert.equal(repeat.replayed,true);assert.equal(repeat.state.revision,done.state.revision);
  }finally{await a.close();}
 }
});
test('backdated related effects and closed-contract reopening require two server-validated confirmations',async()=>{
 for(const ledger of [[payment('T1','2026-01-02',100),payment('T2','2026-01-03',100)],[payment('T1','2026-01-02',1000)]]){
  const a=await setup(ledger);try{
   const before=(await a.req('/api/state')).state,p=await a.req('/api/transactions/T1','DELETE',preview(before.revision));assert.equal(p.adjustment.confirmations_required,2);assert.ok(p.adjustment.impact_reasons.length);
   const body=confirm(before.revision,p.adjustment),first=await a.req('/api/transactions/T1','DELETE',body);assert.equal(first.code,'DELETE_FINAL_CONFIRMATION_REQUIRED');assert.deepEqual((await a.req('/api/state')).state,before);
   assert.equal((await a.req('/api/transactions/T1','DELETE',{...body,final_confirmation_token:'forged'})).code,'DELETE_FINAL_CONFIRMATION_REQUIRED');
   assert.equal((await a.req('/api/transactions/T1','DELETE',{...body,revision_reason:'Changed reason',final_confirmation_token:first.adjustment.final_confirmation_token})).code,'DELETE_FINAL_CONFIRMATION_REQUIRED');
   const done=await a.req('/api/transactions/T1','DELETE',{...body,final_confirmation_token:first.adjustment.final_confirmation_token});assert.equal(done.status,200,JSON.stringify(done));assert.equal(done.state.contracts[0].status,'active');
  }finally{await a.close();}
 }
});
test('stale preview and concurrent deletes cannot bypass revision/atomic/idempotency checks',async()=>{
 const a=await setup([payment('T1','2026-01-02',100)]);try{
  const before=(await a.req('/api/state')).state,p=await a.req('/api/transactions/T1','DELETE',preview(before.revision));
  const changed=await a.req('/api/transactions','POST',{contract_id:'C1',transaction_type:'payment',principal_amount:100,interest_amount:0,transaction_date:'2026-01-03',transaction_time:'10:00',payment_method:'cash'});assert.equal(changed.status,200);
  assert.equal((await a.req('/api/transactions/T1','DELETE',confirm(before.revision,p.adjustment))).code,'STALE_STATE');
  const fresh=await a.req('/api/transactions/T1','DELETE',preview(changed.state.revision));assert.equal(fresh.adjustment.requires_extra_confirmation,true);
  const body=confirm(changed.state.revision,fresh.adjustment),step=await a.req('/api/transactions/T1','DELETE',body);assert.equal(step.code,'DELETE_FINAL_CONFIRMATION_REQUIRED');
  const final={...body,final_confirmation_token:step.adjustment.final_confirmation_token},results=await Promise.all([a.req('/api/transactions/T1','DELETE',final),a.req('/api/transactions/T1','DELETE',final)]);
  assert.equal(results.filter(r=>r.status===200).length,1);assert.equal((await a.req('/api/state')).state.transactions.length,1);
 }finally{await a.close();}
});
test('preview retains role and CSRF checks; dry-run flags cannot commit without review',async()=>{
 const a=await setup([payment('T1','2026-01-02',100)]);try{
  const before=(await a.req('/api/state')).state,p=preview(before.revision);
  assert.equal((await a.req('/api/transactions/T1','DELETE',{revision_reason:'Must stay dry',preview_only:true})).status,400);
  assert.equal((await a.req('/api/transactions/T1','DELETE',{...p,preview_only:'true'})).status,400);
  assert.equal((await a.req('/api/transactions/T1','DELETE',p,crypto.randomUUID(),{cookie:'',csrf:''})).status,401);
  assert.equal((await a.req('/api/transactions/T1','DELETE',p,crypto.randomUUID(),{csrf:'wrong'})).status,403);
  const user=await a.req('/api/users','POST',{username:'cashier',password:'Test-only-password!',role:'cashier'});assert.equal(user.status,201);
  await a.req('/api/login','POST',{username:'cashier',password:'Test-only-password!'});
  assert.equal((await a.req('/api/transactions/T1','DELETE',p)).status,403);assert.equal((await a.req('/api/state')).state.transactions.length,1);
 }finally{await a.close();}
});

async function seedCharge(a,{receipt=false,waiver=false}={}){
 const state=a.app.store.state(),c=state.contracts[0],actor=a.app.store.db.prepare('SELECT id,username,role FROM users LIMIT 1').get();
 const proposal=require('../interest-booking-core.js').cardProposal(c,[],'2026-01-06',1250,{adjusted_days:1,rate:1.25,base_amount:1000,manual_amount:false,reason:'Fixture charge approval',receivable_confirmed:true,allocation_order:'interest_first'},{actor,now:'2026-01-06T05:00:00Z'});
 assert.ok(proposal.record);
 state.transactions.push({id:'FEE',contract_id:'C1',customer_id:'2501',transaction_type:'interest_adjustment',entry_mode:'interest_anchor',amount:0,interest_amount:0,transaction_date:'2026-01-06',transaction_time:'10:00',interest_records:[{...proposal.record,id:'INT-FEE',source_transaction_id:'FEE',transaction_date:'2026-01-06',transaction_time:'10:00',created_by:actor.id,created_at:'2026-01-06T05:00:00Z'}]});
 if(receipt)state.transactions.push(payment('LATER','2026-01-07',100));
 if(waiver)state.transactions.push(payment('WAIVER','2026-01-07',5,'interest_waiver'));
 require('../server/transaction-management.js').reallocate(c,state.transactions);F.replay(c,state.transactions);a.app.store.atomic(()=>a.app.store.writeState(state));
}
test('recorded interest with no related receipt confirms once; reallocation of another receipt requires twice',async()=>{
 for(const receipt of [false,true]){
  const a=await setup();try{
   await seedCharge(a,{receipt});const before=(await a.req('/api/state')).state,path='/api/transactions/FEE/interest/INT-FEE',p=await a.req(path,'DELETE',preview(before.revision));
   assert.equal(p.code,'EFFECTS_REVIEW_REQUIRED',JSON.stringify(p));assert.equal(p.adjustment.confirmations_required,receipt?2:1);
   const body=confirm(before.revision,p.adjustment);let result=await a.req(path,'DELETE',body);
   if(receipt){assert.equal(result.code,'DELETE_FINAL_CONFIRMATION_REQUIRED');assert.equal(result.adjustment.allocations[0].after_principal,100);result=await a.req(path,'DELETE',{...body,final_confirmation_token:result.adjustment.final_confirmation_token});}
   assert.equal(result.status,200,JSON.stringify(result));const anchor=result.state.transactions.find(t=>t.id==='FEE');assert.equal(anchor.interest_records.length,0);assert.equal(anchor.voided_interest_records[0].void_reason,body.revision_reason);
   if(receipt){const t=result.state.transactions.find(t=>t.id==='LATER');assert.equal(t.amount,100);assert.equal(t.principal_amount,100);assert.equal(t.interest_amount,0);}
  }finally{await a.close();}
 }
});
test('invalid related waiver blocks automatic preview and cannot change any financial record',async()=>{
 const a=await setup();try{
  await seedCharge(a,{waiver:true});const before=(await a.req('/api/state')).state;
  const blocked=await a.req('/api/transactions/FEE/interest/INT-FEE','DELETE',preview(before.revision));assert.equal(blocked.status,409);assert.equal(blocked.adjustment,undefined);assert.deepEqual((await a.req('/api/state')).state,before);
 }finally{await a.close();}
});
