// Real Edge + disposable SQLite/HTTP integration. No shop credentials or cloud writes.
module.exports=async function({send,evaluate,app}){
 const F=require('../server/finance.js'),today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
 // Additional isolated fixtures make the one/two-confirmation assertions deterministic.
 app.store.atomic(()=>{
  const state=app.store.state(),product=state.products[0],price=product.prices[0];
  for(const [suffix,amounts] of [['1',[500]],['2',[500,200]],['3',[price.price]]]){
   const id='C990'+suffix,customer='990'+suffix,c={id,customer_id:customer,product_id:product.id,price_id:price.id,product_name:product.name,price_name_snapshot:price.name,base_price_snapshot:price.price,sale_price:price.price,cost_snapshot:price.totalCost,start_date:F.Core.dayAfter(today,-5),frequency:'daily',due_day:null,minimum_payment:200,interest_accounting_mode:'recorded',interest_policy_history:[]};
   state.customers.push({id:customer,name:'Delete workflow fixture '+suffix});state.contracts.push(c);
   amounts.forEach((amount,index)=>state.transactions.push({id:'DELETE-UI-'+suffix+'-'+index,contract_id:id,customer_id:customer,transaction_type:'payment',transaction_date:F.Core.dayAfter(today,-3+index),transaction_time:'10:00',amount,interest_amount:0,payment_method:'cash',entry_mode:'total_received'}));F.replay(c,state.transactions);
  }
  app.store.writeState(state);
 });
 console.log(await evaluate(`(async()=>{
  await refreshBackendState();
  const rows=contracts.flatMap(c=>buildTransactionDisplayRows(c.id)),labels={payment:'ยอดชำระที่ลบ',interest:'ดอกเบี้ยที่ลบ',discount:'ส่วนลดที่ลบ',promotion:'โปรโมชั่นที่ลบ',interest_waiver:'ยอดยกเว้นดอกเบี้ยที่ลบ'},kinds=[];
  for(const kind of Object.keys(labels)){
   const row=rows.find(r=>r.rowType===kind&&r.deletable);if(!row)continue;
   const pending=deleteTransactionDisplayRow(row.id);kinds.push(kind);
   if(document.activeElement!==el('deleteTransactionReason')||!el('deleteTransactionModal').querySelector('.btn-danger').disabled||el('deleteTransactionSummary').getAttribute('aria-busy')!=='true')throw Error('Autofocus/loading guard');
   if(el('deleteTransactionAmountLabel').textContent!==labels[kind]||el('deleteTransactionDate').textContent!==displayDate(row.dateTime.slice(0,10))+(row.dateTime.slice(11)?' '+row.dateTime.slice(11):''))throw Error('Actual type/date');
   await pending;closeModal('deleteTransactionModal');
  }
  const row=findTransactionDisplayRow('transaction:DELETE-UI-1-0'),before=JSON.stringify(transactions),revision=crmBackend.revision,original=backendRequest;let writes=0;
  backendRequest=async(...args)=>{if(args[1]?.method==='DELETE'&&!args[1]?.body?.preview_only)writes++;return original(...args);};
  try{
   await deleteTransactionDisplayRow(row.id);const impact=transactionDeleteReview.impact;if(!impact||impact.confirmations_required!==1)throw Error('Simple auto preview');
   if(el('deleteTransactionBefore').textContent!=='฿'+money(impact.before_balance)||el('deleteTransactionAfter').textContent!=='฿'+money(impact.after_balance)||!el('deleteTransactionAfter').classList.contains('is-increase'))throw Error('Authoritative balances/color');
   if(crmBackend.revision!==revision||JSON.stringify(transactions)!==before)throw Error('Preview mutated ledger');
   await confirmDeleteTransaction();if(writes||!el('deleteTransactionAdjustment').textContent)throw Error('Empty reason validation');
   el('deleteTransactionReason').value='Remove mistaken receipt';const request=confirmDeleteTransaction();await Promise.all([request,confirmDeleteTransaction()]);
   if(writes!==1||el('deleteTransactionModal').classList.contains('open')||transactions.some(t=>t.id===row.transactionId)||calculateContractFinancials(row.contractId).outstandingBalance!==impact.after_balance)throw Error('Single confirmation/refresh');
   return 'PASS auto preview labels '+kinds.join('/')+', focus/loading, authoritative balances, required reason, single confirmation, duplicate prevention and immediate financial refresh';
  }finally{backendRequest=original;}
 })()`));
 console.log(await evaluate(`(async()=>{
  const id='transaction:DELETE-UI-2-0';await deleteTransactionDisplayRow(id);const state=transactionDeleteReview,revision=crmBackend.revision;
  if(state.impact.confirmations_required!==2||!state.impact.impact_reasons.length)throw Error('Backend complex classification');
  el('deleteTransactionReason').value='Remove backdated mistake';await confirmDeleteTransaction();
  if(!state.finalToken||crmBackend.revision!==revision||!el('deleteTransactionModal').classList.contains('open'))throw Error('Missing second confirmation');
  el('deleteTransactionReason').value='Corrected deletion reason';el('deleteTransactionReason').dispatchEvent(new Event('input',{bubbles:true}));
  if(state.finalToken||!state.impact||el('deleteTransactionModal').querySelector('.btn-danger').textContent!=='ยืนยันการลบ')throw Error('Reason invalidation');
  await confirmDeleteTransaction();if(!state.finalToken||crmBackend.revision!==revision)throw Error('Re-review changed reason');
  return 'PASS complex deletion requires two server-confirmed steps and reason changes invalidate final approval';
 })()`));
 for(const [width,height] of [[1366,768],[768,1024],[390,844],[360,640]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
  console.log(await evaluate(`(()=>{const box=el('deleteTransactionModal').querySelector('.modal-box'),rect=box.getBoundingClientRect();if(rect.top<0||rect.bottom>innerHeight+1||box.scrollHeight>box.clientHeight+1||box.scrollWidth>box.clientWidth+1)throw Error('Delete overflow '+innerWidth);return 'PASS compact automatic delete '+innerWidth+'x'+innerHeight;})()`));
 }
 console.log(await evaluate(`(async()=>{
  await confirmDeleteTransaction();if(el('deleteTransactionModal').classList.contains('open')||transactions.some(t=>t.id==='DELETE-UI-2-0'))throw Error('Final complex deletion');
  await deleteTransactionDisplayRow('transaction:DELETE-UI-3-0');
  if(transactionDeleteReview.impact.before_status!=='closed'||transactionDeleteReview.impact.after_status!=='active'||transactionDeleteReview.impact.confirmations_required!==2)throw Error('Contract status effect');
  closeModal('deleteTransactionModal');
  return 'PASS complex final commit and contract-status reopening classified by backend';
 })()`));
 console.log(await evaluate(`(async()=>{
  const id='transaction:DELETE-UI-2-1';await deleteTransactionDisplayRow(id);el('deleteTransactionReason').value='Preserve reason through stale refresh';
  const saved=await backendRequest('/api/transactions',{method:'POST',body:{contract_id:'C9902',transaction_type:'payment',principal_amount:100,interest_amount:0,transaction_date:todayBangkok(),transaction_time:'11:00',payment_method:'cash'}});hydrateBackendState(saved.state);
  const revision=crmBackend.revision;await confirmDeleteTransaction();
  if(!el('deleteTransactionModal').classList.contains('open')||crmBackend.revision!==revision||transactionDeleteReview.revision!==revision||!transactionDeleteReview.impact||el('deleteTransactionReason').value!=='Preserve reason through stale refresh'||!el('deleteTransactionAdjustment').textContent.includes('ข้อมูลเปลี่ยนแปลง'))throw Error('Stale refresh auto committed or lost reason');
  closeModal('deleteTransactionModal');return 'PASS concurrent change refreshes preview and requires explicit confirmation of latest effects';
 })()`));
 console.log(await evaluate(`(async()=>{
  const original=backendRequest;let release;
  backendRequest=async(...args)=>{if(args[1]?.body?.preview_only)throw Error('Simulated preview network error');return original(...args);};
  try{await deleteTransactionDisplayRow('transaction:DELETE-UI-2-1');el('deleteTransactionReason').value='Keep on failure';await confirmDeleteTransaction();if(!transactionDeleteReview.failed||!el('deleteTransactionModal').querySelector('.btn-danger').disabled||el('deleteTransactionReason').value!=='Keep on failure')throw Error('Failed preview allowed delete');}
  finally{backendRequest=original;}
  await retryTransactionDeletePreview();if(!transactionDeleteReview.impact||el('deleteTransactionReason').value!=='Keep on failure')throw Error('Preview retry');closeModal('deleteTransactionModal');
  backendRequest=async(...args)=>{if(args[1]?.body?.preview_only){await new Promise(r=>release=r);}return original(...args);};
  const delayed=deleteTransactionDisplayRow('transaction:DELETE-UI-2-1');closeModal('deleteTransactionModal');backendRequest=original;
  await deleteTransactionDisplayRow('transaction:DELETE-UI-3-0');const current=transactionDeleteReview,amount=el('deleteTransactionAfter').textContent;release();await delayed;
  if(transactionDeleteReview!==current||el('deleteTransactionAfter').textContent!==amount)throw Error('Stale response changed another popup');closeModal('deleteTransactionModal');
  const overdue=contracts.flatMap(c=>buildTransactionDisplayRows(c.id)).find(r=>r.rowType==='overdue'&&r.deletable);if(overdue){deleteTransactionDisplayRow(overdue.id);if(!el('deleteTransactionSummary').hidden||el('deleteTransactionModal').querySelector('.btn-danger').disabled)throw Error('Overdue dialog leaked loading');closeModal('deleteTransactionModal');}
  return 'PASS failed preview blocks commit, retry preserves reason, stale responses ignored, cancel and overdue isolation';
 })()`));
};
