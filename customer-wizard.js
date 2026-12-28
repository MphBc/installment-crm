let customerWizardStep=1;
function initializeCustomerWizard(){
  const form=el('customerForm'),grid=form.querySelector('.form-grid');form.noValidate=true;
  const steps=[1,2,3,4].map(number=>{const section=document.createElement('div');section.id='customerStep'+number;section.className='form-grid wizard-panel full';return section;});
  [...grid.children].forEach(child=>steps[child.classList.contains('customer-identity-field')||child.id==='existingCustomerField'?0:1].append(child));
  grid.replaceChildren(...steps);
  el('installmentType').closest('.field').after(el('startDate').closest('.field'));
  steps[2].innerHTML='<div class="field full"><label for="giftText">ของแถม / สิทธิพิเศษ</label><textarea id="giftText" rows="4" placeholder="เคสใส&#10;ฟิล์มกระจก&#10;หัวชาร์จ 20W&#10;ส่งฟรี"></textarea></div><div class="field full"><label for="contractNote">หมายเหตุ</label><textarea id="contractNote" rows="4" placeholder="หมายเหตุเพิ่มเติมเกี่ยวกับสัญญา"></textarea></div><div class="full form-heading">รายการส่วนลด</div><div class="field"><label for="initialDiscount">จำนวนส่วนลด (บาท)</label><input id="initialDiscount" type="number" min="0" step="0.01" placeholder="0"><div class="muted">บันทึกเป็นรายการส่วนลดแยกจากราคาสัญญา</div></div><div class="field"><label for="initialDiscountNote">เหตุผลส่วนลด (จำเป็นเมื่อมีส่วนลด)</label><textarea id="initialDiscountNote" rows="3" placeholder="เช่น ส่วนลดลูกค้าใหม่"></textarea></div>';
  steps[3].innerHTML='<div id="customerWizardSummary" class="card full" aria-live="polite" tabindex="-1"></div>';
  const indicator=document.createElement('ol');indicator.id='customerWizardIndicator';indicator.className='wizard-indicator';indicator.setAttribute('aria-label','ขั้นตอนเพิ่มลูกค้า');indicator.innerHTML=['ข้อมูลลูกค้า','ข้อมูลสินค้าผ่อน','รายละเอียดเพิ่มเติม','สรุปก่อนบันทึก'].map((label,index)=>`<li data-step="${index+1}"><span>${index+1}</span> ${label}</li>`).join('');form.before(indicator);
  const footer=el('saveCustomerButton').parentElement;
  const back=document.createElement('button');back.id='customerWizardBack';back.type='button';back.textContent='ย้อนกลับ';back.onclick=()=>showCustomerWizardStep(customerWizardStep-1);
  const next=document.createElement('button');next.id='customerWizardNext';next.type='button';next.className='btn-primary';next.textContent='ถัดไป';next.onclick=advanceCustomerWizard;
  footer.insertBefore(back,el('saveCustomerButton'));footer.insertBefore(next,el('saveCustomerButton'));
  form.addEventListener('input',()=>{el('initialDiscount').setCustomValidity('');el('initialDiscountNote').setCustomValidity('');renderCustomerWizardSummary();});form.addEventListener('change',renderCustomerWizardSummary);
  el('startDateLabel').textContent='วันที่เริ่มผ่อน *';
  el('contractPrice').previousElementSibling.textContent='ราคาขายตามสัญญา *';
}
function customerWizardFirstStep(){return customerFormMode==='contract'&&el('existingCustomerField').hidden?2:1;}
function showCustomerWizardStep(step){
  customerWizardStep=Math.max(customerWizardFirstStep(),Math.min(4,step));
  [1,2,3,4].forEach(number=>{
    el('customerStep'+number).hidden=number!==customerWizardStep;
    const item=el('customerWizardIndicator').querySelector(`[data-step="${number}"]`);item.hidden=number<customerWizardFirstStep();item.classList.toggle('active',number===customerWizardStep);item.classList.toggle('complete',number<customerWizardStep);
    if(number===customerWizardStep)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  });
  el('customerWizardBack').hidden=customerWizardStep===customerWizardFirstStep();el('customerWizardNext').hidden=customerWizardStep===4;el('saveCustomerButton').hidden=customerWizardStep!==4;
  el('saveCustomerButton').textContent=customerFormMode==='customer'?'ยืนยันและบันทึก':'เพิ่มสินค้าผ่อน';
  el('customerError').textContent='';renderCustomerWizardSummary();
  const focus=el('customerStep'+customerWizardStep).querySelector('input:not([readonly]),select:not([disabled]),textarea')||el('customerWizardSummary');focus.focus();
}
function validateCustomerWizardStep(step){
  if(step===3){
    const amount=Number(el('initialDiscount').value),sale=Number(el('contractPrice').value);
    el('initialDiscount').setCustomValidity('');el('initialDiscountNote').setCustomValidity('');
    if(!Number.isFinite(amount)||amount<0||!Number.isSafeInteger(moneyCents(amount))||Math.abs(amount*100-moneyCents(amount))>0.000001)el('initialDiscount').setCustomValidity('กรุณาระบุส่วนลดตั้งแต่ 0 บาท และไม่เกิน 2 ตำแหน่งทศนิยม');
    else if(moneyCents(amount)>moneyCents(sale))el('initialDiscount').setCustomValidity('ส่วนลดต้องไม่เกินราคาตามสัญญา');
    if(amount>0&&!el('initialDiscountNote').value.trim())el('initialDiscountNote').setCustomValidity('กรุณาระบุเหตุผลส่วนลด');
  }
  const controls=[...el('customerStep'+step).querySelectorAll('input,select,textarea')];
  const invalid=controls.find(control=>!control.disabled&&!control.checkValidity());
  if(invalid){showCustomerWizardStep(step);invalid.reportValidity();return false;}
  if(step===2&&!selectedPriceSnapshot){showCustomerWizardStep(2);el('customerError').textContent='กรุณาเลือกสินค้าและรายการราคาที่เปิดใช้งานก่อนดำเนินการต่อ';const target=el('customerPriceSearch')&&!el('customerPriceSearch').disabled?el('customerPriceSearch'):el('customerProductSearch')||el('customerProduct');target.focus();return false;}
  if(step===1&&!el('customerName').value.trim()){showCustomerWizardStep(1);el('customerName').setCustomValidity('กรุณากรอกชื่อ-นามสกุล');el('customerName').reportValidity();return false;}
  return true;
}
function advanceCustomerWizard(){if(validateCustomerWizardStep(customerWizardStep))showCustomerWizardStep(customerWizardStep+1);}
function validateCustomerWizard(){
  for(let step=customerWizardFirstStep();step<=4;step++)if(!validateCustomerWizardStep(step))return false;
  return true;
}
function renderCustomerWizardSummary(){
  const product=customerProductSelection().product,frequency=el('frequency').value;
  const day=frequency==='daily'?'ทุกวัน':el(frequency==='weekly'?'weeklyDay':'monthlyDay').selectedOptions[0]?.textContent||'-';
  const values=[['ลูกค้า',`${el('customerName').value||'-'} (#${el('customerId').value})`],['สินค้า',[product?.name,el('productDetails').value].filter(Boolean).join(' · ')||'-'],['รายการราคา',selectedPriceSnapshot?.name||'-'],['ราคาตั้งต้น',money(el('contractBasePrice').value)+' บาท'],['ราคาตามสัญญา',money(el('contractPrice').value)+' บาท'],['ประเภทการผ่อน',el('installmentType').value],['วันที่เริ่มผ่อน',displayDate(el('startDate').value)],['รอบส่งยอด',el('frequency').selectedOptions[0].textContent],['วันส่งยอด',day],['ยอดขั้นต่ำ',money(el('minimumPayment').value)+' บาท'],['ครบกำหนดถัดไป',displayDate(el('nextDueDate').value)],['ของแถม',el('giftText').value||'-'],['หมายเหตุ',el('contractNote').value||'-']];
  const discount=Number(el('initialDiscount').value)||0;
  values.push(['ส่วนลด',money(discount)+' บาท'],['เหตุผลส่วนลด',discount>0?el('initialDiscountNote').value||'-':'-'],['ยอดคงเหลือหลังส่วนลด',money((moneyCents(el('contractPrice').value)-moneyCents(discount))/100)+' บาท']);
  el('customerWizardSummary').innerHTML='<h3>สรุปก่อนบันทึก</h3><dl class="detail-customer-info">'+values.map(([label,value])=>`<div><dt>${label}</dt><dd class="multiline">${escapeHtml(value)}</dd></div>`).join('')+'</dl>';
}
