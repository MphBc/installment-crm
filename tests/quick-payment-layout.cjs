// Browser geometry/accessibility assertions, called by the disposable-DB integration runner.
module.exports=async function testQuickPaymentLayout({send,evaluate}){
  async function clickConfirmation(){
    const p=await evaluate(`(()=>{const button=el('editableInterestConfirm');button.scrollIntoView({block:'nearest'});const r=button.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(button.disabled||!button.contains(document.elementFromPoint(x,y)))throw Error('Approval not clickable');return {x,y};})()`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});
    console.log(await evaluate(`(()=>{if(!editableInterestIsConfirmed()||!el('editableInterestConfirm').disabled||el('editableInterestConfirm').getAttribute('aria-pressed')!=='true'||el('editableInterestError').textContent)throw Error('Pointer confirmation failed '+el('editableInterestError').textContent);return 'PASS real pointer interest confirmation '+innerWidth;})()`));
  }
  await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  console.log(await evaluate(`(async()=>{
    window.paymentLayoutSaved={customers:customers.slice(),contracts:contracts.slice(),transactions:transactions.slice()};
    customers.push({id:'77990',name:'Layout customer',age:30,nationality:'Thai',phone:'0800000000'});
    const c={...contracts[0],id:'C996',customer_id:'77990',start_date:todayBangkok(),sale_price:24900,frequency:'daily',due_day:null,minimum_payment:200,interest_policy_history:[],legal_interest_terms:null};
    delete c.overdue_schedule;delete c.next_due_date;contracts.push(c);invalidateContractFinancials();
    openQuickPayment(c.customer_id,c.id);await new Promise(r=>requestAnimationFrame(r));
    const body=document.querySelector('#paymentModal .payment-form-body'),box=document.querySelector('#paymentModal .modal-box'),note=el('paymentNoteDisclosure');
    if(!el('paymentOverdueCard').hidden||note.open)throw Error('Normal card/note visibility');
    if(body.scrollHeight>body.clientHeight+1||box.scrollHeight>box.clientHeight+1)throw Error('Normal desktop scrolling '+body.scrollHeight+'/'+body.clientHeight);
    if(Math.abs(box.getBoundingClientRect().width-880)>1)throw Error('Original modal width not restored');
    if(el('paymentAmount').getBoundingClientRect().height!==46||getComputedStyle(el('paymentAmount')).fontSize!=='24px')throw Error('Amount dimensions');
    const fields=['paymentDate','paymentTime','paymentMethod'].map(id=>el(id).getBoundingClientRect());
    if(fields.some(r=>Math.abs(r.top-fields[0].top)>1||r.height!==40))throw Error('Payment info row');
    const quickButtons=[...el('quickPaymentAmounts').querySelectorAll('button')];
    if(quickButtons.length<3||quickButtons.some(b=>b.getBoundingClientRect().height>36))throw Error('Quick button height');
    const footer=el('paymentFooter').getBoundingClientRect();if(footer.bottom>innerHeight||footer.top<body.getBoundingClientRect().bottom-1)throw Error('Footer covers body');
    note.querySelector('summary').click();if(!note.open)throw Error('Note does not expand');
    el('paymentNote').value='Existing note';openModal('paymentModal');if(!note.open)throw Error('Existing note hidden');
    el('paymentNote').value='';el('transactionType').value='discount';switchTransactionType();
    if(!note.open||!el('paymentNote').required||!note.querySelector('summary').hidden)throw Error('Required discount note hidden');
    el('transactionType').value='interest_waiver';switchTransactionType();
    if(!note.open||!el('paymentNote').required)throw Error('Required waiver note hidden');
    el('transactionType').value='payment';switchTransactionType();if(note.open)throw Error('Empty optional note not collapsed');
    el('paymentDate').value=InterestCore.dayAfter(todayBangkok(),5);updatePaymentOverdue();
    await new Promise(r=>requestAnimationFrame(r));
    if(el('paymentOverdueCard').hidden||getComputedStyle(el('paymentAutoRemark')).display!=='none')throw Error('Overdue/duplicate gap display');
    const left=el('quickPaymentCard').getBoundingClientRect(),right=el('paymentOverdueCard').getBoundingClientRect();
    if(Math.abs(left.height-right.height)>1||Math.abs(left.width-right.width)>1)throw Error('Ordinary overdue cards '+left.height+'/'+right.height);
    if(body.scrollHeight>body.clientHeight+1||box.scrollHeight>box.clientHeight+1)throw Error('Ordinary overdue desktop scrolling');
    if(el('editableInterestApproval').hidden||el('editableInterestConfirm').getBoundingClientRect().height<1)throw Error('Confirmation missing');
    const confirm=el('editableInterestConfirm').getBoundingClientRect(),pencil=el('paymentOverdueCard').querySelector('.interest-icon').getBoundingClientRect();
    const hit=document.elementFromPoint(confirm.x+confirm.width/2,confirm.y+confirm.height/2);
    if(!el('editableInterestConfirm').contains(hit))throw Error('Confirmation pointer blocked by '+hit?.outerHTML.slice(0,250));
    if(confirm.right>pencil.left+1||confirm.top<right.top||confirm.bottom>right.bottom)throw Error('Approval/pencil overlap');
    editInterestCard();if(!el('editableInterestDays')||el('editableInterestDays').readOnly)throw Error('Interest edit lost');cancelInterestCard();
    el('paymentDate').value=todayBangkok();updatePaymentOverdue();if(!el('paymentOverdueCard').hidden)throw Error('Date layout not reset');
    return 'PASS 1366x768 normal and overdue without scrolling; equal compact cards '+right.height.toFixed(1)+'px, input sizes, footer, all tabs, optional/existing/required notes and confirmation';
  })()`));
  // Capture the ordinary overdue card, without the expanded exceptional edit form.
  await evaluate("el('paymentDate').value=InterestCore.dayAfter(todayBangkok(),5);updatePaymentOverdue()");
  await new Promise(resolve=>setTimeout(resolve,250));
  await clickConfirmation();
  await evaluate("el('paymentDate').value=InterestCore.dayAfter(todayBangkok(),6);updatePaymentOverdue();el('editableInterestConfirm').focus()");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  console.log(await evaluate("(()=>{const balance=getContractBalance(contracts.find(c=>c.id==='C996'));if(!editableInterestIsConfirmed()||balance!==24900)throw Error('Keyboard confirmation or balance changed '+JSON.stringify({confirmed:editableInterestIsConfirmed(),balance,error:el('editableInterestError').textContent,focus:document.activeElement.id}));return 'PASS keyboard Enter confirmation, unchanged principal';})()"));
  const shot=await send('Page.captureScreenshot',{format:'png'});
  require('node:fs').writeFileSync(require('node:path').join(__dirname,'.interest-quick-compact-1366.png'),Buffer.from(shot.data,'base64'));
  for(const [width,height] of [[1366,768],[768,1024],[390,844]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await evaluate("el('paymentDate').value=InterestCore.dayAfter(todayBangkok(),7);updatePaymentOverdue();editableInterestState.approvalSignature=null;editableInterestSync()");
    await new Promise(resolve=>setTimeout(resolve,150));
    await clickConfirmation();
    console.log(await evaluate(`(async()=>{
      el('paymentDate').value=InterestCore.dayAfter(todayBangkok(),5);updatePaymentOverdue();editInterestCard();
      el('paymentNoteDisclosure').open=true;await new Promise(r=>requestAnimationFrame(r));
      const body=document.querySelector('#paymentModal .payment-form-body'),box=document.querySelector('#paymentModal .modal-box'),footer=el('paymentFooter').getBoundingClientRect();
      if(document.documentElement.scrollWidth>innerWidth+1||box.scrollWidth>box.clientWidth+1||body.scrollWidth>body.clientWidth+1)throw Error('Horizontal modal overflow '+innerWidth);
      if(footer.bottom>innerHeight||footer.top<body.getBoundingClientRect().bottom-1)throw Error('Footer occlusion');
      if(body.scrollHeight>body.clientHeight+1){if(getComputedStyle(body).overflowY!=='auto')throw Error('Scrolling disabled');body.scrollTop=body.scrollHeight;if(el('paymentNote').getBoundingClientRect().bottom>body.getBoundingClientRect().bottom+1)throw Error('Note clipped');}
      cancelInterestCard();return 'PASS extended interest edit/note '+innerWidth+'x'+innerHeight+' with reachable fields, visible footer and real scrolling when needed';
    })()`));
  }
  await evaluate(`(()=>{closeModal('paymentModal');const s=window.paymentLayoutSaved;customers.splice(0,customers.length,...s.customers);contracts.splice(0,contracts.length,...s.contracts);transactions.splice(0,transactions.length,...s.transactions);delete window.paymentLayoutSaved;invalidateContractFinancials();})()`);
};
