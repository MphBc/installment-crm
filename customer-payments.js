// Transactions are the source of balances; payment totals include actual cash only.
const paymentMethodLabels={transfer:'โอนเงิน',cash:'เงินสด',other:'อื่น ๆ'};
let visibleProfileCustomerId=null,visibleContractDetailId=null,customerHistoryContractId='',editingCustomerId=null;
let paymentCustomerId=null;
let paymentMethodSequence=0,editingContractId=null,editingContractDrafts=new Map();
const customerDeleteState={generation:0,customerId:null,check:null,confirming:false,busy:false,key:null,body:null};
const customerRestoreState={id:null,busy:false,key:null,body:null,generation:0};
let customerEditSaving=false,customerEditRevision=null,customerEditRequest=null,editedProductGeneration=0;
const editedProductDrafts=new Map();
let editingTransactionId=null,pendingDeleteTransactionId=null;
let quickPaymentState=null,paymentSaving=false;
const quickAmountHistoryCache=new Map();
const paymentMilestoneConfig={targets:[30,35,40,45,50,55,60]};
const paymentMilestoneIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m5 19 14-14"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/></svg>';
let paymentMilestoneCustomerId=null;
const transactionAuditTrail=[];
function auditTransactionChange(action,before,after){
  transactionAuditTrail.push(JSON.parse(JSON.stringify({action,at:new Date().toISOString(),contract_id:(after||before).contract_id,transaction_id:(after||before).id,before:before||null,after:after||null})));
}
let paymentQuickAmountHistory=null,quickAmountRenderKey='';
let transactionSequence=Math.max(0,...transactions.map(t=>Number(t.id.replace(/\D/g,''))));
const moneyCents=value=>Math.round(Number(value)*100);
let contractFinancialVersion=0,contractFinancialCache=null,contractFinancialLedgerCache=null;
function invalidateContractFinancials(){contractFinancialVersion++;contractFinancialCache=null;contractFinancialLedgerCache=null;}
function contractLedgerFinancial(contractId){
  let cache=contractFinancialLedgerCache;if(!cache||cache.version!==contractFinancialVersion||cache.count!==transactions.length||cache.contractCount!==contracts.length){cache=contractFinancialLedgerCache={version:contractFinancialVersion,count:transactions.length,contractCount:contracts.length,contracts:new Map(contracts.map(c=>[c.id,c])),grouped:ContractFinancialCore.group(transactions),values:new Map()};}
  const c=cache.contracts.get(contractId);if(!c)return null;let row=cache.values.get(contractId);if(!row||row.sale!==c.sale_price){row={sale:c.sale_price,value:ContractFinancialCore.calculate(c,cache.grouped.get(contractId)||[])};cache.values.set(contractId,row);}return row.value;
}
function calculateContractFinancials(contractId){
  const date=todayBangkok(),signature=JSON.stringify(contracts.map(c=>[c.id,c.sale_price,c.cost_snapshot,c.interest_accounting_mode,c.interest_policy_history]));if(!contractFinancialCache||contractFinancialCache.version!==contractFinancialVersion||contractFinancialCache.date!==date||contractFinancialCache.signature!==signature||contractFinancialCache.count!==transactions.length){
    const rows=ContractFinancialCore.aggregate(contracts,transactions,(c,ledger)=>{const a=calculateInterestAccount(c,date,ledger);return {outstanding_cents:moneyCents(a.outstanding||0),collectible:a.collection_enabled,as_of:date};});contractFinancialCache={version:contractFinancialVersion,date,signature,count:transactions.length,rows};
  }
  return contractFinancialCache.rows.get(contractId)||null;
}
function getContractPaid(id){return contractLedgerFinancial(id)?.principalPaid||0;}
function getContractDiscount(id){return contractLedgerFinancial(id)?.totalDiscount||0;}
function getContractReduction(id){return contractLedgerFinancial(id)?.netAmount||0;}
function getContractBalance(contract){return (moneyCents(contract.sale_price)-moneyCents(getContractReduction(contract.id)))/100;}
function getCustomerBalance(id){return contracts.filter(c=>c.customer_id===id).reduce((sum,c)=>sum+moneyCents(getContractBalance(c)),0)/100;}
function calculatePaymentMilestones(contract,targets=paymentMilestoneConfig.targets){
  const f=contract?calculateContractFinancials(contract.id):null,valid=!!f&&f.salePrice>0;
  const result={valid,sale:f?.salePrice||0,paid:f?.netAmount||0,balance:f?.outstandingBalance||0,progress:f?.netProgress||0,progressWidth:f?.progressWidth||0,rows:[]};
  if(!valid)return result;result.rows=ContractFinancialCore.milestones(f,targets);
  const next=result.rows.find(row=>!row.reached&&row.attainable);if(next)next.isNext=true;
  return result;
}
function paymentMilestoneButton(customerId,contractId,iconOnly=false){
  return `<button type="button" class="payment-milestone-trigger${iconOnly?' milestone-icon-only':''}" data-payment-milestone="${escapeHtml(customerId)}" data-milestone-contract="${escapeHtml(contractId||'')}" title="ตารางเปอร์เซ็นต์การผ่อน" aria-label="ตารางเปอร์เซ็นต์การผ่อน" ${contractId?'':'disabled'}>${paymentMilestoneIcon}${iconOnly?'':'<span>ตารางเปอร์เซ็นต์การผ่อน</span>'}</button>`;
}
function openPaymentMilestone(customerId,contractId=null){
  const customer=customers.find(c=>c.id===customerId),list=customerContracts(customerId);
  if(!customer||!list.length)return;
  paymentMilestoneCustomerId=customerId;
  el('milestoneCustomer').textContent=`${customer.name} · #${customer.id}`;
  const select=el('milestoneContract');select.replaceChildren();
  list.forEach(c=>select.add(new Option(`#${c.id} · ${c.product_name}`,c.id)));
  select.value=list.some(c=>c.id===contractId)?contractId:list[0].id;
  el('milestoneContractField').hidden=list.length<=1;
  renderPaymentMilestone();openModal('paymentMilestoneModal');
}
function renderPaymentMilestone(){
  const contract=contracts.find(c=>c.id===el('milestoneContract').value&&c.customer_id===paymentMilestoneCustomerId);
  const data=calculatePaymentMilestones(contract);
  el('milestoneProduct').textContent=contract?`${contract.product_name}${contract.details?' · '+contract.details:''}`:'ไม่พบสัญญา';
  el('milestoneSale').textContent=data.valid?'฿'+money(data.sale):'—';
  el('milestonePaid').textContent='฿'+money(data.paid);el('milestoneBalance').textContent='฿'+money(data.balance);
  el('milestoneProgressFill').style.width=data.progressWidth+'%';
  el('milestoneProgress').setAttribute('aria-valuenow',data.progressWidth.toFixed(1));el('milestoneProgress').setAttribute('aria-valuetext',data.progress.toFixed(1)+'%');el('milestoneProgress').title=ContractFinancialCore.progressDescription;
  el('milestonePercent').textContent=data.progress.toFixed(1)+'%';
  el('milestoneRows').innerHTML=data.rows.map(row=>`<tr class="${row.isHighestReached?'milestone-next':''}"><td>${money(row.percent)}%</td><td><strong class="${row.reached?'milestone-reached':''}">${row.reached?'ถึงแล้ว':'฿'+money(row.additionalPayment)}</strong>${row.attainable?'':'<span class="milestone-unreachable">ไม่สามารถถึงเป้าหมายด้วยการชำระเงินจริงเพิ่มได้</span>'}</td><td>฿${money(row.targetBalance)}</td></tr>`).join('')||`<tr><td colspan="3" class="muted">${data.valid?'ยังไม่ได้กำหนดเป้าหมาย':'ไม่สามารถคำนวณได้ เนื่องจากราคาที่ผ่อนต้องมากกว่า 0'}</td></tr>`;
}
function customerContracts(id,openOnly=false){
  return contracts.filter(c=>c.customer_id===id&&(!openOnly||contractPayableBalance(c)>0))
    .sort((a,b)=>b.start_date.localeCompare(a.start_date)||Number(b.id.slice(1))-Number(a.id.slice(1)));
}
function initializePaymentData(){
  invalidateContractFinancials();
  quickAmountHistoryCache.clear();paymentQuickAmountHistory=null;quickAmountRenderKey='';
  contracts.forEach(c=>{c.contract_id=c.id;c.payment_frequency=c.frequency;c.due_rule={frequency:c.frequency,day:c.due_day};});
  transactions.forEach(p=>{
    p.transaction_id=p.transaction_id||p.id;p.transaction_type=p.transaction_type||'payment';p.transaction_date=p.transaction_date||p.date;p.created_at=p.created_at||p.transaction_date+'T00:00:00+07:00';p.payment_id=p.transaction_type==='payment'?p.id:null;p.customer_id=contracts.find(c=>c.id===p.contract_id)?.customer_id;
    p.date=p.transaction_date;p.payment_date=p.transaction_date;p.payment_method=p.transaction_type!=='payment'?null:p.payment_method||(p.channel==='เงินสด'?'cash':p.channel==='อื่น ๆ'?'other':'transfer');p.note=p.note||'';
  });
  initializeOverdueData();refreshContractTotals();
  populatePaymentMethods();populatePaymentMethodFilter();
}
function refreshContractTotals(){
  invalidateContractFinancials();
  contracts.forEach(c=>{
    c.paid=getContractPaid(c.id);c.status=getContractBalance(c)>0?'active':'closed';
    if(c.status==='closed')c.next_due_date=null;
    rebuildContractOverdue(c);
  });
}
function computeNextDueDate(baseValue,frequency,dueDay){return PaymentGapCore.nextDue(baseValue,frequency,dueDay);}
// Display-only follow-up dates; never advance the contract or its ledger here.
function customerDueDate(contract){
  if(!contract)return '';
  if(getContractBalance(contract)<=0){
    const account=calculateInterestAccount(contract);if(account.outstanding>0){const id=account.segments.find(s=>s.interest_cents>0)?.installment_id;return contract.legal_interest_terms?.installments.find(row=>row.id===id)?.due_date||'';}return '';
  }
  const state=installmentState(contract),value=state.available?state.next_due_date:contract.next_due_date;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:'';
}
function matchesCustomerDue(contract,filter,today){
  if(filter==='all')return true;
  const date=customerDueDate(contract);if(!date)return false;
  return filter==='due'?date<=today:filter==='today'?date===today:filter==='overdue'?date<today:filter==='upcoming'?date>today:false;
}
function customerInstallmentTotals(list){
  const values=list.map(c=>calculateContractFinancials(c.id)),sum=key=>values.reduce((s,f)=>s+Math.round((f?.[key]||0)*100),0)/100;
  const sale=sum('salePrice'),paid=sum('netAmount'),progress=sale>0?paid/sale*100:0;
  return {sale,paid,discount:sum('totalDiscount'),balance:sum('outstandingBalance'),progress,progressWidth:ContractFinancialCore.clamp(progress)};
}
function customerFollowUpRows(search='',status='',due='due',today=todayBangkok()){
  const keyword=search.trim().toLocaleLowerCase();
  return customers.filter(customer=>!customer.deletedAt).map(customer=>{
    const list=customerContracts(customer.id),open=list.filter(c=>contractPayableBalance(c)>0||c.status==='review_required');
    const relevant=open.filter(c=>matchesCustomerDue(c,due,today));
    const current=(due==='all'?open:relevant).sort((a,b)=>(customerDueDate(a)||'9999-12-31').localeCompare(customerDueDate(b)||'9999-12-31')||a.id.localeCompare(b.id))[0]||list[0];
    const totals=customerInstallmentTotals(current?[current]:[]),balance=customerPayableBalance(customer.id);
    const date=customerDueDate(current);
    const forecast=date?computeNextDueDate(date,current.frequency,current.due_day):'';
    return {customer,list,current,balance,date,forecast,totals};
  }).filter(row=>(!status||(row.balance>0||row.list.some(c=>c.status==='review_required')?'active':'closed')===status)
    &&(due==='all'||matchesCustomerDue(row.current,due,today))
    &&[row.customer.id,row.customer.name,row.customer.phone].some(value=>String(value||'').toLocaleLowerCase().includes(keyword)))
    .sort((a,b)=>(a.date||'9999-12-31').localeCompare(b.date||'9999-12-31')||a.customer.id.localeCompare(b.customer.id,undefined,{numeric:true}));
}
function changeCustomerStatusFilter(){
  if(el('customerStatusFilter').value==='closed')el('customerDueFilter').value='all';
  renderCustomerRows();
}
function showAllCustomers(){
  el('customerDueFilter').value='all';el('customerStatusFilter').value='';renderCustomerRows();
}
// Inline Lucide Eye and Pencil SVGs: https://lucide.dev (ISC license).
function customerDueCellMarkup(date,overdueDays,missedDays,dueLabel){
  if(!date)return `<span class="muted">${escapeHtml(dueLabel)}</span>`;
  return `<time datetime="${date}" class="${overdueDays?'customer-date-overdue':''}">${displayDate(date)}</time>${overdueDays&&missedDays?`<div class="customer-row-meta customer-due-meta"><span class="customer-overdue">ขาดส่ง ${missedDays} วัน</span></div>`:''}`;
}
function renderCustomerRows(){
  if(el('archivedCustomersButton'))el('archivedCustomersButton').hidden=!(typeof backendActive==='function'&&backendActive()&&crmBackend.user?.role==='admin');
  const search=el('customerSearch').value.trim().toLocaleLowerCase(),status=el('customerStatusFilter').value;
  const due=el('customerDueFilter').value||'due',today=todayBangkok();
  const matches=customerFollowUpRows(search,status,due,today);
  el('customerListSummary').textContent=`พบ ${matches.length} ราย`;
  el('customerRows').innerHTML=matches.map(({customer,list,current,balance,date,forecast,totals})=>{
    const schedule=current?installmentState(current,today):null,needsReview=list.some(c=>c.status==='review_required');
    const dueLabel=date?(date<today?'เกินกำหนด':date===today?'วันนี้':'ยังไม่ถึงกำหนด'):current&&getContractBalance(current)<=0?(current.status==='review_required'?'รอตรวจสอบ':contractPayableBalance(current)>0?'เงินต้นครบแล้ว':'ปิดยอดแล้ว'):'ไม่มีกำหนดชำระ';
    const overdueDays=date&&date<today?Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(date+'T00:00:00Z'))/86400000):0;
    const gap=current?paymentGapState(current,today):null;
    const missedDays=gap?.currentMissedDays||0;
    const totalsHint=[ContractFinancialCore.progressDescription,...(list.length>1?['ยอดเฉพาะสัญญา #'+current.id]:[])].join(' · ');
    const installment=financialInstallmentMarkup(totals,totalsHint);
    const wallet=`<button type="button" data-quick-payment="${customer.id}" data-quick-contract="${escapeHtml(current?.id||'')}" ${customerContracts(customer.id,true).length?'':'disabled'} title="${balance>0?'บันทึกชำระเงิน':'ไม่มีสัญญาที่ยังมียอดคงเหลือ'}" aria-label="บันทึกชำระเงิน ${escapeHtml(customer.name)}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 8V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v12H5a3 3 0 0 1-3-3V6"/><path d="M20 12h-5v5h5"/><path d="M16 14.5h1"/></svg></button>`;
    return `<tr data-customer-id="${customer.id}"><td>${escapeHtml(customer.name)}<div class="customer-row-meta">#${customer.id}</div></td><td ${list.length>1?'title="กำหนดชำระและยอดผ่อนอ้างอิงสัญญาที่แสดงตามตัวกรอง"':''}>${escapeHtml(current?.product_name||'-')}${list.length>1?`<div class="customer-row-meta">+${list.length-1} สัญญา</div>`:''}</td><td class="customer-current-due">${customerDueCellMarkup(date,overdueDays,missedDays,dueLabel)}</td><td class="customer-forecast">${forecast?`<time datetime="${forecast}">${displayDate(forecast)}</time>`:'<span class="muted">—</span>'}</td><td class="customer-installment">${installment}</td><td><span class="badge ${balance>0?(schedule?.status==='overdue'?'red':schedule?.status==='due'?'amber':'green'):needsReview?'amber':'gray'}">${balance>0?(schedule?.status==='overdue'?'เกินกำหนด':schedule?.status==='due'?'ถึงกำหนด':'กำลังผ่อน'):needsReview?'รอตรวจสอบ':list.length?'ปิดยอดแล้ว':'ยังไม่มีสัญญา'}</span></td><td><div class="customer-actions">${wallet}${paymentMilestoneButton(customer.id,current?.id,true)}<button type="button" data-view-customer="${customer.id}" title="ดูรายละเอียดลูกค้า" aria-label="ดูรายละเอียดลูกค้า"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="lucide lucide-eye"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg></button><button type="button" data-edit-customer="${customer.id}" title="แก้ไขข้อมูลลูกค้า" aria-label="แก้ไขข้อมูลลูกค้า"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="lucide lucide-pencil"><path d="m18 2 4 4-14 14-6 2 2-6Z"/><path d="m14.5 5.5 4 4"/></svg></button></div></td></tr>`;
  }).join('')||'<tr><td colspan="7" class="customer-empty"><p>ไม่มีลูกค้าที่ตรงกับคำค้นและตัวกรอง</p><button type="button" onclick="showAllCustomers()">ดูทั้งหมด</button></td></tr>';
}
function renderContractRows(){
  const keyword=(el('contractSearch')?.value||'').trim().toLocaleLowerCase(),status=el('contractStatusFilter')?.value||'';
  const list=contracts.filter(c=>{
    const customer=customers.find(customer=>customer.id===c.customer_id),active=contractPayableBalance(c)>0||c.status==='review_required';
    return (!status||(active?'active':'closed')===status)&&[c.id,c.customer_id,customer?.name,c.product_name].some(value=>String(value||'').toLocaleLowerCase().includes(keyword));
  }).sort((a,b)=>(b.start_date||'').localeCompare(a.start_date||'')||b.id.localeCompare(a.id,undefined,{numeric:true}));
  if(el('contractResultCount'))el('contractResultCount').textContent=`พบ ${list.length} สัญญา`;
  const icons={document:'<path d="M14 3H5v18h14V8l-5-5Zm0 0v6h5M12 11v7m-3-3 3 3 3-3"/>',view:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7Z"/><circle cx="12" cy="12" r="3"/>',edit:'<path d="m18 2 4 4-14 14-6 2 2-6Z"/><path d="m14.5 5.5 4 4"/>'};
  document.querySelector('#contracts table tbody').innerHTML=list.map(c=>{
    const active=contractPayableBalance(c)>0,customer=customers.find(customer=>customer.id===c.customer_id);
    const actions=[['document','สร้างเอกสาร'],['view','ดูรายละเอียดสัญญา'],['edit','แก้ไขสัญญา']].map(([action,label])=>`<button type="button" class="contract-action-${action}" data-contract-action="${action}" data-contract-id="${escapeHtml(c.id)}" title="${label}" aria-label="${label} ${escapeHtml(c.id)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[action]}</svg></button>`).join('');
    return `<tr data-contract-row="${escapeHtml(c.id)}"><td>#${escapeHtml(c.id)}</td><td>${escapeHtml(customer?.name||c.customer_id)}<div class="customer-row-meta">#${escapeHtml(c.customer_id)}</div></td><td>${escapeHtml(c.product_name)}</td><td>${displayDate(c.start_date)}</td><td><span class="badge ${contractBadgeColor(c)}">${contractBadgeLabel(c)}</span></td><td><div class="contract-center-actions">${actions}</div></td></tr>`;
  }).join('')||'<tr><td colspan="6" class="muted">ไม่พบสัญญาที่ตรงกับคำค้นและตัวกรอง</td></tr>';
}
function displayDate(value){return value?value.split('-').reverse().join('/'):'-';}
function currentBangkokTime(){
  return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
}
function transactionDateMarkup(transaction){
  return displayDate(transaction.transaction_date)+(transaction.transaction_time?`<div class="muted" style="font-size:12px">${escapeHtml(transaction.transaction_time)} น.</div>`:'');
}
function compareTransactionDates(a,b){
  return b.transaction_date.localeCompare(a.transaction_date)||(b.transaction_time||'').localeCompare(a.transaction_time||'')||b.id.localeCompare(a.id);
}
function contractBadgeColor(c){return c.status==='review_required'?'amber':contractPayableBalance(c)>0?'green':'gray';}
function contractBadgeLabel(c){return c.status==='review_required'?'รอตรวจสอบ':contractPayableBalance(c)>0?'กำลังผ่อน':'ปิดยอดแล้ว';}
function contractCardMarkup(c,withDetails=true,compact=false){return contractFinancialCardMarkup(c,withDetails,compact);}

function transactionBadge(t){return `<span class="badge ${t.transaction_type!=='payment'?'amber':'green'}">${transactionTypeLabel(t.transaction_type)}</span>`;}
function transactionHistoryNotes(transaction){
  const special=transaction.transaction_type!=='payment'?`${transactionTypeLabel(transaction.transaction_type)} ฿${money(transaction.amount)}`:'';
  const channel=transaction.transaction_type==='payment'?(paymentMethodLabels[transaction.payment_method]||transaction.channel||''):'';
  const booked=(transaction.interest_records||[]).reduce((sum,record)=>sum+record.amount_cents,0);
  const interest=booked>0?`เพิ่มหนี้ดอกเบี้ย ฿${money(booked/100)}`:'';
  return [...new Set([special,channel,interest,...transactionNotes(transaction,false).split('\n')].map(text=>text.trim()).filter(Boolean))].join('\n');
}
function paymentHistoryMarkup(customerId,contractId=''){
  return customerContracts(customerId).filter(c=>!contractId||c.id===contractId).flatMap(c=>buildTransactionDisplayRows(c.id)).sort(TransactionDisplayCore.compare).map(row=>{
    const source=escapeHtml(row.transactionId),id=escapeHtml(row.id),detail=row.rowType!=='overdue'?` tabindex="0" data-display-detail="${id}" aria-label="ดูรายละเอียด ${escapeHtml(row.displayLabel)}"`:'';
    const status=row.overdue?.status==='needs_review'?'<small class="overdue-override-status">ช่วงขาดส่งเปลี่ยน · ตรวจสอบ</small>':row.overdue?.status==='edit'?'<small class="overdue-override-status">ปรับโดยเจ้าหน้าที่</small>':'';
    return `<tr data-display-row-id="${id}" data-row-type="${row.rowType}" data-transaction-id="${source}" class="history-row-${row.rowType}"${detail}><td>${escapeHtml(row.displayLabel)}${status}</td><td>${row.displayAmount===null?'':money(row.displayAmount)}</td><td>${money(row.balanceAfter)}</td><td>${escapeHtml(row.paymentMethod)}</td><td>${displayTransactionActions(row)}</td></tr>`;
  }).join('')||'<tr><td colspan="5" class="muted">ยังไม่มีรายการ</td></tr>';
}
function paymentHistoryTable(rowsId){return `<div class="table-wrap"><table class="transaction-history-table unified-history"><thead><tr><th aria-sort="ascending">วันที่ / รายการ</th><th>ส่งยอด</th><th>หนี้คงเหลือ</th><th>ช่องทาง</th><th>จัดการ</th></tr></thead><tbody id="${rowsId}"></tbody></table></div>`;}
function displayTransactionActions(row){
  const live=typeof backendActive==='function'&&backendActive(),can=action=>!live||backendCan(action),interest=row.rowType==='interest',reference=escapeHtml(row.id);
  if(!row.editable&&!row.deletable)return '';
  return `<div class="transaction-actions">${row.editable&&can('edit')&&(!interest||!live||crmBackend.user.role==='admin')?`<button type="button" class="transaction-edit" data-display-edit="${reference}" title="แก้ไขรายการ" aria-label="แก้ไข ${escapeHtml(row.displayLabel)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m18 2 4 4-14 14-6 2 2-6Z"/><path d="m14.5 5.5 4 4"/></svg></button>`:''}${row.deletable&&can('delete')?`<button type="button" class="transaction-delete" data-display-delete="${reference}" title="ลบรายการ" aria-label="ลบ ${escapeHtml(row.displayLabel)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button>`:''}</div>`;
}
function paymentHistoryHeader(title,customerId,contractId='',customerPicker=false){
  const list=customerContracts(customerId),selected=list.find(c=>c.id===contractId);
  const picker=customerPicker&&list.length>1?`<select id="customerHistoryContract" aria-label="เลือกสัญญาสำหรับประวัติและสรุปรายการ" onchange="filterCustomerPaymentHistory(this.value)"><option value="">เลือกสัญญา</option>${list.map(c=>`<option value="${escapeHtml(c.id)}" ${c.id===contractId?'selected':''}>#${escapeHtml(c.id)} · ${escapeHtml(c.product_name)}</option>`).join('')}</select>`:'';
  return `<div class="topbar transaction-history-header"><h3>${escapeHtml(title)}</h3><div class="history-header-actions">${picker}<button type="button" ${customerPicker?'id="customerHistorySummary"':''} class="history-summary-button" data-summary-contract="${escapeHtml(selected?.id||'')}" ${selected?'':'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14 3H5v18h14V8l-5-5Zm0 0v6h5M8 13h8m-8 4h5"/></svg>สรุปรายการ</button></div></div>`;
}
function transactionActionsMarkup(transaction){
  if(transaction.transaction_type==='interest_adjustment')return '<span class="muted" title="ประวัติการปรับปรุง เก็บไว้ตรวจสอบย้อนหลัง">บันทึกตรวจสอบ</span>';
  const id=escapeHtml(transaction.id);
  return `<div class="transaction-actions"><button type="button" class="transaction-edit" data-edit-transaction="${id}" title="แก้ไขรายการ ${id}" aria-label="แก้ไขรายการ ${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 2 4 4-14 14-6 2 2-6Z"/><path d="m14.5 5.5 4 4"/></svg></button><button type="button" class="transaction-delete" data-delete-transaction="${id}" title="ลบรายการ ${id}" aria-label="ลบรายการ ${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button></div>`;
}
document.addEventListener('click',event=>{
  const milestone=event.target.closest('[data-payment-milestone]');
  if(milestone){if(!milestone.disabled){milestone.focus();openPaymentMilestone(milestone.dataset.paymentMilestone,milestone.dataset.milestoneContract);}return;}
  const contract=event.target.closest('[data-view-contract]');
  if(contract){event.preventDefault();showContractDetails(contract.dataset.viewContract);return;}
  const summary=event.target.closest('[data-summary-contract]');
  if(summary){if(!summary.disabled&&summary.dataset.summaryContract)openTransactionSummary(summary.dataset.summaryContract);return;}
  const edit=event.target.closest('[data-edit-transaction]');
  if(edit){openEditTransaction(edit.dataset.editTransaction);return;}
  const remove=event.target.closest('[data-delete-transaction]');
  if(remove)requestDeleteTransaction(remove.dataset.deleteTransaction);
});
function filterCustomerPaymentHistory(contractId=customerHistoryContractId){
  const list=customerContracts(visibleProfileCustomerId);
  const selected=list.find(c=>c.id===contractId)||(list.length===1?list[0]:null);
  customerHistoryContractId=selected?.id||'';
  el('customerPaymentHistoryRows').innerHTML=selected?paymentHistoryMarkup(visibleProfileCustomerId,selected.id):`<tr><td colspan="6" class="muted">${list.length?'เลือกสัญญาเพื่อดูประวัติรายการ':'ยังไม่มีรายการ'}</td></tr>`;
  const button=el('customerHistorySummary');if(button){button.disabled=!selected;button.dataset.summaryContract=selected?.id||'';}
}
function showCustomerProfile(id,scroll=true){
  const customer=customers.find(c=>c.id===id);if(!customer)return;if(customer.deletedAt){if(visibleProfileCustomerId===id)hideProfile();return;}
  if(visibleProfileCustomerId!==id)customerHistoryContractId='';visibleProfileCustomerId=id;
  const list=customerContracts(id),balance=getCustomerBalance(id);
  if(!list.some(c=>c.id===customerHistoryContractId))customerHistoryContractId=list.length===1?list[0].id:'';
  el('profileBlock').innerHTML=`<nav class="breadcrumb" aria-label="Breadcrumb"><button onclick="hideProfile()">ลูกค้า</button><span>›</span><span>${escapeHtml(customer.name)}</span></nav><div class="topbar"><div><h1>${escapeHtml(customer.name)}</h1><div class="row"><span class="muted">#${customer.id}</span><span class="badge ${customerPayableBalance(id)>0?'green':list.some(c=>c.status==='review_required')?'amber':'gray'}">${customerPayableBalance(id)>0?'กำลังผ่อน':list.some(c=>c.status==='review_required')?'รอตรวจสอบ':list.length?'ปิดยอดแล้ว':'ยังไม่มีสินค้าผ่อน'}</span></div></div><div class="detail-actions"><button onclick="hideProfile()">← กลับ</button></div></div><div class="card section customer-identity-card"><div class="topbar"><h3 style="margin:0">ข้อมูลลูกค้า</h3><button type="button" class="customer-edit-button" data-customer-detail-edit onclick="openEditCustomer('${id}')" ${typeof backendActive==='function'&&backendActive()&&!backendCan('payments')?'hidden':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m18 2 4 4-14 14-6 2 2-6Z"/><path d="m14.5 5.5 4 4"/></svg>แก้ไขข้อมูล</button></div><dl class="detail-customer-info"><div><dt>ชื่อ-นามสกุล</dt><dd>${escapeHtml(customer.name)}</dd></div><div><dt>รหัสลูกค้า</dt><dd>#${id}</dd></div><div><dt>เบอร์ติดต่อ</dt><dd>${escapeHtml(customer.phone||'-')}</dd></div><div><dt>อายุ</dt><dd>${customer.age??'-'}</dd></div><div><dt>สัญชาติ</dt><dd>${escapeHtml(customer.nationality||'-')}</dd></div></dl></div><section class="section customer-contracts-section"><h2>สินค้าผ่อน</h2><div class="detail-contracts">${list.map(c=>contractCardMarkup(c,true,true)).join('')||`<div class="card empty-state"><p>ยังไม่มีสินค้าผ่อน</p><button class="btn-primary" onclick="openContract('${id}')">+ เพิ่มสินค้าผ่อน</button></div>`}</div></section><section class="card section customer-history-section">${paymentHistoryHeader('ประวัติรายการ',id,customerHistoryContractId,true)}${paymentHistoryTable('customerPaymentHistoryRows')}</section>`;
  filterCustomerPaymentHistory();
  if(scroll){visibleContractDetailId=null;go('customerDetail');}
}
function showContractDetails(id,scroll=true){
  const c=contracts.find(c=>c.id===id);if(!c)return;visibleContractDetailId=id;
  const customer=customers.find(customer=>customer.id===c.customer_id);
  const dueRule=c.frequency==='daily'?'ทุกวัน':c.frequency==='weekly'?['วันอาทิตย์','วันจันทร์','วันอังคาร','วันพุธ','วันพฤหัสบดี','วันศุกร์','วันเสาร์'][c.due_day]:`วันที่ ${c.due_day}`;
  el('contractDetailBlock').innerHTML=`<nav class="breadcrumb" aria-label="Breadcrumb"><button onclick="go('customers')">ลูกค้า</button><span>›</span><button onclick="showCustomerProfile('${c.customer_id}')">${escapeHtml(customer?.name||c.customer_id)}</button><span>›</span><span>สัญญา #${id}</span></nav><div class="topbar"><h1>รายละเอียดสัญญา #${id}</h1><button onclick="showCustomerProfile('${c.customer_id}')">← กลับข้อมูลลูกค้า</button></div>${contractCardMarkup(c,false)}${overdueContractMarkup(c)}<div class="card section"><h3>เงื่อนไขการผ่อน</h3><dl class="detail-customer-info"><div><dt>ประเภทการผ่อน</dt><dd>${escapeHtml(c.installment_type)}</dd></div><div><dt>รอบส่งยอด</dt><dd>${{daily:'รายวัน',weekly:'รายสัปดาห์',monthly:'รายเดือน'}[c.frequency]}</dd></div><div><dt>วันส่งยอด</dt><dd>${dueRule}</dd></div><div><dt>ยอดขั้นต่ำต่อครั้ง</dt><dd>฿${money(c.minimum_payment)}</dd></div></dl></div><div class="card section"><h3>รายละเอียดเพิ่มเติม</h3><dl class="detail-customer-info"><div><dt>ของแถม / สิทธิพิเศษ</dt><dd class="multiline">${escapeHtml(c.gift_text||'-')}</dd></div><div><dt>หมายเหตุสัญญา</dt><dd class="multiline">${escapeHtml(c.contract_note||'-')}</dd></div></dl></div><div class="card section">${paymentHistoryHeader('ประวัติรายการสัญญานี้',c.customer_id,id)}${paymentHistoryTable('contractPaymentHistoryRows')}</div>`;
  el('contractPaymentHistoryRows').innerHTML=paymentHistoryMarkup(c.customer_id,id);
  if(scroll)go('contractDetail');
}
el('customerRows').addEventListener('click',e=>{
  const quick=e.target.closest('[data-quick-payment]');if(quick&&!quick.disabled){quick.focus();openQuickPayment(quick.dataset.quickPayment,quick.dataset.quickContract);return;}
  const view=e.target.closest('[data-view-customer]');if(view){view.focus();showCustomerProfile(view.dataset.viewCustomer);}
  const edit=e.target.closest('[data-edit-customer]');if(edit){edit.focus();openEditCustomer(edit.dataset.editCustomer);}
});
function initializeCustomerDelete(id){
 Object.assign(customerDeleteState,{customerId:id,check:null,confirming:false,busy:false,key:crypto.randomUUID(),body:null,generation:customerDeleteState.generation+1});
 el('customerDeletePanel').hidden=true;el('customerDeleteReason').required=false;el('customerDeleteReason').value='';el('customerDeleteError').textContent='';el('editCustomerSave').hidden=false;
 el('editCustomerModal').classList.remove('is-customer-delete-view');el('editCustomerTitle').textContent='แก้ไขข้อมูลลูกค้า / เงื่อนไขการผ่อน';
 el('customerDeleteButton').querySelector('span').textContent='ลบลูกค้า';el('customerDeleteButton').hidden=!(typeof backendActive==='function'&&backendActive()&&crmBackend.user?.role==='admin');el('customerDeleteButton').disabled=true;el('customerDeleteStatus').textContent='';
 if(!el('customerDeleteButton').hidden)checkCustomerDeletion();
}
async function checkCustomerDeletion(){
 const id=customerDeleteState.customerId,generation=customerDeleteState.generation;el('customerDeleteButton').disabled=true;el('customerDeleteStatus').textContent='กำลังตรวจสอบ...';
 try{const check=await backendRequest('/api/customers/'+encodeURIComponent(id)+'/delete-check');if(customerDeleteState.generation!==generation)return;customerDeleteState.check=check;el('customerDeleteButton').disabled=!check.can_delete;el('customerDeleteStatus').textContent=check.reason||'';}
 catch(error){if(customerDeleteState.generation===generation){customerDeleteState.check=null;el('customerDeleteStatus').textContent=error.message;}}
}
function cancelCustomerEdit(){
 if(customerDeleteState.busy)return;if(!customerDeleteState.confirming)return closeModal('editCustomerModal');customerDeleteState.confirming=false;el('customerDeletePanel').hidden=true;el('customerDeleteReason').required=false;el('customerDeleteButton').querySelector('span').textContent='ลบลูกค้า';el('editCustomerSave').hidden=false;el('customerDeleteError').textContent='';
 el('editCustomerModal').classList.remove('is-customer-delete-view');el('editCustomerTitle').textContent='แก้ไขข้อมูลลูกค้า / เงื่อนไขการผ่อน';
}
async function deleteCustomerFromEdit(){
 if(customerEditSaving||customerDeleteState.busy||crmBackend.user?.role!=='admin'||!customerDeleteState.check?.can_delete)return;
 if(!customerDeleteState.confirming){customerDeleteState.confirming=true;el('editCustomerModal').classList.add('is-customer-delete-view');el('editCustomerTitle').textContent='ยืนยันการลบลูกค้า';const check=customerDeleteState.check;el('customerDeleteSummary').innerHTML=`<strong>${escapeHtml(check.customer_name)} · #${escapeHtml(check.customer_id)}</strong><dl>${[['จำนวนสัญญา',check.contracts],['ยอดคงเหลือรวม','฿'+money(check.outstanding_balance)],['จำนวนธุรกรรม',check.financial_records],['จำนวนเอกสารแนบ',check.attachments]].map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHtml(String(value))}</dd></div>`).join('')}</dl>`;el('customerDeletePanel').hidden=false;el('customerDeleteReason').required=true;el('customerDeleteButton').querySelector('span').textContent='ยืนยันการลบ';el('editCustomerSave').hidden=true;el('customerDeleteReason').focus();return;}
 const reason=el('customerDeleteReason').value.trim();if(!reason){el('customerDeleteError').textContent='กรุณาระบุเหตุผลการลบ';el('customerDeleteReason').focus();return;}
 customerDeleteState.busy=true;el('customerDeleteButton').disabled=true;el('customerDeleteError').textContent='';
 customerDeleteState.body||={revision:crmBackend.revision,customer_delete:{customer_id:customerDeleteState.customerId,reason}};
 try{const response=await backendRequest('/api/catalog',{method:'POST',key:customerDeleteState.key,body:customerDeleteState.body});hydrateBackendState(response.state);customerDeleteState.busy=false;closeModal('editCustomerModal');hideProfile();go('customers');backendNotice('ลบลูกค้าสำเร็จ');}
 catch(error){customerDeleteState.busy=false;el('customerDeleteError').textContent=error.message;
  if(error.code==='STALE_STATE'){await refreshBackendState();customerDeleteState.body=null;customerDeleteState.key=crypto.randomUUID();await checkCustomerDeletion();}
  else if(error.code==='CUSTOMER_DELETE_BLOCKED'){customerDeleteState.check={can_delete:false};el('customerDeleteButton').disabled=true;}
  else el('customerDeleteButton').disabled=false;
 }
}
async function openArchivedCustomers(){
 if(crmBackend.user?.role!=='admin'||customerRestoreState.busy)return;Object.assign(customerRestoreState,{id:null,key:null,body:null,generation:customerRestoreState.generation+1});const generation=customerRestoreState.generation;
 el('customerRestoreFields').hidden=true;el('customerRestoreSubmit').hidden=true;el('customerRestoreReason').value='';el('customerRestoreError').textContent='';el('archivedCustomersList').textContent='กำลังโหลด...';openModal('archivedCustomersModal');
 try{const result=await backendRequest('/api/customers/archived');if(generation!==customerRestoreState.generation)return;el('archivedCustomersList').replaceChildren();for(const customer of result.customers){const button=document.createElement('button');button.type='button';button.className='archived-customer-entry';button.textContent=customer.name+' · #'+customer.id;button.onclick=()=>{if(customerRestoreState.busy)return;customerRestoreState.id=customer.id;customerRestoreState.key=crypto.randomUUID();customerRestoreState.body=null;for(const row of el('archivedCustomersList').children)row.setAttribute('aria-pressed',String(row===button));el('customerRestoreFields').hidden=false;el('customerRestoreSubmit').hidden=false;el('customerRestoreReason').focus();};el('archivedCustomersList').append(button);}if(!result.customers.length)el('archivedCustomersList').textContent='ไม่มีลูกค้าที่ถูกลบ';}
 catch(error){if(generation===customerRestoreState.generation)el('archivedCustomersList').textContent=error.message;}
}
async function restoreArchivedCustomer(event){
 event.preventDefault();if(customerRestoreState.busy||!customerRestoreState.id||crmBackend.user?.role!=='admin')return;const reason=el('customerRestoreReason').value.trim();if(!reason){el('customerRestoreError').textContent='กรุณาระบุเหตุผลการกู้คืน';el('customerRestoreReason').focus();return;}
 customerRestoreState.busy=true;el('customerRestoreSubmit').disabled=true;el('customerRestoreError').textContent='';customerRestoreState.body||={revision:crmBackend.revision,customer_restore:{customer_id:customerRestoreState.id,reason}};
 try{const response=await backendRequest('/api/catalog',{method:'POST',key:customerRestoreState.key,body:customerRestoreState.body});hydrateBackendState(response.state);customerRestoreState.busy=false;closeModal('archivedCustomersModal');backendNotice('กู้คืนลูกค้าสำเร็จ');}
 catch(error){el('customerRestoreError').textContent=error.message;if(error.code==='STALE_STATE'){await refreshBackendState();customerRestoreState.body=null;customerRestoreState.key=crypto.randomUUID();}}
 finally{customerRestoreState.busy=false;el('customerRestoreSubmit').disabled=false;}
}
function openEditCustomer(id){
  if(customerEditSaving)return;
  if(typeof backendActive==='function'&&backendActive()&&!backendCan('payments'))return backendNotice('ไม่มีสิทธิ์แก้ไขข้อมูลลูกค้า');
  const customer=customers.find(c=>c.id===id&&!c.deletedAt);if(!customer)return;editingCustomerId=id;
  el('editCustomerForm').reset();el('editCustomerError').textContent='';
  el('editProductChangeReason').required=false;el('editProductUndelivered').required=false;el('editProductConfirmation').hidden=true;
  editedProductDrafts.clear();customerEditRequest=null;customerEditRevision=typeof crmBackend!=='undefined'?crmBackend.revision:null;
  el('editCustomerCodeLabel').textContent='#'+customer.id;
  const fields={editCustomerId:'id',editCustomerName:'name',editCustomerAge:'age',editCustomerNationality:'nationality',editCustomerPhone:'phone'};
  Object.entries(fields).forEach(([field,key])=>el(field).value=customer[key]??'');
  const list=customerContracts(id);editingContractDrafts=new Map(list.map(c=>[c.id,{start_date:c.start_date,installment_type:c.installment_type,frequency:c.frequency,due_day:c.due_day,minimum_payment:c.minimum_payment}]));
  editingContractId=null;el('editContractSelect').replaceChildren();
  list.forEach(c=>el('editContractSelect').add(new Option(`#${c.id} · ${c.product_name} (${getContractBalance(c)>0?'กำลังผ่อน':'ปิดยอดแล้ว'})`,c.id)));
  el('editContractSection').hidden=!list.length;
  el('editContractSelectField').hidden=list.length<=1;
  ['editContractStartDate','editInstallmentType','editFrequency','editMinimumPayment','editWeeklyDay','editMonthlyDay','editProductSelect','editProductPrice','editProductSalePrice','editProductChangeReason','editProductUndelivered'].forEach(field=>el(field).disabled=!list.length);
  el('editMonthlyDay').replaceChildren();for(let day=1;day<=31;day++)el('editMonthlyDay').add(new Option(`วันที่ ${day}`,String(day)));
  changeEditedContract();openModal('editCustomerModal');el('editCustomerName').focus();initializeCustomerDelete(id);
}
function collectEditedContract(){
  if(!editingContractId)return;
  const frequency=el('editFrequency').value;
  editingContractDrafts.set(editingContractId,{start_date:el('editContractStartDate').value,installment_type:el('editInstallmentType').value,frequency,due_day:frequency==='daily'?null:Number(el(frequency==='weekly'?'editWeeklyDay':'editMonthlyDay').value),minimum_payment:Number(el('editMinimumPayment').value)});
}
function changeEditedContract(){
  collectEditedProduct();
  collectEditedContract();editingContractId=el('editContractSelect').value||null;
  const contract=contracts.find(c=>c.id===editingContractId&&c.customer_id===editingCustomerId),draft=editingContractDrafts.get(editingContractId);if(!contract||!draft)return;
  el('editContractProduct').value=[contract.product_name,contract.details].filter(Boolean).join(' · ');
  el('editContractPriceName').value=contract.price_name_snapshot;el('editContractBasePrice').value=money(contract.base_price_snapshot);el('editContractSalePrice').value=money(contract.sale_price);
  el('editContractPaid').value=money(getContractPaid(contract.id));el('editContractBalance').value=money(getContractBalance(contract));
  const f=calculateContractFinancials(contract.id);
  const details=[contract.details||'',...[contract.capacity_snapshot,contract.color_snapshot].filter(value=>value&&!String(contract.details||'').includes(value))].filter(Boolean).join(' · ');
  el('editContractSummary').innerHTML=`<div class="edit-contract-summary-heading"><strong>${escapeHtml(contract.product_name)}</strong><span>${escapeHtml(details||'—')}</span><span>รายการราคา: ${escapeHtml(contract.price_name_snapshot||'—')}</span></div><dl>${[['ราคาตั้งต้น',contract.base_price_snapshot],['ราคาตามสัญญา',contract.sale_price],['ส่งยอด',f.netAmount],['ยอดคงเหลือ',f.outstandingBalance]].map(([label,value])=>`<div><dt>${label}</dt><dd class="${label==='ส่งยอด'?'is-accent':''}">฿${money(value??0)}</dd></div>`).join('')}</dl>`;
  el('editContractStartDate').value=draft.start_date;el('editInstallmentType').value=draft.installment_type;el('editFrequency').value=draft.frequency;el('editMinimumPayment').value=draft.minimum_payment;
  el('editWeeklyDay').value=String(draft.frequency==='weekly'?draft.due_day:1);el('editMonthlyDay').value=String(draft.frequency==='monthly'?draft.due_day:1);
  calculateEditedDue();
  initializeEditedProduct(contract);
}
function collectEditedProduct(){
 if(!editingContractId||!el('editProductSelect'))return;const draft=editedProductDrafts.get(editingContractId);if(!draft)return;
 Object.assign(draft,{value:el('editProductSelect').value,priceId:el('editProductPrice').value,sale:el('editProductSalePrice').value,reason:el('editProductChangeReason').value,undelivered:el('editProductUndelivered').checked});
}
function editedProductChanged(contract,draft){return draft&&(draft.value!==(contract.variant_id||contract.product_id)||draft.priceId!==contract.price_id||Number(draft.sale)!==Number(contract.sale_price));}
async function initializeEditedProduct(contract){
 const generation=++editedProductGeneration;let draft=editedProductDrafts.get(contract.id);if(!draft){draft={value:contract.variant_id||contract.product_id,priceId:contract.price_id,sale:String(contract.sale_price),reason:'',undelivered:false,base:contract.base_price_snapshot,check:null};editedProductDrafts.set(contract.id,draft);}
 populateProductSelect(el('editProductSelect'));if(![...el('editProductSelect').options].some(o=>o.value===draft.value))el('editProductSelect').add(new Option(contract.product_name+' · ตามสัญญา',draft.value));el('editProductSelect').value=draft.value;
 populateEditedPrices(draft.priceId,contract);el('editProductSalePrice').value=draft.sale;el('editProductChangeReason').value=draft.reason;el('editProductUndelivered').checked=draft.undelivered;
 setEditedProductEligibility(draft.check||{allowed:false,reason:'กำลังตรวจสอบสิทธิ์เปลี่ยนสินค้า...'});updateEditedProductPreview();
 if(typeof backendActive!=='function'||!backendActive()){setEditedProductEligibility({allowed:false,reason:'กรุณาเชื่อมต่อ Backend เพื่อเปลี่ยนสินค้า'});return;}
 try{const result=await backendRequest('/api/contracts/'+encodeURIComponent(contract.id)+'/product-change-check');if(generation!==editedProductGeneration||editingContractId!==contract.id)return;draft.check=result;setEditedProductEligibility(result);}catch(error){if(generation===editedProductGeneration){draft.check={allowed:false,reason:error.message};setEditedProductEligibility(draft.check);}}
}
function setEditedProductEligibility(check){
 for(const id of ['editProductSelect','editProductPrice','editProductSalePrice'])el(id).disabled=!check.allowed;
 if(check.allowed&&!customerSelectionPrices(customerProductSelection(el('editProductSelect').value)).length)el('editProductPrice').disabled=true;
 el('editProductEligibility').textContent=check.allowed?'':check.reason;el('editProductEligibility').hidden=check.allowed;
 if(typeof SearchableDropdown!=='undefined')SearchableDropdown.refresh();
}
function populateEditedPrices(preferred=null,contract=null){
 const prices=customerSelectionPrices(customerProductSelection(el('editProductSelect').value)),select=el('editProductPrice');select.replaceChildren(new Option('เลือกรายการราคา',''));for(const price of prices)select.add(new Option(price.name+' - '+money(price.price)+' บาท',price.id));
 if(preferred&&!prices.some(p=>p.id===preferred)&&contract)select.add(new Option(contract.price_name_snapshot+' · ตามสัญญา',preferred));select.value=preferred||(prices.length===1?prices[0].id:'');
}
function changeEditedProduct(){
 const draft=editedProductDrafts.get(editingContractId);if(!draft?.check?.allowed)return;populateEditedPrices();el('editProductPrice').disabled=!customerSelectionPrices(customerProductSelection(el('editProductSelect').value)).length;changeEditedProductPrice();
}
function changeEditedProductPrice(){
 const draft=editedProductDrafts.get(editingContractId);if(!draft?.check?.allowed)return;const price=customerSelectionPrices(customerProductSelection(el('editProductSelect').value)).find(p=>p.id===el('editProductPrice').value);el('editProductSalePrice').value=price?price.price:'';draft.base=price?.price;updateEditedProductPreview();
}
function updateEditedProductPreview(){
 const contract=contracts.find(c=>c.id===editingContractId),draft=editedProductDrafts.get(editingContractId);if(!contract||!draft)return;collectEditedProduct();const {product,variant}=customerProductSelection(draft.value),price=customerSelectionPrices({product,variant}).find(p=>p.id===draft.priceId),changed=editedProductChanged(contract,draft);
 el('editProductConfirmation').hidden=!changed;el('editProductChangeReason').required=changed;el('editProductUndelivered').required=changed;
 const sale=changed?Number(draft.sale):contract.sale_price,financial=changed?ContractFinancialCore.calculate({...contract,sale_price:Number.isFinite(sale)?sale:0},contractLedger(contract)):calculateContractFinancials(contract.id);
 const shown=changed?product:{...product,name:contract.product_name,brand:contract.brand_snapshot||product?.brand,model:contract.model_snapshot||product?.model,capacity:contract.capacity_snapshot||product?.capacity,color:contract.color_snapshot||product?.color};
 el('editProductPreview').innerHTML=typeof selectedProductPreviewMarkup==='function'?selectedProductPreviewMarkup(shown,changed?variant:variant?{...variant,capacity:contract.capacity_snapshot||variant.capacity,color:contract.color_snapshot||variant.color}:null,changed?price?.price:contract.base_price_snapshot):'';
 const canCost=typeof backendCan==='function'&&backendCan('financials'),cost=changed&&price?ContractFinancialCore.costSnapshot(price):{totalCost:contract.cost_snapshot,breakdown:contract.cost_breakdown_snapshot};
 el('editProductCost').hidden=!canCost;el('editProductCost').textContent=canCost?'ต้นทุน '+(cost.totalCost==null?'ไม่ระบุ':'฿'+money(cost.totalCost))+(cost.breakdown?' · '+Object.entries(cost.breakdown).map(([key,value])=>({purchasePrice:'ซื้อ',shippingCost:'ขนส่ง',otherCost:'อื่น ๆ',supplierDiscount:'ส่วนลดผู้ขาย'}[key]||key)+' ฿'+money(value)).join(' · '):''):'';
 el('editContractSummary').innerHTML=`<dl>${[['ราคาตามสัญญา','฿'+money(financial.salePrice)],['ส่งยอด','฿'+money(financial.netAmount)],['ยอดคงเหลือ','฿'+money(financial.outstandingBalance)],['เปอร์เซ็นต์ผ่อน',financial.netProgress.toFixed(1)+'%']].map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`;
 if(financial.outstandingPrincipal<0)el('editCustomerError').textContent='ยอดส่งเกินราคาสินค้าใหม่ ต้องจัดการยอดส่วนเกินก่อนบันทึก';
 if(typeof SearchableDropdown!=='undefined')SearchableDropdown.refresh();
}
function editedProductChanges(){
 collectEditedProduct();const changes=[];for(const [id,draft] of editedProductDrafts){const contract=contracts.find(c=>c.id===id);if(!editedProductChanged(contract,draft))continue;if(!draft.check?.allowed)throw Error(draft.check?.reason||'ยังตรวจสอบสิทธิ์เปลี่ยนสินค้าไม่สำเร็จ');const {product,variant}=customerProductSelection(draft.value),price=customerSelectionPrices({product,variant}).find(p=>p.id===draft.priceId);if(!product||!price)throw Error('กรุณาเลือกสินค้าและรายการราคาที่ใช้งาน');if(!draft.undelivered||!draft.reason.trim())throw Error('กรุณายืนยันว่ายังไม่ส่งมอบเครื่องและระบุเหตุผลเปลี่ยนสินค้า');changes.push({contract_id:id,product_id:product.id,variant_id:variant?.id||null,price_id:price.id,sale_price:Number(draft.sale),expected_base_price:draft.base,confirm_undelivered:true,reason:draft.reason.trim()});}return changes;
}
function contractScheduleBase(contract,startDate=contract.start_date){
  return transactions.filter(p=>p.contract_id===contract.id&&p.transaction_type==='payment').reduce((latest,p)=>p.payment_date>latest?p.payment_date:latest,startDate);
}
function calculateEditedDue(){
  const frequency=el('editFrequency').value;
  el('editWeeklyField').hidden=frequency!=='weekly';el('editMonthlyField').hidden=frequency!=='monthly';el('editDailyField').hidden=frequency!=='daily';
  const contract=contracts.find(c=>c.id===editingContractId);if(!contract)return;
  const closed=getContractBalance(contract)<=0;el('editClosedContractHint').hidden=!closed;
  const start=el('editContractStartDate').value,day=frequency==='daily'?null:Number(el(frequency==='weekly'?'editWeeklyDay':'editMonthlyDay').value);
  el('editNextDueDate').value=closed||!start?'':installmentState({...contract,start_date:start,frequency,due_day:day,minimum_payment:Number(el('editMinimumPayment').value)||0}).next_due_date||'';
  el('editNextDueLabel').textContent=el('editNextDueDate').value?displayDate(el('editNextDueDate').value):'—';
}
function saveCustomerEdit(event){
  event.preventDefault();if(customerEditSaving||customerDeleteState.busy||customerDeleteState.confirming)return;const customer=customers.find(c=>c.id===editingCustomerId&&!c.deletedAt);if(!customer)return;
  const name=el('editCustomerName').value.trim(),age=el('editCustomerAge').value;
  if(!name){el('editCustomerError').textContent='กรุณากรอกชื่อ-นามสกุล';el('editCustomerName').focus();return;}
  let productChanges;try{productChanges=editedProductChanges();}catch(error){el('editCustomerError').textContent=error.message;return;}
  if(!el('editCustomerForm').checkValidity()||(age!==''&&(!Number.isInteger(Number(age))||Number(age)<0||Number(age)>120))){el('editCustomerError').textContent='กรุณาตรวจข้อมูลลูกค้าและเงื่อนไขการผ่อน อายุต้องเป็นจำนวนเต็มระหว่าง 0–120';return;}
  collectEditedContract();
  for(const [id,draft] of editingContractDrafts){
    if(!draft.start_date||!Number.isFinite(new Date(draft.start_date+'T00:00:00').getTime())||!draft.installment_type||!Number.isFinite(draft.minimum_payment)||draft.minimum_payment<0||!Number.isSafeInteger(moneyCents(draft.minimum_payment))||Math.abs(draft.minimum_payment*100-moneyCents(draft.minimum_payment))>0.000001||!computeNextDueDate(draft.start_date,draft.frequency,draft.due_day)){
      el('editCustomerError').textContent=`กรุณาตรวจเงื่อนไขสัญญา #${id} วันที่เปิดผ่อน รอบส่งยอด และยอดขั้นต่ำต้องถูกต้อง`;return;
    }
  }
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated)return persistBackendCustomerEdit(customer,{name,age:age===''?null:Number(age),nationality:el('editCustomerNationality').value.trim(),phone:el('editCustomerPhone').value.trim()},editingContractDrafts,productChanges);
  Object.assign(customer,{name,age:age===''?null:Number(age),nationality:el('editCustomerNationality').value.trim(),phone:el('editCustomerPhone').value.trim()});
  editingContractDrafts.forEach((draft,id)=>{
    const contract=contracts.find(c=>c.id===id&&c.customer_id===customer.id);if(!contract)return;
    // Update terms only: product, price snapshots, agreed sale price and receipts stay intact.
    Object.assign(contract,draft);contract.payment_frequency=contract.frequency;contract.due_rule={frequency:contract.frequency,day:contract.due_day};rebuildContractOverdue(contract);
  });
  closeModal('editCustomerModal');renderCustomerRows();renderContractRows();renderPaymentRows();
  if(visibleProfileCustomerId===customer.id)showCustomerProfile(customer.id,false);
  if(visibleContractDetailId)showContractDetails(visibleContractDetailId,false);
}
function populatePaymentMethods(selected=''){
  const select=el('paymentMethod');select.replaceChildren(new Option('เลือกช่องทาง',''));
  Object.entries(paymentMethodLabels).forEach(([id,label])=>select.add(new Option(label,id)));
  const add=new Option('+ เพิ่มรายการ…','');add.dataset.action='add';select.add(add);
  select.value=Object.hasOwn(paymentMethodLabels,selected)?selected:'';select.dataset.previousValue=select.value;
}
function populatePaymentMethodFilter(){
  const select=el('paymentMethodFilter'),current=select.value;select.replaceChildren(new Option('ทุกช่องทาง',''));
  Object.entries(paymentMethodLabels).forEach(([id,label])=>select.add(new Option(label,id)));
  select.value=Object.hasOwn(paymentMethodLabels,current)?current:'';
}
function hidePaymentMethodEditor(){
  el('paymentMethodEditor').hidden=true;el('newPaymentMethod').value='';el('newPaymentMethodError').textContent='';
}
function handlePaymentMethodSelection(){
  const select=el('paymentMethod');
  if(select.selectedOptions[0]?.dataset.action==='add'){
    select.value=select.dataset.previousValue||'';el('paymentMethodEditor').hidden=false;el('newPaymentMethod').focus();
  }else{select.dataset.previousValue=select.value;hidePaymentMethodEditor();}
}
function addPaymentMethod(options={}){
  const label=String(options.settings?options.label:el('newPaymentMethod').value).trim();if(!label||label.length>100){el(options.settings?'settingsMethodStatus':'newPaymentMethodError').textContent='กรุณากรอกชื่อช่องทางการชำระไม่เกิน 100 ตัวอักษร';el(options.settings?'settingsMethodName':'newPaymentMethod').focus();return;}
  const existing=Object.entries(paymentMethodLabels).find(([,value])=>value.toLocaleLowerCase()===label.toLocaleLowerCase());
  const id=existing?.[0]||'method'+String(++paymentMethodSequence).padStart(3,'0');
  if(!existing)paymentMethodLabels[id]=label;
  populatePaymentMethods(id);populatePaymentMethodFilter();if(!options.settings){hidePaymentMethodEditor();el('paymentMethodError').textContent='';el('paymentMethod').removeAttribute('aria-invalid');el('paymentMethod').focus();}return id;
}
function clearPaymentErrors(){
  ['Date','Time','Amount','Method','Note'].forEach(key=>{el('payment'+key+'Error').textContent='';el('payment'+key).removeAttribute('aria-invalid');});el('paymentError').textContent='';
}
['paymentDate','paymentTime','paymentAmount','paymentMethod','paymentNote'].forEach(id=>el(id).addEventListener('input',()=>{el(id+'Error').textContent='';el(id).removeAttribute('aria-invalid');}));
function openPaymentForm(customerId=null,contractId=null){
  if(customerId&&customers.find(c=>c.id===customerId)?.deletedAt)return backendNotice('ลูกค้าถูกลบ กรุณากู้คืนก่อนรับชำระ');
  resetQuickPayment();
  editingTransactionId=null;
  el('paymentModalTitle').textContent='บันทึกรายการ';el('savePaymentButton').textContent='บันทึกรายการ';
  el('paymentTime').required=true;el('paymentTimeLabel').textContent='เวลารายการ *';
  el('paymentCustomerPicker').disabled=false;
  el('paymentForm').reset();clearPaymentErrors();el('paymentDate').value=todayBangkok();
  el('paymentTime').value=currentBangkokTime();
  el('paymentInstallmentCount').value='1';el('paymentInstallmentReason').value='';
  populatePaymentMethods();hidePaymentMethodEditor();switchTransactionType();
  el('paymentCustomerPickerField').hidden=!!customerId;
  const eligible=customers.filter(c=>!c.deletedAt&&customerContracts(c.id,true).length>0);
  el('paymentCustomerPicker').replaceChildren();eligible.forEach(c=>el('paymentCustomerPicker').add(new Option(`${c.name} (#${c.id})`,c.id)));
  const selected=customerId||(eligible.some(c=>c.id===visibleProfileCustomerId)?visibleProfileCustomerId:eligible[0]?.id);
  if(selected)el('paymentCustomerPicker').value=selected;
  fillPaymentCustomer(selected,contractId);openModal('paymentModal');
  if(selected&&!el('savePaymentButton').disabled)el('paymentAmount').focus();
}
function fillPaymentCustomer(id,preferredContractId=null){
  paymentCustomerId=id||null;clearPaymentErrors();const customer=customers.find(c=>c.id===id);
  el('paymentCustomerName').value=customer?.name||'';el('paymentCustomerId').value=customer?.id||'';
  const list=customerContracts(id,true),select=el('paymentContract');select.replaceChildren();
  list.forEach(c=>select.add(new Option(`#${c.id} · ${c.product_name} · ${c.details}`,c.id)));
  if(list.some(c=>c.id===preferredContractId))select.value=preferredContractId;
  if(!list.length)select.add(new Option('ไม่มีสัญญาที่ยังคงเหลือ',''));
  select.disabled=list.length<=1;fillPaymentContract();
}
function fillPaymentContract(){
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated)backendPreparePayment();
  clearPaymentErrors();el('paymentAmount').value='';
  el('paymentInstallmentCount').value='1';el('paymentInstallmentReason').value='';
  const contract=contracts.find(c=>c.id===el('paymentContract').value&&c.customer_id===paymentCustomerId);
  prepareQuickAmountHistory(contract);
  const balance=contract?contractPayableBalance(contract,el('paymentDate').value||todayBangkok()):0;
  el('paymentBalance').value=money(balance);el('paymentAmount').max=String(balance);el('savePaymentButton').disabled=balance<=0;
  if(balance<=0)el('paymentError').textContent='ไม่มีสัญญาที่มียอดคงเหลือให้บันทึกการชำระ';
  if(quickPaymentState){renderQuickPaymentCard();el('paymentAmount').focus();}
  updatePaymentOverdue();
  if(quickPaymentState)focusQuickPaymentAmount();
}
function openEditTransaction(id){
  const transaction=transactions.find(t=>t.id===id);
  const contract=contracts.find(c=>c.id===transaction?.contract_id);
  const customer=customers.find(c=>c.id===contract?.customer_id);
  if(!transaction||!contract||!customer)return;
  resetQuickPayment();
  el('paymentForm').reset();clearPaymentErrors();
  editingTransactionId=id;paymentCustomerId=customer.id;
  el('paymentModalTitle').textContent=`แก้ไขรายการ ${id}`;el('savePaymentButton').textContent='บันทึกการแก้ไข';
  el('paymentCustomerPickerField').hidden=true;el('paymentCustomerPicker').disabled=true;
  el('paymentCustomerName').value=customer.name;el('paymentCustomerId').value=customer.id;
  el('paymentContract').replaceChildren(new Option(`#${contract.id} · ${contract.product_name}`,contract.id));el('paymentContract').disabled=true;
  el('transactionType').value=transaction.transaction_type;
  populatePaymentMethods(transaction.payment_method||'');switchTransactionType();
  el('paymentDate').value=transaction.transaction_date;el('paymentTime').value=transaction.transaction_time||'';
  el('paymentTime').required=!!transaction.transaction_time;
  el('paymentTimeLabel').textContent=transaction.transaction_time?'เวลารายการ *':'เวลารายการ (รายการเดิมไม่ระบุเวลา)';
  const available=(moneyCents(getContractBalance(contract))+moneyCents(transaction.amount))/100;
  el('paymentBalance').value=money(available);el('paymentAmount').max=String(available);
  el('paymentAmount').value=transaction.amount;el('paymentNote').value=String(transaction.note||'').replace(/[\r\n]+/g,' ');
  el('paymentInstallmentCount').value=transaction.transaction_type==='payment'?(transaction.installment_count??1):1;el('paymentInstallmentReason').value=transaction.installment_adjustment_reason||'';
  el('savePaymentButton').disabled=false;
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated)backendPreparePayment(transaction);
  openModal('paymentModal');updatePaymentOverdue();el('paymentAmount').focus();
}
function requestDeleteTransaction(id){
  el('deleteTransactionSummary').hidden=true;el('deleteTransactionMessage').hidden=false;
  el('deleteTransactionModal').setAttribute('aria-describedby','deleteTransactionMessage');
  el('deleteTransactionRetry').hidden=true;const deleteButton=el('deleteTransactionModal').querySelector('.btn-danger');if(deleteButton)deleteButton.disabled=false;
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated){backendDeleteKey=null;backendDeleteReview=false;el('deleteTransactionReasonField').hidden=false;el('deleteTransactionReason').value='';el('deleteTransactionAdjustment').textContent='';}
  const transaction=transactions.find(t=>t.id===id);if(!transaction)return;
  pendingDeleteTransactionId=id;
  const customer=customers.find(c=>c.id===transaction.customer_id);
  el('deleteTransactionMessage').textContent=`ต้องการลบรายการ ${id} · ${customer?.name||transaction.customer_id} · สัญญา #${transaction.contract_id} · ${transactionTypeLabel(transaction.transaction_type)} ${money(transaction.amount)} บาท · ${displayDate(transaction.transaction_date)}${transaction.transaction_time?' '+transaction.transaction_time:''} ใช่ไหม? ระบบจะคำนวณยอดคงเหลือและวันครบกำหนดใหม่`;
  openModal('deleteTransactionModal');
}
function confirmDeleteTransaction(){
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated)return deleteBackendTransaction();
  if(!el('deleteTransactionModal').classList.contains('open'))return;
  const index=transactions.findIndex(t=>t.id===pendingDeleteTransactionId);if(index<0)return;
  const contract=contracts.find(c=>c.id===transactions[index].contract_id);if(!contract)return;
  auditTransactionChange('delete',transactions[index],null);transactions.splice(index,1);pendingDeleteTransactionId=null;
  closeModal('deleteTransactionModal');refreshAfterTransactionChange(contract);
}
function refreshAfterTransactionChange(contract){
  invalidateQuickAmountHistory(contract.id);
  invalidatePaymentGap(contract.id);
  refreshContractTotals();
  renderCustomerRows();renderContractRows();renderPaymentRows();
  if(visibleProfileCustomerId)showCustomerProfile(visibleProfileCustomerId,false);
  if(visibleContractDetailId)showContractDetails(visibleContractDetailId,false);
  // An existing preview must not continue showing the previous ledger.
  if(el('transactionSummaryModal').classList.contains('open'))closeModal('transactionSummaryModal');
}
function recordContractTransaction(contract,type,date,amount,method,note,time=null,details={}){
  if(!['payment','discount','interest_waiver'].includes(type)||!validLedgerDate(date)||!Number.isFinite(amount)||amount<=0||Math.abs(amount*100-moneyCents(amount))>0.000001||
    moneyCents(amount)>moneyCents(contractPaymentLimit(contract,type,date)))throw new Error('รายการหรือจำนวนเงินเกินวงเงินที่บันทึกได้');
  if(type!=='payment'&&!String(note||'').trim())throw new Error('รายการที่ไม่ใช่เงินจริงต้องระบุเหตุผล');
  if(type==='payment'&&details.installment_count!=null&&(!Number.isSafeInteger(details.installment_count)||details.installment_count<0||details.installment_count>1000000||details.installment_count!==1&&!details.installment_adjustment_reason))throw new Error('จำนวนงวดกรณีพิเศษต้องเป็นจำนวนเต็มพร้อมเหตุผล');
  const id='TXN'+String(++transactionSequence).padStart(3,'0');
  const transaction={id,transaction_id:id,transaction_type:type,transaction_date:date,created_at:new Date().toISOString(),payment_id:type==='payment'?id:null,customer_id:contract.customer_id,contract_id:contract.id,date,payment_date:date,amount:moneyCents(amount)/100,payment_method:type==='payment'?method:null,channel:type==='payment'?paymentMethodLabels[method]:'',note};
  transaction.transaction_time=time;
  transaction.installment_count=details.installment_count;transaction.installment_adjustment_reason=details.installment_adjustment_reason||'';
  Object.assign(transaction,transactionPaymentFields(contract,transaction));
  // Return the committed ID before any view/derived-data work; callers latch it against retries.
  transactions.push(transaction);invalidateQuickAmountHistory(contract.id);invalidatePaymentGap(contract.id);auditTransactionChange('create',null,transaction);return transaction;
}
function savePayment(event){
  event.preventDefault();
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated)return saveBackendPayment(event);
  if(paymentSaving||quickPaymentState?.transactionId)return;
  clearPaymentErrors();
  if(!el('paymentModal').classList.contains('open'))return;
  const editing=editingTransactionId?transactions.find(t=>t.id===editingTransactionId):null;
  // Preserve existing multiline notes when the new single-line field is unchanged.
  const enteredNote=el('paymentNote').value.trim();
  const note=editing&&enteredNote===String(editing.note||'').replace(/[\r\n]+/g,' ').trim()?String(editing.note||'').trim():enteredNote;
  if(editingTransactionId&&!editing){el('paymentError').textContent='ไม่พบรายการที่ต้องการแก้ไข กรุณาปิดแล้วลองใหม่';return;}
  const contract=contracts.find(c=>c.id===el('paymentContract').value&&c.customer_id===paymentCustomerId);
  if(!contract||(editing&&editing.contract_id!==contract.id)){el('paymentError').textContent='กรุณาเลือกสัญญาที่ถูกต้อง';return;}
  const type=el('transactionType').value,amount=Number(el('paymentAmount').value),date=el('paymentDate').value,method=el('paymentMethod').value;
  const remainingLedger=currentPaymentLedger(),balance=contractPaymentLimit(contract,type,date,remainingLedger)+(type==='payment'?(editing?.interest_amount||0):0);
  if(editing?.interest_amount>0&&(type!==editing.transaction_type||date!==editing.transaction_date||el('paymentTime').value!==(editing.transaction_time||'')||moneyCents(amount)!==moneyCents(editing.amount))){el('paymentError').textContent='รายการมีดอกเบี้ยจริงเดิม ต้องผ่านการตรวจสอบก่อนเปลี่ยนยอดหรือวันเวลา';return;}
  if(!['payment','discount','interest_waiver'].includes(type)){el('paymentError').textContent='กรุณาเลือกประเภทรายการ';return;}
  if(balance<=0){el('paymentError').textContent='ไม่มีเงินต้นหรือดอกเบี้ยที่เปิดให้ทำรายการนี้';return;}
  let invalid=null;
  const error=(id,message)=>{el(id+'Error').textContent=message;el(id).setAttribute('aria-invalid','true');invalid=invalid||el(id);};
  if(!date||!el('paymentDate').validity.valid)error('paymentDate','กรุณาระบุวันที่รายการ');
  const time=el('paymentTime').value;
  if((time||!editing||editing.transaction_time)&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!el('paymentTime').validity.valid))error('paymentTime','กรุณาระบุเวลารายการ');
  if(!Number.isFinite(amount)||amount<=0)error('paymentAmount','จำนวนเงินต้องมากกว่า 0');
  else if(!Number.isSafeInteger(moneyCents(amount))||Math.abs(amount*100-moneyCents(amount))>0.000001)error('paymentAmount','กรุณาระบุจำนวนเงินไม่เกิน 2 ตำแหน่งทศนิยม');
  else if(moneyCents(amount)>moneyCents(balance))error('paymentAmount',`จำนวนเงินต้องไม่เกินยอดคงเหลือ ${money(balance)} บาท`);
  if(type==='payment'&&!Object.hasOwn(paymentMethodLabels,method))error('paymentMethod','กรุณาเลือกช่องทางการชำระ');
  if(type!=='payment'&&!el('paymentNote').value.trim())error('paymentNote','กรุณาระบุเหตุผลการให้ส่วนลดหรือยกเว้นดอกเบี้ย');
  const count=type==='payment'?Number(el('paymentInstallmentCount').value===''?1:el('paymentInstallmentCount').value):0,adjustmentReason=el('paymentInstallmentReason').value.trim();
  if(type==='payment'&&(!Number.isSafeInteger(count)||count<0||count>1000000)){el('paymentError').textContent='จำนวนงวดต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 1,000,000';return;}
  if(type==='payment'&&count!==1&&!adjustmentReason){el('paymentError').textContent='กรุณาระบุเหตุผลที่แก้จำนวนงวดสำหรับกรณีพิเศษ';return;}
  if(invalid){invalid.focus();return;}
  const candidate={...(editing||{}),id:editing?.id||'TXN'+String(transactionSequence+1).padStart(3,'0'),contract_id:contract.id,customer_id:contract.customer_id,
    transaction_type:type,transaction_date:date,transaction_time:time||null,amount:moneyCents(amount)/100,installment_count:count,installment_adjustment_reason:adjustmentReason};
  Object.assign(candidate,transactionPaymentFields(contract,candidate,remainingLedger));
  const ledgerError=validateInterestLedger(contract,[...remainingLedger,candidate]);if(ledgerError){el('paymentError').textContent=ledgerError;return;}
  if(editing){
    const auditBefore=JSON.parse(JSON.stringify(editing));
    Object.assign(editing,candidate);
    Object.assign(editing,{transaction_type:type,transaction_date:date,date,payment_date:date,transaction_time:time||null,amount:moneyCents(amount)/100,payment_method:type==='payment'?method:null,channel:type==='payment'?paymentMethodLabels[method]:'',payment_id:type==='payment'?editing.id:null,note,updated_at:new Date().toISOString()});
    auditTransactionChange('edit',auditBefore,editing);
    closePayment();editingTransactionId=null;refreshAfterTransactionChange(contract);return;
  }
  paymentSaving=true;el('savePaymentButton').disabled=true;
  const saveLabel=el('savePaymentButton').textContent;
  el('savePaymentButton').textContent='กำลังบันทึก…';el('paymentForm').setAttribute('aria-busy','true');
  let savedTransaction;
  try{
  savedTransaction=recordContractTransaction(contract,type,date,amount,method,el('paymentNote').value.trim(),time,{installment_count:count,installment_adjustment_reason:adjustmentReason});
  // Latch the committed ID before any rendering or asynchronous image work.
  if(quickPaymentState)quickPaymentState.transactionId=savedTransaction.id;
  refreshContractTotals();
  // Replay the contract calendar and payment gaps after committing the actual receipt.
  if(quickPaymentState)showQuickPaymentSummary(savedTransaction.id);else closePayment();
  renderCustomerRows();renderContractRows();renderPaymentRows();
  if(visibleProfileCustomerId)showCustomerProfile(visibleProfileCustomerId,false);
  if(visibleContractDetailId)showContractDetails(visibleContractDetailId,false);
  }catch(error){
    if(savedTransaction){
      if(quickPaymentState){
        el('paymentForm').hidden=true;el('quickPaymentSummary').hidden=false;
        el('paymentModal').classList.add('summary-only');el('quickPaymentSteps').hidden=true;
        el('quickPaymentNotice').textContent='บันทึกแล้ว แต่แสดงข้อมูลไม่สำเร็จ กรุณาสร้างสรุปอีกครั้ง ไม่ต้องบันทึกยอดใหม่';
      }else el('paymentError').textContent='บันทึกแล้ว แต่แสดงผลไม่สำเร็จ กรุณาปิดฟอร์มและตรวจประวัติ';
    }else el('paymentError').textContent='บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง ข้อมูลในฟอร์มยังอยู่';
  }finally{
    paymentSaving=false;
    el('savePaymentButton').textContent=saveLabel;el('paymentForm').removeAttribute('aria-busy');
    el('savePaymentButton').disabled=!!savedTransaction;
  }
}
function renderPaymentRows(){
  const table=document.querySelector('#payments table');if(!table.parentElement.classList.contains('table-wrap')){const wrap=document.createElement('div');wrap.className='table-wrap';table.before(wrap);wrap.append(table);}
  const search=el('paymentSearch').value.trim().toLocaleLowerCase(),date=el('paymentDateFilter').value,method=el('paymentMethodFilter').value,type=el('transactionTypeFilter').value;
  const sorted=contracts.flatMap(c=>buildTransactionDisplayRows(c.id)).filter(row=>['payment','interest','discount','promotion','interest_waiver'].includes(row.rowType)).sort(TransactionDisplayCore.compare);
  document.querySelector('#payments table tbody').innerHTML=sorted.filter(row=>{
    const t=row.transaction,customer=customers.find(c=>c.id===t.customer_id);
    return (!date||row.dateTime.slice(0,10)===date)&&(!method||row.paymentMethod===(paymentMethodLabels[method]||method))&&(!type||(row.rowType==='promotion'?'discount':row.rowType)===type)&&[t.customer_id,customer?.name,t.id,t.contract_id,row.note,transactionNotes(t)].some(v=>String(v||'').toLocaleLowerCase().includes(search));
  }).map(row=>{const t=row.transaction,fee=row.rowType==='interest',label={payment:'ชำระเงิน',interest:'ดอกเบี้ย',discount:'ส่วนลด',promotion:'โปรโมชั่น',interest_waiver:'ยกเว้นดอกเบี้ย'}[row.rowType];return `<tr tabindex="0" data-display-detail="${escapeHtml(row.id)}" data-transaction-id="${escapeHtml(t.id)}" data-payment-id="${escapeHtml(fee?row.id:t.id)}"><td>${transactionDateMarkup({...t,transaction_date:row.dateTime.slice(0,10),transaction_time:row.dateTime.slice(11)})}</td><td><span class="badge ${row.rowType==='payment'?'green':'amber'}">${label}</span></td><td>${escapeHtml(t.customer_id||'')}</td><td>${escapeHtml(customers.find(c=>c.id===t.customer_id)?.name||'-')}</td><td>#${escapeHtml(t.contract_id)}</td><td>${fee?'—':'฿'+money(row.rowType==='payment'?transactionPrincipal(t):t.amount)}</td><td>${fee?money(row.displayAmount):t.transaction_type==='payment'&&t.interest_amount>0?'฿'+money(t.interest_amount):'—'}</td><td>฿${money(row.balanceAfter)}</td><td>${escapeHtml(row.paymentMethod)}</td><td class="multiline">${escapeHtml(fee?row.note:transactionNotes(t))}</td><td>${displayTransactionActions(row)}</td></tr>`;}).join('')||'<tr><td colspan="11" class="muted">ไม่พบรายการ</td></tr>';
  renderFinancialOverview();
}
function syncPaymentTypeSegments(){
  const group=el('paymentTypeSegments');
  if(!group)return;
  group.innerHTML=Array.from(el('transactionType').options).map(option=>`<button type="button" data-payment-type="${escapeHtml(option.value)}" aria-pressed="${option.selected}" ${option.disabled?'disabled':''}>${escapeHtml(option.textContent)}</button>`).join('');
}
el('paymentTypeSegments')?.addEventListener('click',event=>{
  const button=event.target.closest('[data-payment-type]');
  if(!button||button.disabled)return;
  const type=button.dataset.paymentType;
  el('transactionType').value=type;switchTransactionType();
  el('paymentTypeSegments').querySelector(`[data-payment-type="${type}"]`)?.focus();
});
function switchTransactionType(){
  const discount=el('transactionType').value!=='payment',waiver=el('transactionType').value==='interest_waiver';
  el('paymentMethodField').hidden=discount;el('paymentMethod').disabled=discount;el('paymentMethod').required=!discount;
  el('paymentNote').required=discount;el('transactionDateLabel').textContent=discount?'วันที่ให้ส่วนลด *':'วันที่ชำระ *';
  el('transactionAmountLabel').textContent=discount?'จำนวนส่วนลด * (บาท)':'จำนวนเงินต้นที่ต้องการชำระ * (บาท)';
  if(editingTransactionId&&transactions.find(t=>t.id===editingTransactionId)?.interest_amount>0)el('transactionAmountLabel').textContent='ยอดรับเงินจริงเดิม รวมดอกเบี้ย (บาท)';
  el('transactionNoteLabel').textContent=discount?'เหตุผล / หมายเหตุ *':'หมายเหตุเพิ่มเติม';
  if(waiver){el('transactionDateLabel').textContent='วันที่ยกเว้นดอกเบี้ย *';el('transactionAmountLabel').textContent='ดอกเบี้ยที่ยกเว้น * (บาท)';}
  hidePaymentMethodEditor();clearPaymentErrors();
  if(quickPaymentState){renderQuickPaymentAmounts();updateQuickPaymentAmount();}
  updatePaymentOverdue();
  syncPaymentTypeSegments();
}
function resetQuickPayment(){
  if(quickPaymentState)releaseTransactionSummary();
  quickPaymentState=null;
  paymentQuickAmountHistory=null;quickAmountRenderKey='';
  el('paymentModal').classList.remove('quick-payment');
  el('paymentModal').classList.remove('summary-only');
  ['quickPaymentSteps','quickPaymentCard','quickPaymentAmounts','quickPaymentRemaining','quickPaymentSummary'].forEach(id=>el(id).hidden=true);
  el('paymentForm').hidden=false;el('paymentFooter').classList.remove('quick-footer');
  el('paymentAmountField').classList.remove('full');
  el('paymentMethodField').before?.(el('paymentAmountField'));
  ['paymentCustomerName','paymentCustomerId','paymentBalance','paymentContract'].forEach(id=>{const field=el(id).closest?.('.field');if(field)field.hidden=false;});
  el('quickPaymentNotice').textContent='';
}
function openQuickPayment(customerId,contractId=null){
  if(customers.find(c=>c.id===customerId)?.deletedAt)return backendNotice('ลูกค้าถูกลบ กรุณากู้คืนก่อนรับชำระ');
  if(!customerContracts(customerId,true).length)return;
  openPaymentForm(customerId,contractId);
  quickPaymentState={customerId,transactionId:null,data:null};
  el('paymentModal').classList.add('quick-payment');
  ['quickPaymentCard','quickPaymentRemaining'].forEach(id=>el(id).hidden=false);
  el('quickPaymentStep1').setAttribute('aria-current','step');el('quickPaymentStep2').removeAttribute('aria-current');
  el('paymentFooter').classList.add('quick-footer');el('paymentAmountField').classList.add('full');
  el('paymentDate').closest?.('.field')?.before(el('paymentAmountField'));
  el('paymentModalTitle').textContent='บันทึกชำระเงิน';el('savePaymentButton').textContent='บันทึกและสรุปรายการ';
  // The same form fields remain available to the original validator.
  ['paymentCustomerName','paymentCustomerId','paymentBalance'].forEach(id=>{const field=el(id).closest?.('.field');if(field)field.hidden=true;});
  const picker=el('paymentContract').closest?.('.field');if(picker)picker.hidden=customerContracts(customerId,true).length<=1;
  el('transactionType').value='payment';switchTransactionType();
  renderQuickPaymentCard();
  const body=el('paymentModal').querySelector?.('.payment-form-body');if(body)body.scrollTop=0;
  const box=el('paymentModal').querySelector?.('.modal-box');if(box)box.scrollTop=0;
  focusQuickPaymentAmount();
}
function focusQuickPaymentAmount(){
  el('paymentAmount').focus({preventScroll:true});
  const input=el('paymentAmount'),bounds=input.getBoundingClientRect?.(),body=el('paymentModal').querySelector?.('.payment-form-body')?.getBoundingClientRect?.();
  if(bounds&&body&&(bounds.top<body.top||bounds.bottom>body.bottom))input.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'auto'});
}
function quickPaymentContract(){return contracts.find(c=>c.id===el('paymentContract').value&&c.customer_id===paymentCustomerId);}
function renderQuickPaymentCard(){
  const c=quickPaymentContract(),customer=customers.find(c=>c.id===paymentCustomerId);if(!c||!customer)return;
  const totals=customerInstallmentTotals([c]);
  el('quickPaymentCard').innerHTML=`<header class="payment-customer-header"><div><b>${escapeHtml(customer.name)}</b><div class="payment-customer-meta">#${escapeHtml(customer.id)} · ${escapeHtml(c.product_name)}</div></div></header><dl class="payment-customer-metrics"><div><dt>ส่งยอด</dt><dd class="paid${totals.paid<0?' financial-negative':''}">฿${money(totals.paid)}</dd></div><div><dt>ยอดคงเหลือ</dt><dd class="balance">฿${money(totals.balance)}</dd></div></dl><div class="payment-cash-progress"><div class="progress" role="progressbar" title="${escapeHtml(ContractFinancialCore.progressDescription)}" aria-label="เปอร์เซ็นต์ผ่อน" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${totals.progressWidth.toFixed(1)}" aria-valuetext="${totals.progress.toFixed(1)}%"><div style="width:${totals.progressWidth}%"></div></div><span>${totals.progress.toFixed(1)}%</span></div>`;
  renderQuickPaymentAmounts();updateQuickPaymentAmount();
}
function invalidateQuickAmountHistory(contractId){quickAmountHistoryCache.delete(contractId);}
function smartQuickAmountHistory(contract){
  if(quickAmountHistoryCache.has(contract.id))return quickAmountHistoryCache.get(contract.id);
  // Replay only this contract's loaded ledger to exclude actual principal payoffs,
  // including older records without a remaining-balance snapshot.
  let remaining=moneyCents(contract.sale_price);const eligible=[];
  for(const transaction of contractLedger(contract)){
    if(transaction.transaction_type==='discount'){remaining-=moneyCents(transaction.amount);continue;}
    if(transaction.transaction_type!=='payment')continue;
    const cents=moneyCents(transactionPrincipal(transaction));
    if(!Number.isSafeInteger(cents)||cents<=0)continue;
    remaining-=cents;
    if(remaining>0){eligible.push(cents);if(eligible.length>30)eligible.shift();}
  }
  const groups=new Map();
  eligible.reverse().forEach((cents,recency)=>{
    if(!groups.has(cents))groups.set(cents,{cents,count:0,recency});
    groups.get(cents).count++;
  });
  const ranked=[...groups.values()].sort((a,b)=>b.count-a.count||a.recency-b.recency).map(group=>group.cents);
  quickAmountHistoryCache.set(contract.id,ranked);return ranked;
}
function prepareQuickAmountHistory(contract){
  paymentQuickAmountHistory=contract?{contractId:contract.id,ranked:smartQuickAmountHistory(contract)}:null;
  quickAmountRenderKey='';
}
function smartQuickAmounts(ranked,limit){
  const limitCents=moneyCents(limit),selected=[];
  // Defaults supplement insufficient history; they never outrank learned amounts.
  for(const cents of [...ranked,...[200,500,1000].map(moneyCents)]){
    if(cents>0&&cents<=limitCents&&!selected.includes(cents))selected.push(cents);
    if(selected.length===3)break;
  }
  return selected.map(cents=>cents/100);
}
function renderQuickPaymentAmounts(limit=null,details=null){
  const c=quickPaymentContract();
  el('quickPaymentAmounts').hidden=!quickPaymentState||el('transactionType').value!=='payment';
  if(!c||el('quickPaymentAmounts').hidden)return;
  const balance=limit??contractPaymentLimit(c,'payment',el('paymentDate').value||todayBangkok());
  const interestDue=typeof crmBackend!=='undefined'&&crmBackend.authenticated&&typeof details==='number'?details:0;
  const key=[c.id,moneyCents(balance),moneyCents(c.minimum_payment||0),moneyCents(interestDue)].join('|');if(key===quickAmountRenderKey)return;
  quickAmountRenderKey=key;
  const ranked=paymentQuickAmountHistory?.contractId===c.id?paymentQuickAmountHistory.ranked:[];
  const smart=smartQuickAmounts(ranked,balance).sort((a,b)=>a-b).map(value=>`<button type="button" data-smart-quick-amount data-quick-amount="${value}">${money(value)}</button>`).join('');
  const actions=[['ยอดขั้นต่ำ',c.minimum_payment||0,'minimum'],['ปิดยอดทั้งหมด',balance,'payoff']];
  el('quickPaymentAmounts').innerHTML=smart+actions.map(([label,value,action])=>`<button type="button" data-quick-action="${action}" data-quick-amount="${moneyCents(value)/100}"${action==='payoff'&&interestDue>0?`title="เงินต้น ฿${money(value)} + ดอกเบี้ย ฿${money(interestDue)} = รวม ฿${money((moneyCents(value)+moneyCents(interestDue))/100)}"`:''} ${(moneyCents(value)<=0&&!(action==='payoff'&&interestDue>0))||moneyCents(value)>moneyCents(balance)?'disabled':''}>${label}</button>`).join('');
}
el('quickPaymentAmounts').addEventListener('click',event=>{
  const button=event.target.closest('[data-quick-amount]');if(!button||button.disabled||!quickPaymentState||quickPaymentState.transactionId)return;
  el('paymentAmountError').textContent='';el('paymentAmount').removeAttribute('aria-invalid');
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated&&button.dataset.quickAction==='payoff')el('paymentInterestAmount').dataset.manual='';
  el('paymentAmount').value=button.dataset.quickAmount;updateQuickPaymentAmount();el('paymentAmount').focus();
});
function updateQuickPaymentAmount(){
  updatePaymentOverdue();
}
function showQuickPaymentSummary(transactionId){
  const data=recordedTransactionSummaryData(transactionId);if(!data)throw new Error('Missing recorded transaction');
  quickPaymentState.data=data;
  el('paymentForm').hidden=true;el('quickPaymentSummary').hidden=false;
  el('paymentModalTitle').textContent='สรุปรายการ';
  el('quickPaymentStep1').removeAttribute('aria-current');el('quickPaymentStep2').setAttribute('aria-current','step');
  el('paymentModal').classList.add('summary-only');el('quickPaymentSteps').hidden=true;
  el('quickPaymentReceipt').replaceChildren();
  el('quickPaymentSuccess').focus();
  retryQuickPaymentSummary();
}
function retryQuickPaymentSummary(){
  if(!quickPaymentState?.transactionId)return;
  if(!quickPaymentState.data){showQuickPaymentSummary(quickPaymentState.transactionId);return;}
  renderTransactionSummary(quickPaymentState.data,'paymentSummaryPages');
}
function finishQuickPayment(){
  closePayment();
  const search=el('customerSearch');search.focus({preventScroll:true});search.select();
}
function transactionSum(type,predicate=()=>true){return transactions.filter(t=>t.transaction_type===type&&predicate(t)).reduce((sum,t)=>sum+moneyCents(t.amount),0)/100;}
function renderFinancialOverview(){
  const today=todayBangkok(),month=today.slice(0,7),weekDate=new Date(today+'T00:00:00');weekDate.setDate(weekDate.getDate()-(weekDate.getDay()+6)%7);
  const week=formatDateInput(weekDate),values=document.querySelectorAll('#payments .kpi-value');
  [t=>t.transaction_date===today,t=>t.transaction_date>=week&&t.transaction_date<=today,t=>t.transaction_date.startsWith(month)&&t.transaction_date<=today].forEach((predicate,index)=>values[index].textContent='฿'+money(transactionSum('payment',predicate)));
  values[3].textContent=transactions.filter(t=>t.transaction_date===today).length;
  renderDashboardFollowUp(today);
}
function renderPaymentTrend(chart,series,labels){
  if(!chart||!series.length)return;
  const max=Math.max(1,...series),left=68,right=684,top=20,bottom=190;
  const points=series.map((value,index)=>({x:left+index*(right-left)/Math.max(1,series.length-1),y:bottom-value/max*(bottom-top),value,label:labels[index]}));
  const line=points.map(p=>`${p.x},${p.y}`).join(' ');
  const empty=series.every(v=>v===0);
  const grid=[0,.5,1].map(ratio=>`<path class="trend-grid" d="M${left} ${bottom-ratio*(bottom-top)}H${right}"/>${!empty||ratio===0?`<text x="${left-12}" y="${bottom-ratio*(bottom-top)+4}" text-anchor="end" fill="currentColor">${escapeHtml(money(empty?0:max*ratio))}</text>`:''}`).join('');
  let view=chart.querySelector('.trend-view');if(!view){view=document.createElement('div');view.className='trend-view';chart.appendChild(view);}
  view.innerHTML=`<svg viewBox="0 0 710 232" role="img" aria-label="แนวโน้มรับชำระเงินจริง"><title>ยอดรับชำระเงินจริง</title><desc>${escapeHtml(points.map(p=>`${p.label}: ${money(p.value)} บาท`).join(', '))}</desc>${grid}<polygon class="trend-area" points="${left},${bottom} ${line} ${right},${bottom}"/><polyline class="trend-line" points="${line}"/>${points.map(p=>`<circle class="trend-dot" cx="${p.x}" cy="${p.y}" r="4" tabindex="0" aria-label="${escapeHtml(`${p.label}: ฿${money(p.value)}`)}"><title>${escapeHtml(p.label)} · ฿${money(p.value)}</title></circle><text x="${p.x}" y="220" text-anchor="middle" fill="currentColor">${escapeHtml(p.label)}</text>`).join('')}</svg>${series.every(value=>value===0)?'<p class="chart-empty">ยังไม่มียอดรับชำระในช่วงนี้</p>':''}`;
}
function renderDashboardFollowUp(today){
  const target=el('dashboardFollowUp');if(!target)return;
  const overdue=contracts.filter(c=>installmentState(c,today).status==='overdue');
  const due=contracts.filter(c=>installmentState(c,today).status==='due');
  const activeContracts=contracts.filter(c=>contractPayableBalance(c)>0),targetFor=c=>typeof PaymentBehaviorCore!=='undefined'?PaymentBehaviorCore.handoverTarget(c):null;
  const eligible=activeContracts.filter(c=>targetFor(c)!==null),ready=eligible.filter(c=>calculateContractFinancials(c.id).deliveryProgress>=targetFor(c));
  const overview=document.querySelectorAll('#dashboard .kpi-value');
  overview[0].textContent='฿'+money(transactionSum('payment',t=>t.transaction_date===today));overview[1].textContent=new Set(due.map(c=>c.customer_id)).size;overview[2].textContent=new Set(overdue.map(c=>c.customer_id)).size;overview[3].textContent=activeContracts.length;
  el('overviewHandover').textContent=eligible.length?ready.length:'—';el('overviewHandover').title=eligible.length?'ตามเกณฑ์ที่ระบุในสัญญา':'ยังไม่ได้กำหนดเกณฑ์รับเครื่องในสัญญา';
  el('dashboardHandover').innerHTML=ready.slice(0,5).map(c=>{const customer=customers.find(item=>item.id===c.customer_id);return `<div class="follow-up-item"><div><button type="button" data-dashboard-customer="${escapeHtml(c.customer_id)}">${escapeHtml(customer?.name||c.customer_id)}</button><div class="follow-up-meta">${escapeHtml(c.product_name)}</div></div><span class="badge green">${calculateContractFinancials(c.id).netProgress.toFixed(1)}%</span></div>`;}).join('')||'<p class="muted">'+(eligible.length?'ไม่มีลูกค้าถึงเกณฑ์รับเครื่อง':'ยังไม่ได้กำหนดเกณฑ์รับเครื่องในสัญญา')+'</p>';
  const list=[...overdue,...due].sort((a,b)=>(a.next_due_date||'').localeCompare(b.next_due_date||'')).slice(0,5);
  target.innerHTML=list.map(c=>{const customer=customers.find(customer=>customer.id===c.customer_id),state=installmentState(c,today);return `<div class="follow-up-item"><div><button type="button" data-dashboard-customer="${escapeHtml(c.customer_id)}">${escapeHtml(customer?.name||c.customer_id)}</button><div class="follow-up-meta">${escapeHtml(c.product_name)} · ${displayDate(c.next_due_date)}</div></div><span class="badge ${state.status==='overdue'?'red':'amber'}">${state.status==='overdue'?'เกินกำหนด':'วันนี้'}</span></div>`;}).join('')||'<p class="muted">ไม่มีรายการที่ต้องติดตามวันนี้</p>';
  const active=contracts.filter(c=>contractPayableBalance(c)>0).length;
  el('dashboardContractStatus').innerHTML=`<div><dt>สัญญาที่กำลังผ่อน</dt><dd>${active} สัญญา</dd></div><div><dt>สัญญาปิดยอดแล้ว</dt><dd>${contracts.length-active} สัญญา</dd></div><div><dt>เงินต้นคงเหลือรวม</dt><dd>฿${money(contracts.reduce((sum,c)=>sum+moneyCents(getContractBalance(c)),0)/100)}</dd></div>`;
  const lateCustomers=new Set(overdue.map(c=>c.customer_id));

}
for(const id of ['dashboardFollowUp','dashboardHandover'])el(id)?.addEventListener('click',event=>{const button=event.target.closest('[data-dashboard-customer]');if(button)showCustomerProfile(button.dataset.dashboardCustomer);});

// Presentation only: the original note input, required state and validator stay in place.
(function initializePaymentNoteDisclosure(){
  const disclosure=document.querySelector('#paymentNoteDisclosure');if(!disclosure)return;
  const input=el('paymentNote'),summary=disclosure.querySelector('summary');
  function sync(reset=false){
    const wasRequired=disclosure.classList.contains('is-required');
    disclosure.classList.toggle('is-required',input.required);summary.hidden=input.required;
    if(input.required||input.value.trim()||el('paymentNoteError').textContent.trim())disclosure.open=true;
    else if(reset||wasRequired)disclosure.open=false;
    summary.textContent=disclosure.open?'− หมายเหตุเพิ่มเติม':'+ เพิ่มหมายเหตุ';
  }
  const originalOpen=openModal;openModal=function(id,...args){if(id==='paymentModal')sync(true);return originalOpen(id,...args);};
  const originalSwitch=switchTransactionType;switchTransactionType=function(...args){const result=originalSwitch(...args);sync();return result;};
  disclosure.addEventListener('toggle',()=>{if(input.required&&!disclosure.open)disclosure.open=true;summary.textContent=disclosure.open?'− หมายเหตุเพิ่มเติม':'+ เพิ่มหมายเหตุ';});
  el('paymentForm').addEventListener('reset',()=>queueMicrotask(()=>sync(true)));
  el('paymentForm').addEventListener('invalid',event=>{if(disclosure.contains(event.target))disclosure.open=true;},true);
  new MutationObserver(()=>{if(el('paymentNoteError').textContent.trim())sync();}).observe(el('paymentNoteError'),{childList:true,characterData:true,subtree:true});
})();
