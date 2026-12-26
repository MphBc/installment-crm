// Integrated with the real local Edge/HTTP runner, using its disposable database.
module.exports=async function({send,evaluate}){
 console.log(await evaluate(`(async()=>{
  go('settings');showSettingsSection('codes');el('customerCodeNext').value='0';await saveCustomerCodeSettings({preventDefault(){}});
  if(crmBackend.state.customer_code.next!=='0'||el('customerCodeSuggestion').textContent!=='0')throw Error('Save zero running setting');
  window.prepareCustomerCodeFixture=function(name,manual=null){openCustomer();el('customerName').value=name;el('customerAge').value='30';el('customerNationality').value='ไทย';el('customerPhone').value='';el('customerProduct').value=products.find(p=>!p.deletedAt&&getActivePrices(p).length&&p.status==='available').id;fillCustomerProduct();el('frequency').value='daily';switchDueField();el('minimumPayment').value='200';el('initialDiscount').value='0';calculateNextDue();if(manual!==null){el('customerId').value=manual;el('customerId').dispatchEvent(new Event('input',{bubbles:true}));}showCustomerWizardStep(4);};
  prepareCustomerCodeFixture('สมมติ รหัสศูนย์');if(el('customerId').value!=='0'||el('customerId').readOnly)throw Error('Zero editable suggestion');
  await saveCustomer({preventDefault(){}});if(el('customerModal').classList.contains('open')||!customers.some(c=>c.id==='0')||!contracts.some(c=>c.customer_id==='0')||crmBackend.state.customer_code.next!=='1')throw Error('Zero customer save '+el('customerError').textContent);
  prepareCustomerCodeFixture('สมมติ รหัสกำหนดเอง','90000');await saveCustomer({preventDefault(){}});if(!customers.some(c=>c.id==='90000')||crmBackend.state.customer_code.next!=='1')throw Error('Manual code changed running '+el('customerError').textContent);
  const original=backendRequest;let concurrent=false;
  backendRequest=async(...args)=>{if(!concurrent&&args[0]==='/api/catalog'&&args[1]?.body?.customer_code_request){concurrent=true;const body=JSON.parse(JSON.stringify(args[1].body));body.customers.at(-1).name='สมมติ อีกหน้าต่าง';await original('/api/catalog',{method:'POST',body});}return original(...args);};
  try{prepareCustomerCodeFixture('สมมติ บันทึกพร้อมกัน');await saveCustomer({preventDefault(){}});}finally{backendRequest=original;}
  if(el('customerModal').classList.contains('open')||customers.find(c=>c.name==='สมมติ บันทึกพร้อมกัน')?.id!=='2'||!customers.some(c=>c.id==='1')||crmBackend.state.customer_code.next!=='3')throw Error('Concurrent UI retry '+el('customerError').textContent);
  for(const id of ['0','1','2','90000'])if(contracts.filter(c=>c.customer_id===id).length!==1)throw Error('Customer-contract link after allocation '+id);
  go('settings');showSettingsSection('codes');if(el('customerCodeSuggestion').textContent!=='3')throw Error('Suggestion not refreshed');return 'PASS Settings zero, editable customer zero, manual no jump, real concurrent save/retry and preserved contract links';
 })()`));
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
  console.log(await evaluate(`(()=>{go('settings');showSettingsSection('codes');const box=el('customerCodeSettingsForm');if(box.scrollWidth>box.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)throw Error('Running setting overflow');return 'PASS customer code Settings '+innerWidth;})()`));
 }
};
