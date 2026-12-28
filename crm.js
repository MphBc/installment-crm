const sidebarMobileMedia=window.matchMedia?.('(max-width:560px)');
const sidebarTabletMedia=window.matchMedia?.('(max-width:900px)');
let sidebarPreference=null,sidebarDrawerTrigger=null,sidebarTooltipButton=null;
function setSidebarCollapsed(collapsed,persist=false){
  const app=document.querySelector('.app');if(!app)return;
  app.classList.toggle('is-sidebar-collapsed',collapsed);
  const button=document.getElementById('sidebarCollapseButton'),label=collapsed?'ขยายเมนู':'ย่อเมนู';
  button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',label);button.title=label;
  button.querySelector('.sidebar-collapse-label').textContent=label;
  hideSidebarTooltip();
  if(persist){sidebarPreference=collapsed?'collapsed':'expanded';try{window.localStorage.setItem('installmentCRM.sidebar',sidebarPreference);}catch{}}
}
function toggleSidebarCollapse(){
  const app=document.querySelector('.app');if(app)setSidebarCollapsed(!app.classList.contains('is-sidebar-collapsed'),true);
}
function closeSidebarDrawer(restoreFocus=false){
  const app=document.querySelector('.app');if(!app)return;
  const wasOpen=app.classList.contains('is-drawer-open');
  app.classList.remove('is-drawer-open');document.body.classList.remove('sidebar-drawer-open');
  document.getElementById('sidebarBackdrop').hidden=true;
  document.getElementById('sidebarMobileToggle').setAttribute('aria-expanded','false');
  document.querySelector('.main').inert=false;document.querySelector('.mobile-menu-bar').inert=false;
  const sidebar=document.getElementById('appSidebar');sidebar.inert=!!sidebarMobileMedia?.matches;
  sidebar.removeAttribute('aria-modal');sidebar.removeAttribute('role');
  if(sidebarMobileMedia?.matches)sidebar.setAttribute('aria-hidden','true');else sidebar.removeAttribute('aria-hidden');
  if(wasOpen&&restoreFocus)sidebarDrawerTrigger?.focus();
}
function toggleAppNavigation(button){
  const app=document.querySelector('.app');if(!app||!sidebarMobileMedia?.matches)return;
  if(app.classList.contains('is-drawer-open')){closeSidebarDrawer(true);return;}
  sidebarDrawerTrigger=button||document.activeElement;hideSidebarTooltip();
  const sidebar=document.getElementById('appSidebar');sidebar.inert=false;sidebar.removeAttribute('aria-hidden');
  sidebar.setAttribute('role','dialog');sidebar.setAttribute('aria-modal','true');
  app.classList.add('is-drawer-open');document.body.classList.add('sidebar-drawer-open');
  document.getElementById('sidebarBackdrop').hidden=false;
  document.getElementById('sidebarMobileToggle').setAttribute('aria-expanded','true');
  document.querySelector('.main').inert=true;document.querySelector('.mobile-menu-bar').inert=true;
  sidebar.querySelector('[aria-current="page"]')?.focus();
}
function hideSidebarTooltip(){
  document.getElementById('sidebarTooltip')?.setAttribute('hidden','');
  if(sidebarTooltipButton?.getAttribute('aria-describedby')==='sidebarTooltip')sidebarTooltipButton.removeAttribute('aria-describedby');
  sidebarTooltipButton=null;
}
function showSidebarTooltip(event){
  const button=event.target.closest('.nav-btn'),app=document.querySelector('.app');
  if(!button||sidebarMobileMedia?.matches||!app?.classList.contains('is-sidebar-collapsed'))return;
  hideSidebarTooltip();sidebarTooltipButton=button;
  const tip=document.getElementById('sidebarTooltip'),rect=button.getBoundingClientRect();
  tip.textContent=button.getAttribute('aria-label');tip.hidden=false;
  tip.style.left=(rect.right+10)+'px';tip.style.top=Math.max(8,Math.min(window.innerHeight-tip.offsetHeight-8,rect.top+(rect.height-tip.offsetHeight)/2))+'px';
  button.setAttribute('aria-describedby','sidebarTooltip');
}
function initializeSidebar(){
  const app=document.querySelector('.app');if(!app)return;
  try{const saved=window.localStorage.getItem('installmentCRM.sidebar');if(['collapsed','expanded'].includes(saved))sidebarPreference=saved;}catch{}
  setSidebarCollapsed(sidebarPreference?sidebarPreference==='collapsed':!!sidebarTabletMedia?.matches);
  closeSidebarDrawer();
  sidebarMobileMedia?.addEventListener('change',()=>{closeSidebarDrawer(true);hideSidebarTooltip();});
  sidebarTabletMedia?.addEventListener('change',()=>{if(sidebarPreference===null)setSidebarCollapsed(!!sidebarTabletMedia.matches);});
  const nav=document.getElementById('appNavigation');
  nav.addEventListener('pointerover',showSidebarTooltip);nav.addEventListener('focusin',showSidebarTooltip);
  const hideOnLeave=event=>{if(!sidebarTooltipButton?.contains(event.relatedTarget))hideSidebarTooltip();};
  nav.addEventListener('pointerout',hideOnLeave);nav.addEventListener('focusout',hideOnLeave);nav.addEventListener('scroll',hideSidebarTooltip);
}
document.addEventListener('keydown',event=>{
  const app=document.querySelector('.app');if(!app)return;
  if(event.key==='Escape')hideSidebarTooltip();
  if(!app.classList.contains('is-drawer-open'))return;
  if(event.key==='Escape'){event.preventDefault();closeSidebarDrawer(true);return;}
  if(event.key==='Tab'){
    const buttons=[...document.getElementById('appSidebar').querySelectorAll('button:not([disabled])')].filter(button=>button.offsetParent!==null);
    const first=buttons[0],last=buttons.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
});
initializeSidebar();
function go(id){
  if(typeof navigationPageAllowed==='function'&&!navigationPageAllowed(id))return false;
  closeProductMenu();
  closePriceMenu();
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  const menuPage=id==='customerDetail'?'customers':id==='contractDetail'?'contracts':id;
  document.querySelectorAll('.nav-btn').forEach(b=>{const active=b.dataset.page===menuPage;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  document.title='Future AK One · '+(document.querySelector('.nav-btn[data-page="'+menuPage+'"] .nav-label')?.textContent||'Future AK One');
  if(id==='settings'&&typeof showSettingsSection==='function')showSettingsSection();
  hideSidebarTooltip();closeSidebarDrawer(true);
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.nav-btn').forEach(btn=>btn.addEventListener('click',()=>go(btn.dataset.page)));
function showProfile(id='2501'){showCustomerProfile(id);}
function hideProfile(){visibleProfileCustomerId=null;visibleContractDetailId=null;go('customers');}
function openPayment(customerId=null,contractId=null){openPaymentForm(customerId,contractId)}
function closePayment(){closeModal('paymentModal')}
function openCustomer(){
  selectedPriceSnapshot=null;customerSelectionState={value:'',priceId:''};
  customerSaveCommitted=false;
  customerFormMode='customer';
  el('customerModal').classList.remove('contract-only');el('contractCustomerSummary').hidden=true;el('startDateLabel').textContent='วันที่เริ่มผ่อน *';
  document.getElementById('customerForm').reset();
  el('initialDiscount').setCustomValidity('');el('initialDiscountNote').setCustomValidity('');
  document.getElementById('customerName').setCustomValidity('');
  el('customerError').textContent='';el('existingCustomerField').hidden=true;
  el('existingCustomer').required=false;
  el('customerModalTitle').textContent='เพิ่มลูกค้าใหม่';el('customerModalSubtitle').textContent='ระบบจะสร้างรหัสลูกค้าและบันทึกราคาตามสัญญาให้อัตโนมัติ';
  el('saveCustomerButton').textContent='บันทึกลูกค้า';
  ['customerName','customerAge','customerNationality','customerPhone'].forEach(id=>el(id).readOnly=false);
  document.getElementById('customerId').value=nextCustomerId();
  el('customerId').readOnly=false;el('customerId').dataset.suggested=el('customerId').value;delete el('customerId').dataset.manual;el('customerId').setCustomValidity('');
  document.getElementById('startDate').value=todayBangkok();
  populateProductSelect();fillCustomerProduct();switchDueField();calculateNextDue();
  openModal('customerModal');showCustomerWizardStep(1);
}
function closeCustomer(){closeModal('customerModal')}

document.getElementById('startDate').value=todayBangkok();

const monthlyDayEl = document.getElementById('monthlyDay');
if (monthlyDayEl && monthlyDayEl.options.length === 0){
  for(let i=1;i<=31;i++){
    const o=document.createElement('option');
    o.textContent=`วันที่ ${i}`;
    o.value=i;
    monthlyDayEl.appendChild(o);
  }
}

function switchDueField(){
  const frequencyEl=document.getElementById('frequency');
  if(!frequencyEl) return;
  const v=frequencyEl.value;
  document.getElementById('weeklyField').style.display=v==='weekly'?'flex':'none';
  document.getElementById('monthlyField').style.display=v==='monthly'?'flex':'none';
  document.getElementById('dailyField').style.display=v==='daily'?'flex':'none';
}

function formatDateInput(date){
  const y=date.getFullYear();
  const m=String(date.getMonth()+1).padStart(2,'0');
  const d=String(date.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}

function daysInMonth(year, monthIndex){
  return new Date(year, monthIndex + 1, 0).getDate();
}

function calculateNextDue(){
  const frequency=el('frequency').value;
  const dueDay=frequency==='daily'?null:Number(el(frequency==='weekly'?'weeklyDay':'monthlyDay').value);
  el('nextDueDate').value=computeNextDueDate(el('startDate').value,frequency,dueDay);
}

// PRODUCT -> PRODUCT_PRICE; CUSTOMER -> CONTRACT -> PAYMENT; PRODUCT -> CONTRACT.
// Foreign keys live on contracts/transactions, so each customer can have many contracts.
const products = [
  {id:'P0001',name:'iPhone 16 Pro',brand:'Apple',model:'iPhone 16 Pro',capacity:'256GB',color:'Natural Titanium',purchasePrice:39000,shippingCost:0,otherCost:0,supplierDiscount:0,salePrice:49900,totalCost:39000,status:'available',prices:[
    {id:'PR001',name:'ราคาปกติ',price:49900,effective_date:'2025-07-01',active:true},
    {id:'PR002',name:'ราคาลูกค้าเก่า',price:48500,effective_date:'2025-07-01',active:true},
    {id:'PR003',name:'ราคาโปรโมชั่น',price:47900,effective_date:'2025-07-01',active:true},
    {id:'PR004',name:'ราคาผ่อนพิเศษ',price:51900,effective_date:'2025-07-01',active:true}
  ]},
  {id:'P0002',name:'iPad Gen11',brand:'Apple',model:'iPad Gen11',capacity:'128GB / WiFi',color:'Silver',purchasePrice:14000,shippingCost:0,otherCost:0,supplierDiscount:0,salePrice:18900,totalCost:14000,status:'reserved',prices:[{id:'PR005',name:'ราคาปกติ',price:18900,effective_date:'2025-07-01',active:true}]},
  {id:'P0003',name:'iPhone 14',brand:'Apple',model:'iPhone 14',capacity:'128GB',color:'Blue',purchasePrice:16000,shippingCost:0,otherCost:0,supplierDiscount:0,salePrice:20900,totalCost:16000,status:'sold',prices:[{id:'PR006',name:'ราคาปกติ',price:20900,effective_date:'2025-07-01',active:true}]}
];
const priceCostFields=['purchasePrice','shippingCost','otherCost','supplierDiscount'];
products.forEach(product=>product.prices.forEach(price=>{
  priceCostFields.forEach(key=>{if(price[key]==null)price[key]=product[key]||0;});
  price.totalCost=calculatePriceCosts(price).totalCost;
}));
const productOptionFields={brand:'productBrand',model:'productModel',color:'productColor',capacity:'productCapacity'};
const productOptions=Object.fromEntries(Object.keys(productOptionFields).map(key=>[key,[...new Set(products.map(p=>p[key]).filter(Boolean))]]));
function populateProductOptions(key,selected=''){
  const select=el(productOptionFields[key]);
  select.replaceChildren();
  productOptions[key].forEach(value=>select.add(new Option(value,value)));
  const addOption=new Option('+ เพิ่มรายการ…','');
  addOption.dataset.action='add';
  select.add(addOption);
  select.value=productOptions[key].includes(selected)?selected:(productOptions[key][0]||'');
  select.dataset.previousValue=select.value;
}
function handleProductOptionSelection(key){
  const select=el(productOptionFields[key]);
  if(select.selectedOptions[0]?.dataset.action==='add'){
    select.value=select.dataset.previousValue||'';
    showProductOption(key);
  }else{
    select.dataset.previousValue=select.value;
    hideProductOption(key);
  }
}
function showProductOption(key){
  el(key+'OptionEditor').hidden=false;
  el(key+'OptionInput').focus();
}
function hideProductOption(key){
  el(key+'OptionEditor').hidden=true;
  el(key+'OptionInput').value='';
  el(key+'OptionInput').setCustomValidity('');
}
function addProductOption(key){
  const input=el(key+'OptionInput'),value=input.value.trim();
  input.setCustomValidity(value?'':'กรุณากรอกชื่อรายการ');
  if(!input.reportValidity())return;
  const existing=productOptions[key].find(item=>item.toLocaleLowerCase()===value.toLocaleLowerCase());
  if(!existing)productOptions[key].push(value);
  populateProductOptions(key,existing||value);
  hideProductOption(key);el(productOptionFields[key]).focus();
}
function handleProductOptionKey(event,key){
  if(event.key==='Enter'){event.preventDefault();addProductOption(key);}
}
const customers = [{id:'2501',name:'นาย A',age:42,nationality:'ไทย',phone:'090-xxx-xxxx'}, {id:'2509',name:'น.ส. B',age:30,nationality:'ไทย',phone:'091-xxx-xxxx'}, {id:'2511',name:'นาย C',age:35,nationality:'ไทย',phone:'092-xxx-xxxx'}];
const contracts = [
  {id:'C001',customer_id:'2501',product_id:'P0001',product_name:'iPhone 16 Pro',details:'256GB',price_id:'PR001',price_name_snapshot:'ราคาปกติ',base_price_snapshot:49900,sale_price:49900,cost_snapshot:39000,paid:17400,start_date:'2025-07-11',installment_type:'ผ่อนไปใช้ไป',frequency:'weekly',due_day:0,minimum_payment:200,next_due_date:'2026-10-18'},
  {id:'C009',customer_id:'2509',product_id:'P0002',product_name:'iPad Gen11',details:'128GB / WiFi',price_id:'PR005',price_name_snapshot:'ราคาปกติ',base_price_snapshot:18900,sale_price:18900,cost_snapshot:14000,paid:6000,start_date:'2025-07-11',installment_type:'ผ่อนไปใช้ไป',frequency:'weekly',due_day:0,minimum_payment:200,next_due_date:'2026-10-18'},
  {id:'C011',customer_id:'2511',product_id:'P0003',product_name:'iPhone 14',details:'128GB',price_id:'PR006',price_name_snapshot:'ราคาปกติ',base_price_snapshot:20900,sale_price:20900,cost_snapshot:16000,paid:20900,start_date:'2025-07-11',installment_type:'ผ่อนไปใช้ไป',frequency:'weekly',due_day:0,minimum_payment:200,next_due_date:'2026-10-18'}
];
const transactions = [
  {id:'PAY001',contract_id:'C001',date:'2026-10-11',amount:500,channel:'ธนาคาร'},
  {id:'PAY002',contract_id:'C009',date:'2026-10-11',amount:1000,channel:'เงินสด'},
  {id:'PAY003',contract_id:'C011',date:'2026-10-10',amount:300,channel:'ธนาคาร'},
  {id:'PAY004',contract_id:'C001',date:'2026-10-10',amount:300,channel:'ธนาคาร'},
  {id:'PAY005',contract_id:'C001',date:'2026-10-03',amount:200,channel:'ธนาคาร'},
  {id:'PAY006',contract_id:'C001',date:'2026-09-26',amount:500,channel:'เงินสด'},
  // Earlier mock receipts make the complete ledger match the existing totals.
  {id:'PAY007',contract_id:'C001',date:'2026-09-01',amount:15900,channel:'อื่น ๆ',note:'ยอดชำระก่อนรายการตัวอย่าง'},
  {id:'PAY008',contract_id:'C009',date:'2026-09-01',amount:5000,channel:'อื่น ๆ',note:'ยอดชำระก่อนรายการตัวอย่าง'},
  {id:'PAY009',contract_id:'C011',date:'2026-09-01',amount:20600,channel:'อื่น ๆ',note:'ยอดชำระก่อนรายการตัวอย่าง'}
];
// Compatibility alias for the existing UI entry points.
const payments=transactions;
const statusLabels = {available:'พร้อมขาย',reserved:'จองแล้ว',sold:'ขายแล้ว',cancelled:'ยกเลิก'};
const moneyFormat = new Intl.NumberFormat('th-TH',{maximumFractionDigits:2});
const money = value => moneyFormat.format(value);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el = id => document.getElementById(id);
function todayBangkok(){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part=type=>parts.find(p=>p.type===type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function nextCustomerId(){return CustomerCodeCore.available(typeof crmBackend!=='undefined'?crmBackend.state?.customer_code?.next??CustomerCodeCore.pointer(null,customers):CustomerCodeCore.pointer(null,customers),customers);}
function nextProductId(){return 'P'+String(Math.max(0,...products.map(p=>Number(p.id.slice(1))))+1).padStart(4,'0');}
function nextContractId(){return 'C'+String(Math.max(0,...contracts.map(c=>Number(c.id.slice(1))))+1).padStart(3,'0');}
const modalTriggers=new Map();
function openModal(id){
  modalTriggers.set(id,document.activeElement);
  el(id).classList.add('open');document.body.classList.add('modal-open');
  const first=el(id).querySelector('input:not([readonly]):not([disabled]):not([tabindex="-1"]),select:not([disabled]):not([tabindex="-1"]),textarea,button');
  if(first)first.focus();
}
function closeModal(id){
  if(id==='editCustomerModal'&&typeof customerDeleteState!=='undefined'&&customerDeleteState.busy)return;
  if(id==='editCustomerModal'&&typeof customerEditSaving!=='undefined'&&customerEditSaving)return;
  if(id==='archivedCustomersModal'&&typeof customerRestoreState!=='undefined'&&customerRestoreState.busy)return;
  if(id==='paymentModal'&&typeof crmBackend!=='undefined'&&crmBackend.authenticated&&paymentSaving)return;
  closePriceMenu();
  if(id==='paymentModal')resetQuickPayment();
  if(id==='transactionSummaryModal')releaseTransactionSummary();
  if(id==='contractDocumentModal'&&typeof resetContractDocument==='function')resetContractDocument();
  if(id==='productModal'){releaseProductImageDraft();productPriceDraft=[];}
  if(id==='productImageModal')viewingProductImageId=null;
  el(id).classList.remove('open');
  if(!document.querySelector('.modal.open'))document.body.classList.remove('modal-open');
  const trigger=modalTriggers.get(id);modalTriggers.delete(id);
  if(trigger && trigger.isConnected)trigger.focus();
}
document.querySelectorAll('.modal').forEach(modal=>{
  modal.addEventListener('click',e=>{if(e.target===modal)closeModal(modal.id);});
  modal.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();closeModal(modal.id);}
    if(e.key==='Tab'){
      const nodes=[...modal.querySelectorAll('input,select,textarea,button,a[href],[tabindex]:not([tabindex="-1"])')].filter(n=>!n.disabled && n.tabIndex!==-1 && n.getClientRects().length);
      const first=nodes[0],last=nodes[nodes.length-1];
      if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus();}
    }
  });
});
function renderProducts(){
  const search=el('productSearch').value.trim().toLocaleLowerCase();
  const status=el('productStatusFilter').value;
  closeProductMenu();
  const matches=products.filter(p=>!p.deletedAt && (!status || p.status===status) && [p.id,p.name,p.model,p.brand,p.capacity,p.color,...(p.variants||[]).flatMap(v=>[v.sku,v.capacity,v.color])].some(v=>String(v??'').toLocaleLowerCase().includes(search)));
  el('productRows').innerHTML=matches.map(p=>{
    const secondary=[p.brand,p.model&&p.model!==p.name?p.model:'',typeof productVariantSummary==='function'&&p.variants?.length?productVariantSummary(p):p.capacity].filter(Boolean).join(' · ');
    const images=getProductImages(p);
    return `<tr><td>${escapeHtml(p.id)}</td><td><div class="product-name-cell">${typeof ProductImages!=='undefined'?images.length?`<button class="product-thumbnail" data-view-image="${p.id}" aria-label="ดูรูป ${escapeHtml(p.name)}">${ProductImages.markup(p)}</button>`:ProductImages.markup(p):''}<div><div>${escapeHtml(p.name)}</div><div class="product-secondary">${escapeHtml(secondary)}</div>${images.length>1?`<div class="product-image-count">${images.length} รูป</div>`:''}</div></div></td><td>${getActivePrices(p).length?money(p.salePrice):'<span class="muted">ไม่มีราคาที่ใช้งาน</span>'}</td><td><button type="button" data-product-menu="${p.id}" aria-label="จัดการ ${escapeHtml(p.name)}" aria-haspopup="menu" aria-controls="productActionMenu" aria-expanded="false">⋮</button></td></tr>`;
  }).join('') || '<tr><td colspan="4" class="muted">ไม่พบสินค้า</td></tr>';
}
el('productRows').addEventListener('click',e=>{
  const button=e.target.closest('[data-product-menu]');if(button)toggleProductMenu(button);
  const imageButton=e.target.closest('[data-view-image]');if(imageButton){imageButton.focus();showProductImage(imageButton.dataset.viewImage);}
});
let productMenuId=null,productMenuTrigger=null,detailsProductId=null,pendingDeleteProductId=null;
function closeProductMenu(restoreFocus=false){
  const menu=document.getElementById('productActionMenu');if(!menu)return;
  menu.hidden=true;
  if(productMenuTrigger){productMenuTrigger.setAttribute('aria-expanded','false');if(restoreFocus&&productMenuTrigger.isConnected)productMenuTrigger.focus();}
  productMenuId=null;
}
function toggleProductMenu(button){
  const same=productMenuId===button.dataset.productMenu&&!el('productActionMenu').hidden;
  closeProductMenu();if(same)return;
  productMenuId=button.dataset.productMenu;productMenuTrigger=button;
  const menu=el('productActionMenu');menu.hidden=false;button.setAttribute('aria-expanded','true');
  const rect=button.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(rect.right-menu.offsetWidth,innerWidth-menu.offsetWidth-8))+'px';
  const preferredTop=rect.bottom+menu.offsetHeight+8>innerHeight?rect.top-menu.offsetHeight-4:rect.bottom+4;
  menu.style.top=Math.max(8,Math.min(preferredTop,innerHeight-menu.offsetHeight-8))+'px';
  menu.querySelector('button').focus();
}
el('productActionMenu').addEventListener('click',e=>{
  const button=e.target.closest('[data-product-action]');if(!button)return;
  const id=productMenuId;closeProductMenu(true);
  if(button.dataset.productAction==='details')showProductDetails(id);
  if(button.dataset.productAction==='edit')openProduct(id);
  if(button.dataset.productAction==='delete')requestDeleteProduct(id);
});
document.addEventListener('click',e=>{if(!el('productActionMenu').contains(e.target)&&!e.target.closest('[data-product-menu]'))closeProductMenu();});
el('productActionMenu').addEventListener('keydown',e=>{
  const buttons=[...el('productActionMenu').querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();closeProductMenu(true);}
  if(e.key==='Tab')closeProductMenu(true);
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
    e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next].focus();
  }
});
window.addEventListener('resize',()=>closeProductMenu());
window.addEventListener('scroll',()=>closeProductMenu(),true);
function showProductDetails(id){
  const p=products.find(p=>p.id===id&&!p.deletedAt);if(!p)return;detailsProductId=id;
  const fields=[['รหัสสินค้า',p.id],['ชื่อสินค้า',p.name],['แบรนด์',p.brand],['รุ่น',p.model],['ความจุ',p.capacity],['สี',p.color],['สถานะ',statusLabels[p.status]],['รายละเอียดเพิ่มเติม',p.description||'-']];
  const images=getProductImages(p);
  el('productDetailsContent').innerHTML='<h3 style="margin-bottom:8px">รูปสินค้า</h3>'+(images.length?'<div class="product-gallery">'+images.map((src,index)=>`<button type="button" class="product-gallery-button" data-view-image="${p.id}" data-image-index="${index}" aria-label="ดูรูปที่ ${index+1} ของ ${escapeHtml(p.name)}">${typeof ProductImages!=='undefined'?ProductImages.markupRef(src,p.name):''}</button>`).join('')+'</div>':'<p class="muted">ยังไม่มีรูปสินค้า</p>')+'<dl class="product-detail-grid">'+fields.map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHtml(value||'-')}</dd></div>`).join('')+'</dl>'+`<div class="price-section"><div class="topbar"><h3 style="margin:0">รายการราคา</h3><button type="button" onclick="openPriceEditor('master')">+ เพิ่มราคา</button></div><div class="table-wrap"><table><thead><tr><th>ชื่อราคา</th><th>ราคา</th><th>ต้นทุนรวม</th><th>กำไรคาดการณ์</th><th>Margin %</th><th>สถานะ</th><th>เมนู</th></tr></thead><tbody id="productDetailsPrices">${priceRowsMarkup(p.prices,'master',p.id)}</tbody></table></div></div>`;
  if(!el('productDetailsModal').classList.contains('open'))openModal('productDetailsModal');
}
function editProductFromDetails(){closeModal('productDetailsModal');openProduct(detailsProductId);}
function requestDeleteProduct(id){
  const product=products.find(p=>p.id===id&&!p.deletedAt);if(!product)return;
  pendingDeleteProductId=id;el('deleteProductMessage').textContent=`ต้องการลบ ${product.id} · ${product.name} ออกจากรายการสินค้าใช่ไหม? สัญญาที่มีอยู่จะยังเก็บข้อมูลเดิมไว้`;
  openModal('deleteProductModal');
}
function confirmDeleteProduct(){
  const product=products.find(p=>p.id===pendingDeleteProductId&&!p.deletedAt);if(!product)return;
  // Retain the master record for existing contract references and never reuse its ID.
  product.deletedAt=todayBangkok();pendingDeleteProductId=null;
  closeModal('deleteProductModal');renderProducts();
}
let editingProductId=null;
el('productDetailsContent').addEventListener('click',e=>{const button=e.target.closest('[data-view-image]');if(button){button.focus();showProductImage(button.dataset.viewImage,Number(button.dataset.imageIndex));}});
function getProductImages(product){return product?.images|| (product?.image?[product.image]:[]);}
let productImageDraft=[];
let viewingProductImageId=null,viewingProductImageIndex=0;
function releaseProductImageDraft(){
  productImageDraft.forEach(src=>{if(!products.some(p=>getProductImages(p).includes(src)))URL.revokeObjectURL(src);});
  productImageDraft=[];
}
function renderProductImagePreview(){
  el('productImagePreview').hidden=!productImageDraft.length;
  el('productImageGallery').innerHTML=productImageDraft.map((src,index)=>`<div class="product-image-tile">${typeof ProductImages!=='undefined'?ProductImages.markupRef(src):''}<span class="muted" style="font-size:12px">${index===0?'รูปหลัก':`รูปที่ ${index+1}`}</span><button type="button" data-remove-image="${index}" aria-label="ลบรูปที่ ${index+1}">ลบรูป</button></div>`).join('');
}
function attachProductImage(){
  const files=[...el('productImageInput').files];if(!files.length)return;
  if(files.some(file=>!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>5*1024*1024)){
    el('productImageError').textContent='กรุณาเลือกรูป JPG, PNG, WebP หรือ GIF ขนาดไม่เกิน 5 MB ต่อรูป';
    el('productImageInput').value='';return;
  }
  productImageDraft.push(...files.map(file=>URL.createObjectURL(file)));
  el('productImageInput').value='';el('productImageError').textContent='';renderProductImagePreview();
}
function removeProductImage(index){
  const [src]=productImageDraft.splice(index,1);
  if(src&&!products.some(p=>getProductImages(p).includes(src)))URL.revokeObjectURL(src);
  el('productImageError').textContent='';renderProductImagePreview();
}
el('productImageGallery').addEventListener('click',e=>{const button=e.target.closest('[data-remove-image]');if(button)removeProductImage(Number(button.dataset.removeImage));});
async function showProductImage(id,index=0){
  const product=products.find(p=>p.id===id),images=getProductImages(product);if(!images.length)return;
  viewingProductImageId=id;viewingProductImageIndex=Math.max(0,Math.min(index,images.length-1));
  const image=el('productLargeImage'),unavailable=el('productImageUnavailable');image.hidden=true;unavailable.hidden=true;image.onload=()=>{image.hidden=false;unavailable.hidden=true;};image.onerror=()=>{image.hidden=true;unavailable.hidden=false;};
  if(!el('productImageModal').classList.contains('open'))openModal('productImageModal');
  el('productImageTitle').textContent=product.name;const requested=images[viewingProductImageIndex];try{const source=typeof ProductImages!=='undefined'?await ProductImages.resolve(requested,'original'):requested;if(viewingProductImageId!==id||getProductImages(products.find(p=>p.id===id))[viewingProductImageIndex]!==requested)return;if(source)image.src=source;else unavailable.hidden=false;}catch{if(viewingProductImageId===id){image.removeAttribute('src');unavailable.hidden=false;}}image.alt=`${product.name} รูปที่ ${viewingProductImageIndex+1}`;
  el('productImagePosition').textContent=`${viewingProductImageIndex+1} / ${images.length}`;
  el('productImagePrevious').disabled=viewingProductImageIndex===0;el('productImageNext').disabled=viewingProductImageIndex===images.length-1;
  if(!el('productImageModal').classList.contains('open'))openModal('productImageModal');
}
function shiftProductImage(direction){showProductImage(viewingProductImageId,viewingProductImageIndex+direction);}
el('productImageModal').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();shiftProductImage(e.key==='ArrowLeft'?-1:1);}});
function openProduct(id=null){
  releaseProductImageDraft();
  const product=products.find(p=>p.id===id);
  editingProductId=product?product.id:null;
  productPriceDraft=(product?.prices||[]).map(price=>({...price}));
  el('productForm').reset();el('productError').textContent='';
  productImageDraft=[...getProductImages(product)];el('productImageError').textContent='';renderProductImagePreview();
  Object.keys(productOptionFields).forEach(key=>{hideProductOption(key);populateProductOptions(key,product?product[key]:'');});
  el('productModalTitle').textContent=product?'แก้ไขสินค้า':'เพิ่มสินค้า';
  const mapping={productName:'name',productBrand:'brand',productModel:'model',productCapacity:'capacity',productColor:'color',productDescription:'description',productStatus:'status'};
  el('productId').value=product?product.id:nextProductId();
  if(product)Object.entries(mapping).forEach(([field,key])=>el(field).value=product[key]??'');
  renderDraftPrices();openModal('productModal');
}
function closeProduct(){closeModal('productModal');}
function calculatePriceCosts(price){
  const number=key=>Number(price[key])||0;
  const total=number('purchasePrice')+number('shippingCost')+number('otherCost')-number('supplierDiscount');
  return {totalCost:Math.round((total+Number.EPSILON)*100)/100};
}
function saveProduct(event){
  event.preventDefault();if(!el('productForm').reportValidity())return;
  let variantFields={};try{if(typeof productVariantFields==='function')variantFields=productVariantFields();}catch(error){el('productError').textContent=error.message;return;}
  if(!el('productName').value.trim()){el('productError').textContent='กรุณากรอกชื่อสินค้า';return;}
  if(!productPriceDraft.length||productPriceDraft.some(p=>!p.name.trim()||!Number.isFinite(p.price)||p.price<=0||calculatePriceCosts(p).totalCost<0)){
    el('productError').textContent='กรุณาเพิ่มรายการราคาอย่างน้อย 1 รายการ และราคาต้องมากกว่า 0';return;
  }
  const product={id:editingProductId||nextProductId(),name:el('productName').value.trim(),brand:el('productBrand').value.trim(),model:el('productModel').value.trim(),capacity:el('productCapacity').value.trim(),color:el('productColor').value.trim(),
    description:el('productDescription').value.trim(),images:[...productImageDraft],prices:productPriceDraft.map(price=>({...price})),status:el('productStatus').value,...variantFields,...(typeof productImageFields==='function'?productImageFields():{})};
  syncRecommendedPrice(product);
  const index=products.findIndex(p=>p.id===editingProductId);
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated)return persistBackendProduct(product,index);
  const previousImages=index<0?[]:getProductImages(products[index]);
  if(index<0)products.push(product);else products[index]=product;
  previousImages.forEach(src=>{if(!products.some(p=>getProductImages(p).includes(src)))URL.revokeObjectURL(src);});
  renderProducts();closeProduct();
}
function customerProductSelection(value=el('customerProduct').value){
  for(const product of products){const variant=product.variants?.find(v=>v.id===value);if(variant||!product.variants?.length&&product.id===value)return {product,variant:variant||null};}return {product:null,variant:null};
}
function selectedCustomerVariant(){return customerProductSelection().variant;}
function customerSelectionPrices({product,variant}=customerProductSelection()){return getActivePrices(product).filter(price=>!product?.variants?.length||price.variant_id===variant?.id);}
let customerSelectionState={value:'',priceId:''};
function confirmCustomerSelectionChange(kind,force){
  const changed=kind==='product'?el('customerProduct').value!==customerSelectionState.value:el('customerPrice').value!==customerSelectionState.priceId;
  const edited=selectedPriceSnapshot&&el('contractPrice').value!==''&&moneyCents(el('contractPrice').value)!==moneyCents(selectedPriceSnapshot.price);
  if(!force&&changed&&edited&&!window.confirm('คุณแก้ไขราคาขายตามสัญญาไว้แล้ว ต้องการเปลี่ยนสินค้า/รายการราคาและใช้ราคาเริ่มต้นใหม่หรือไม่?')){el('customerProduct').value=customerSelectionState.value;el('customerPrice').value=customerSelectionState.priceId;if(typeof SearchableDropdown!=='undefined')SearchableDropdown.refresh();return false;}return true;
}
function populateProductSelect(select=el('customerProduct')){
  const previous=select.value;select.replaceChildren(new Option('เลือกสินค้า / SKU',''));
  for(const product of products){if(product.deletedAt||product.active===false||['sold','cancelled'].includes(product.status))continue;
    if(product.variants?.length){for(const variant of product.variants.filter(v=>v.active!==false))select.add(new Option(`${product.name} · ${variant.sku} · ${variant.capacity} / ${variant.color}`,variant.id));}
    else select.add(new Option(`${product.id} · ${product.name} · ${product.capacity||product.details||''}`,product.id));
  }select.value=[...select.options].some(option=>option.value===previous)?previous:'';
}
function fillCustomerProduct({force=false}={}){
  if(!confirmCustomerSelectionChange('product',force))return false;
  const {product,variant}=customerProductSelection();el('productDetails').value=product?[variant?.capacity??product.capacity??product.details,variant?.color??product.color,product.description].filter(Boolean).join(' / '):'';
  const prices=customerSelectionPrices(),select=el('customerPrice');select.replaceChildren();
  if(prices.length!==1)select.add(new Option(product?prices.length?'เลือกรายการราคา':'ไม่มีรายการราคาที่ใช้งาน':'เลือกสินค้าก่อน',''));
  prices.forEach(price=>select.add(new Option(`${price.name} - ${money(price.price)} บาท`,price.id)));select.value=prices.length===1?prices[0].id:'';select.disabled=!prices.length;
  el('customerError').textContent=product&&!prices.length?'สินค้านี้ไม่มีรายการราคาที่ใช้งาน กรุณาเลือก SKU อื่นหรือเปิดใช้งานราคาก่อนดำเนินการต่อ':'';
  fillCustomerPrice({force:true});return true;
}
function fillCustomerPrice({force=false}={}){
  if(!confirmCustomerSelectionChange('price',force))return false;
  const {product,variant}=customerProductSelection(),price=customerSelectionPrices().find(p=>p.id===el('customerPrice').value),cost=price?ContractFinancialCore.costSnapshot(price):null;
  selectedPriceSnapshot=price?Object.freeze({product_id:product.id,price_id:price.id,name:price.name,price:price.price,totalCost:cost.totalCost,costBreakdown:cost.breakdown,brand_snapshot:product.brand||'',model_snapshot:product.model||product.name,...(variant?ProductVariantCore.contractSnapshot(product,price,{variant_id:variant.id}):{})}):null;
  el('contractBasePrice').value=price?price.price:'';el('contractPrice').value=price?price.price:'';
  customerSelectionState={value:el('customerProduct').value,priceId:el('customerPrice').value};
  el('contractPrice').readOnly=typeof backendActive==='function'&&backendActive()&&!backendCan('payments');calculatePriceDifference();return true;
}
function calculatePriceDifference(){
  const sale=el('contractPrice').value,base=el('contractBasePrice').value;
  const diff=Number(sale)-Number(base);
  el('contractPriceDifference').value=sale!==''&&base!==''&&Number.isFinite(diff)?(diff>0?'+':'')+diff.toFixed(2):'';
}
function hasCustomerContract(customerId){return contracts.some(c=>c.customer_id===customerId);}
function openContract(customerId=null){
  const eligible=customers;
  if(!eligible.length){openCustomer();return;}
  if(customerId&&!eligible.some(c=>c.id===customerId))return;
  openCustomer();customerFormMode='contract';
  el('customerModalTitle').textContent='สร้างสัญญาใหม่';el('customerModalSubtitle').textContent='เลือกสินค้าและเงื่อนไขสำหรับลูกค้าเดิม';
  el('saveCustomerButton').textContent='เพิ่มสินค้าผ่อน';el('existingCustomerField').hidden=!!customerId;
  el('existingCustomer').replaceChildren();eligible.forEach(c=>el('existingCustomer').add(new Option(`${c.id} · ${c.name}`,c.id)));
  el('existingCustomer').required=true;if(customerId)el('existingCustomer').value=customerId;
  fillExistingCustomer();el('startDateLabel').textContent='วันที่เริ่มผ่อน *';
  el('customerModal').classList.toggle('contract-only',!!customerId);el('contractCustomerSummary').hidden=!customerId;
  const customer=customers.find(c=>c.id===el('existingCustomer').value);
  el('contractCustomerSummary').textContent=customer?`${customer.name} (#${customer.id})`:'';
  showCustomerWizardStep(customerId?2:1);
}
function fillExistingCustomer(){
  const customer=customers.find(c=>c.id===el('existingCustomer').value);if(!customer)return;
  const fields={customerName:'name',customerAge:'age',customerNationality:'nationality',customerPhone:'phone'};
  el('customerId').value=customer.id;
  Object.entries(fields).forEach(([field,key])=>{el(field).value=customer[key]??'';el(field).readOnly=true;});
}
function saveCustomer(event){
  event.preventDefault();if(customerSaveCommitted||!el('customerModal').classList.contains('open'))return;if(customerWizardStep<4){advanceCustomerWizard();return;}if(!validateCustomerWizard())return;
  const product=customerProductSelection().product;
  const price=customerSelectionPrices().find(p=>p.id===el('customerPrice').value);
  if(!product||product.deletedAt||product.status==='sold'||product.status==='cancelled'||!price||!selectedPriceSnapshot||selectedPriceSnapshot.product_id!==product.id||selectedPriceSnapshot.price_id!==price.id){
    el('customerError').textContent='กรุณาเลือกสินค้าและรายการราคาที่ใช้งาน';return;
  }
  const salePrice=Number(el('contractPrice').value);
  if(!Number.isFinite(salePrice)||salePrice<=0){el('customerError').textContent='ราคาขายจริงต้องมากกว่า 0';return;}
  if(!el('customerName').value.trim()){el('customerName').setCustomValidity('กรุณากรอกชื่อ-นามสกุล');el('customerName').reportValidity();return;}
  calculateNextDue();
  let requestedCode='';if(customerFormMode==='customer')try{requestedCode=CustomerCodeCore.normalize(el('customerId').value);}catch(error){el('customerError').textContent=error.message;showCustomerWizardStep(1);el('customerId').setCustomValidity(error.message);el('customerId').reportValidity();return;}
  const customer=customerFormMode==='contract'?customers.find(c=>c.id===el('existingCustomer').value):{id:typeof crmBackend!=='undefined'&&crmBackend.authenticated?requestedCode:CustomerCodeCore.available(requestedCode,customers),name:el('customerName').value.trim(),age:el('customerAge').value===''?null:Number(el('customerAge').value),nationality:el('customerNationality').value.trim(),phone:el('customerPhone').value.trim()};
  if(!customer){el('customerError').textContent='กรุณาเลือกลูกค้า';return;}
  // Copy scalar price/cost values; never reference the live product for contract accounting.
  const contract={id:nextContractId(),customer_id:customer.id,product_id:product.id,product_name:product.name,details:el('productDetails').value,price_id:selectedPriceSnapshot.price_id,price_name_snapshot:selectedPriceSnapshot.name,base_price_snapshot:selectedPriceSnapshot.price,sale_price:salePrice,cost_snapshot:selectedPriceSnapshot.totalCost,cost_breakdown_snapshot:selectedPriceSnapshot.costBreakdown,brand_snapshot:selectedPriceSnapshot.brand_snapshot,model_snapshot:selectedPriceSnapshot.model_snapshot,...(selectedPriceSnapshot?.variant_id?{variant_id:selectedPriceSnapshot.variant_id,sku_snapshot:selectedPriceSnapshot.sku_snapshot,capacity_snapshot:selectedPriceSnapshot.capacity_snapshot,color_snapshot:selectedPriceSnapshot.color_snapshot}:{}),paid:0,start_date:el('startDate').value,installment_type:el('installmentType').value,frequency:el('frequency').value,due_day:el('frequency').value==='daily'?null:Number(el(el('frequency').value==='weekly'?'weeklyDay':'monthlyDay').value),minimum_payment:Number(el('minimumPayment').value)||0,next_due_date:el('nextDueDate').value};
  contract.gift_text=el('giftText').value.trim();contract.contract_note=el('contractNote').value.trim();contract.contract_id=contract.id;contract.payment_frequency=contract.frequency;contract.due_rule={frequency:contract.frequency,day:contract.due_day};
  initializeContractInterest(contract);
  initializeContractSchedule(contract);
  if(typeof initializeContractDocuments==='function')initializeContractDocuments(contract,customer);
  customerSaveCommitted=true;
  if(typeof crmBackend!=='undefined'&&crmBackend.authenticated)return persistBackendCustomer(customer,contract,customerFormMode==='customer');
  if(customerFormMode==='customer')customers.push(customer);contracts.push(contract);
  const discount=Number(el('initialDiscount').value);
  if(discount>0)recordContractTransaction(contract,'discount',contract.start_date,discount,null,el('initialDiscountNote').value.trim());
  refreshContractTotals();
  renderCustomerRows();renderContractRows();renderPaymentRows();closeCustomer();showCustomerProfile(customer.id);
}
el('customerName').addEventListener('input',()=>el('customerName').setCustomValidity(''));
// Price editors work on a copy while the product form is open; canceling the
// product form discards those changes. The details view saves directly to master.
let productPriceDraft=[];
let priceContext=null,editingPriceId=null,pendingDeletePrice=null,priceMenuContext=null,priceMenuTrigger=null;
let priceSequence=Math.max(0,...products.flatMap(p=>p.prices.map(price=>Number(price.id.slice(2)))));
let customerFormMode='customer',selectedPriceSnapshot=null,customerSaveCommitted=false;
function getActivePrices(product){return typeof ProductVariantCore!=='undefined'?ProductVariantCore.prices(product):(product?.prices||[]).filter(price=>price.active&&Number.isFinite(price.price)&&price.price>0);}
function syncRecommendedPrice(product){
  const price=getActivePrices(product)[0];
  product.salePrice=price?.price||0;
  priceCostFields.forEach(key=>product[key]=price?.[key]||0);
  product.totalCost=price?calculatePriceCosts(price).totalCost:0;
}
function getContextPrices(context){
  return context.source==='draft'?productPriceDraft:(products.find(p=>p.id===context.productId)?.prices||[]);
}
function priceProfit(amount,cost){
  const profit=Math.round((amount-cost+Number.EPSILON)*100)/100;
  return {profit,margin:amount>0?profit/amount*100:0};
}
function calculatePriceProfit(){
  if(!priceContext)return;
  const costs=Object.fromEntries(priceCostFields.map(key=>[key,Number(el(key).value)||0]));
  const cost=calculatePriceCosts(costs).totalCost,amount=Number(el('priceAmount').value)||0;
  el('supplierDiscount').setCustomValidity(cost<0?'ส่วนลด Supplier ต้องไม่เกินราคาซื้อรวมค่าใช้จ่าย':'');
  const {profit,margin}=priceProfit(amount,cost);
  el('priceTotalCost').value=cost.toFixed(2);
  el('priceExpectedProfit').value=profit.toFixed(2);
  el('priceMarginPercent').value=margin.toFixed(2);
}
function priceRowsMarkup(prices,source,productId){
  return prices.map(price=>`<tr><td>${escapeHtml(price.name)}${price.effective_date?`<div class="muted" style="font-size:12px">เริ่มใช้ ${escapeHtml(price.effective_date)}</div>`:''}</td><td>${money(price.price)}</td><td>${money(calculatePriceCosts(price).totalCost)}</td><td>${money(priceProfit(price.price,calculatePriceCosts(price).totalCost).profit)}</td><td>${priceProfit(price.price,calculatePriceCosts(price).totalCost).margin.toFixed(2)}%</td><td><span class="badge ${price.active?'green':'gray'}">${price.active?'ใช้งาน':'ไม่ใช้งาน'}</span></td><td><button type="button" data-price-menu="${price.id}" data-price-source="${source}" data-price-product="${productId}" aria-haspopup="menu" aria-controls="priceActionMenu" aria-expanded="false" aria-label="จัดการราคา ${escapeHtml(price.name)}">⋮</button></td></tr>`).join('')||'<tr><td colspan="7" class="muted">ยังไม่มีรายการราคา</td></tr>';
}
function renderDraftPrices(){
  el('productPriceRows').innerHTML=priceRowsMarkup(productPriceDraft,'draft',el('productId').value);
}
function refreshPrices(context){
  if(context.source==='draft')renderDraftPrices();
  else{
    const product=products.find(p=>p.id===context.productId);
    syncRecommendedPrice(product);renderProducts();
    if(el('productDetailsModal').classList.contains('open'))showProductDetails(product.id);
  }
  const rows=context.source==='draft'?el('productPriceRows'):el('productDetailsPrices');
  if(rows){
    const button=rows.querySelector(`[data-price-menu="${context.priceId}"]`)||rows.closest('.price-section').querySelector('button');
    if(button)button.focus();
  }
}
function openPriceEditor(source,priceId=null,productId=null){
  closePriceMenu();
  priceContext={source,productId:productId||(source==='draft'?el('productId').value:detailsProductId)};
  const price=getContextPrices(priceContext).find(p=>p.id===priceId);
  editingPriceId=price?.id||null;
  el('priceForm').reset();el('priceName').setCustomValidity('');el('priceError').textContent='';
  el('priceModalTitle').textContent=price?'แก้ไขรายการราคา':'เพิ่มรายการราคา';
  el('priceName').value=price?.name||'';el('priceAmount').value=price?.price??'';
  el('priceEffectiveDate').value=price?price.effective_date||'':todayBangkok();el('priceActive').value=String(price?.active??true);
  priceCostFields.forEach(key=>el(key).value=price?.[key]??0);
  calculatePriceProfit();
  openModal('priceModal');
}
function savePrice(event){
  event.preventDefault();
  calculatePriceProfit();
  const name=el('priceName').value.trim(),amount=Number(el('priceAmount').value);
  el('priceName').setCustomValidity(name?'':'กรุณากรอกชื่อราคา');
  if(!el('priceForm').reportValidity())return;
  if(!Number.isFinite(amount)||amount<=0){el('priceError').textContent='ราคาต้องมากกว่า 0';return;}
  const list=getContextPrices(priceContext),index=list.findIndex(p=>p.id===editingPriceId);
  const price={id:editingPriceId||'PR'+String(++priceSequence).padStart(3,'0'),name,price:amount,effective_date:el('priceEffectiveDate').value,active:el('priceActive').value==='true'};
  priceCostFields.forEach(key=>price[key]=Number(el(key).value));
  price.totalCost=calculatePriceCosts(price).totalCost;
  if(price.totalCost<0)return;
  if(typeof applyPriceVariant==='function'&&!applyPriceVariant(price))return;
  if(index<0)list.push(price);else list[index]=price;
  const context={...priceContext,priceId:price.id};closeModal('priceModal');refreshPrices(context);
}
function closePriceMenu(restoreFocus=false){
  const menu=document.getElementById('priceActionMenu');if(!menu)return;menu.hidden=true;
  if(priceMenuTrigger){priceMenuTrigger.setAttribute('aria-expanded','false');if(restoreFocus&&priceMenuTrigger.isConnected)priceMenuTrigger.focus();}
  priceMenuContext=null;
}
function togglePriceMenu(button){
  const same=priceMenuContext?.priceId===button.dataset.priceMenu&&!el('priceActionMenu').hidden;
  closePriceMenu();closeProductMenu();if(same)return;
  priceMenuContext={source:button.dataset.priceSource,productId:button.dataset.priceProduct,priceId:button.dataset.priceMenu};priceMenuTrigger=button;
  const price=getContextPrices(priceMenuContext).find(p=>p.id===priceMenuContext.priceId);
  el('priceActionMenu').querySelector('[data-price-action="toggle"]').textContent=price.active?'ปิดการใช้งาน':'เปิดการใช้งาน';
  const menu=el('priceActionMenu');menu.hidden=false;button.setAttribute('aria-expanded','true');
  const rect=button.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(rect.right-menu.offsetWidth,innerWidth-menu.offsetWidth-8))+'px';
  const preferredTop=rect.bottom+menu.offsetHeight+8>innerHeight?rect.top-menu.offsetHeight-4:rect.bottom+4;
  menu.style.top=Math.max(8,Math.min(preferredTop,innerHeight-menu.offsetHeight-8))+'px';
  menu.querySelector('button').focus();
}
document.addEventListener('click',e=>{
  const trigger=e.target.closest('[data-price-menu]');if(trigger)togglePriceMenu(trigger);
  else if(!el('priceActionMenu').contains(e.target))closePriceMenu();
});
el('priceActionMenu').addEventListener('click',e=>{
  const button=e.target.closest('[data-price-action]');if(!button||!priceMenuContext)return;
  const context={...priceMenuContext};closePriceMenu(true);
  const list=getContextPrices(context),price=list.find(p=>p.id===context.priceId);if(!price)return;
  if(button.dataset.priceAction==='edit')openPriceEditor(context.source,price.id,context.productId);
  if(button.dataset.priceAction==='toggle'){price.active=!price.active;refreshPrices(context);}
  if(button.dataset.priceAction==='delete'){
    pendingDeletePrice=context;
    const used=contracts.some(c=>c.price_id===price.id);
    el('deletePriceMessage').textContent=used?`ราคา “${price.name}” ถูกใช้ในสัญญาแล้ว ระบบจะปิดการใช้งานและเก็บประวัติไว้ ต้องการดำเนินการต่อหรือไม่?`:`ต้องการลบรายการราคา “${price.name}” ใช่ไหม?`;
    openModal('deletePriceModal');
  }
});
function confirmDeletePrice(){
  if(!pendingDeletePrice)return;
  const context=pendingDeletePrice,list=getContextPrices(context),index=list.findIndex(p=>p.id===context.priceId);
  if(index>=0){if(contracts.some(c=>c.price_id===context.priceId))list[index].active=false;else list.splice(index,1);}
  pendingDeletePrice=null;closeModal('deletePriceModal');refreshPrices(context);
}
el('priceActionMenu').addEventListener('keydown',e=>{
  const buttons=[...el('priceActionMenu').querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();closePriceMenu(true);}
  if(e.key==='Tab')closePriceMenu(true);
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
    e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
  }
});
window.addEventListener('resize',()=>closePriceMenu());window.addEventListener('scroll',()=>closePriceMenu(),true);
