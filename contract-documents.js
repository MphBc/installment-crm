// Contract documents are independent of payment allocation and ledger replay.
// Business data and template versions remain in memory, like the rest of this app.
const documentTemplates=[{id:'consent',active:false,versions:[{version:1,name:'หนังสือยินยอม',body:'',created_at:null}]}];
const documentVariableLabels={
  'customer.name':'ชื่อ-นามสกุล','customer.code':'รหัสลูกค้า','customer.age':'อายุ','customer.nationality':'สัญชาติ','customer.phone':'เบอร์ติดต่อ',
  'contract.code':'เลขสัญญา','contract.startDate':'วันเปิดสัญญา (พ.ศ.)','contract.productName':'สินค้า','contract.capacity':'รายละเอียด/ความจุ',
  'contract.salePrice':'ราคาตามสัญญา','contract.installmentType':'ประเภทการผ่อน','contract.paymentCycle':'รอบการชำระ','contract.minimumPayment':'ยอดขั้นต่ำ'
};
let editingDocumentTemplateId=null,documentAssetPromise=null,documentFont=null,documentFontBytes=null;
let contractDocumentState=null,contractDocumentGeneration=0,documentExportBusy=false;
const contractDocumentURLs=new Set();
const documentPage={width:595.276,height:841.89,margin:56.693,fontSize:14,lineHeight:25,titleSize:20};
function copyDocumentValue(value){return JSON.parse(JSON.stringify(value));}
function documentThaiDate(value){
  if(!validLedgerDate(value))return '';
  return new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(value+'T00:00:00+07:00'));
}
function contractDocumentVariables(contract,customer=customers.find(c=>c.id===contract.customer_id)){
  if(!customer)throw Error('ไม่พบข้อมูลลูกค้าของสัญญา');
  return {'customer.name':customer.name||'','customer.code':customer.id,'customer.age':customer.age==null?'':String(customer.age),
    'customer.nationality':customer.nationality||'','customer.phone':customer.phone||'','contract.code':contract.id,
    'contract.startDate':documentThaiDate(contract.start_date),'contract.productName':contract.product_name||'','contract.capacity':contract.details||'',
    'contract.salePrice':money(contract.sale_price),'contract.installmentType':contract.installment_type||'',
    'contract.paymentCycle':({daily:'รายวัน',weekly:'รายสัปดาห์',monthly:'รายเดือน'})[contract.frequency]||contract.frequency||'',
    'contract.minimumPayment':money(contract.minimum_payment||0)};
}
function validateDocumentTemplate(version){
  if(!version.name?.trim()||!version.body?.trim())return 'ยังไม่มีข้อความต้นฉบับ กรุณาเพิ่มข้อความในตั้งค่า → เทมเพลตเอกสาร';
  if(version.name.length>120||version.body.length>50000)return 'ชื่อหรือข้อความเทมเพลตยาวเกินกำหนด';
  const unknown=[...version.body.matchAll(/\{\{([^{}]+)\}\}/g)].map(match=>match[1].trim()).filter(key=>!Object.hasOwn(documentVariableLabels,key));
  if(unknown.length)return 'ไม่รู้จักตัวแปร: '+[...new Set(unknown)].join(', ');
  if(version.body.replace(/\{\{[^{}]+\}\}/g,'').includes('{{')||version.body.replace(/\{\{[^{}]+\}\}/g,'').includes('}}'))return 'รูปแบบตัวแปรไม่ครบ กรุณาใช้ {{customer.name}}';
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(version.body))return 'ข้อความมีอักขระควบคุมที่ไม่รองรับ';
  return '';
}
function resolveDocumentText(text,variables){
  return text.replace(/\{\{([^{}]+)\}\}/g,(_,key)=>String(variables[key.trim()]??''));
}
function documentSnapshot(contract,template,customer){
  const version=template.versions.at(-1),error=validateDocumentTemplate(version);if(error)throw Error(error);
  return copyDocumentValue({template_id:template.id,template_version:version.version,template:version,variables:contractDocumentVariables(contract,customer),created_at:new Date().toISOString()});
}
function initializeContractDocuments(contract,customer){
  contract.document_versions={};
  documentTemplates.filter(t=>t.active&&!validateDocumentTemplate(t.versions.at(-1))).forEach(t=>{contract.document_versions[t.id]=documentSnapshot(contract,t,customer);});
}
function getContractDocumentSnapshot(contract,templateId){
  if(contract.document_versions?.[templateId])return copyDocumentValue(contract.document_versions[templateId]);
  const template=documentTemplates.find(t=>t.id===templateId&&t.active);
  if(!template)throw Error('เทมเพลตยังไม่เปิดใช้งาน กรุณาตรวจข้อความต้นฉบับในตั้งค่า → เทมเพลตเอกสาร');
  const snapshot=documentSnapshot(contract,template);
  contract.document_versions??={};contract.document_versions[templateId]=snapshot;
  return copyDocumentValue(snapshot);
}
function initializeDocumentTemplatesUI(){
  const select=el('documentTemplateVariable');select.replaceChildren();
  Object.entries(documentVariableLabels).forEach(([key,label])=>select.add(new Option(`${label} · {{${key}}}`,key)));
  renderDocumentTemplates();
}
function renderDocumentTemplates(){
  el('documentTemplateList').innerHTML=documentTemplates.map(t=>{const v=t.versions.at(-1);return `<div class="document-template-row"><div><strong>${escapeHtml(v.name)}</strong><span class="muted"> · v${v.version} · ${t.active?'เปิดใช้งาน':'ปิดใช้งาน'}</span>${!v.body?'<p class="muted">รอข้อความและภาพต้นฉบับหนังสือยินยอม</p>':''}</div><div class="row"><button type="button" data-template-edit="${escapeHtml(t.id)}">แก้ไข</button><button type="button" data-template-toggle="${escapeHtml(t.id)}">${t.active?'ปิดใช้งาน':'เปิดใช้งาน'}</button></div></div>`;}).join('');
}
function editDocumentTemplate(id=null){
  editingDocumentTemplateId=id;const t=documentTemplates.find(t=>t.id===id),v=t?.versions.at(-1);
  el('documentTemplateVersion').replaceChildren();
  t?.versions.slice().reverse().forEach(version=>el('documentTemplateVersion').add(new Option(`เวอร์ชัน ${version.version}${version===v?' · ล่าสุด':''}`,String(version.version))));
  el('documentTemplateVersionField').hidden=!t;
  el('documentTemplateName').value=v?.name||'';el('documentTemplateBody').value=v?.body||'';el('documentTemplateActive').value=t?.active?'on':'off';
  el('documentTemplateError').textContent='';el('documentTemplateForm').hidden=false;el('documentTemplateName').focus();
}
function loadDocumentTemplateVersion(){
  const template=documentTemplates.find(t=>t.id===editingDocumentTemplateId),version=template?.versions.find(v=>v.version===Number(el('documentTemplateVersion').value));
  if(!version)return;el('documentTemplateName').value=version.name;el('documentTemplateBody').value=version.body;el('documentTemplateError').textContent='';
}
function documentTemplateDraft(){return {name:el('documentTemplateName').value.trim(),body:el('documentTemplateBody').value.replace(/\r\n?/g,'\n').trim()};}
function saveDocumentTemplate(event){
  event.preventDefault();const draft=documentTemplateDraft(),error=validateDocumentTemplate(draft);
  if(error){el('documentTemplateError').textContent=error;return;}
  let template=documentTemplates.find(t=>t.id===editingDocumentTemplateId);
  if(!template){template={id:'template-'+String(Math.max(0,...documentTemplates.map(t=>Number(t.id.replace('template-',''))||0))+1),active:false,versions:[]};documentTemplates.push(template);}
  template.versions.push({...draft,version:(template.versions.at(-1)?.version||0)+1,created_at:new Date().toISOString()});
  template.active=el('documentTemplateActive').value==='on';el('documentTemplateForm').hidden=true;renderDocumentTemplates();
  if(typeof persistBackendTemplates==='function')persistBackendTemplates();
}
function insertDocumentVariable(){
  const input=el('documentTemplateBody'),value=`{{${el('documentTemplateVariable').value}}}`;
  input.setRangeText(value,input.selectionStart,input.selectionEnd,'end');input.focus();
}
function previewDocumentTemplate(){
  const draft=documentTemplateDraft(),error=validateDocumentTemplate(draft);
  if(error){el('documentTemplateError').textContent=error;return;}
  const contract=contracts[0];if(!contract){el('documentTemplateError').textContent='ยังไม่มีสัญญาสำหรับแสดงตัวอย่าง';return;}
  openContractDocument(contract.id,{template_id:'draft',template_version:0,template:{...draft,version:0},variables:contractDocumentVariables(contract)});
}
document.addEventListener('click',event=>{
  const edit=event.target.closest('[data-template-edit]');if(edit){editDocumentTemplate(edit.dataset.templateEdit);return;}
  const toggle=event.target.closest('[data-template-toggle]');if(toggle){const t=documentTemplates.find(t=>t.id===toggle.dataset.templateToggle);if(!t)return;const error=validateDocumentTemplate(t.versions.at(-1));if(!t.active&&error){editDocumentTemplate(t.id);el('documentTemplateError').textContent=error;return;}t.active=!t.active;renderDocumentTemplates();if(typeof persistBackendTemplates==='function')persistBackendTemplates();return;}
  const action=event.target.closest('[data-contract-action]');if(!action)return;
  const id=action.dataset.contractId;action.focus();
  if(action.dataset.contractAction==='document')openContractDocument(id);
  else if(action.dataset.contractAction==='view')showContractDetails(id);
  else if(action.dataset.contractAction==='edit'){
    const c=contracts.find(c=>c.id===id);if(!c)return;openEditCustomer(c.customer_id);el('editContractSelect').value=id;changeEditedContract();
  }
});
function loadDocumentScript(src){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('โหลดส่วนสร้างเอกสารไม่สำเร็จ กรุณาลองใหม่'));};document.head.append(script);});}
function loadDocumentAssets(){
  if(documentAssetPromise)return documentAssetPromise;
  documentAssetPromise=(async()=>{
    await Promise.all([typeof fontkit==='undefined'?loadDocumentScript('vendor/fontkit.umd.min.js'):Promise.resolve(),window.contractDocumentFontBase64?Promise.resolve():loadDocumentScript('vendor/document-font/font-data.js')]);
    documentFontBytes=Uint8Array.from(atob(window.contractDocumentFontBase64),char=>char.charCodeAt(0));
    documentFont=fontkit.create(documentFontBytes);
    const face=new FontFace('ContractDocumentThai',documentFontBytes);await face.load();document.fonts.add(face);
  })().catch(error=>{documentAssetPromise=null;throw error;});return documentAssetPromise;
}
function releaseContractDocumentURLs(){contractDocumentURLs.forEach(url=>URL.revokeObjectURL(url));contractDocumentURLs.clear();}
function closeContractDocument(){closeModal('contractDocumentModal');}
// Generic closeModal also handles Escape/backdrop. Invalidate late asset/render work there.
function resetContractDocument(){contractDocumentGeneration++;contractDocumentState=null;releaseContractDocumentURLs();el('contractDocumentPages').replaceChildren();}
function setDocumentExportDisabled(disabled){document.querySelectorAll('[data-document-export]').forEach(b=>{b.disabled=disabled;});}
async function openContractDocument(contractId,draftSnapshot=null){
  const contract=contracts.find(c=>c.id===contractId);if(!contract)return;
  resetContractDocument();contractDocumentState={contractId,draftSnapshot,snapshot:null,model:null};
  const customer=customers.find(c=>c.id===contract.customer_id);
  el('contractDocumentTitle').textContent=draftSnapshot?.template.name||'หนังสือยินยอม';
  el('contractDocumentIdentity').textContent=`#${contract.id} · ${customer?.name||contract.customer_id}`;
  el('contractDocumentStatus').textContent='';setDocumentExportDisabled(true);
  const select=el('contractDocumentTemplate');select.replaceChildren();
  documentTemplates.filter(t=>t.active||contract.document_versions?.[t.id]).forEach(t=>{const v=contract.document_versions?.[t.id]?.template||t.versions.at(-1);select.add(new Option(`${v.name} · v${v.version}`,t.id));});
  el('contractDocumentPickerField').hidden=!!draftSnapshot||select.options.length<=1;
  openModal('contractDocumentModal');await changeContractDocumentTemplate();
}
async function changeContractDocumentTemplate(){
  if(!contractDocumentState)return;const generation=++contractDocumentGeneration,state=contractDocumentState;
  state.model=null;state.snapshot=null;releaseContractDocumentURLs();el('contractDocumentPages').replaceChildren();setDocumentExportDisabled(true);
  el('contractDocumentStatus').textContent='กำลังเตรียมเอกสาร…';
  try{
    const contract=contracts.find(c=>c.id===state.contractId);if(!contract)throw Error('ไม่พบสัญญา');
    const snapshot=state.draftSnapshot||getContractDocumentSnapshot(contract,el('contractDocumentTemplate').value||'consent');
    if(!state.draftSnapshot&&typeof persistBackendDocument==='function')await persistBackendDocument(contract.id);
    await loadDocumentAssets();if(generation!==contractDocumentGeneration||state!==contractDocumentState)return;
    const model=layoutContractDocument(snapshot);state.snapshot=snapshot;state.model=model;
    el('contractDocumentTitle').textContent=snapshot.template.name;
    el('contractDocumentStatus').textContent=`${state.draftSnapshot?'ตัวอย่างเทมเพลต · ':''}เวอร์ชัน ${snapshot.template_version||'ร่าง'} · ${model.pages.length} หน้า`;
    // Preview is an accessible text representation of the same positioned lines as exports.
    model.pages.forEach((page,index)=>{
      const sheet=document.createElementNS('http://www.w3.org/2000/svg','svg');sheet.classList.add('document-sheet');sheet.setAttribute('viewBox',`0 0 ${documentPage.width} ${documentPage.height}`);sheet.setAttribute('role','img');sheet.setAttribute('aria-label',`หน้า ${index+1}`);
      page.forEach(line=>{const text=document.createElementNS('http://www.w3.org/2000/svg','text');text.textContent=line.text;text.setAttribute('x',line.x);text.setAttribute('y',line.y+line.size);text.setAttribute('font-size',line.size);sheet.append(text);});
      el('contractDocumentPages').append(sheet);
    });setDocumentExportDisabled(false);
  }catch(error){if(generation!==contractDocumentGeneration)return;el('contractDocumentStatus').textContent=error.message||'สร้างเอกสารไม่สำเร็จ';}
}
function documentTextRun(text,size){
  const run=documentFont.layout(text),scale=size/documentFont.unitsPerEm;
  if(run.glyphs.some(g=>g.id===0))throw Error('มีอักขระที่ฟอนต์เอกสารไม่รองรับ กรุณาตรวจข้อความเทมเพลต');
  return {run,scale,width:run.positions.reduce((sum,p)=>sum+p.xAdvance,0)*scale};
}
function wrapDocumentParagraph(text,size,maxWidth){
  if(!text)return [''];
  const words=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('th',{granularity:'word'}).segment(text)].map(p=>p.segment):Array.from(text);
  const lines=[];let line='';
  for(const word of words){
    if(documentTextRun(line+word,size).width<=maxWidth){line+=word;continue;}
    if(line){lines.push(line.trimEnd());line='';}
    if(documentTextRun(word,size).width<=maxWidth){line=word.trimStart();continue;}
    const graphemes=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('th',{granularity:'grapheme'}).segment(word)].map(p=>p.segment):Array.from(word);
    for(const part of graphemes){if(line&&documentTextRun(line+part,size).width>maxWidth){lines.push(line);line='';}line+=part;}
  }
  if(line)lines.push(line.trimEnd());return lines.length?lines:[''];
}
function layoutContractDocument(snapshot){
  const {width,height,margin,fontSize,lineHeight,titleSize}=documentPage,maxWidth=width-margin*2,pages=[[]];let y=margin;
  const add=(text,size=fontSize,center=false)=>{
    if(y+size*1.6>height-margin){pages.push([]);y=margin;}
    const measured=documentTextRun(text,size).width;
    pages.at(-1).push({text,size,x:center?(width-measured)/2:margin,y});y+=lineHeight;
  };
  wrapDocumentParagraph(snapshot.template.name,titleSize,maxWidth).forEach(text=>add(text,titleSize,true));y+=lineHeight/2;
  resolveDocumentText(snapshot.template.body,snapshot.variables).split('\n').forEach(paragraph=>wrapDocumentParagraph(paragraph,fontSize,maxWidth).forEach(text=>add(text)));
  // Keep the signature and printed name together, never synthesize a signature.
  const signature=['ลงชื่อ ........................................................',...wrapDocumentParagraph(`(${snapshot.variables['customer.name']||''})`,fontSize,maxWidth)];
  if(y+lineHeight*(signature.length+2)>height-margin){pages.push([]);y=margin;}else y+=lineHeight*2;
  signature.forEach(text=>add(text,fontSize,true));return {pages,snapshot:copyDocumentValue(snapshot)};
}
function documentFileName(snapshot,extension,page){
  const clean=value=>String(value).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim().slice(0,80)||'เอกสาร';
  return `${clean(snapshot.template.name)}_${clean(snapshot.variables['contract.code'])}_${clean(snapshot.variables['customer.name'])}${page?'_หน้า'+page:''}.${extension}`;
}
function downloadContractDocumentBlob(blob,name){
  const url=URL.createObjectURL(blob);contractDocumentURLs.add(url);const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>{URL.revokeObjectURL(url);contractDocumentURLs.delete(url);},30000);
}
function renderContractDocumentCanvas(page){
  const canvas=document.createElement('canvas');canvas.width=2480;canvas.height=3508;const ctx=canvas.getContext('2d'),scale=canvas.width/documentPage.width;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';
  page.forEach(line=>{ctx.font=`${line.size*scale}px ContractDocumentThai`;ctx.fillText(line.text,line.x*scale,(line.y+line.size)*scale);});return canvas;
}
async function exportContractDocument(format){
  const state=contractDocumentState,generation=contractDocumentGeneration;if(documentExportBusy||!state?.model)return;
  documentExportBusy=true;setDocumentExportDisabled(true);el('contractDocumentStatus').textContent='กำลังสร้างไฟล์…';
  try{
    if(format==='png'){
      // Render one high-resolution page at a time instead of retaining all canvases.
      for(let i=0;i<state.model.pages.length;i++){
        const canvas=renderContractDocumentCanvas(state.model.pages[i]);const blob=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('สร้าง PNG ไม่สำเร็จ')),'image/png'));
        canvas.width=canvas.height=1;if(generation!==contractDocumentGeneration)return;
        downloadContractDocumentBlob(blob,documentFileName(state.snapshot,'png',state.model.pages.length>1?i+1:null));
      }
    }else{
      const blob=format==='docx'?createContractDocumentDOCX(state.model):format==='pdf'?createContractDocumentPDF(state.model):null;
      if(!blob)throw Error('ไม่รองรับรูปแบบไฟล์นี้');if(generation!==contractDocumentGeneration)return;
      downloadContractDocumentBlob(blob,documentFileName(state.snapshot,format));
    }
    if(generation===contractDocumentGeneration)el('contractDocumentStatus').textContent=`สร้างไฟล์ ${format.toUpperCase()} แล้ว${format==='png'&&state.model.pages.length>1?' · หากเบราว์เซอร์ถาม ให้อนุญาตดาวน์โหลดหลายไฟล์':''}`;
  }catch(error){if(generation===contractDocumentGeneration)el('contractDocumentStatus').textContent=error.message||'ดาวน์โหลดไม่สำเร็จ';}
  finally{documentExportBusy=false;if(contractDocumentState?.model)setDocumentExportDisabled(false);}
}

// Minimal, standards-based PDF writer: embedded TrueType + positioned Fontkit glyphs.
// This retains editable/searchable text and Thai GSUB/GPOS positioning, not raster pages.
function documentUTF16Hex(text){return Array.from(String(text),char=>{
  const code=char.codePointAt(0);if(code<=0xffff)return code.toString(16).padStart(4,'0');
  return String.fromCodePoint(code).split('').map(unit=>unit.charCodeAt(0).toString(16).padStart(4,'0')).join('');
}).join('').toUpperCase();}
function concatDocumentBytes(parts){
  const encoder=new TextEncoder(),bytes=parts.map(part=>typeof part==='string'?encoder.encode(part):part),result=new Uint8Array(bytes.reduce((sum,b)=>sum+b.length,0));let offset=0;
  bytes.forEach(part=>{result.set(part,offset);offset+=part.length;});return result;
}
function createContractDocumentPDF(model){
  const objects=new Array(8),used=new Map(),pageIds=[];
  const stream=(dictionary,data)=>{const bytes=typeof data==='string'?new TextEncoder().encode(data):data;return concatDocumentBytes([`<< ${dictionary} /Length ${bytes.length} >>\nstream\n`,bytes,'\nendstream']);};
  const add=value=>{objects.push(value);return objects.length-1;};
  const n=value=>Number(value.toFixed(4));
  model.pages.forEach(page=>{
    let content='0 g\n';
    page.forEach(line=>{
      const {run,scale}=documentTextRun(line.text,line.size);let x=line.x;
      content+=`/Span << /ActualText <FEFF${documentUTF16Hex(line.text)}> >> BDC\n`;
      run.glyphs.forEach((glyph,index)=>{
        const position=run.positions[index];used.set(glyph.id,glyph);
        content+=`BT /F1 ${line.size} Tf 1 0 0 1 ${n(x+position.xOffset*scale)} ${n(documentPage.height-line.y-line.size+position.yOffset*scale)} Tm <${glyph.id.toString(16).padStart(4,'0')}> Tj ET\n`;
        x+=position.xAdvance*scale;
      });content+='EMC\n';
    });
    const contentId=add(stream('',content)),pageId=add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${documentPage.width} ${documentPage.height}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`);pageIds.push(pageId);
  });
  const scale=1000/documentFont.unitsPerEm,bbox=documentFont.bbox;
  objects[1]='<< /Type /Catalog /Pages 2 0 R /Lang (th-TH) >>';objects[2]=`<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map(id=>id+' 0 R').join(' ')}] >>`;
  objects[3]='<< /Type /Font /Subtype /Type0 /BaseFont /Sarabun-Regular /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 7 0 R >>';
  objects[4]=`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Sarabun-Regular /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 5 0 R /CIDToGIDMap /Identity /DW 1000 /W [${[...used].sort((a,b)=>a[0]-b[0]).map(([id,g])=>`${id} [${n(g.advanceWidth*scale)}]`).join(' ')}] >>`;
  objects[5]=`<< /Type /FontDescriptor /FontName /Sarabun-Regular /Flags 4 /FontBBox [${[bbox.minX,bbox.minY,bbox.maxX,bbox.maxY].map(v=>n(v*scale)).join(' ')}] /ItalicAngle 0 /Ascent ${n(documentFont.ascent*scale)} /Descent ${n(documentFont.descent*scale)} /CapHeight ${n(documentFont.capHeight*scale)} /StemV 80 /FontFile2 6 0 R >>`;
  objects[6]=stream(`/Length1 ${documentFontBytes.length}`,documentFontBytes);
  const mappings=[...used].filter(([,g])=>g.codePoints?.length).map(([id,g])=>`<${id.toString(16).padStart(4,'0')}> <${documentUTF16Hex(String.fromCodePoint(...g.codePoints))}>`);
  let cmap='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /DocumentThaiUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
  for(let i=0;i<mappings.length;i+=100){const group=mappings.slice(i,i+100);cmap+=`${group.length} beginbfchar\n${group.join('\n')}\nendbfchar\n`;}
  objects[7]=stream('',cmap+'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend');
  const parts=['%PDF-1.7\n%\xE2\xE3\xCF\xD3\n'],offsets=[0];let position=new TextEncoder().encode(parts[0]).length;
  for(let i=1;i<objects.length;i++){const bytes=concatDocumentBytes([`${i} 0 obj\n`,objects[i],'\nendobj\n']);offsets[i]=position;parts.push(bytes);position+=bytes.length;}
  parts.push(`xref\n0 ${objects.length}\n0000000000 65535 f \n${offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${position}\n%%EOF\n`);
  return new Blob([concatDocumentBytes(parts)],{type:'application/pdf'});
}
function documentXML(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));}
// DOCX uses actual WordprocessingML paragraphs, packaged as an uncompressed ZIP.
// No document images, executable macros or external relationships are included.
function createContractDocumentDOCX(model){
  const paragraphs=[];
  model.pages.forEach((page,pageIndex)=>{
    page.forEach((line,index)=>{
      const centered=Math.abs(line.x-(documentPage.width-documentTextRun(line.text,line.size).width)/2)<0.01;
      const prior=index?page[index-1]:null,spaceBefore=prior?Math.max(0,line.y-prior.y-documentPage.lineHeight):Math.max(0,line.y-documentPage.margin);
      paragraphs.push(`<w:p><w:pPr>${pageIndex&&index===0?'<w:pageBreakBefore/>':''}<w:spacing w:before="${Math.round(spaceBefore*20)}" w:after="0" w:line="${documentPage.lineHeight*20}" w:lineRule="exact"/><w:jc w:val="${centered?'center':'left'}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Sarabun" w:hAnsi="Sarabun" w:cs="Sarabun"/><w:sz w:val="${line.size*2}"/><w:szCs w:val="${line.size*2}"/><w:lang w:val="th-TH" w:bidi="th-TH"/></w:rPr><w:t xml:space="preserve">${documentXML(line.text)}</w:t></w:r></w:p>`);
    });
  });
  const sect='<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
  const files={
    '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/></Types>',
    '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':`<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.join('')}${sect}</w:body></w:document>`,
    'word/_rels/document.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rFontTable" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/></Relationships>',
    'word/fontTable.xml':'<?xml version="1.0" encoding="UTF-8"?><w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:font w:name="Sarabun"><w:family w:val="swiss"/><w:embedRegular r:id="rFont" w:fontKey="{00112233-4455-6677-8899-AABBCCDDEEFF}"/></w:font></w:fonts>',
    'word/_rels/fontTable.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rFont" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/document.odttf"/></Relationships>'
  };
  // ISO/IEC 29500 font obfuscation: reverse GUID bytes, XOR the first 32 font bytes.
  const embedded=Uint8Array.from(documentFontBytes),key=Uint8Array.from('00112233445566778899AABBCCDDEEFF'.match(/../g),hex=>parseInt(hex,16)).reverse();
  for(let i=0;i<32;i++)embedded[i]^=key[i%16];files['word/fonts/document.odttf']=embedded;
  return new Blob([createDocumentZIP(files)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function createDocumentZIP(files){
  const encoder=new TextEncoder(),parts=[],directory=[];let offset=0;
  const crc32=bytes=>{let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^(crc&1?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
  for(const [name,value] of Object.entries(files)){
    const filename=encoder.encode(name),bytes=typeof value==='string'?encoder.encode(value):value,crc=crc32(bytes);
    const header=new Uint8Array(30),h=new DataView(header.buffer);h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(12,33,true);h.setUint32(14,crc,true);h.setUint32(18,bytes.length,true);h.setUint32(22,bytes.length,true);h.setUint16(26,filename.length,true);
    parts.push(header,filename,bytes);
    const central=new Uint8Array(46),c=new DataView(central.buffer);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,bytes.length,true);c.setUint32(24,bytes.length,true);c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);directory.push(central,filename);offset+=header.length+filename.length+bytes.length;
  }
  const directoryBytes=concatDocumentBytes(directory),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,Object.keys(files).length,true);e.setUint16(10,Object.keys(files).length,true);e.setUint32(12,directoryBytes.length,true);e.setUint32(16,offset,true);
  return concatDocumentBytes([...parts,directoryBytes,end]);
}
