// Customer-facing statements use contract snapshots and the transaction ledger only.
let transactionSummaryUrls=[];
let transactionSummaryGeneration=0;
let transactionSummaryMedia=null,transactionSummaryToastTimer=null;
const TRANSACTION_SUMMARY_CONFIG={MAX_SUMMARY_ROWS:15};
const summaryWordSegmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('th',{granularity:'word'}):null;
const summaryGraphemeSegmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('th',{granularity:'grapheme'}):null;
function releaseTransactionSummary(){
  transactionSummaryGeneration++;
  transactionSummaryMedia=null;
  clearTimeout(transactionSummaryToastTimer);el('transactionSummaryToast').hidden=true;
  transactionSummaryUrls.forEach(url=>URL.revokeObjectURL(url));
  transactionSummaryUrls=[];
  ['transactionSummaryPages','paymentSummaryPages'].forEach(id=>el(id)?.replaceChildren());
  ['transactionSummaryPagesFooter','paymentSummaryPagesFooter'].forEach(id=>el(id)?.replaceChildren());
}
function buildTransactionDisplayRows(contractId){
  const contract=contracts.find(c=>c.id===contractId);if(!contract)return [];
  return TransactionDisplayCore.build(contract,contractLedger(contract),{methods:paymentMethodLabels,overrides:typeof crmBackend!=='undefined'?crmBackend.state?.overdue_overrides||[]:[],legacyInterest:(t,prefix)=>moneyCents(calculateInterestAccount(contract,t.transaction_date,prefix).outstanding||0)});
}
function summaryDisplayRow(row){return {...row,kind:row.rowType,date:row.displayLabel,amount:row.displayAmount===null?'':money(row.displayAmount),balance:money(row.balanceAfter),method:row.paymentMethod,principal:row.rowType==='payment'?transactionPrincipal(row.transaction):0,interest:row.rowType==='payment'?row.transaction.interest_amount||0:0,note:[row.rowType==='payment'&&row.transaction.interest_amount>0?'ดอกเบี้ยรับจริง '+money(row.transaction.interest_amount)+' บาท (แยกจากเงินต้น) · ยอดรับรวม '+money(row.transaction.amount)+' บาท':'',transactionNotes(row.transaction,false)].filter(Boolean).join('\n')};}
function contractStatementGroups(contract){
  const groups=new Map();for(const row of buildTransactionDisplayRows(contract.id)){if(!groups.has(row.groupId))groups.set(row.groupId,{source:null,display:[]});const group=groups.get(row.groupId),display=summaryDisplayRow(row);group.display.push(display);if(!['overdue','interest'].includes(row.rowType))group.source=display;}return [...groups.values()];
}
function transactionSummaryData(contractId){
  const contract=contracts.find(c=>c.id===contractId);
  const customer=customers.find(c=>c.id===contract?.customer_id);
  if(!contract||!customer)return null;
  const maxRows=TRANSACTION_SUMMARY_CONFIG.MAX_SUMMARY_ROWS;
  if(!Number.isSafeInteger(maxRows)||maxRows<1)throw Error('จำนวนรายการในภาพสรุปต้องเป็นจำนวนเต็มมากกว่า 0');
  const selected=TransactionDisplayCore.latest(buildTransactionDisplayRows(contract.id),maxRows);
  const displayRows=selected.map(summaryDisplayRow),rows=displayRows.filter(row=>!['overdue','interest'].includes(row.kind));
  const frequency={daily:'รายวัน',weekly:'รายสัปดาห์',monthly:'รายเดือน'}[contract.frequency]||'-';
  const due=contract.frequency==='weekly'?['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'][contract.due_day]
    :contract.frequency==='monthly'?'วันที่ '+contract.due_day:'';
  const product=products.find(p=>p.id===contract.product_id);
  const lines=[
    `ชื่อ นามสกุล : ${customer.name} ☑ รหัส ${customer.id}`,
    `อายุ : ${customer.age??'-'} (เปิดผ่อน ${displayDate(contract.start_date)})`,
    `สัญชาติ : ${customer.nationality||'-'}`,
    `เบอร์ติดต่อ : ${customer.phone||'-'}`,
    `รุ่นที่ผ่อน : ${contract.product_name||product?.name||'-'}`,
    `ความจุ : ${contract.details||product?.capacity||'-'}`,
    `ราคาเครื่องที่ผ่อน : ${money(contract.sale_price)} บาท`,
    `เลือกเงื่อนไขผ่อน : ${contract.installment_type||'-'}`,
    `เลือกการส่งยอด : ${frequency}${due?' · '+due:''} (ขั้นต่ำ ${money(contract.minimum_payment||0)} บาท)`
  ];
  return {contractId,customerId:customer.id,lines,rows,displayRows};
}
function wrapSummaryText(context,text,width){
  const lines=[];
  String(text).split('\n').forEach(paragraph=>{
    let line='';
    const words=summaryWordSegmenter?Array.from(summaryWordSegmenter.segment(paragraph),part=>part.segment):Array.from(paragraph);
    for(const word of words){
      if(line&&context.measureText(line+word).width>width){lines.push(line.trimEnd());line='';}
      if(context.measureText(word).width>width){
        const characters=summaryGraphemeSegmenter?Array.from(summaryGraphemeSegmenter.segment(word),part=>part.segment):Array.from(word);
        for(const character of characters){if(line&&context.measureText(line+character).width>width){lines.push(line);line='';}line+=character;}
      }else line+=line?word:word.trimStart();
    }
    lines.push(line);
  });
  return lines;
}
function transactionSummaryCanvases(data){
  const width=1080,padding=40,lineHeight=34,cellLineHeight=30,fontSize=26,columnWidths=[360,180,240,220],cellPaddingY=6,maxHeight=6000;
  const measure=document.createElement('canvas').getContext('2d');
  measure.font=`${fontSize}px system-ui, sans-serif`;
  const headerLines=data.lines.flatMap(line=>wrapSummaryText(measure,line,width-padding*2));
  const headingHeight=24+headerLines.length*lineHeight+12;
  const tableHeaders=['วัน/เดือน/ปี เวลา','ส่งยอด','ยอดเหลือ','ธนาคาร']
    .map((text,index)=>wrapSummaryText(measure,text,columnWidths[index]-20));
  const tableHeaderHeight=Math.max(...tableHeaders.map(lines=>lines.length))*cellLineHeight+cellPaddingY*2;
  const maxLines=Math.max(1,Math.floor((maxHeight-headingHeight-tableHeaderHeight-50-cellPaddingY*2)/cellLineHeight));
  const rowLayouts=[];
  for(const row of data.displayRows||data.rows){
    const cells=[row.date,row.amount,row.balance,row.method]
      .map((text,index)=>wrapSummaryText(measure,text,columnWidths[index]-20));
    const lines=Math.max(...cells.map(cell=>cell.length));
    // Split only a visual continuation of long cell text; never create ledger entries.
    for(let offset=0;offset<lines;offset+=maxLines){
      const part=cells.map(cell=>cell.slice(offset,offset+maxLines));
      if(offset>0&&!part[0].length)part[0]=['(ต่อ)'];
      rowLayouts.push({cells:part,kind:row.kind,height:Math.max(...part.map(cell=>cell.length))*cellLineHeight+cellPaddingY*2});
    }
  }
  const pages=[];let current=[],height=headingHeight+tableHeaderHeight+50;
  for(const row of rowLayouts){
    if(current.length&&height+row.height>maxHeight){pages.push(current);current=[];height=headingHeight+tableHeaderHeight+50;}
    current.push(row);height+=row.height;
  }
  pages.push(current);
  return pages.map((rows,pageIndex)=>{
    const canvas=document.createElement('canvas');canvas.width=width;
    canvas.height=headingHeight+tableHeaderHeight+rows.reduce((sum,row)=>sum+row.height,0)+(pages.length>1?50:20);
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,canvas.height);
    ctx.fillStyle='#18181b';ctx.textAlign='center';ctx.font=`${fontSize}px system-ui, sans-serif`;
    headerLines.forEach((line,index)=>ctx.fillText(line,width/2,48+index*lineHeight));
    let y=headingHeight;
    function drawRow(cells,rowHeight,header=false,kind=''){
      let x=padding;
      cells.forEach((lines,index)=>{
        ctx.fillStyle=header?'#eeeeef':kind==='overdue'?'#fff0f0':index===0?'#f4f4f5':'#fff';ctx.fillRect(x,y,columnWidths[index],rowHeight);
        ctx.strokeStyle='#a1a1aa';ctx.lineWidth=1;ctx.strokeRect(x,y,columnWidths[index],rowHeight);
        ctx.fillStyle='#18181b';ctx.font=(header||kind==='overdue'&&index===0?'600 ':'')+`${fontSize}px system-ui, sans-serif`;
        ctx.textAlign=header||index===3?'center':index===1||index===2?'center':'left';
        ctx.textBaseline='middle';
        const textX=ctx.textAlign==='center'?x+columnWidths[index]/2:ctx.textAlign==='right'?x+columnWidths[index]-10:x+10;
        const firstLineY=y+(rowHeight-lines.length*cellLineHeight)/2+cellLineHeight/2;
        lines.forEach((line,lineIndex)=>ctx.fillText(line,textX,firstLineY+lineIndex*cellLineHeight));
        x+=columnWidths[index];
      });
      y+=rowHeight;
    }
    drawRow(tableHeaders,tableHeaderHeight,true);rows.forEach(row=>drawRow(row.cells,row.height,false,row.kind));
    if(pages.length>1){ctx.font='22px system-ui, sans-serif';ctx.fillStyle='#71717a';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(`หน้า ${pageIndex+1}/${pages.length}`,width/2,y+34);}
    return canvas;
  });
}
function recordedTransactionSummaryData(transactionId){
  const transaction=transactions.find(t=>t.id===transactionId);if(!transaction)return null;
  const contract=contracts.find(c=>c.id===transaction.contract_id),data=transactionSummaryData(transaction.contract_id);
  if(!contract||!data)return null;
  // Use the same date/time/ID replay as overdue metadata and principal balances.
  const ordered=contractLedger(contract),index=ordered.findIndex(t=>t.id===transactionId),ledger=ordered.slice(0,index+1);
  const sum=type=>ledger.filter(t=>t.transaction_type===type).reduce((s,t)=>s+moneyCents(type==='payment'?transactionPrincipal(t):t.amount),0)/100;
  const paid=sum('payment'),discount=sum('discount'),after=(moneyCents(contract.sale_price)-moneyCents(paid)-moneyCents(discount))/100;
  const before=(moneyCents(after)+(transaction.transaction_type==='payment'?moneyCents(transactionPrincipal(transaction)):transaction.transaction_type==='discount'?moneyCents(transaction.amount):0))/100;
  const store=el('settings').querySelector?.('.setting-row input')?.value.trim()||'My Installment Shop';
  const customer=customers.find(c=>c.id===contract.customer_id);
  const details=[store,`รายการ: ${transaction.id} · ${transactionTypeLabel(transaction.transaction_type)}`,
    `วันที่ทำรายการ: ${displayDate(transaction.transaction_date)}${transaction.transaction_time?' '+transaction.transaction_time+' น.':''}`,
    `ลูกค้า: ${customer.name} · รหัส ${customer.id}`,
    `สัญญา: ${contract.id} · สินค้า: ${contract.product_name}`,
    `ราคาขายตามสัญญา: ${money(contract.sale_price)} บาท`,
    `ยอดคงเหลือก่อนทำรายการ: ${money(before)} บาท`,
    `${transaction.transaction_type==='discount'?'ส่วนลดครั้งนี้':transaction.transaction_type==='interest_waiver'?'ยกเว้นดอกเบี้ยครั้งนี้':'รับชำระครั้งนี้'}: ${money(transaction.amount)} บาท`,
    `ยอดชำระสะสม: ${money(paid)} บาท · ส่วนลดสะสม: ${money(discount)} บาท`,
    `ยอดคงเหลือหลังทำรายการ: ${money(after)} บาท`,
    ...(transaction.transaction_type==='payment'?[`ช่องทางชำระ: ${paymentMethodLabels[transaction.payment_method]||transaction.channel||'-'}`]:[]),
    ...(transaction.auto_note?[transaction.auto_note]:[]),
    ...(transaction.transaction_type==='payment'?[`เงินต้นที่ชำระ: ${money(transactionPrincipal(transaction))} บาท`]:[]),
    ...(transaction.interest_amount>0?[`ดอกเบี้ยรับจริง: ${money(transaction.interest_amount)} บาท`]:[]),
    ...(transaction.installment_adjustment_reason?[`นับ ${transaction.installment_count} งวด: ${transaction.installment_adjustment_reason}`]:[]),
    ...(transaction.note?[`หมายเหตุรายการ: ${transaction.note}`]:[])];
  return {...data,receipt:{transactionId,paid,discount,before,after,sale:contract.sale_price,details}};
}
function recordedTransactionReceiptMarkup(data){
  const r=data.receipt,paid=Math.min(100,Math.max(0,r.paid/r.sale*100)),discount=Math.min(100-paid,Math.max(0,r.discount/r.sale*100));
  return `<div class="multiline">${escapeHtml(r.details.join('\n'))}</div><div class="quick-progress" role="progressbar" aria-label="ความคืบหน้าการปิดยอด" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${(paid+discount).toFixed(1)}" aria-valuetext="เงินจริง ${paid.toFixed(1)}% ส่วนลด ${discount.toFixed(1)}%"><span class="paid" style="width:${paid}%"></span><span class="discount" style="width:${discount}%"></span></div><div class="muted">เงินจริง (เขียว) ${paid.toFixed(1)}% · ส่วนลด (ส้ม) ${discount.toFixed(1)}%</div>`;
}
function openRecordedTransactionSummary(transactionId){
  const data=recordedTransactionSummaryData(transactionId);if(!data)return;
  openModal('transactionSummaryModal');renderTransactionSummary(data);
}
function openTransactionSummary(contractId){
  const data=transactionSummaryData(contractId);if(!data)return;
  openModal('transactionSummaryModal');return renderTransactionSummary(data);
}
async function renderTransactionSummary(data,targetId='transactionSummaryPages'){
  releaseTransactionSummary();
  const generation=transactionSummaryGeneration;
  const contractId=data.contractId,container=el(targetId);container.textContent='กำลังสร้างสรุปรายการ…';
  const media={targetId,generation,contractId:data.contractId,pages:[],copying:false};transactionSummaryMedia=media;
  renderTransactionSummaryFooter(media);
  try{
    if(document.fonts)await document.fonts.ready;
    if(generation!==transactionSummaryGeneration)return;
    const canvases=transactionSummaryCanvases(data);
    const blobs=await Promise.all(canvases.map(canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG export failed')),'image/png'))));
    if(generation!==transactionSummaryGeneration)return;
    container.replaceChildren();
    blobs.forEach((blob,index)=>{
      const url=URL.createObjectURL(blob);transactionSummaryUrls.push(url);
      const section=document.createElement('section');section.style.marginBottom='12px';
      const image=document.createElement('img');image.src=url;image.alt=`สรุปรายการสัญญา ${contractId} หน้า ${index+1}`;
      image.style.cssText='display:block;width:100%;height:auto;background:white';
      const download=document.createElement('a');download.href=url;download.download=`summary-${data.customerId}-${contractId}-${index+1}.png`;
      media.pages.push({blob,download});
      section.append(image);container.append(section);
    });
    renderTransactionSummaryFooter(media);
  }catch(error){
    if(generation===transactionSummaryGeneration){
      container.textContent='สร้างภาพไม่สำเร็จ รายการที่บันทึกยังอยู่ กรุณาลองสร้างภาพอีกครั้ง';
      const retry=document.createElement('button');retry.type='button';retry.textContent='ลองสร้างภาพอีกครั้ง';
      retry.dataset.summaryRetry='';
      retry.addEventListener('click',()=>renderTransactionSummary(data,targetId));el(targetId+'Status').append(retry);
    }
  }
}
function canCopyTransactionSummaryImage(){
  return window.isSecureContext&&typeof navigator.clipboard?.write==='function'&&typeof window.ClipboardItem==='function';
}
function renderTransactionSummaryFooter(media){
  const id=media.targetId,ready=media.pages.length>0,canCopy=canCopyTransactionSummaryImage();
  const icons={download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',next:'<path d="M5 12h14m-6-6 6 6-6 6"/>'};
  const icon=key=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
  const footer=el(id+'Footer');
  // Keep focused controls in place when the asynchronous PNG generation finishes.
  if(!footer.querySelector('[data-summary-download]')){
    footer.innerHTML=`<div id="${id}PagePicker" class="summary-page-picker" hidden><label for="${id}Page">หน้าที่ต้องการดาวน์โหลด / คัดลอก</label><select id="${id}Page" aria-label="เลือกหน้าภาพสรุป"></select></div><p id="${id}Status" class="summary-status" role="status"></p><div class="summary-action-row"><div class="summary-action-left"><button type="button" class="summary-download" data-summary-download onclick="downloadTransactionSummary('${id}')" disabled>${icon('download')}ดาวน์โหลด</button><button type="button" class="btn-primary" data-summary-copy onclick="copyTransactionSummaryImage('${id}')" disabled>${icon('copy')}คัดลอกรูปภาพ</button></div><button type="button" class="btn-success summary-next" onclick="nextTransactionSummaryCustomer('${id}')">ลูกค้าคนถัดไป${icon('next')}</button></div>`;
  }
  const download=footer.querySelector('[data-summary-download]'),copy=footer.querySelector('[data-summary-copy]');
  if(download)download.disabled=!ready;
  if(copy)copy.disabled=!ready||!canCopy||media.copying;
  el(id+'PagePicker').hidden=media.pages.length<=1;
  const picker=el(id+'Page');picker.replaceChildren();
  media.pages.forEach((page,index)=>picker.add(new Option(`หน้า ${index+1} / ${media.pages.length}`,String(index))));
  el(id+'Status').textContent=ready&&!canCopy?'เบราว์เซอร์นี้คัดลอกรูปภาพไม่ได้ กรุณาดาวน์โหลดแทน':'';
  const modal=footer.closest?.('.modal');
  if(modal&&!modal.contains(document.activeElement))footer.querySelector('.summary-next')?.focus({preventScroll:true});
}
function selectedTransactionSummaryPage(targetId){
  const media=transactionSummaryMedia;
  if(!media||media.targetId!==targetId||media.generation!==transactionSummaryGeneration)return null;
  return media.pages[Number(el(targetId+'Page').value)||0]||null;
}
function downloadTransactionSummary(targetId){
  const page=selectedTransactionSummaryPage(targetId);if(!page)return;
  // Reuse the same PNG link and Object URL created by the renderer.
  document.body.append(page.download);page.download.click();page.download.remove();
}
async function copyTransactionSummaryImage(targetId){
  const page=selectedTransactionSummaryPage(targetId),media=transactionSummaryMedia;
  if(!page||media.copying||!canCopyTransactionSummaryImage())return;
  const copy=el(targetId+'Footer').querySelector('[data-summary-copy]');
  media.copying=true;if(copy)copy.disabled=true;el(targetId+'Status').textContent='';
  try{
    await navigator.clipboard.write([new ClipboardItem({'image/png':page.blob})]);
    if(transactionSummaryMedia!==media)return;
    const toast=el('transactionSummaryToast');toast.textContent='คัดลอกรูปภาพแล้ว วางในแชตได้เลย';toast.hidden=false;
    clearTimeout(transactionSummaryToastTimer);transactionSummaryToastTimer=setTimeout(()=>{toast.hidden=true;},3000);
  }catch(error){
    if(transactionSummaryMedia===media)el(targetId+'Status').textContent='คัดลอกไม่สำเร็จ กรุณาอนุญาตคลิปบอร์ดแล้วลองใหม่ หรือดาวน์โหลดภาพแทน';
  }finally{
    media.copying=false;
    if(transactionSummaryMedia===media&&copy)copy.disabled=!canCopyTransactionSummaryImage();
  }
}
function nextTransactionSummaryCustomer(targetId){
  if(targetId==='paymentSummaryPages'){finishQuickPayment();return;}
  closeModal('transactionSummaryModal');
  if(!el('customers').classList.contains('active'))go('customers');
  const search=el('customerSearch');search.focus({preventScroll:true});search.select();
}
