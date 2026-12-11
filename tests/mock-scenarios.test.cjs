'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createApplication}=require('../server/app.js'),{makeMockState}=require('../scripts/seed-mock-customers.cjs'),{appendScenarios,client}=require('../scripts/add-mock-scenarios.cjs'),Core=require('../interest-core.js'),Gap=require('../payment-gap-core.js');
test('new sample batch adds ten customers, preserves original records and can resume without duplicate money',async()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'crm-mock-scenarios-')),today='2026-12-08',app=createApplication({filename:path.join(folder,'crm.sqlite'),clock:()=>today+'T06:00:00Z'});
  try{
    await app.createAdmin('admin','test-password');await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
    const api=await client({origin,username:'admin',password:'test-password'});await api.request('/api/import',{state:makeMockState(today)});
    const before=(await api.request('/api/state')).state,result=await appendScenarios(api,today),after=(await api.request('/api/state')).state;
    assert.equal(result.addedCustomers,10);assert.equal(result.totalCustomers,20);assert.equal(result.addedTransactions,27);assert.deepEqual(after.transactions.filter(t=>before.transactions.some(row=>row.id===t.id)),before.transactions);
    const byLabel=label=>{const customer=after.customers.find(c=>c.name.startsWith(result.batch)&&c.name.endsWith(label));return after.contracts.find(c=>c.customer_id===customer.id);};
    const pending=byLabel('ขาดส่ง 1 วัน · รอยืนยันดอกเบี้ย'),pendingLedger=after.transactions.filter(t=>t.contract_id===pending.id);assert.equal(Core.cents(pending.sale_price)-pendingLedger.reduce((s,t)=>s+Core.principalCents(t),0),1970000);assert.equal(Gap.calculate(pending,today,pendingLedger).currentMissedDays,1);
    const paid=byLabel('ยืนยันดอกเบี้ยแล้ว · รับ 500'),receipt=after.transactions.find(t=>t.contract_id===paid.id&&t.interest_records?.length);assert.equal(receipt.interest_amount,246.25);assert.equal(receipt.principal_amount,253.75);assert.equal(receipt.total_debt_after,19446.25);
    const partial=byLabel('ดอกเบี้ยค้างรับ · รับ 100'),account=Core.calculate({contract:partial,transactions:after.transactions,asOf:today});assert.equal(account.outstanding_cents,14625);
    const closed=byLabel('ปิดยอดด้วยส่วนลด');assert.equal(Core.cents(closed.sale_price)-after.transactions.filter(t=>t.contract_id===closed.id).reduce((s,t)=>s+Core.principalCents(t),0),0);
    const again=await appendScenarios(api,today);assert.equal(again.addedCustomers,0);assert.equal(again.addedTransactions,0);assert.equal((await api.request('/api/state')).state.transactions.length,after.transactions.length);
  }finally{
    await app.close();const resolved=path.resolve(folder),temporary=path.resolve(os.tmpdir());if(!resolved.startsWith(temporary+path.sep)||!path.basename(resolved).startsWith('crm-mock-scenarios-'))throw Error('Unexpected test cleanup path');fs.rmSync(resolved,{recursive:true,force:true});
  }
});
