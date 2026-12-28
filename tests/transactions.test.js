// Run with: node --test tests/transactions.test.js
// Exercise the actual classic scripts with DOM stubs; this is not a browser test.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function app(){
  const nodes=new Map();
  function element(id=''){
    const classes=new Set();
    return {id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,required:false,
      style:{},options:[],dataset:{},validity:{valid:true},isConnected:true,
      classList:{add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name),toggle(name,on){if(on)classes.add(name);else classes.delete(name);}},
      addEventListener(){},setAttribute(){},removeAttribute(){},focus(){},select(){},reset(){},
      querySelector(){return null;},querySelectorAll(){return [];},
      replaceChildren(...options){this.options=[];this.value='';options.forEach(option=>this.add(option));},
      add(option){this.options.push(option);if(this.options.length===1)this.value=option.value;},
      appendChild(option){this.add(option);},checkValidity(){return true;},reportValidity(){return true;}
    };
  }
  const node=id=>{if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id);};
  const context={console,URL,Intl,Date,Map,Set,setTimeout,clearTimeout,
    Option:function(text,value){this.text=text;this.value=value;this.dataset={};},
    window:{addEventListener(){},scrollTo(){}},
    document:{getElementById:node,createElement:()=>element(),querySelectorAll(){return [];},addEventListener(){},
      querySelector(selector){return selector==='.modal.open'?[...nodes.values()].find(n=>n.classList.contains('open'))||null:null;},
      body:element(),activeElement:element()}
  };
  vm.createContext(context);
  for(const filename of ['interest-core.js','payment-gap-core.js','overdue-override-core.js','interest-booking-core.js','contract-financial-core.js','transaction-display-core.js','customer-code-core.js','crm.js','customer-payments.js','overdue-interest.js','transaction-summary.js','contract-financial-ui.js']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',filename),'utf8'),context,{filename});
  }
  vm.runInContext(`
    initializePaymentData();
    function setTestDue(contract,date){
      contract.next_due_date=date;
      contract.overdue_schedule={first_due_date:date,signature:scheduleSignature(contract),legacy_anchor:true,
        baseline:contractLedger(contract).filter(t=>t.transaction_type==='payment').map(t=>({id:t.id,date:t.transaction_date,count:t.installment_count??1}))};
    }
    const originalRenderCustomerRows=renderCustomerRows;
    let renderCount=0;
    renderCustomerRows=()=>{renderCount++;};renderContractRows=()=>{};renderPaymentRows=()=>{};
    showCustomerProfile=()=>{};showContractDetails=()=>{};
  `,context);
  const run=code=>vm.runInContext(code,context);
  const save=()=>context.savePayment({preventDefault(){}});
  const edit=(id,fields={})=>{
    context.openEditTransaction(id);
    for(const [key,value] of Object.entries(fields))node(key).value=String(value);
  };
  const remove=id=>{context.requestDeleteTransaction(id);context.confirmDeleteTransaction();};
  return {context,node,run,save,edit,remove};
}
function overdueApp(overrides={}){
  const a=app();
  a.run(`customers.push({id:'2700',name:'Overdue test'});let overdueTestContract={...contracts[0],id:'C200',customer_id:'2700',sale_price:1000,start_date:'2026-11-10',frequency:'weekly',due_day:2,minimum_payment:200,next_due_date:null,overdue_schedule:null,interest_policy_history:[],...${JSON.stringify(overrides)}};contracts.push(overdueTestContract);initializeContractSchedule(overdueTestContract);refreshContractTotals()`);
  a.record=(date,amount,count=1,reason='')=>a.run(`recordContractTransaction(overdueTestContract,'payment','${date}',${amount},'cash','staff note','10:00',{installment_count:${count},installment_adjustment_reason:${JSON.stringify(reason)}});refreshContractTotals()`);
  a.state=date=>a.run(`installmentState(overdueTestContract,'${date}')`);
  a.policy=(overrides={})=>a.run(`overdueTestContract.interest_policy_history.push({id:'TEST'+overdueTestContract.interest_policy_history.length,enabled:true,rate:1,period:'daily',kind:'default',basis:'overdue_principal',day_count:'actual_calendar',effective_date:'2026-11-10',allocation_order:'principal_first',collection_enabled:false,legal_confirmed:false,...${JSON.stringify(overrides)}})`);
  return a;
}
function quickHistoryApp(entries,overrides={}){
  const a=overdueApp({sale_price:1000000,...overrides});
  const records=entries.map((entry,index)=>({id:'QH'+String(index+1).padStart(4,'0'),transaction_type:'payment',contract_id:'C200',customer_id:'2700',
    transaction_date:a.context.shiftCalendarDay('2026-10-01',index),transaction_time:'10:00',payment_method:'cash',note:'history fixture',
    ...(typeof entry==='number'?{amount:entry}:entry)}));
  a.run(`transactions.push(...${JSON.stringify(records)})`);return a;
}

test('edit payment preserves identity, creation time, snapshots and payment array alias',()=>{
  const a=app();
  const created=a.run("transactions.find(t=>t.id==='PAY001').created_at");
  const snapshot=a.run('JSON.stringify([contracts[0].product_id,contracts[0].sale_price,contracts[0].cost_snapshot])');
  a.edit('PAY001',{paymentAmount:700,paymentTime:'10:15',paymentNote:'Corrected'});a.save();
  assert.equal(a.run("getContractPaid('C001')"),17600);
  assert.equal(a.run('getContractBalance(contracts[0])'),32300);
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').created_at"),created);
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').payment_id"),'PAY001');
  assert.ok(a.run("transactions.find(t=>t.id==='PAY001').updated_at"));
  assert.equal(a.run('payments===transactions'),true);
  assert.equal(a.run('JSON.stringify([contracts[0].product_id,contracts[0].sale_price,contracts[0].cost_snapshot])'),snapshot);
  assert.equal(a.run('renderCount'),1);
});

test('editing closed contract can reopen it; exact remaining allowance closes again',()=>{
  const a=app();a.edit('PAY003',{paymentAmount:200});
  assert.equal(a.node('savePaymentButton').disabled,false);
  assert.equal(a.node('paymentAmount').max,'300');a.save();
  assert.equal(a.run('getContractBalance(contracts[2])'),100);
  assert.equal(a.run('contracts[2].status'),'active');
  assert.equal(a.run('contracts[2].next_due_date'),'2026-10-11'); // First scheduled Sunday after the latest receipt.
  a.edit('PAY003',{paymentAmount:300});a.save();
  assert.equal(a.run('getContractBalance(contracts[2])'),0);
  assert.equal(a.run('contracts[2].status'),'closed');
  assert.equal(a.run('contracts[2].next_due_date'),null);
});

test('edit rejects overpayment, invalid precision, nonpositive amount and bad time without mutation',()=>{
  for(const fields of [{paymentAmount:301},{paymentAmount:0},{paymentAmount:-1},{paymentAmount:'1.001'},{paymentTime:'25:00'}]){
    const a=app();const before=a.run('JSON.stringify(transactions)');
    a.edit('PAY003',fields);a.save();
    assert.equal(a.run('JSON.stringify(transactions)'),before);
    assert.equal(a.node('paymentModal').classList.contains('open'),true);
  }
});

test('payment to discount conversion requires reason, separates cash, and updates aliases',()=>{
  const a=app();a.edit('PAY001',{transactionType:'discount',paymentNote:''});a.save();
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').transaction_type"),'payment');
  a.node('paymentNote').value='Goodwill';a.save();
  assert.equal(a.run("getContractPaid('C001')"),16900);
  assert.equal(a.run("getContractDiscount('C001')"),500);
  assert.equal(a.run('getContractBalance(contracts[0])'),32500);
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').payment_id"),null);
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').payment_method"),null);
  assert.equal(a.run('contracts[0].next_due_date'),'2026-10-18'); // Legacy anchor is not rewound by removing a receipt credit.
  a.edit('PAY001',{transactionType:'payment',paymentMethod:'cash'});a.save();
  assert.equal(a.run("getContractDiscount('C001')"),0);
  assert.equal(a.run("getContractPaid('C001')"),17400);
  assert.equal(a.run('contracts[0].next_due_date'),'2026-10-18');
});

test('edit cannot move an existing transaction to another customer or contract',()=>{
  const a=app();a.edit('PAY001');
  assert.equal(a.node('paymentCustomerPicker').disabled,true);
  assert.equal(a.node('paymentContract').disabled,true);
  const before=a.run('JSON.stringify(transactions)');
  a.run("paymentCustomerId='2509'");a.node('paymentContract').value='C009';a.save();
  assert.equal(a.run('JSON.stringify(transactions)'),before);
  assert.ok(a.node('paymentError').textContent);
});

test('backdated edit preserves calendar anchor and deletion restores the missing installment; legacy time stays blank',()=>{
  const a=app();a.edit('PAY001',{paymentDate:'2026-09-02'});
  assert.equal(a.node('paymentTime').required,false);a.save();
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').transaction_time"),null);
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').payment_date"),'2026-09-02');
  assert.equal(a.run('contracts[0].next_due_date'),'2026-10-18');
  a.remove('PAY004');assert.equal(a.run('contracts[0].next_due_date'),'2026-10-18');
});

test('delete requires confirmation, cancel leaves ledger unchanged, then removal reopens closed contract',()=>{
  const a=app();const before=a.run('JSON.stringify(transactions)');
  a.context.confirmDeleteTransaction();assert.equal(a.run('JSON.stringify(transactions)'),before);
  a.context.requestDeleteTransaction('PAY003');
  assert.ok(a.node('deleteTransactionMessage').textContent.includes('PAY003'));
  a.context.closeModal('deleteTransactionModal');a.context.confirmDeleteTransaction();
  assert.equal(a.run('JSON.stringify(transactions)'),before);
  a.remove('PAY003');
  assert.equal(a.run('getContractBalance(contracts[2])'),300);
  assert.equal(a.run('contracts[2].next_due_date'),'2026-09-06');
  assert.equal(a.run("transactions.some(t=>t.id==='PAY003')"),false);
});

test('deleting discount restores debt without reducing cash; summary data reflects mutation',()=>{
  const a=app();a.run("recordContractTransaction(contracts[0],'discount','2026-10-12',32500,null,'Closing discount');refreshContractTotals()");
  const id=a.run('transactions.at(-1).id');
  assert.equal(a.run('contracts[0].status'),'closed');
  a.remove(id);
  assert.equal(a.run("getContractPaid('C001')"),17400);
  assert.equal(a.run("getContractDiscount('C001')"),0);
  assert.equal(a.run('getContractBalance(contracts[0])'),32500);
  assert.equal(a.run('contracts[0].status'),'active');
  assert.equal(a.run("transactionSummaryData('C001').rows.length"),5);
  assert.equal(a.run("transactionSummaryData('C001').rows.at(-1).balance"),a.run('money(32500)'));
});

test('new transaction ID does not reuse deleted highest ID, new form resets edit state and requires time',()=>{
  const a=app();a.run("recordContractTransaction(contracts[0],'payment','2026-10-12',1,'cash','')");
  const id=a.run('transactions.at(-1).id');a.remove(id);
  a.run("recordContractTransaction(contracts[0],'payment','2026-10-12',1,'cash','')");
  assert.notEqual(a.run('transactions.at(-1).id'),id);
  a.edit('PAY001');a.context.closePayment();a.context.openPaymentForm('2501','C001');
  assert.equal(a.run('editingTransactionId'),null);assert.equal(a.node('paymentTime').required,true);
  a.node('transactionType').value='payment';a.node('paymentAmount').value='1';a.node('paymentMethod').value='cash';
  a.node('paymentTime').value='';const count=a.run('transactions.length');a.save();assert.equal(a.run('transactions.length'),count);
  a.node('paymentTime').value='10:00';a.save();assert.equal(a.run('transactions.length'),count+1);
});

test('schedule handles month-end, leap year, weekly and daily after ledger changes',()=>{
  const a=app();
  assert.equal(a.context.computeNextDueDate('2026-01-31','monthly',31),'2026-02-28');
  assert.equal(a.context.computeNextDueDate('2028-01-31','monthly',31),'2028-02-29');
  assert.equal(a.context.computeNextDueDate('2026-10-18','weekly',0),'2026-10-25');
  assert.equal(a.context.computeNextDueDate('2026-10-18','daily',null),'2026-10-19');
  a.run("contracts[0].frequency='monthly';contracts[0].due_day=31");
  a.edit('PAY001',{paymentDate:'2027-01-31'});a.save();
  assert.equal(a.run('contracts[0].next_due_date'),'2026-10-31');
});

test('quick payment saves once, stays in its modal, and preserves search/filter',()=>{
  const a=app();a.run('renderTransactionSummary=()=>{}');
  a.node('customerSearch').value='2501';a.node('customerStatusFilter').value='active';
  const snapshot=a.run('JSON.stringify([contracts[0].sale_price,contracts[0].cost_snapshot])');
  a.context.openQuickPayment('2501');
  assert.equal(a.node('paymentAmount').value,'');
  a.node('paymentAmount').value='200';a.node('paymentMethod').value='cash';
  const count=a.run('transactions.length');a.save();a.save();
  assert.equal(a.run('transactions.length'),count+1);
  assert.equal(a.node('paymentModal').classList.contains('open'),true);
  assert.equal(a.node('paymentForm').hidden,true);
  assert.equal(a.node('quickPaymentSummary').hidden,false);
  assert.equal(a.run('quickPaymentState.data.receipt.before'),32500);
  assert.equal(a.run('quickPaymentState.data.receipt.after'),32300);
  assert.equal(a.node('customerSearch').value,'2501');
  assert.equal(a.node('customerStatusFilter').value,'active');
  a.context.retryQuickPaymentSummary();a.context.retryQuickPaymentSummary();
  assert.equal(a.run('transactions.length'),count+1);
  assert.equal(a.run('JSON.stringify([contracts[0].sale_price,contracts[0].cost_snapshot])'),snapshot);
  a.context.finishQuickPayment();
  assert.equal(a.run('quickPaymentState'),null);
  assert.equal(a.run('getContractBalance(contracts[0])'),32300);
});

test('quick discount validation, realtime cents and full payoff keep cash separate',()=>{
  const a=app();a.run('renderTransactionSummary=()=>{}');a.context.openQuickPayment('2501');
  a.node('transactionType').value='discount';a.context.switchTransactionType();
  assert.equal(a.node('paymentMethodField').hidden,true);
  assert.equal(a.node('quickPaymentAmounts').hidden,true);
  const count=a.run('transactions.length');
  for(const amount of ['0','32500.01','0.001']){a.node('paymentAmount').value=amount;a.node('paymentNote').value='Discount';a.save();}
  assert.equal(a.run('transactions.length'),count);
  a.node('paymentAmount').value='32500';a.node('paymentNote').value='';a.save();
  assert.equal(a.run('transactions.length'),count);
  a.node('paymentNote').value='Closing discount';a.context.updateQuickPaymentAmount();
  assert.equal(a.node('quickPaymentAfter').textContent,'฿0');a.save();
  assert.equal(a.run('contracts[0].status'),'closed');
  assert.equal(a.run('contracts[0].next_due_date'),null);
  assert.equal(a.run("getContractPaid('C001')"),17400);
  assert.equal(a.run("getContractDiscount('C001')"),32500);
  assert.equal(a.run('quickPaymentState.data.receipt.after'),0);
});

test('quick selection only offers open legacy contracts, refreshes amounts, and rejects closed contracts',()=>{
  const a=app();
  a.context.openQuickPayment('2511');assert.equal(a.run('quickPaymentState'),null);
  a.run("contracts.push({...contracts[0],id:'C100',sale_price:250,minimum_payment:500})");
  a.context.openQuickPayment('2501');
  assert.equal(a.node('paymentContract').disabled,false);
  a.node('paymentContract').value='C100';a.context.fillPaymentContract();
  assert.equal(a.node('paymentAmount').value,'');
  assert.equal(a.node('paymentAmount').max,'250');
  assert.match(a.node('quickPaymentAmounts').innerHTML,/data-quick-amount="500" disabled/);
  a.node('paymentAmount').value='0.10';a.context.updateQuickPaymentAmount();
  assert.equal(a.node('quickPaymentAfter').textContent,'฿249.9');
  a.run("recordContractTransaction(contracts.at(-1),'payment','2026-12-05',250,'cash','');refreshContractTotals()");
  const count=a.run('transactions.length');a.node('paymentMethod').value='cash';a.save();
  assert.equal(a.run('transactions.length'),count);
});

test('save failure keeps form; summary failure after commit can retry without another receipt',()=>{
  const a=app();a.context.openQuickPayment('2501');
  a.node('paymentAmount').value='200';a.node('paymentMethod').value='cash';
  a.run('const originalRecord=recordContractTransaction;recordContractTransaction=()=>{throw new Error("save failed")};');
  const count=a.run('transactions.length');a.save();
  assert.equal(a.run('transactions.length'),count);
  assert.equal(a.node('paymentAmount').value,'200');
  assert.equal(a.node('paymentForm').hidden,false);
  assert.equal(a.node('savePaymentButton').disabled,false);
  a.run('recordContractTransaction=originalRecord;const originalShow=showQuickPaymentSummary;showQuickPaymentSummary=()=>{throw new Error("render failed")};');
  a.save();a.save();assert.equal(a.run('transactions.length'),count+1);
  assert.match(a.node('quickPaymentNotice').textContent,/บันทึกแล้ว/);
  a.run('showQuickPaymentSummary=originalShow;renderTransactionSummary=()=>{}');
  a.context.retryQuickPaymentSummary();assert.equal(a.run('quickPaymentState.data.receipt.after'),32300);
  assert.equal(a.run('transactions.length'),count+1);
});

test('recorded backdated receipt and history summary reuse actual ledger without mutation',()=>{
  const a=app();
  a.run("recordContractTransaction(contracts[0],'payment','2026-01-01',0.10,'cash','ย้อนหลัง','10:30');refreshContractTotals()");
  const id=a.run('transactions.at(-1).id'),before=a.run('JSON.stringify(transactions)');
  const data=a.context.recordedTransactionSummaryData(id);
  assert.equal(data.receipt.before,49900);assert.equal(data.receipt.after,49899.9);
  assert.ok(data.rows.some(row=>row.date.includes('01/01/2026 10:30')));
  assert.ok(data.rows.some(row=>row.note.includes('ย้อนหลัง')));
  assert.equal(a.run('JSON.stringify(transactions)'),before);
});

test('closing pending summary invalidates generation without rolling back payment',()=>{
  const a=app();a.run('renderTransactionSummary=()=>{}');a.context.openQuickPayment('2501');
  a.node('paymentAmount').value='200';a.node('paymentMethod').value='cash';a.save();
  const count=a.run('transactions.length');
  const generation=a.run('transactionSummaryGeneration');a.context.closePayment();
  assert.ok(a.run('transactionSummaryGeneration')>generation);
  assert.equal(a.run('transactions.length'),count);
});

test('image copy uses selected page, prevents concurrent copies and shows toast only for current summary',async()=>{
  const a=app();let resolveCopy,copies=0,copied;
  a.context.window.isSecureContext=true;
  a.context.ClipboardItem=a.context.window.ClipboardItem=function(data){this.data=data;};
  a.context.navigator={clipboard:{write(items){copies++;copied=items[0].data;return new Promise(resolve=>{resolveCopy=resolve;});}}};
  a.run("transactionSummaryMedia={targetId:'paymentSummaryPages',generation:transactionSummaryGeneration,copying:false,pages:[{blob:'page-one'},{blob:'page-two'}]}");
  a.node('paymentSummaryPagesPage').value='1';
  const before=a.run('JSON.stringify(transactions)');
  const copy=a.context.copyTransactionSummaryImage('paymentSummaryPages');
  await a.context.copyTransactionSummaryImage('paymentSummaryPages');
  assert.equal(copies,1);assert.equal(copied['image/png'],'page-two');
  resolveCopy();await copy;
  assert.equal(a.node('transactionSummaryToast').hidden,false);
  a.context.releaseTransactionSummary();
  assert.equal(a.node('transactionSummaryToast').hidden,true);
  a.run("transactionSummaryMedia={targetId:'paymentSummaryPages',generation:transactionSummaryGeneration,copying:false,pages:[{blob:'another'}]}");
  a.node('paymentSummaryPagesPage').value='0';
  const stale=a.context.copyTransactionSummaryImage('paymentSummaryPages');
  a.context.releaseTransactionSummary();resolveCopy();await stale;
  assert.equal(a.node('transactionSummaryToast').hidden,true);
  assert.equal(a.run('JSON.stringify(transactions)'),before);
});

test('customer due filters distinguish today, overdue, upcoming, closed and missing dates',()=>{
  const a=app();
  a.run("setTestDue(contracts[0],'2026-12-05');setTestDue(contracts[1],'2026-12-04')");
  const ids=filter=>a.run(`customerFollowUpRows('','','${filter}','2026-12-05').map(r=>r.customer.id).join(',')`);
  assert.equal(ids('due'),'2509,2501');assert.equal(ids('today'),'2501');assert.equal(ids('overdue'),'2509');
  a.run("setTestDue(contracts[1],'2026-12-06')");assert.equal(ids('upcoming'),'2509');
  assert.equal(a.run("customerFollowUpRows('2501','active','today','2026-12-05').length"),1);
  assert.equal(a.run("customerFollowUpRows('2501','closed','all','2026-12-05').length"),0);
  for(const date of ['','invalid','2026-02-30']){
    a.node('customerDueFilter').value='all';a.run(`setTestDue(contracts[0],${JSON.stringify(date)})`);
    assert.equal(a.run("customerFollowUpRows('2501','','due','2026-12-05').length"),0);
    assert.equal(a.run("customerFollowUpRows('2501','','all','2026-12-05')[0].forecast"),'');
  }
  assert.equal(a.run("customerFollowUpRows('2511','','all','2026-12-05')[0].date"),'');
});

test('forecast reuses calendar rules including month-end recovery and never mutates contract or ledger',()=>{
  const a=app();
  for(const [date,frequency,day,expected] of [
    ['2026-12-05','daily',null,'2026-12-06'],
    ['2026-12-06','weekly',0,'2026-12-13'],
    ['2026-01-31','monthly',31,'2026-02-28'],
    ['2026-02-28','monthly',31,'2026-03-31'],
    ['2028-01-31','monthly',31,'2028-02-29'],
    ['2026-10-11','weekly',0,'2026-10-18']
  ]){
    a.run(`Object.assign(contracts[0],{next_due_date:'${date}',frequency:'${frequency}',due_day:${day}});setTestDue(contracts[0],'${date}')`);
    const before=a.run('JSON.stringify([contracts,transactions])');
    assert.equal(a.run("customerFollowUpRows('2501','','all','2026-12-05')[0].forecast"),expected);
    assert.equal(a.run('JSON.stringify([contracts,transactions])'),before);
  }
  assert.equal(a.run("customerFollowUpRows('2511','','all','2026-12-05')[0].forecast"),'');
});

test('receipts remain in history and legacy customer row and Wallet use the same contract',()=>{
  const a=app();
  a.run("recordContractTransaction(contracts[0],'payment','2026-12-04',500,'cash','','14:00');recordContractTransaction(contracts[0],'payment','2026-12-01',100,'cash','','15:00');recordContractTransaction(contracts[0],'discount','2026-12-05',50,null,'Discount','16:00')");
  assert.equal(a.run("getContractPaid('C001')"),18000);
  assert.match(a.run("paymentHistoryMarkup('2501')"),/04\/12\/2026/);
  assert.match(a.run("paymentHistoryMarkup('2501')"),/Discount/);
  a.run("setTestDue(contracts[0],'2026-12-10');contracts.push({...contracts[0],id:'C100',next_due_date:'2026-12-05',sale_price:1000});setTestDue(contracts.at(-1),'2026-12-05')");
  assert.equal(a.run("customerFollowUpRows('2501','','today','2026-12-05')[0].current.id"),'C100');
  assert.equal(a.run("customerFollowUpRows('2501','','today','2026-12-05')[0].totals.paid"),0);
  a.context.openQuickPayment('2501','C100');assert.equal(a.node('paymentContract').value,'C100');
});

test('compact customer renderer escapes names, aligns seven cells, handles empty filters and preserves keyword on reset',()=>{
  const a=app();a.run("todayBangkok=()=> '2026-12-05';setTestDue(contracts[0],'2026-12-05');customers[0].name='<img src=x onerror=alert(1)>'");
  a.node('customerSearch').value='2501';a.node('customerDueFilter').value='today';
  a.run('originalRenderCustomerRows()');
  const html=a.node('customerRows').innerHTML;
  assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img src=x/);
  assert.equal((html.match(/<td(?:\s|>)/g)||[]).length,7);
  assert.match(html,/06\/12\/2026|12\/12\/2026/);
  assert.match(html,/data-quick-contract="C001"/);
  assert.doesNotMatch(html,/customer-last-payment|สัญญา #|คาดการณ์ตามรอบสัญญา/);
  assert.equal(a.node('customerListSummary').textContent,'พบ 1 ราย');
  a.node('customerSearch').value='not-found';a.run('originalRenderCustomerRows()');
  assert.match(a.node('customerRows').innerHTML,/colspan="7"/);
  a.context.showAllCustomers();assert.equal(a.node('customerSearch').value,'not-found');
  assert.equal(a.node('customerDueFilter').value,'all');
  a.node('customerDueFilter').value='due';a.node('customerStatusFilter').value='closed';a.context.changeCustomerStatusFilter();
  assert.equal(a.node('customerDueFilter').value,'all');
});

test('row amounts and cash progress use only the displayed contract when a customer has multiple contracts',()=>{
  const a=app();
  a.run("recordContractTransaction(contracts[0],'discount','2026-12-05',100,null,'Discount');contracts.push({...contracts[0],id:'C100',sale_price:1000});recordContractTransaction(contracts.at(-1),'payment','2026-12-05',200,'cash','');setTestDue(contracts.at(-1),'2026-12-10')");
  const before=a.run('JSON.stringify([contracts,transactions])');
  const totals=a.run("customerFollowUpRows('2501','','all')[0].totals");
  assert.equal(totals.paid,17500);assert.equal(totals.discount,100);assert.equal(totals.balance,32400);
  assert.equal(totals.progress,17500/49900*100);
  assert.equal(a.run('JSON.stringify([contracts,transactions])'),before);
  a.run("todayBangkok=()=> '2026-12-05'");a.node('customerSearch').value='2501';a.node('customerDueFilter').value='all';
  a.run('originalRenderCustomerRows()');
  const html=a.node('customerRows').innerHTML;
  assert.match(html,/เปอร์เซ็นต์ผ่อน/);
  assert.match(html,/customer-paid">฿17,500/);assert.match(html,/<strong>฿32,400/);
  assert.match(html,/ยอดเฉพาะสัญญา #C001/);assert.match(html,/aria-valuenow="35.1"/);
  assert.match(html,/customer-progress-percent" aria-hidden="true">35.1%/);
  assert.match(html,/data-quick-contract="C001"/);
  a.run("setTestDue(contracts[0],'2026-12-10');setTestDue(contracts.at(-1),'2026-12-05')");
  a.node('customerDueFilter').value='today';a.run('originalRenderCustomerRows()');
  const selected=a.run("customerFollowUpRows('2501','','today','2026-12-05')[0].totals");
  assert.equal(selected.paid,200);assert.equal(selected.sale,1000);assert.equal(selected.progress,20);
  assert.match(a.node('customerRows').innerHTML,/customer-progress-percent" aria-hidden="true">20.0%/);
  assert.match(a.node('customerRows').innerHTML,/<strong>฿800/);
  assert.match(a.node('customerRows').innerHTML,/data-quick-contract="C100"/);
});

test('overdue days use calendar dates and compact totals reflect discount payoff, edits and deletion',()=>{
  const a=app();a.run("todayBangkok=()=> '2026-12-05';setTestDue(contracts[0],'2026-10-18');renderCustomerRows=originalRenderCustomerRows");
  a.node('customerSearch').value='2501';a.node('customerDueFilter').value='all';a.context.renderCustomerRows();
  assert.match(a.node('customerRows').innerHTML,/customer-date-overdue/);
  assert.match(a.node('customerRows').innerHTML,/ขาดส่ง 48 วัน/);
  assert.doesNotMatch(a.node('customerRows').innerHTML,/ขั้นต่ำ|customer-minimum/);assert.equal(a.run("contracts.find(c=>c.id==='C001').minimum_payment"),200);
  a.run("recordContractTransaction(contracts[0],'discount','2026-12-05',32500,null,'Close');refreshContractTotals();renderCustomerRows()");
  assert.match(a.node('customerRows').innerHTML,/customer-paid">฿49,900/);
  assert.match(a.node('customerRows').innerHTML,/<strong>฿0/);
  assert.match(a.node('customerRows').innerHTML,/aria-valuenow="100.0"/);
  assert.match(a.node('customerRows').innerHTML,/customer-progress-percent" aria-hidden="true">100.0%/);
  assert.match(a.node('customerRows').innerHTML,/ปิดยอดแล้ว/);
  assert.doesNotMatch(a.node('customerRows').innerHTML,/ขาดส่ง 48 วัน/);
  const id=a.run('transactions.at(-1).id');a.edit(id,{paymentAmount:32499.9});a.save();
  assert.match(a.node('customerRows').innerHTML,/<strong>฿0.1/);
  a.remove(id);
  assert.match(a.node('customerRows').innerHTML,/<strong>฿32,500/);
  assert.doesNotMatch(a.node('customerRows').innerHTML,/ส่วนลดสะสม/);
});

test('cash progress handles zero price and zero receipts and refreshes after payment save, edit and delete',()=>{
  const a=app();
  a.run("customers.push({id:'2600',name:'Empty'});contracts.push({...contracts[0],id:'C100',customer_id:'2600',sale_price:0})");
  assert.equal(a.run("customerFollowUpRows('2600','','all')[0].totals.progress"),0);
  a.run('contracts.at(-1).sale_price=1000');
  assert.equal(a.run("customerFollowUpRows('2600','','all')[0].totals.progress"),0);
  a.run('renderCustomerRows=originalRenderCustomerRows;renderTransactionSummary=()=>{}');
  a.node('customerSearch').value='2600';a.node('customerDueFilter').value='all';
  a.context.openQuickPayment('2600','C100');a.node('paymentAmount').value='123.45';a.node('paymentMethod').value='cash';a.save();
  assert.match(a.node('customerRows').innerHTML,/customer-progress-percent" aria-hidden="true">12.3%/);
  assert.match(a.node('customerRows').innerHTML,/<strong>฿876.55/);
  const id=a.run('transactions.at(-1).id');
  a.context.closePayment();a.edit(id,{paymentAmount:500});a.save();
  assert.match(a.node('customerRows').innerHTML,/customer-progress-percent" aria-hidden="true">50.0%/);
  assert.match(a.node('customerRows').innerHTML,/<strong>฿500/);
  a.remove(id);
  assert.match(a.node('customerRows').innerHTML,/customer-progress-percent" aria-hidden="true">0.0%/);
  assert.match(a.node('customerRows').innerHTML,/<strong>฿1,000/);
  assert.doesNotMatch(a.node('customerRows').innerHTML,/NaN|Infinity/);
});

test('successful Quick Payment removes row from due filter while keeping summary, search and filter intact',()=>{
  const a=app();a.run("todayBangkok=()=> '2026-12-05';renderTransactionSummary=()=>{};renderCustomerRows=originalRenderCustomerRows;Object.assign(contracts[0],{frequency:'daily',due_day:null});setTestDue(contracts[0],'2026-12-05')");
  a.node('customerSearch').value='2501';a.node('customerDueFilter').value='due';
  a.context.openQuickPayment('2501','C001');a.node('paymentAmount').value='200';a.node('paymentMethod').value='cash';a.save();
  assert.equal(a.run('contracts[0].next_due_date'),'2026-12-06');
  assert.equal(a.run("customerFollowUpRows('2501','','due','2026-12-05').length"),0);
  assert.equal(a.run("customerFollowUpRows('2501','','all','2026-12-05')[0].forecast"),'2026-12-07');
  assert.equal(a.node('quickPaymentSummary').hidden,false);
  assert.equal(a.node('customerDueFilter').value,'due');assert.equal(a.node('customerSearch').value,'2501');
  assert.match(a.node('customerRows').innerHTML,/ไม่มีลูกค้า/);
});

test('calendar schedule detects due date, one day late and multiple unpaid periods without synthetic receipts',()=>{
  const a=overdueApp(),count=a.run('transactions.length');
  assert.equal(a.state('2026-11-16').status,'normal');
  assert.equal(a.state('2026-11-17').status,'due');
  assert.equal(a.state('2026-11-18').overdue_days,1);assert.equal(a.state('2026-11-18').overdue_installments,1);
  const state=a.state('2026-12-05');assert.equal(state.overdue_days,18);assert.equal(state.overdue_installments,3);assert.equal(state.overdue_principal,0);
  assert.equal(state.principal_remaining,1000);assert.equal(a.run('transactions.length'),count);
  a.record('2026-11-17',200);assert.equal(a.state('2026-11-17').status,'normal');assert.equal(a.state('2026-11-17').next_due_date,'2026-11-24');
  assert.equal(a.run('transactions.at(-1).auto_note'),'');
});

test('returning receipt ends the gap regardless of amount and historical installment credits do not control status',()=>{
  const a=overdueApp();a.record('2026-12-05',100);
  assert.equal(a.state('2026-12-05').overdue_installments,0);assert.equal(a.state('2026-12-05').principal_remaining,900);
  assert.equal(a.state('2026-12-05').next_due_date,'2026-12-08');
  assert.equal(a.run('transactions.at(-1).auto_note'),'ขาดส่ง 18 วัน (3 งวด)');
  a.record('2026-12-05',50,0,'partial; not clearing an installment');
  assert.equal(a.state('2026-12-05').overdue_installments,0);assert.equal(a.state('2026-12-05').principal_remaining,850);
  a.record('2026-12-05',400,2,'clear two unpaid periods');
  assert.equal(a.state('2026-12-05').status,'normal');assert.equal(a.state('2026-12-05').next_due_date,'2026-12-08');
  assert.equal(a.state('2026-12-05').principal_remaining,450);
  assert.equal(a.run("transactionSum('payment',t=>t.contract_id==='C200')"),550);
});

test('no catch-up action exists and a normal payment restores status without accumulating minimums',()=>{
  const a=overdueApp();a.run("todayBangkok=()=> '2026-12-05';renderTransactionSummary=()=>{}");
  a.context.openQuickPayment('2700','C200');a.node('paymentDate').value='2026-12-05';
  const count=a.run('transactions.length');
  assert.equal(typeof a.context.clearOverduePayment,'undefined');
  assert.doesNotMatch(a.node('quickPaymentAmounts').innerHTML,/เคลียร์|data-quick-action="overdue"/);
  a.node('paymentAmount').value='100';assert.equal(a.run('transactions.length'),count);
  a.node('paymentMethod').value='cash';a.save();
  assert.equal(a.state('2026-12-05').status,'normal');assert.equal(a.run('transactions.length'),count+1);
  assert.equal(a.run('transactions.at(-1).overdue_snapshot.overdue_days'),18);
  assert.equal(a.state('2026-12-05').overdue_principal,0);
  assert.equal(a.state('2026-12-05').principal_remaining,900);
});

test('manual period override requires a reason, and fractional or negative counts do not change ledger',()=>{
  const a=overdueApp();a.run("todayBangkok=()=> '2026-12-05';renderTransactionSummary=()=>{}");a.context.openQuickPayment('2700','C200');a.node('paymentAmount').value='100';a.node('paymentMethod').value='cash';
  const before=a.run('JSON.stringify(transactions)');
  for(const count of ['0','-1','1.5']){a.node('paymentInstallmentCount').value=count;a.save();assert.equal(a.run('JSON.stringify(transactions)'),before);}
  a.node('paymentInstallmentCount').value='0';a.node('paymentInstallmentReason').value='not clearing a period';a.save();
  assert.equal(a.run('transactions.at(-1).installment_count'),0);assert.equal(a.state('2026-12-05').next_due_date,'2026-12-08');
});

test('automatic remarks stay fixed as clock advances and replay correctly after backdate edit or deletion',()=>{
  const a=overdueApp();a.record('2026-12-05',200);const late=a.run('transactions.at(-1).id');
  a.run("todayBangkok=()=> '2027-01-01';refreshContractTotals()");
  assert.equal(a.run(`transactions.find(t=>t.id==='${late}').overdue_snapshot.overdue_days`),18);
  a.record('2026-11-17',200);assert.equal(a.run(`transactions.find(t=>t.id==='${late}').overdue_snapshot.overdue_days`),11);
  const early=a.run('transactions.at(-1).id');a.edit(early,{paymentDate:'2026-12-06'});a.save();
  assert.equal(a.run(`transactions.find(t=>t.id==='${late}').overdue_snapshot.overdue_days`),18);
  a.remove(late);assert.equal(a.state('2026-12-05').credits,0);
  assert.equal(a.run("transactions.filter(t=>t.contract_id==='C200').length"),1);
});

test('payoff stops delinquency and month-end dates retain contract day after February',()=>{
  const a=overdueApp({start_date:'2026-01-01',frequency:'monthly',due_day:31});
  assert.equal(a.state('2026-02-01').overdue_days,1);
  a.record('2026-02-01',200);assert.equal(a.state('2026-02-01').next_due_date,'2026-02-28');
  a.record('2026-03-01',200);assert.equal(a.state('2026-03-01').next_due_date,'2026-03-31');
  a.record('2026-03-02',600);assert.equal(a.state('2027-01-01').status,'closed');assert.equal(a.state('2027-01-01').overdue_days,0);
});

test('regular simple interest changes principal base on receipt date and repeated calculation is idempotent',()=>{
  const a=overdueApp({start_date:'2026-11-01',frequency:'daily',due_day:null});
  a.policy({kind:'regular',basis:'remaining_principal',effective_date:'2026-11-01'});
  a.record('2026-11-06',500);
  const before=a.run('JSON.stringify(transactions)'),account=a.run("calculateInterestAccount(overdueTestContract,'2026-11-11')");
  assert.equal(account.accrued,60);assert.equal(account.outstanding,0);assert.equal(account.preview_outstanding,60);
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-11-11').accrued"),60);
  assert.equal(a.run('JSON.stringify(transactions)'),before);assert.equal(a.run('transactions.at(-1).interest_amount'),0);
});

test('gap-only preview uses remaining principal, stops at return and starts a separate anchored gap',()=>{
  const a=overdueApp();a.policy();
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-11-18').accrued"),10);
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-11-19').accrued"),20);
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-11-26').accrued"),90);
  a.record('2026-11-20',100);
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-11-26').accrued"),48);
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-11-26').current_gap_interest"),18);
  assert.ok(a.run("calculateInterestAccount(overdueTestContract,'2026-11-26').segments.every(s=>[1000,900].includes(s.principal_base)&&!s.collectible)"));
});

test('rate snapshots preserve old contracts, use effective dates and support every period',()=>{
  const a=overdueApp({start_date:'2026-11-01'});
  const original=a.run('JSON.stringify(contracts[0].interest_policy_history)');
  a.run("Object.assign(interestSettings,{rate:9,period:'yearly',enabled:true});interestSettings.history.push(interestPolicySnapshot(interestSettings))");
  assert.equal(a.run('JSON.stringify(contracts[0].interest_policy_history)'),original);
  a.policy({kind:'regular',effective_date:'2026-11-01',basis:'remaining_principal'});a.policy({kind:'regular',effective_date:'2026-11-06',rate:2,basis:'remaining_principal'});
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-11-11').accrued"),130);
  assert.equal(a.run("ratePeriodDays('2026-11-01','daily')"),1);assert.equal(a.run("ratePeriodDays('2026-11-01','weekly')"),7);
  assert.equal(a.run("ratePeriodDays('2028-02-01','monthly')"),29);assert.equal(a.run("ratePeriodDays('2028-02-01','yearly')"),366);
});

test('gap simulation remains preview-only even when imported policy flags request collection',()=>{
  const a=overdueApp({start_date:'2026-11-01'});
  a.policy({kind:'regular',effective_date:'2026-11-01',collection_enabled:true,legal_confirmed:true});
  const account=a.run("calculateInterestAccount(overdueTestContract,'2026-11-11')");
  assert.ok(account.accrued>0);assert.equal(account.outstanding,0);assert.equal(account.collection_enabled,false);
  assert.throws(()=>a.run("recordContractTransaction(overdueTestContract,'payment','2026-11-11',1050,'cash','')"));
  a.record('2026-11-11',200);assert.equal(a.run('transactions.at(-1).interest_amount'),0);
  assert.equal(a.run("getContractPaid('C200')"),200);assert.equal(a.state('2026-11-11').principal_remaining,800);
  assert.throws(()=>a.run("recordContractTransaction(overdueTestContract,'interest_waiver','2026-11-11',1,null,'waiver')"));
});
test('summary and history show actual payment metadata and no rows for missed calendar dates',()=>{
  const a=overdueApp();a.record('2026-12-05',600,3,'clear arrears');
  const id=a.run('transactions.at(-1).id'),summary=a.context.recordedTransactionSummaryData(id);
  assert.ok(summary.rows.some(row=>row.note.includes('ขาดส่ง 18 วัน (3 งวด)')));
  assert.equal(summary.rows[0].principal,600);
  assert.equal(summary.rows.length,1);assert.match(a.run("paymentHistoryMarkup('2700')"),/ขาดส่ง 18 วัน/);
  assert.equal(a.run("transactions.filter(t=>t.contract_id==='C200').length"),1);
  assert.match(a.run("paymentHistoryMarkup('2700')"),/data-display-detail=/);assert.match(a.run("transactionSummaryData('C200').rows[0].note"),/staff note/);
});

test('editing the first of same-day receipts previews only earlier events',()=>{
  const a=overdueApp();a.record('2026-12-05',100);const first=a.run('transactions.at(-1).id');
  a.run("recordContractTransaction(overdueTestContract,'payment','2026-12-05',100,'cash','','11:00');refreshContractTotals()");
  assert.equal(a.run('transactions.at(-1).overdue_snapshot.overdue_days'),0);
  a.context.openEditTransaction(first);a.context.updatePaymentOverdue();
  assert.equal(a.run('paymentOverdueState().state.overdue_days'),18);
  assert.equal(a.run('paymentOverdueState().state.overdue_installments'),3);
});

test('interest segment rounding reconciles to accrued total and records no duplicate days per policy',()=>{
  const a=overdueApp({start_date:'2026-11-01',frequency:'daily',due_day:null});
  a.policy({kind:'regular',effective_date:'2026-11-01',rate:0.3333,period:'yearly'});
  a.policy({effective_date:'2026-11-01',rate:0.4444,period:'yearly'});
  const account=a.run("calculateInterestAccount(overdueTestContract,'2026-12-05')");
  assert.equal(Math.round(account.segments.reduce((sum,s)=>sum+s.interest,0)*100),Math.round(account.accrued*100));
  const dates=new Set();for(const segment of account.segments){let day=segment.start;while(day<segment.end){const key=segment.policy_id+'|'+day;assert.ok(!dates.has(key));dates.add(key);day=a.context.shiftCalendarDay(day,1);}}
});

test('historical real interest is preserved, edits require review and note-only edits keep snapshots with audit',()=>{
  const a=overdueApp();a.record('2026-11-20',200);const id=a.run('transactions.at(-1).id');
  a.run("Object.assign(transactions.at(-1),{amount:250,interest_amount:50,principal_amount:200});refreshContractTotals()");
  const original=a.run('JSON.stringify(transactions.at(-1).interest_snapshot_at_save)'),before=a.run('JSON.stringify(transactions)');
  a.edit(id,{paymentAmount:300});a.save();assert.match(a.node('paymentError').textContent,/ตรวจสอบ/);
  assert.equal(a.run('JSON.stringify(transactions)'),before);
  a.edit(id,{paymentNote:'reviewed note'});a.save();
  assert.equal(a.run('transactions.at(-1).interest_amount'),50);assert.equal(a.run('transactions.at(-1).amount'),250);
  assert.equal(a.run('JSON.stringify(transactions.at(-1).interest_snapshot_at_save)'),original);
  assert.equal(a.run('transactionAuditTrail.at(-1).action'),'edit');
  assert.equal(a.run("getContractPaid('C200')"),200);
});
test('settings add immutable rate history while preserving contract snapshots and collection lock',()=>{
  const a=app(),before=a.run('JSON.stringify(contracts.map(c=>c.interest_policy_history))');
  for(const [id,value] of Object.entries({interestPolicyTarget:'defaults',interestEnabled:'on',interestRate:'1.25',interestPeriod:'monthly',interestKind:'default',interestEffectiveDate:'2026-11-10',interestAllocationOrder:'interest_first'}))a.node(id).value=value;
  a.context.saveInterestPolicy({preventDefault(){}});
  assert.equal(a.run('interestSettings.history.length'),2);assert.equal(a.run('interestSettings.history.at(-1).rate'),1.25);
  assert.equal(a.run('interestSettings.history.at(-1).collection_enabled'),false);
  assert.equal(a.run('JSON.stringify(contracts.map(c=>c.interest_policy_history))'),before);
  a.run("let fresh={...contracts[0],id:'C300',start_date:'2026-11-10',interest_policy_history:undefined};initializeContractInterest(fresh)");
  assert.equal(a.run("activeInterestPolicy(fresh,'2026-12-05','default').enabled"),true);
  assert.equal(a.run("activeInterestPolicy(fresh,'2026-12-05','default').rate"),1.25);
});

test('smart amounts rank frequency first and break ties by latest payment date/time, not insertion order',()=>{
  const a=quickHistoryApp([
    {amount:750,transaction_date:'2026-12-01'},
    {amount:650,transaction_date:'2026-12-02'},
    {amount:750,transaction_date:'2026-12-04'},
    {amount:650,transaction_date:'2026-12-03'},
    {amount:200,transaction_date:'2026-12-05',transaction_time:'09:00'},
    {amount:300,transaction_date:'2026-12-05',transaction_time:'10:00'}
  ]);
  assert.equal(a.run('smartQuickAmountHistory(overdueTestContract).join()'),'75000,65000,30000,20000');
  assert.equal(a.run('smartQuickAmounts(smartQuickAmountHistory(overdueTestContract),10000).join()'),'750,650,300');
});

test('smart amounts inspect the latest 30 eligible receipts and never mix another contract',()=>{
  const entries=[...Array(20).fill(750),...Array(15).fill(300),...Array(15).fill(400),
    ...Array.from({length:35},()=>({transaction_type:'discount',amount:1}))];
  const a=quickHistoryApp(entries);
  assert.equal(a.run('smartQuickAmountHistory(overdueTestContract).join()'),'40000,30000');
  assert.equal(a.run('smartQuickAmounts(smartQuickAmountHistory(overdueTestContract),10000).join()'),'400,300,200');
  assert.equal(a.run("smartQuickAmountHistory(contracts.find(c=>c.id==='C001')).join()"),'50000,30000,20000,1590000');
});

test('smart history excludes discounts, interest-only and waiver entries, and principal payoff receipts',()=>{
  const a=quickHistoryApp([200,200,{transaction_type:'discount',amount:100},
    {amount:300,interest_amount:300},{transaction_type:'interest_waiver',amount:45},
    {amount:550,interest_amount:50},250],{sale_price:1250});
  const before=a.run('JSON.stringify([contracts,transactions])');
  assert.equal(a.run('smartQuickAmountHistory(overdueTestContract).join()'),'20000,50000');
  assert.equal(a.run('JSON.stringify([contracts,transactions])'),before);
});

test('smart suggestions use cents, fill defaults uniquely and never show amounts above the current allowance',()=>{
  const a=quickHistoryApp([0.1,0.10,0.2]);
  assert.equal(a.run('smartQuickAmountHistory(overdueTestContract).join()'),'10,20');
  assert.equal(a.run('smartQuickAmounts(smartQuickAmountHistory(overdueTestContract),0.15).join()'),'0.1');
  assert.equal(a.run('smartQuickAmounts([50000],1000).join()'),'500,200,1000');
  assert.equal(a.run('smartQuickAmounts([50000],600).join()'),'500,200');
  assert.equal(a.run('smartQuickAmounts([],0).length'),0);
  assert.equal(a.run('smartQuickAmounts([500000,400000,300000,30000,20000],1000).join()'),'300,200,500');
});

test('quick history is cached per contract and mutations invalidate only the related contract',()=>{
  const a=app();a.run("smartQuickAmountHistory(contracts[0]);smartQuickAmountHistory(contracts[1]);const unrelatedQuickCache=quickAmountHistoryCache.get('C009')");
  a.run("recordContractTransaction(contracts[0],'payment','2026-12-05',700,'cash','')");
  assert.equal(a.run("quickAmountHistoryCache.has('C001')"),false);
  assert.equal(a.run("quickAmountHistoryCache.get('C009')===unrelatedQuickCache"),true);
  a.run('smartQuickAmountHistory(contracts[0])');
  a.edit('PAY001',{paymentAmount:600});a.save();
  assert.equal(a.run("quickAmountHistoryCache.has('C001')"),false);
  assert.equal(a.run("quickAmountHistoryCache.get('C009')===unrelatedQuickCache"),true);
  a.run('smartQuickAmountHistory(contracts[0])');a.remove('PAY001');
  assert.equal(a.run("quickAmountHistoryCache.has('C001')"),false);
  assert.equal(a.run("quickAmountHistoryCache.get('C009')===unrelatedQuickCache"),true);
});

test('history analysis runs on popup/contract selection, never on amount/date/type changes or customer rendering',()=>{
  const a=quickHistoryApp([350,350,600]);
  a.context.openQuickPayment('2700','C200');
  assert.equal(a.run("quickAmountHistoryCache.has('C200')"),true);
  assert.match(a.node('quickPaymentAmounts').innerHTML,/data-smart-quick-amount data-quick-amount="350"/);
  assert.match(a.node('quickPaymentAmounts').innerHTML,/data-quick-action="minimum"/);
  assert.match(a.node('quickPaymentAmounts').innerHTML,/data-quick-action="payoff"/);
  const before=a.run('JSON.stringify(transactions)');a.context.invalidateQuickAmountHistory('C200');
  a.node('paymentAmount').value='100';a.context.updateQuickPaymentAmount();
  a.node('paymentDate').value='2026-12-06';a.context.updatePaymentOverdue();
  a.node('transactionType').value='discount';a.context.switchTransactionType();
  a.node('transactionType').value='payment';a.context.switchTransactionType();
  a.run('originalRenderCustomerRows()');
  assert.equal(a.run("quickAmountHistoryCache.has('C200')"),false);
  assert.equal(a.run('JSON.stringify(transactions)'),before);
  a.context.fillPaymentContract();assert.equal(a.run("quickAmountHistoryCache.has('C200')"),true);
});

test('overdue popup follows selected date without creating transactions or charging pending interest',()=>{
  const a=overdueApp();a.run("todayBangkok=()=> '2026-12-05'");
  a.context.openQuickPayment('2700','C200');const before=a.run('JSON.stringify(transactions)');
  assert.equal(a.node('paymentOverdueCard').hidden,false);
  assert.match(a.node('paymentOverdueCard').innerHTML,/payment-missed-days">18 /);
  assert.match(a.node('paymentOverdueCard').innerHTML,/17\/11\/2026/);
  assert.match(a.node('paymentOverdueCard').innerHTML,/รอยืนยันเงื่อนไข/);
  assert.equal(a.node('paymentAutoRemark').textContent,'ขาดส่ง 18 วัน (3 งวด)');
  assert.equal(a.node('quickPaymentStatus').hidden,true);
  assert.doesNotMatch(a.node('quickPaymentAmounts').innerHTML,/data-quick-action="overdue"/);
  assert.equal(Number(a.node('paymentAmount').max),1000);
  a.node('paymentAmount').value='100';a.context.updateQuickPaymentAmount();
  assert.equal(a.node('paymentAllocationPreview').hidden,true);
  assert.equal(a.node('quickPaymentAfter').textContent,'฿900');
  a.node('paymentDate').value='2026-11-16';a.context.updatePaymentOverdue();
  assert.equal(a.node('paymentOverdueCard').hidden,true);
  assert.equal(a.node('paymentAutoRemark').hidden,true);
  assert.equal(a.node('quickPaymentStatus').textContent,'กำลังผ่อน');
  assert.doesNotMatch(a.node('quickPaymentAmounts').innerHTML,/data-quick-action="overdue"/);
  assert.equal(a.run('JSON.stringify(transactions)'),before);
});

test('normal returning payment saves automatic and staff remarks separately without catch-up state',()=>{
  const a=overdueApp();a.run("todayBangkok=()=> '2026-12-05';renderTransactionSummary=()=>{}");
  a.context.openQuickPayment('2700','C200');a.node('paymentAmount').value='100';a.context.updateQuickPaymentAmount();
  a.node('paymentMethod').value='cash';a.node('paymentNote').value='staff follow-up';a.save();
  assert.equal(a.run('transactions.at(-1).auto_note'),'ขาดส่ง 18 วัน (3 งวด)');
  assert.equal(a.run('transactions.at(-1).note'),'staff follow-up');
  assert.equal(a.state('2026-12-05').status,'normal');
  assert.equal(a.node('quickPaymentReceipt').innerHTML,'');
  assert.match(a.run('quickPaymentState.data.rows.at(-1).note'),/staff follow-up/);
  assert.match(a.run('quickPaymentState.data.rows.at(-1).note'),/ขาดส่ง 18 วัน/);
  assert.equal(a.node('quickPaymentSummary').hidden,false);
});
test('popup reuses cash-only progress and hides preview-only allocation from the compact footer',()=>{
  const a=overdueApp();a.run("todayBangkok=()=> '2026-12-05'");
  a.record('2026-11-17',100);
  a.run("recordContractTransaction(overdueTestContract,'discount','2026-11-18',100,null,'discount');refreshContractTotals()");
  a.context.openQuickPayment('2700','C200');
  assert.match(a.node('quickPaymentCard').innerHTML,/aria-valuenow="20.0"/);
  a.policy({rate:1,period:'yearly',collection_enabled:true,legal_confirmed:true});
  a.node('paymentAmount').value='100';a.context.updateQuickPaymentAmount();
  assert.equal(a.node('paymentAllocationPreview').hidden,true);
  assert.match(a.node('paymentAllocationPreview').innerHTML,/ดอกเบี้ยที่เรียกเก็บได้/);
  assert.doesNotMatch(a.node('paymentOverdueCard').innerHTML,/รอยืนยันเงื่อนไข/);
  assert.equal(a.run('transactions.filter(t=>t.contract_id==="C200").length'),2);
});

function dailyGapApp(){return overdueApp({start_date:'2026-11-30',frequency:'daily',due_day:null,sale_price:100000});}
test('daily payment gaps form separate periods and returning payments restore normal status',()=>{
  const a=dailyGapApp();a.record('2026-12-01',200);
  for(let day=7;day<=16;day++)a.record('2026-12-'+String(day).padStart(2,'0'),200);
  a.record('2026-12-19',200);
  const gap=a.run("paymentGapState(overdueTestContract,'2026-12-19')");
  assert.deepEqual(Array.from(gap.periods,p=>p.missedDays),[5,2]);
  assert.equal(gap.totalMissedDays,7);assert.equal(gap.totalMissedInstallments,7);assert.equal(gap.overduePeriodCount,2);
  assert.equal(gap.currentMissedDays,0);assert.equal(gap.lastPaymentDate,'2026-12-19');assert.equal(gap.nextScheduledDueDate,'2026-12-20');
  assert.equal(a.run('transactions.at(-1).auto_note'),'ขาดส่ง 2 วัน');
  assert.equal(a.run("transactions.find(t=>t.contract_id==='C200'&&t.transaction_date==='2026-12-08').auto_note"),'');
  assert.equal(a.state('2026-12-19').status,'normal');assert.equal(a.state('2026-12-19').overdue_principal,0);
});
test('gap recalculation splits backdated periods and replays following receipts after edit/delete with audit',()=>{
  const a=dailyGapApp();a.record('2026-12-01',200);a.record('2026-12-07',200);const late=a.run('transactions.at(-1).id');
  a.record('2026-12-04',200);const middle=a.run('transactions.at(-1).id');
  assert.equal(a.run(`transactions.find(t=>t.id==='${late}').auto_note`),'ขาดส่ง 2 วัน');
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-07').totalMissedDays"),4);
  a.edit(middle,{paymentDate:'2026-12-05'});a.save();
  assert.equal(a.run(`transactions.find(t=>t.id==='${late}').auto_note`),'ขาดส่ง 1 วัน');
  assert.equal(a.run("transactionAuditTrail.at(-1).before.transaction_date"),'2026-12-04');
  assert.equal(a.run("transactionAuditTrail.at(-1).after.transaction_date"),'2026-12-05');
  a.remove(middle);assert.equal(a.run(`transactions.find(t=>t.id==='${late}').auto_note`),'ขาดส่ง 5 วัน');
  assert.equal(a.run('transactionAuditTrail.at(-1).action'),'delete');
  assert.equal(a.run("transactions.filter(t=>t.contract_id==='C200').length"),2);
});
test('same-day payments and non-principal transactions never duplicate or terminate payment gaps',()=>{
  const a=dailyGapApp();a.record('2026-12-01',200);
  a.run("recordContractTransaction(overdueTestContract,'discount','2026-12-04',100,null,'discount');refreshContractTotals()");
  a.record('2026-12-07',100);a.record('2026-12-07',100);
  assert.equal(a.run('transactions.at(-1).auto_note'),'');
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-07').overduePeriodCount"),1);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-07').totalMissedDays"),5);
  a.run("transactions.push({id:'GAPINT',contract_id:'C200',transaction_type:'payment',transaction_date:'2026-12-09',amount:10,interest_amount:10})");
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-10').currentMissedDays"),2);
});
test('daily dates count expired days, not today or return date; no receipts and prepayments retain calendar',()=>{
  const a=dailyGapApp();
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-01').currentMissedDays"),0);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-02').currentMissedDays"),1);
  a.record('2026-11-30',200);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-01').currentMissedDays"),0);
  a.record('2026-12-01',200);a.record('2026-12-02',200);a.record('2026-12-03',200);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-04').totalMissedDays"),0);
});
test('weekly and monthly gap periods use anchored due dates including month-end and leap-year',()=>{
  const weekly=overdueApp();weekly.record('2026-12-05',200);
  assert.equal(weekly.run('transactions.at(-1).payment_gap.missedDays'),18);
  assert.equal(weekly.run('transactions.at(-1).payment_gap.missedInstallments'),3);
  const monthly=overdueApp({start_date:'2028-01-01',frequency:'monthly',due_day:31,sale_price:10000});
  monthly.record('2028-01-31',200);monthly.record('2028-03-02',200);
  assert.equal(monthly.run('transactions.at(-1).payment_gap.firstMissedDueDate'),'2028-02-29');
  assert.equal(monthly.run('transactions.at(-1).payment_gap.missedDays'),2);
  assert.equal(monthly.run('transactions.at(-1).payment_gap.missedInstallments'),1);
  assert.equal(monthly.run("paymentGapState(overdueTestContract,'2028-03-02').nextScheduledDueDate"),'2028-03-31');
});
test('gap cache is contract-specific, refreshes by date and mutation, and payoff stops current gaps',()=>{
  const a=dailyGapApp();a.record('2026-12-01',200);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-07')===paymentGapState(overdueTestContract,'2026-12-07')"),true);
  const before=a.run('JSON.stringify(transactions)');a.run("paymentGapState(contracts[0],'2026-12-07')");
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-08').currentMissedDays"),6);
  assert.equal(a.run('JSON.stringify(transactions)'),before);
  a.record('2026-12-07',99800);
  const gap=a.run("paymentGapState(overdueTestContract,'2026-12-20')");assert.equal(gap.currentMissedDays,0);assert.equal(gap.nextScheduledDueDate,null);
  assert.equal(gap.totalMissedDays,5);
});
test('gap close restores normal status; transaction summary uses only its own gap',()=>{
  const a=dailyGapApp();a.policy({rate:1,period:'yearly'});
  a.record('2026-12-01',200);a.record('2026-12-07',200);const firstLate=a.run('transactions.at(-1).id');
  const amount=a.state('2026-12-07').overdue_principal;
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-07').currentMissedDays"),0);assert.equal(amount,0);
  assert.ok(a.run("calculateInterestAccount(overdueTestContract,'2026-12-09').preview_outstanding")>0);
  a.record('2026-12-08',200);assert.equal(a.run('transactions.at(-1).auto_note'),'');
  const summary=a.run(`recordedTransactionSummaryData('${firstLate}')`);
  assert.ok(summary.rows.some(row=>row.note.includes('ขาดส่ง 5 วัน')));
  assert.equal(summary.rows.length,3);
});

test('monthly fixed-30 simulation matches 62.50 example and never adds preview to real receipts',()=>{
  const a=overdueApp({start_date:'2026-11-30',frequency:'daily',due_day:null,sale_price:30200});
  a.policy({rate:1.25,period:'monthly',day_count:'fixed_30',effective_date:'2026-11-30'});
  a.record('2026-12-01',200);
  const preview=a.run("calculateInterestAccount(overdueTestContract,'2026-12-07')");
  assert.equal(preview.current_gap_interest,62.5);assert.equal(preview.accrued,62.5);assert.equal(preview.outstanding,0);
  assert.ok(preview.segments.every(s=>s.principal_base===30000&&s.period_days===30&&!s.collectible));
  a.record('2026-12-07',200);
  assert.equal(a.run('transactions.at(-1).amount'),200);assert.equal(a.run('transactions.at(-1).interest_amount'),0);
  assert.equal(a.run('transactions.at(-1).principal_amount'),200);
  assert.equal(a.run('transactions.at(-1).principal_balance_before'),30000);
  assert.equal(a.run('transactions.at(-1).principal_remaining_after'),29800);
  assert.equal(a.run('transactions.at(-1).interest_snapshot_at_save.current_gap_interest'),62.5);
  assert.equal(a.state('2026-12-07').status,'normal');assert.equal(a.state('2026-12-07').overdue_principal,0);
});
test('separate five-day and two-day gaps use new principal bases and do not reuse prior-period interest',()=>{
  const a=overdueApp({start_date:'2026-11-30',frequency:'daily',due_day:null,sale_price:30200});
  a.policy({rate:1.25,period:'monthly',day_count:'fixed_30',effective_date:'2026-11-30'});a.record('2026-12-01',200);
  for(let day=7;day<=16;day++)a.record('2026-12-'+String(day).padStart(2,'0'),200);
  const preview=a.run("calculateInterestAccount(overdueTestContract,'2026-12-19')");
  assert.equal(preview.current_gap_interest,23.33);assert.equal(preview.accrued,85.83);
  a.record('2026-12-19',200);assert.equal(a.run('transactions.at(-1).auto_note'),'ขาดส่ง 2 วัน');
  assert.equal(a.run('transactions.at(-1).interest_snapshot_at_save.current_gap_interest'),23.33);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-19').totalMissedDays"),7);
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-12-19').current_gap_interest"),0);
  const before=a.run('JSON.stringify(transactions)');a.run("calculateInterestAccount(overdueTestContract,'2026-12-19')");assert.equal(a.run('JSON.stringify(transactions)'),before);
});
test('effective policy and discount split preview segments without compound interest or duplicate day charges',()=>{
  const a=overdueApp({start_date:'2026-11-30',frequency:'daily',due_day:null,sale_price:30200});
  a.policy({rate:1.25,period:'monthly',day_count:'fixed_30',effective_date:'2026-11-30'});a.record('2026-12-01',200);
  a.policy({rate:2.5,period:'monthly',day_count:'fixed_30',effective_date:'2026-12-04'});
  a.run("recordContractTransaction(overdueTestContract,'discount','2026-12-04',6000,null,'discount');refreshContractTotals()");
  const preview=a.run("calculateInterestAccount(overdueTestContract,'2026-12-07')");assert.equal(preview.current_gap_interest,85);
  assert.deepEqual(Array.from(preview.segments,s=>[s.principal_base,s.rate,s.days]),[[30000,1.25,2],[24000,2.5,3]]);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-07').currentMissedDays"),5);
});
test('backdated gap replay changes previews and following remarks while keeping saved interest snapshots intact',()=>{
  const a=overdueApp({start_date:'2026-11-30',frequency:'daily',due_day:null,sale_price:30200});
  a.policy({rate:1.25,period:'monthly',day_count:'fixed_30',effective_date:'2026-11-30'});
  a.record('2026-12-01',200);a.record('2026-12-07',200);const id=a.run('transactions.at(-1).id');
  const saved=a.run('JSON.stringify(transactions.at(-1).interest_snapshot_at_save)');
  a.record('2026-12-04',200);
  assert.equal(a.run(`transactions.find(t=>t.id==='${id}').auto_note`),'ขาดส่ง 2 วัน');
  assert.equal(a.run(`JSON.stringify(transactions.find(t=>t.id==='${id}').interest_snapshot_at_save)`),saved);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-07').totalMissedDays"),4);
  assert.equal(a.run('transactionAuditTrail.at(-1).action'),'create');
});
test('popup shows gap-only preview and principal total, hiding the entire overdue card after return',()=>{
  const a=overdueApp({start_date:'2026-11-30',frequency:'daily',due_day:null,sale_price:30200});
  a.policy({rate:1.25,period:'monthly',day_count:'fixed_30',effective_date:'2026-11-30'});a.record('2026-12-01',200);
  a.run("todayBangkok=()=> '2026-12-07';renderTransactionSummary=()=>{}");a.context.openQuickPayment('2700','C200');
  a.node('paymentAmount').value='200';a.context.updateQuickPaymentAmount();
  assert.match(a.node('paymentOverdueCard').innerHTML,/62.5.*จำลอง/);
  assert.doesNotMatch(a.node('paymentOverdueCard').innerHTML,/ยอดค้าง|เคลียร์/);
  assert.match(a.node('paymentAllocationPreview').innerHTML,/ยอดรับเงินจริงรวม/);assert.match(a.node('paymentAllocationPreview').innerHTML,/฿200/);
  assert.equal(a.node('quickPaymentAfter').textContent,'฿29,800');a.node('paymentMethod').value='cash';a.save();
  a.context.openQuickPayment('2700','C200');assert.equal(a.node('paymentOverdueCard').hidden,true);assert.equal(a.node('paymentAutoRemark').hidden,true);
  assert.doesNotMatch(a.node('quickPaymentAmounts').innerHTML,/เคลียร์/);
});
test('historical actual interest preserves allocations in display DTO while history shows gross cash',()=>{
  const a=overdueApp();a.record('2026-12-05',200);
  a.run("Object.assign(transactions.at(-1),{amount:250,interest_amount:50});refreshContractTotals()");
  const row=a.run("transactionSummaryData('C200').rows[0]");assert.equal(row.principal,200);assert.equal(row.interest,50);assert.equal(row.amount,'250');
  assert.match(a.run("paymentHistoryTable('testRows')"),/ส่งยอด.*หนี้คงเหลือ.*ช่องทาง.*จัดการ/);
  assert.match(a.run("paymentHistoryMarkup('2700')"),/<td>250<\/td>/);
});

test('closing discount stops future preview while retaining the elapsed gap without a synthetic returning receipt',()=>{
  const a=overdueApp({start_date:'2026-11-30',frequency:'daily',due_day:null,sale_price:30200});
  a.policy({rate:1.25,period:'monthly',day_count:'fixed_30',effective_date:'2026-11-30'});a.record('2026-12-01',200);
  a.run("recordContractTransaction(overdueTestContract,'discount','2026-12-06',30000,null,'closing discount');refreshContractTotals()");
  assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-12-20').accrued"),50);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-20').currentMissedDays"),0);
  assert.equal(a.run("paymentGapState(overdueTestContract,'2026-12-20').totalMissedDays"),4);
  assert.equal(a.state('2026-12-20').status,'closed');assert.equal(a.run('transactions.at(-1).auto_note'),'');
  assert.equal(a.run("transactions.filter(t=>t.contract_id==='C200').length"),2);
});

test('statement uses nine customer header lines and retains note metadata outside the rendered columns',()=>{
  const a=overdueApp();a.record('2026-12-05',200);
  const id=a.run('transactions.at(-1).id'),data=a.context.recordedTransactionSummaryData(id);
  assert.equal(data.lines.length,9);
  assert.match(data.lines[0],/^ชื่อ นามสกุล : Overdue test ☑ รหัส 2700$/);
  assert.match(data.lines[1],/อายุ :.*เปิดผ่อน 10\/11\/2026/);
  assert.match(data.lines[5],/^ความจุ :/);assert.match(data.lines[8],/^เลือกการส่งยอด :.*ขั้นต่ำ 200 บาท/);
  assert.ok(data.lines.every(line=>!line.includes('My Installment Shop')&&!line.includes(id)&&!line.includes('ชำระสะสม')));
  assert.equal(data.rows.length,1);assert.match(data.rows[0].note,/ขาดส่ง 18 วัน/);
  assert.equal(data.receipt.transactionId,id); // Keep metadata without rendering a second receipt card.
  a.run("Object.assign(transactions.at(-1),{amount:250,interest_amount:50});refreshContractTotals()");
  const historical=a.context.transactionSummaryData('C200');
  assert.equal(historical.rows[0].amount,'250');assert.match(historical.rows[0].note,/ดอกเบี้ยรับจริง 50 บาท/);
  assert.ok(historical.lines.every(line=>!line.includes('จำลอง')));
});

test('compact canvas limits to the latest 15 full-ledger balances with single-line timestamps and numeric amounts',()=>{
  const a=overdueApp({sale_price:100000});
  a.run("for(let i=0;i<250;i++)transactions.push({id:'DOC'+String(i).padStart(4,'0'),contract_id:'C200',customer_id:'2700',transaction_type:'payment',transaction_date:'2026-12-01',transaction_time:'10:00',amount:i===235?12:10,interest_amount:i===235?2:0,payment_method:'mock',channel:'M'+String(i).padStart(4,'0'),note:'PRIVATE'+String(i)})");
  const canvases=[];
  a.context.document.createElement=tag=>{
    assert.equal(tag,'canvas');const drawn=[];
    const ctx={textAlign:'',font:'',measureText:text=>({width:Array.from(String(text)).length*13}),fillRect(){},strokeRect(){},fillText(text,x,y){drawn.push({text,x,y,align:this.textAlign});}};
    const canvas={width:0,height:0,drawn,getContext:()=>ctx};canvases.push(canvas);return canvas;
  };
  const data=a.context.transactionSummaryData('C200'),result=a.context.transactionSummaryCanvases(data);
  assert.equal(result.length,1);assert.equal(data.rows.length,15);assert.equal(data.rows[0].balance,'97,640');assert.equal(data.rows.at(-1).balance,'97,500');
  for(const canvas of result){assert.equal(canvas.width,1080);assert.ok(canvas.height<=6000);assert.ok(canvas.drawn.every(t=>t.text!=='หมายเหตุ'&&!t.text.includes('PRIVATE')));assert.ok(canvas.drawn.some(t=>t.text==='ยอดเหลือ'));assert.ok(canvas.drawn.every(t=>t.text!=='สรุปรายการผ่อนชำระ'));}
  const markers=result.flatMap(canvas=>canvas.drawn.filter(t=>/^M\d{4}$/.test(t.text)).map(t=>t.text));
  assert.equal(markers.length,15);assert.equal(new Set(markers).size,15);assert.equal(markers[0],'M0235');assert.equal(markers.at(-1),'M0249');
  assert.ok(result[0].drawn.some(t=>t.text==='10'&&t.align==='center'));
  assert.ok(result[0].drawn.some(t=>t.text==='M0235'&&t.align==='center'&&t.x===930));
  assert.ok(result[0].drawn.some(t=>t.text==='12'&&t.align==='center'&&t.x===490));
  assert.match(data.rows[0].note,/PRIVATE235/);
  const dates=result[0].drawn.filter(t=>t.text==='01/12/2026 10:00');assert.equal(dates.length,15);assert.equal(dates[0].y,result[0].drawn.find(t=>t.text==='12'&&t.x===490).y);
  assert.ok(result[0].drawn.some(t=>t.text.startsWith('ชื่อ นามสกุล')&&t.align==='center'));
});

test('summary discounts use recorded remarks, preserve actual dates and select after sorting without changing history',()=>{
 const a=overdueApp({sale_price:10000});
 a.run("for(let i=1;i<=20;i++)transactions.push({id:'R'+String(i).padStart(2,'0'),contract_id:'C200',customer_id:'2700',transaction_type:'payment',transaction_date:'2026-12-01',transaction_time:'18:22',amount:100,payment_method:'cash',note:''});transactions.push({id:'R21',contract_id:'C200',transaction_type:'discount',transaction_date:'2026-12-02',transaction_time:'11:00',amount:150,note:'โปรโมชั่นพิเศษ\\nส่วนลดปิดยอด'},{id:'R22',contract_id:'C200',transaction_type:'discount',transaction_date:'2026-12-03',transaction_time:'12:00',amount:50,note:'   '});transactions.reverse()");
 const before=a.run('JSON.stringify(transactions)'),data=a.context.transactionSummaryData('C200');
 assert.equal(data.rows.length,15);assert.equal(data.rows[0].transactionId,'R08');assert.equal(data.rows[0].date,'01/12/2026 18:22');assert.equal(data.rows[0].balance,'9,200');assert.equal(data.rows.at(-1).balance,'7,800');
 assert.equal(data.rows.at(-2).date,'โปรโมชั่นพิเศษ\nส่วนลดปิดยอด');assert.equal(data.rows.at(-2).amount,'150');assert.equal(data.rows.at(-2).method,'-');assert.equal(data.rows.at(-1).date,'ส่วนลด');assert.equal(data.rows.at(-1).amount,'50');assert.equal(data.rows.at(-1).method,'-');
 assert.equal(a.run('JSON.stringify(transactions)'),before);assert.equal(a.run("transactions.find(t=>t.id==='R21').transaction_date"),'2026-12-02');assert.equal(a.run("transactions.filter(t=>t.contract_id==='C200').length"),22);
 a.run('TRANSACTION_SUMMARY_CONFIG.MAX_SUMMARY_ROWS=10');const smaller=a.context.transactionSummaryData('C200');assert.equal(smaller.rows.length,10);assert.equal(smaller.rows[0].transactionId,'R13');assert.equal(smaller.rows.at(-1).balance,'7,800');
});

test('recorded receivables render the eight-row reference without treating display rows as cash',()=>{
 const a=overdueApp({sale_price:5431,interest_accounting_mode:'recorded'});
 a.run(`transactions.push(...[
  {id:'R1',transaction_date:'2026-11-09',transaction_time:'22:31'},
  {id:'R2',transaction_date:'2026-11-13',transaction_time:'09:09',payment_gap:{missedDays:3},interest_records:[{id:'F1',amount_cents:20000}]},
  {id:'R3',transaction_date:'2026-11-14',transaction_time:'16:08'},
  {id:'R4',transaction_date:'2026-11-17',transaction_time:'18:56',payment_gap:{missedDays:2},interest_records:[{id:'F2',amount_cents:13300}]}
 ].map(t=>({contract_id:'C200',customer_id:'2700',transaction_type:'payment',amount:100,interest_amount:0,payment_method:'mock',channel:'หจก',...t})))`);
 const before=a.run('JSON.stringify(transactions)'),data=a.context.transactionSummaryData('C200'),rows=Array.from(data.displayRows);
 assert.deepEqual(rows.map(r=>r.balance),['5,331','5,331','5,531','5,431','5,331','5,331','5,464','5,364']);
 assert.deepEqual(rows.map(r=>r.amount),['100','','-200','100','100','','-133','100']);
 assert.deepEqual(rows.map(r=>r.kind),['payment','overdue','interest','payment','payment','overdue','interest','payment']);
 assert.equal(rows[1].date,'ขาดส่ง 3 วัน');assert.equal(rows[3].date,'13/11/2026 09:09');assert.ok(rows.filter(r=>r.kind==='payment').every(r=>r.method==='หจก'));assert.ok(rows.filter(r=>r.kind!=='payment').every(r=>r.method==='-'));
 assert.equal(a.run("calculateInterestAccount(overdueTestContract,'2026-12-08').outstanding"),333);
 assert.equal(a.run("getContractPaid('C200')"),400);assert.equal(a.run("getContractBalance(overdueTestContract)"),5031);
 assert.equal(a.run('JSON.stringify(transactions)'),before);assert.equal(data.rows.length,4);
 const drawn=[],fills=[];a.context.document.createElement=()=>{const ctx={measureText:s=>({width:Array.from(String(s)).length*10}),fillRect(x,y,w,h){fills.push({x,y,w,h,color:this.fillStyle});},strokeRect(){},fillText(text,x,y){drawn.push({text,x,y,font:this.font,align:this.textAlign});}};return {getContext:()=>ctx};};
 a.context.transactionSummaryCanvases(data);
 const overdue=drawn.find(t=>t.text==='ขาดส่ง 3 วัน');assert.ok(overdue.font.startsWith('600 '));assert.equal(fills.filter(r=>r.color==='#fff0f0').length,8);assert.ok(drawn.some(t=>t.text==='หจก'&&t.align==='center'));assert.ok(drawn.some(t=>t.text==='-200'&&t.align==='center'));
});

test('summary limit counts whole overdue/interest/payment groups after full balance replay',()=>{
 const a=overdueApp({sale_price:10000,interest_accounting_mode:'recorded'});
 a.run("for(let i=1;i<=6;i++)transactions.push({id:'G'+i,contract_id:'C200',transaction_type:'payment',transaction_date:'2026-12-01',transaction_time:'10:00',amount:100,interest_amount:0,payment_method:'cash',payment_gap:{missedDays:i},interest_records:[{id:'F'+i,amount_cents:2000}]})");
 const data=a.context.transactionSummaryData('C200');assert.equal(data.displayRows.length,15);assert.equal(data.rows.length,5);assert.equal(data.rows[0].transactionId,'G2');assert.equal(data.displayRows[0].kind,'overdue');assert.equal(data.displayRows[0].balance,'9,920');assert.equal(data.displayRows.at(-1).balance,'9,520');
 a.run('TRANSACTION_SUMMARY_CONFIG.MAX_SUMMARY_ROWS=10');const smaller=a.context.transactionSummaryData('C200');assert.equal(smaller.displayRows.length,9);assert.equal(smaller.rows[0].transactionId,'G4');assert.equal(smaller.displayRows[0].kind,'overdue');assert.equal(smaller.displayRows.at(-1).kind,'payment');
 assert.equal(a.run("transactions.filter(t=>t.contract_id==='C200').length"),6);
});

test('long Thai discount remarks paginate only when necessary without losing the actual remark',()=>{
 const a=overdueApp({sale_price:10000}),remark='ข้อความโปรโมชั่น'.repeat(1000);
 a.run(`transactions.push({id:'LONG',contract_id:'C200',transaction_type:'discount',transaction_date:'2026-12-01',transaction_time:'10:00',amount:150,note:${JSON.stringify(remark)}})`);
 a.context.document.createElement=()=>{const drawn=[],ctx={measureText:text=>({width:Array.from(String(text)).length*13}),fillRect(){},strokeRect(){},fillText(text,x,y){drawn.push({text,x,y,align:this.textAlign});}};return {width:0,height:0,drawn,getContext:()=>ctx};};
 const data=a.context.transactionSummaryData('C200'),pages=a.context.transactionSummaryCanvases(data);assert.equal(data.rows.length,1);assert.ok(pages.length>1);assert.ok(pages.every(p=>p.height<=6000));assert.equal(pages.flatMap(p=>p.drawn.filter(t=>t.x===50&&t.align==='left').map(t=>t.text)).join(''),remark);
});

test('milestones match the 24900 sale and 7470 principal example exactly',()=>{
  const a=overdueApp({sale_price:24900});a.record('2026-12-01',7470);
  const before=a.run('JSON.stringify([contracts,transactions])'),data=a.run('calculatePaymentMilestones(overdueTestContract)');
  assert.equal(data.sale,24900);assert.equal(data.paid,7470);assert.equal(data.balance,17430);assert.equal(data.progress,30);
  assert.deepEqual(Array.from(data.rows,row=>row.percent),[30,35,40,45,50,55,60]);
  assert.deepEqual(Array.from(data.rows,row=>row.targetAmount),[7470,8715,9960,11205,12450,13695,14940]);
  assert.deepEqual(Array.from(data.rows,row=>row.additionalPayment),[0,1245,2490,3735,4980,6225,7470]);
  assert.deepEqual(Array.from(data.rows,row=>row.targetBalance),[17430,16185,14940,13695,12450,11205,9960]);
  assert.equal(data.rows[0].reached,true);assert.equal(data.rows[1].isNext,true);assert.equal(data.rows.filter(row=>row.isNext).length,1);
  assert.equal(a.run('JSON.stringify([contracts,transactions])'),before);
});

test('milestones include principal discounts, exclude actual interest from progress and respect real discounted balances',()=>{
  const a=overdueApp({sale_price:24900});a.record('2026-12-01',7470);
  a.run("Object.assign(transactions.at(-1),{amount:7970,interest_amount:500});recordContractTransaction(overdueTestContract,'discount','2026-12-02',10000,null,'discount');refreshContractTotals()");
  let data=a.run('calculatePaymentMilestones(overdueTestContract)');
  assert.equal(data.paid,17470);assert.equal(data.progress,17470/24900*100);assert.equal(data.balance,7430);
  assert.equal(data.rows[1].additionalPayment,0);assert.equal(data.rows[1].targetBalance,7430);
  assert.equal(data.rows[6].additionalPayment,0);assert.equal(data.rows[6].attainable,true);assert.equal(data.rows[6].targetBalance,7430);
  a.run("recordContractTransaction(overdueTestContract,'discount','2026-12-03',7430,null,'close');refreshContractTotals()");
  data=a.run('calculatePaymentMilestones(overdueTestContract)');
  assert.equal(data.balance,0);assert.equal(data.rows[0].reached,true);assert.ok(data.rows.slice(1).every(row=>row.reached&&row.attainable&&!row.isNext));
});

test('milestones use cents rounding, validate the shared percentage configuration and handle zero or invalid prices',()=>{
  const a=overdueApp({sale_price:1.01});a.record('2026-12-01',0.1);
  const data=a.run('calculatePaymentMilestones(overdueTestContract,[60,35,35,-1,101,NaN])');
  assert.deepEqual(Array.from(data.rows,row=>row.percent),[35,60]);
  assert.equal(data.rows[0].targetAmount,0.35);assert.equal(data.rows[0].additionalPayment,0.26);assert.equal(data.rows[0].targetBalance,0.65);
  a.run('paymentMilestoneConfig.targets=[25,75]');assert.equal(a.run('calculatePaymentMilestones(overdueTestContract).rows.length'),2);
  for(const price of [0,-10,NaN]){a.run(`overdueTestContract.sale_price=${price}`);const invalid=a.run('calculatePaymentMilestones(overdueTestContract)');assert.equal(invalid.valid,false);assert.equal(invalid.progress,0);assert.equal(invalid.rows.length,0);}
  assert.equal(a.run('calculatePaymentMilestones(null).valid'),false);
});

test('milestones use only the chosen contract snapshot and calculate only on open or selection, never list or card rendering',()=>{
  const a=overdueApp({sale_price:24900});a.record('2026-12-01',7470);
  a.run("contracts.push({...overdueTestContract,id:'C201',sale_price:10000});let milestoneCalls=0;const originalMilestones=calculatePaymentMilestones;calculatePaymentMilestones=(...args)=>{milestoneCalls++;return originalMilestones(...args)};originalRenderCustomerRows();contractCardMarkup(overdueTestContract,true,true)");
  assert.equal(a.run('milestoneCalls'),0);
  a.context.openPaymentMilestone('2700','C200');assert.equal(a.run('milestoneCalls'),1);assert.equal(a.node('milestonePaid').textContent,'฿7,470');assert.equal(a.node('milestoneContractField').hidden,false);
  a.node('milestoneContract').value='C201';a.context.renderPaymentMilestone();assert.equal(a.run('milestoneCalls'),2);assert.equal(a.node('milestonePaid').textContent,'฿0');assert.equal(a.node('milestoneSale').textContent,'฿10,000');
  a.run('products[0].salePrice=999999');assert.equal(a.run('originalMilestones(overdueTestContract).sale'),24900);
});

test('milestones reopen with current totals after add, edit, delete and full cash payoff',()=>{
  const a=overdueApp({sale_price:24900});a.record('2026-12-01',7470);
  a.context.openPaymentMilestone('2700','C200');assert.equal(a.node('milestoneContractField').hidden,true);
  a.record('2026-12-02',1245);const id=a.run('transactions.at(-1).id');a.context.openPaymentMilestone('2700','C200');assert.equal(a.run('calculatePaymentMilestones(overdueTestContract).rows[1].reached'),true);
  a.edit(id,{paymentAmount:500});a.save();a.context.openPaymentMilestone('2700','C200');assert.equal(a.run('calculatePaymentMilestones(overdueTestContract).rows[1].additionalPayment'),745);
  a.remove(id);a.context.openPaymentMilestone('2700','C200');assert.equal(a.run('calculatePaymentMilestones(overdueTestContract).rows[1].additionalPayment'),1245);
  a.record('2026-12-03',17430);const closed=a.run('calculatePaymentMilestones(overdueTestContract)');assert.equal(closed.progress,100);assert.ok(closed.rows.every(row=>row.reached&&row.additionalPayment===0));
});

test('single-line payment note preserves an unchanged legacy multiline note on edit',()=>{
  const a=app();
  // Use an actual line break in the stored ledger, as imported older notes may contain one.
  a.run("transactions.find(t=>t.id==='PAY001').note=['first line','second line'].join(String.fromCharCode(10))");
  a.edit('PAY001',{});
  assert.equal(a.node('paymentNote').value,'first line second line');
  a.save();
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').note"),'first line\nsecond line');
  a.edit('PAY001',{paymentNote:'updated single line'});a.save();
  assert.equal(a.run("transactions.find(t=>t.id==='PAY001').note"),'updated single line');
});

test('customer installment card preserves actual net/debt, escapes product text and leaves contract-detail presentation separate',()=>{
  const a=overdueApp({sale_price:1000,interest_accounting_mode:'recorded'});a.record('2026-12-01',900);
  a.run("overdueTestContract.product_name='<img src=x onerror=alert(1)>';overdueTestContract.details='256GB & WiFi';Object.assign(transactions.at(-1),{interest_records:[{id:'CARD-FEE',amount_cents:50000}]});refreshContractTotals()");
  const before=a.run('JSON.stringify([contracts,transactions])'),card=a.run('contractCardMarkup(overdueTestContract,true,true)'),detail=a.run('contractCardMarkup(overdueTestContract,false,false)');
  assert.match(card,/installment-product-card/);assert.match(card,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.match(card,/256GB &amp; WiFi/);assert.match(card,/>90.0%<\/dd>/);assert.match(card,/width:90%/);assert.match(card,/฿600/);assert.doesNotMatch(card,/customer-progress-percent/);assert.doesNotMatch(card,/data-edit-installment-contract|data-edit-installment-customer/);
  assert.match(detail,/contract-financial-summary/);assert.doesNotMatch(detail,/installment-product-card/);assert.equal(a.run('JSON.stringify([contracts,transactions])'),before);
  a.run("recordContractTransaction(overdueTestContract,'discount','2026-12-02',100,null,'Close principal');refreshContractTotals()");
  assert.ok(a.run('calculateContractFinancials(overdueTestContract.id).outstandingBalance')>0); // Interest debt never disappears because a display ratio exceeds 100%.
});

test('history and statement share total debt after partial interest, discounts and waivers, with ascending actual transactions',()=>{
  const a=overdueApp({sale_price:10900,interest_accounting_mode:'recorded'});
  a.run(`transactions.push(...[
    {id:'H1',transaction_type:'payment',transaction_date:'2026-12-02',amount:400,interest_amount:0},
    {id:'H2',transaction_type:'payment',transaction_date:'2026-12-07',amount:500,interest_amount:0},
    {id:'H3',transaction_type:'discount',transaction_date:'2026-12-08',amount:200,note:'Promotion'},
    {id:'H4',transaction_type:'payment',transaction_date:'2026-12-09',amount:120,interest_amount:120,principal_remaining_after:9800,total_debt_after:99999,interest_records:[{id:'HF1',amount_cents:12250}]}
  ].map(t=>({contract_id:'C200',customer_id:'2700',transaction_time:'10:00',payment_method:'cash',...t})));transactions.reverse();invalidateContractFinancials()`);
  const before=a.run('JSON.stringify(transactions)'),statement=a.run("transactionSummaryData('C200')"),history=a.run("paymentHistoryMarkup('2700','C200')");
  assert.deepEqual(Array.from(statement.rows,r=>r.balance),['10,500','10,000','9,800','9,802.5']);
  assert.deepEqual([...history.matchAll(/data-transaction-id="([^"]+)"/g)].map(match=>match[1]),['H1','H2','H3','H4','H4']);assert.match(history,/<td>ดอกเบี้ย<\/td><td>-122.5<\/td>/);assert.match(history,/>9,802.5<\/td>/);assert.match(history,/<td>120<\/td><td>9,802.5<\/td>/);assert.equal(a.run('JSON.stringify(transactions)'),before);
  a.run("transactions.push({id:'H5',contract_id:'C200',transaction_type:'interest_waiver',transaction_date:'2026-12-10',transaction_time:'09:00',amount:2.5,note:'Waive remaining interest'});invalidateContractFinancials()");
  assert.equal(a.run("transactionSummaryData('C200').rows.at(-1).balance"),'9,800');assert.match(a.run("paymentHistoryMarkup('2700','C200')"),/>9,800<\/td>/);
});

test('history keeps full ledger and ascending numeric IDs for tied timestamps while PNG limits display groups',()=>{
  const a=overdueApp({sale_price:10000,interest_accounting_mode:'recorded'});
  a.run("for(let i=20;i>=1;i--)transactions.push({id:'TIE'+i,contract_id:'C200',customer_id:'2700',transaction_type:'payment',transaction_date:'2026-12-01',transaction_time:'10:00',amount:100,payment_method:'cash'});invalidateContractFinancials()");
  const html=a.run("paymentHistoryMarkup('2700','C200')"),ids=[...html.matchAll(/data-transaction-id="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,20);assert.equal(ids[0],'TIE1');assert.equal(ids[1],'TIE2');assert.equal(ids.at(-1),'TIE20');assert.equal(a.run("transactionSummaryData('C200').rows.length"),15);assert.equal(a.run("transactionSummaryData('C200').rows.at(-1).balance"),'8,000');assert.match(html,/>8,000<\/td>/);
});
