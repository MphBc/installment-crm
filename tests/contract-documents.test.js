// Pure document tests; separate from the financial-domain regression suite.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const fontBytes=fs.readFileSync(path.join(__dirname,'../vendor/document-font/Sarabun-Regular.ttf'));
const font=require('../vendor/fontkit.umd.min.js').create(fontBytes);
function app(){
  const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false,options:[],replaceChildren(){this.options=[]},add(option){this.options.push(option)},focus(){}});return nodes.get(id)};
  const context={console,Intl,Date,Map,Set,Blob,TextEncoder,Uint8Array,DataView,document:{addEventListener(){}},el:node,Option:function(text,value){this.text=text;this.value=value},
    customers:[{id:'2501',name:'นาย ทดสอบ <ชื่อ>',age:30,nationality:'ไทย',phone:'0812345678'}],contracts:[{id:'C001',customer_id:'2501',product_name:'iPhone 16 Pro',details:'256GB',sale_price:24900,start_date:'2026-12-06',installment_type:'ผ่อนเครื่อง',frequency:'weekly',minimum_payment:200}],
    validLedgerDate:date=>/^\d{4}-\d{2}-\d{2}$/.test(date),money:value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(value),fontForTest:font,bytesForTest:fontBytes};
  vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../contract-documents.js'),'utf8'),context);vm.runInContext('documentFont=fontForTest;documentFontBytes=bytesForTest',context);
  return {context,node,run:code=>vm.runInContext(code,context),template:()=>vm.runInContext("documentTemplates[0].active=true;documentTemplates[0].versions.push({version:2,name:'ทดสอบเอกสาร',body:'ชื่อ {{customer.name}} รหัส {{customer.code}}\\nสัญญา {{contract.code}} เปิด {{contract.startDate}}\\nสินค้า {{contract.productName}} {{contract.capacity}} ราคา {{contract.salePrice}} บาท'});documentTemplates[0]",context)};
}
function zipEntries(buffer){const result={};let offset=0;while(buffer.readUInt32LE(offset)===0x04034b50){const size=buffer.readUInt32LE(offset+18),n=buffer.readUInt16LE(offset+26),extra=buffer.readUInt16LE(offset+28),name=buffer.subarray(offset+30,offset+30+n).toString('utf8'),start=offset+30+n+extra;result[name]=buffer.subarray(start,start+size);offset=start+size;}assert.equal(buffer.readUInt32LE(offset),0x02014b50);assert.equal(buffer.readUInt32LE(buffer.length-22),0x06054b50);return result;}
test('default consent awaits original text; templates validate only supported variables without executing input',()=>{
  const a=app();assert.match(a.run('validateDocumentTemplate(documentTemplates[0].versions[0])'),/ต้นฉบับ/);assert.equal(a.run('documentTemplates[0].active'),false);
  assert.match(a.context.validateDocumentTemplate({name:'T',body:'{{unknown.name}}'}),/ไม่รู้จัก/);assert.match(a.context.validateDocumentTemplate({name:'T',body:'{{customer.name}'}),/รูปแบบ/);
  assert.equal(a.context.resolveDocumentText('<script>{{customer.name}}</script>',{'customer.name':'ชื่อ & ลูกค้า'}),'<script>ชื่อ & ลูกค้า</script>');
});
test('contract document snapshot pins template version and agreed customer/contract data across later edits',()=>{
  const a=app();a.template();const before=a.run('JSON.stringify(contracts[0])');a.run('initializeContractDocuments(contracts[0],customers[0])');
  const first=a.run("getContractDocumentSnapshot(contracts[0],'consent')");assert.equal(first.template_version,2);assert.equal(first.variables['contract.salePrice'],'24,900');assert.match(first.variables['contract.startDate'],/2569/);
  a.run("documentTemplates[0].versions.push({version:3,name:'new',body:'new terms'});customers[0].name='changed';contracts[0].sale_price=999;documentTemplates[0].active=false");
  assert.equal(a.run("getContractDocumentSnapshot(contracts[0],'consent').template_version"),2);assert.equal(a.run("getContractDocumentSnapshot(contracts[0],'consent').variables['customer.name']"),'นาย ทดสอบ <ชื่อ>');
  assert.equal(a.run("getContractDocumentSnapshot(contracts[0],'consent').variables['contract.salePrice']"),'24,900');
  a.run('contracts.push({...contracts[0],id:"C002",sale_price:10000,document_versions:{}})');assert.throws(()=>a.run("getContractDocumentSnapshot(contracts[1],'consent')"),/ไม่เปิด/);
  assert.equal(JSON.parse(before).sale_price,24900);
});
test('shared layout paginates long Thai text without losing characters and keeps signature name together',()=>{
  const a=app();a.template();const snapshot=a.run("documentSnapshot(contracts[0],documentTemplates[0])");snapshot.template.body=Array.from({length:140},(_,i)=>`บรรทัดที่ ${i+1} ทดสอบภาษาไทยและชื่อสินค้า iPhone 16 Pro`).join('\n');
  const model=a.context.layoutContractDocument(snapshot);assert.ok(model.pages.length>3);
  const text=model.pages.flat().map(l=>l.text).join('\n');for(let i=1;i<=140;i++)assert.ok(text.includes(`บรรทัดที่ ${i} `));
  for(const page of model.pages)for(const line of page){assert.ok(line.y>=56&&line.y+line.size<842-56);assert.ok(a.context.documentTextRun(line.text,line.size).width<=595.276-2*56.693+0.01);}
  const last=model.pages.at(-1).map(l=>l.text).join('\n');assert.match(last,/ลงชื่อ/);assert.match(last,/นาย ทดสอบ <ชื่อ>/);
  assert.throws(()=>a.context.documentTextRun('😀',14),/ไม่รองรับ/);
});
test('DOCX is editable XML with A4, page breaks, escaped text and a correctly embedded font',async()=>{
  const a=app();a.template();const snapshot=a.run("documentSnapshot(contracts[0],documentTemplates[0])");snapshot.template.body+='\n'+Array(80).fill('ข้อความยาวสำหรับทดสอบ').join('\n');const model=a.context.layoutContractDocument(snapshot);
  const blob=a.context.createContractDocumentDOCX(model),entries=zipEntries(Buffer.from(await blob.arrayBuffer())),xml=entries['word/document.xml'].toString('utf8');
  assert.match(xml,/นาย ทดสอบ &lt;ชื่อ&gt;/);assert.match(xml,/iPhone 16 Pro/);assert.match(xml,/w:pgSz w:w="11906" w:h="16838"/);assert.match(xml,/pageBreakBefore/);assert.doesNotMatch(xml,/<w:drawing|altChunk|v:imagedata/);
  const key=Buffer.from('00112233445566778899AABBCCDDEEFF','hex').reverse(),decoded=Buffer.from(entries['word/fonts/document.odttf']);for(let i=0;i<32;i++)decoded[i]^=key[i%16];assert.deepEqual(decoded,fontBytes);
});
test('PDF embeds Thai font as text with valid byte offsets, A4 pages and shaping positions',async()=>{
  const a=app();a.template();const model=a.run("layoutContractDocument(documentSnapshot(contracts[0],documentTemplates[0]))"),bytes=Buffer.from(await a.context.createContractDocumentPDF(model).arrayBuffer()),text=bytes.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.7'));assert.match(text,/FontFile2 6 0 R/);assert.match(text,/\/ActualText <FEFF/);assert.match(text,/\/MediaBox \[0 0 595.276 841.89\]/);assert.doesNotMatch(text,/NaN|Infinity|\/Subtype \/Image/);
  const start=Number(text.match(/startxref\n(\d+)/)[1]);assert.equal(text.slice(start,start+4),'xref');const section=text.slice(start).split('\n');const count=Number(section[1].split(' ')[1]);for(let i=1;i<count;i++){const offset=Number(section[i+2].slice(0,10));assert.equal(text.slice(offset,offset+String(i).length+6),`${i} 0 obj`);}
});
test('template versions append instead of mutating prior content and filenames sanitize paths',()=>{
  const a=app();a.template();a.run("editingDocumentTemplateId='consent'");a.node('documentTemplateName').value='เวอร์ชันใหม่';a.node('documentTemplateBody').value='ข้อมูล {{contract.code}}';a.node('documentTemplateActive').value='on';a.context.renderDocumentTemplates=()=>{};a.context.saveDocumentTemplate({preventDefault(){}});
  assert.equal(a.run('documentTemplates[0].versions.length'),3);assert.equal(a.run('documentTemplates[0].versions[1].name'),'ทดสอบเอกสาร');assert.equal(a.run('documentTemplates[0].versions[2].version'),3);
  const name=a.context.documentFileName({template:{name:'a/b'},variables:{'contract.code':'C001','customer.name':'<ลูกค้า>'}},'png',2);assert.equal(name,'a_b_C001__ลูกค้า__หน้า2.png');
});