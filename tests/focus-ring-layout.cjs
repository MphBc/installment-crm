// Scoped CSS regression in real Edge. Does not save or change financial data.
module.exports=async function({send,evaluate}){
 for(const [width,height] of [[1366,768],[390,844]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
  console.log(await evaluate(`(()=>{
   openQuickPayment('2501','C001');if(document.activeElement!==el('paymentAmount'))throw Error('Payment autofocus lost');
   const success=getComputedStyle(document.documentElement).getPropertyValue('--success').trim(),danger=getComputedStyle(document.documentElement).getPropertyValue('--danger-text').trim();
   const probe=document.createElement('span');document.body.append(probe);const color=value=>{probe.style.color=value;return getComputedStyle(probe).color;};
   function check(id){const input=el(id);input.blur();const before=input.getBoundingClientRect();input.focus();const style=getComputedStyle(input),after=input.getBoundingClientRect();if(style.outlineStyle!=='none'||!style.boxShadow.includes('inset')||style.borderTopColor!==color(success)||['borderRightColor','borderBottomColor','borderLeftColor'].some(k=>style[k]!==color(success)))throw Error('Clippable or incomplete focus '+id+' '+style.boxShadow);if(before.width!==after.width||before.height!==after.height)throw Error('Focus layout shift '+id);input.setAttribute('aria-invalid','true');const error=getComputedStyle(input);if(error.borderTopColor!==color(danger)||!error.boxShadow.includes(color(danger)))throw Error('Error focus lost '+id);input.removeAttribute('aria-invalid');}
   try{
    for(const id of ['paymentAmount','paymentDate','paymentTime','paymentMethod'])check(id);
    el('paymentNoteDisclosure').open=true;check('paymentNote');
    const body=el('paymentModal').querySelector('.payment-form-body');body.scrollTop=0;check('paymentAmount');body.scrollTop=body.scrollHeight;check('paymentNote');
    closePayment();openCustomer();check('customerId');check('customerName');closeCustomer();
    const product=products.find(p=>p.prices?.length);openPriceEditor('master',product.prices[0].id,product.id);const input=el('priceModal').querySelector('input:not([type="hidden"])');check(input.id);closeModal('priceModal');
    openModal('transactionInterestModal');check('transactionInterestReason');closeModal('transactionInterestModal');
    go('customers');check('customerSearch');go('settings');showSettingsSection('codes');check('customerCodeNext');
    // Exercise the actual Login overlay inputs without changing authentication.
    const overlay=el('backendLogin'),wasHidden=overlay.hidden,form=overlay.querySelector('form'),wasFormHidden=form.hidden;overlay.hidden=false;form.hidden=false;
    try{check('backendUsername');check('backendPassword');}finally{overlay.hidden=wasHidden;form.hidden=wasFormHidden;}
    return 'PASS inset green focus on all sides, unchanged geometry/autofocus, red errors and Payment/Customer/Price/Interest modals '+innerWidth;
   }finally{probe.remove();closePayment();closeCustomer();closeModal('priceModal');closeModal('transactionInterestModal');}
  })()`));
 }
 await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
 await evaluate("go('customers');document.activeElement?.blur()");
 await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 console.log(await evaluate(`(()=>{const probe=document.createElement('span');probe.style.color='var(--success)';document.body.append(probe);const green=getComputedStyle(probe).color;probe.remove();const overlay=el('backendLogin'),wasHidden=overlay.hidden,form=overlay.querySelector('form'),wasFormHidden=form.hidden;try{for(const target of [document.querySelector('.nav-btn'),document.querySelector('.customer-actions button'),el('backendForgotLink')]){if(target===el('backendForgotLink')){overlay.hidden=false;form.hidden=false;}target.focus();const style=getComputedStyle(target);if(document.activeElement!==target||style.outlineColor!==green||style.outlineOffset!=='-2px')throw Error('Inconsistent keyboard focus '+target.tagName+' '+target.id+' '+target.className+' active='+document.activeElement?.id+' outline='+style.outlineColor+'/'+style.outlineOffset+' visible='+target.matches(':focus-visible'));}return 'PASS green inward keyboard focus on navigation, customer actions and Login link';}finally{overlay.hidden=wasHidden;form.hidden=wasFormHidden;}})()`));
 await send('Emulation.setEmulatedMedia',{features:[{name:'forced-colors',value:'active'}]});
 console.log(await evaluate(`(()=>{openQuickPayment('2501','C001');el('paymentAmount').focus();const style=getComputedStyle(el('paymentAmount'));if(style.outlineStyle==='none'||style.outlineOffset!=='-2px')throw Error('High contrast focus missing');closePayment();return 'PASS forced-colors accessible inward focus';})()`));
 await send('Emulation.setEmulatedMedia',{features:[]});
};
