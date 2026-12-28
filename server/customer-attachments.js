'use strict';
const crypto=require('node:crypto'),Auth=require('./auth.js'),F=require('./finance.js');
const types={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function configuration(env=process.env){const max=Number(env.CRM_ATTACHMENT_MAX_BYTES||10*1024*1024);if(!Number.isSafeInteger(max)||max<1||max>25*1024*1024)throw Error('CRM_ATTACHMENT_MAX_BYTES must be 1..26214400');return {maxBytes:max,extensions:Object.keys(types),pageSize:20,signedUrlSeconds:60};}
function metadata(input,config){
 if(typeof input.file_name!=='string'||!input.file_name.trim()||input.file_name.length>255||/[\x00-\x1f\x7f/\\]/.test(input.file_name))F.fail('ชื่อไฟล์ไม่ถูกต้อง');
 const ext=input.file_name.split('.').at(-1).toLowerCase(),mime=types[ext];
 if(!mime)F.fail('ไม่รองรับประเภทไฟล์นี้');
 if(!Number.isSafeInteger(input.file_size)||input.file_size<1||input.file_size>config.maxBytes)F.fail('ไฟล์เกินขนาดที่อนุญาต',413);
 if(input.mime_type!==mime||typeof input.sha256!=='string'||!/^[a-f0-9]{64}$/.test(input.sha256))F.fail('ข้อมูลชนิดไฟล์หรือ Checksum ไม่ถูกต้อง');
 if(input.note!=null&&(typeof input.note!=='string'||input.note.length>2000))F.fail('หมายเหตุยาวเกิน 2,000 ตัวอักษร');
 if(input.contract_id!=null&&(typeof input.contract_id!=='string'||input.contract_id.length>128))F.fail('สัญญาไม่ถูกต้อง');
 return {file_name:input.file_name.trim(),file_size:input.file_size,mime_type:mime,extension:ext,sha256:input.sha256,note:input.note||'',contract_id:input.contract_id||null};
}
function zipEntries(bytes){
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(bytes.readUInt32LE(i)===0x06054b50){end=i;break;}
 if(end<0)F.fail('ไฟล์ Office ไม่สมบูรณ์');
 const count=bytes.readUInt16LE(end+10),offset=bytes.readUInt32LE(end+16),length=bytes.readUInt32LE(end+12);if(count>2048||offset+length>end)F.fail('ไฟล์ Office เกินขอบเขตที่อนุญาต');
 const names=[];let pos=offset,total=0;for(let i=0;i<count;i++){
  if(pos+46>offset+length||bytes.readUInt32LE(pos)!==0x02014b50)F.fail('โครงสร้าง Office ไม่ถูกต้อง');
  const n=bytes.readUInt16LE(pos+28),extra=bytes.readUInt16LE(pos+30),comment=bytes.readUInt16LE(pos+32),local=bytes.readUInt32LE(pos+42),compressed=bytes.readUInt32LE(pos+20);if(pos+46+n+extra+comment>offset+length||local+30>offset||bytes.readUInt32LE(local)!==0x04034b50||bytes.readUInt16LE(pos+8)&1||![0,8].includes(bytes.readUInt16LE(pos+10)))F.fail('โครงสร้าง Office ไม่ถูกต้อง');
  const localName=bytes.readUInt16LE(local+26),localExtra=bytes.readUInt16LE(local+28);if(local+30+localName+localExtra+compressed>offset||!bytes.subarray(local+30,local+30+localName).equals(bytes.subarray(pos+46,pos+46+n)))F.fail('โครงสร้าง Office ไม่ถูกต้อง');
  names.push(bytes.subarray(pos+46,pos+46+n).toString('utf8'));total+=bytes.readUInt32LE(pos+24);pos+=46+n+extra+comment;
 }
 if(total>100*1024*1024||names.some(n=>/(?:^|\/)\.\.(?:\/|$)|vbaProject\.bin$|\.(?:html?|js)$/i.test(n)))F.fail('ไม่รับ Office ที่มี Macro, Script หรือโครงสร้างไม่ปลอดภัย');return names;
}
async function validateBytes(bytes,row){
 if(bytes.length!==Number(row.file_size)||crypto.createHash('sha256').update(bytes).digest('hex')!==row.sha256)F.fail('ขนาดหรือ Checksum ไฟล์ไม่ตรง กรุณาเลือกไฟล์เดิมอีกครั้ง');
 const type=row.mime_type;
 if(type.startsWith('image/')){let info;try{info=await require('sharp')(bytes,{limitInputPixels:40000000}).metadata();}catch{F.fail('ไฟล์รูปภาพไม่ถูกต้อง');}if(({jpeg:'image/jpeg',png:'image/png',webp:'image/webp'})[info.format]!==type)F.fail('ชนิดรูปภาพไม่ตรงกับนามสกุล');}
 else if(type==='application/pdf'){if(!bytes.subarray(0,5).equals(Buffer.from('%PDF-'))||!bytes.subarray(Math.max(0,bytes.length-2048)).includes(Buffer.from('%%EOF')))F.fail('ไฟล์ PDF ไม่สมบูรณ์');}
 else if(type.includes('openxmlformats')){const entries=zipEntries(bytes);if(!entries.includes('[Content_Types].xml')||!entries.includes(type.includes('wordprocessing')?'word/document.xml':'xl/workbook.xml'))F.fail('ชนิดไฟล์ Office ไม่ตรงกับนามสกุล');}
 else{if(!bytes.subarray(0,8).equals(Buffer.from('d0cf11e0a1b11ae1','hex'))||!(type===types.doc?['WordDocument']:['Workbook','Book']).some(name=>bytes.includes(Buffer.from(name,'utf16le'))))F.fail('ไฟล์ DOC / XLS ไม่ถูกต้อง');}
}
class CustomerAttachments{
 constructor(provider,{env=process.env,fetcher=fetch}={}){this.provider=provider;this.config=configuration(env);this.fetcher=fetcher;this.activeUploads=0;}
 async rpc(actor,code,action,id=null,data={},offset=0){
  const response=await this.provider.serverClient.rpc('crm_backend_attachment',{p_actor:actor.id,p_session:actor.sessionId,p_customer_code:code,p_action:action,p_id:id,p_data:data,p_offset:offset});
  if(response.error){const code=response.error.code;if(['PGRST202','PGRST205','42883','42P01'].includes(code))F.fail('กรุณา Review และติดตั้ง SQL Customer Attachments และ Private Bucket ก่อนใช้งาน',503,{code:'ATTACHMENTS_SETUP_REQUIRED'});F.fail(code==='42501'?'ไม่มีสิทธิ์เข้าถึงเอกสาร':code==='P0002'?'ไม่พบเอกสารหรือลูกค้า':code==='40001'?'เอกสารเปลี่ยนแปลง กรุณาโหลดรายการล่าสุด':code==='23505'?'คำขอนี้ถูกใช้กับไฟล์อื่นแล้ว':'ไม่สามารถบันทึกเอกสารได้ กรุณาตรวจข้อมูลแล้วลองใหม่',code==='42501'?403:code==='P0002'?404:['40001','23505'].includes(code)?409:code==='22023'?400:503,{code:code||'ATTACHMENT_DATABASE_ERROR'});}return response.data;
 }
 async handle({actor,req,res,url,json,body}){
  if(!this.provider)F.fail('เอกสารแนบต้องใช้ Supabase Storage ไม่มีการบันทึกลงฐานอื่นแทน',503);
  const match=url.pathname.match(/^\/api\/customers\/([^/]+)\/attachments(?:\/([a-f0-9-]+))?(?:\/(upload|content))?$/i);if(!match)F.fail('ไม่พบเส้นทางเอกสาร',404);
  const code=decodeURIComponent(match[1]),id=match[2]||null,operation=match[3],method=req.method;if(!/^\d{1,30}$/.test(code)||id&&!uuid.test(id))F.fail('รหัสลูกค้าหรือเอกสารไม่ถูกต้อง');
  const permission=method==='GET'?'read':method==='DELETE'?'delete':method==='PATCH'?'edit':'payments';if(!Auth.has(actor,permission))F.fail('ไม่มีสิทธิ์ดำเนินการนี้',403);
  if(method==='GET'&&!id){const offset=Number(url.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)F.fail('หน้ารายการไม่ถูกต้อง');return json(res,200,{...await this.rpc(actor,code,url.searchParams.get('count')==='1'?'count':'list',null,{},offset),config:this.config});}
  if(method==='POST'&&id&&!operation){const input=metadata(await body(req,8192),this.config);return json(res,200,{attachment:await this.rpc(actor,code,'reserve',id,input)});}
  if(method==='POST'&&id&&operation==='upload'){
   if(this.activeUploads>=2)F.fail('มีไฟล์กำลังอัปโหลด กรุณาลองอีกครั้ง',429);this.activeUploads++;
   const lease=crypto.randomUUID();try{
    const row=await this.rpc(actor,code,'upload',id,{lease_token:lease});
    if(Number(row.file_size)>this.config.maxBytes)F.fail('ไฟล์เกินขนาดที่อนุญาต',413);
    let size=0;const parts=[];for await(const chunk of req){size+=chunk.length;if(size>Math.min(this.config.maxBytes,Number(row.file_size)))F.fail('ไฟล์เกินขนาดที่อนุญาต',413);parts.push(chunk);}const bytes=Buffer.concat(parts);await validateBytes(bytes,row);
    if(row.storage_state==='ready')return json(res,200,{attachment:row,replayed:true});
    const bucket=this.provider.serverClient.storage.from('customer-attachments'),upload=await bucket.upload(row.storage_path,bytes,{contentType:row.mime_type,upsert:false,cacheControl:'0'});
    if(upload.error){const status=String(upload.error.statusCode||upload.error.status);if(status!=='409'&&upload.error.error!=='Duplicate')F.fail('อัปโหลดไม่สำเร็จ กรุณาลองไฟล์นี้อีกครั้ง',503);const existing=await bucket.download(row.storage_path);if(existing.error)F.fail('ตรวจไฟล์ที่อัปโหลดเดิมไม่สำเร็จ กรุณาลองใหม่',503);await validateBytes(Buffer.from(await existing.data.arrayBuffer()),row);}
    return json(res,200,{attachment:await this.rpc(actor,code,'finish',id,{lease_token:lease})});
   }finally{this.activeUploads--;try{await this.rpc(actor,code,'release',id,{lease_token:lease});}catch{/* Persisted lease expires; pending metadata still tracks the Storage object. */}}
  }
  if(method==='GET'&&id&&operation==='content'){
   const row=await this.rpc(actor,code,'get',id),bucket=this.provider.serverClient.storage.from('customer-attachments'),signed=await bucket.createSignedUrl(row.storage_path,this.config.signedUrlSeconds);if(signed.error||!signed.data?.signedUrl)F.fail('เปิดเอกสารไม่สำเร็จ กรุณาลองใหม่',503);
   // Keep the bearer URL on the server: every browser read rechecks Auth, including disabled accounts.
   const target=new URL(signed.data.signedUrl),base=new URL(this.provider.serverClient.supabaseUrl);if(target.origin!==base.origin||!target.pathname.startsWith('/storage/v1/object/sign/customer-attachments/'))F.fail('Storage URL ไม่ถูกต้อง',503);
   const response=await this.fetcher(target,{signal:AbortSignal.timeout(20000),redirect:'error'});if(!response.ok)F.fail('ดาวน์โหลดเอกสารไม่สำเร็จ',503);const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length!==Number(row.file_size)||bytes.length>this.config.maxBytes)F.fail('เอกสารมีขนาดไม่ตรงกับข้อมูล',503);
   let content=bytes,mime=row.mime_type;if(url.searchParams.get('thumbnail')==='1'){if(!mime.startsWith('image/'))F.fail('ไฟล์นี้ไม่มีภาพตัวอย่าง');content=await require('sharp')(bytes,{limitInputPixels:40000000}).rotate().resize(80,80,{fit:'inside',withoutEnlargement:true}).webp().toBuffer();mime='image/webp';}
   res.writeHead(200,{'Content-Type':mime,'Content-Length':content.length,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Content-Disposition':`${url.searchParams.get('download')==='1'?'attachment':'inline'}; filename="document"; filename*=UTF-8''${encodeURIComponent(row.file_name)}`});return res.end(content);
  }
  if(method==='PATCH'&&id&&!operation){const input=await body(req,8192);if(Object.keys(input).some(key=>!['file_name','note','expected_updated_at'].includes(key)))F.fail('Field ไม่ถูกต้อง');if(input.file_name!==undefined&&(typeof input.file_name!=='string'||!input.file_name.trim()||input.file_name.length>255||/[\x00-\x1f\x7f/\\]/.test(input.file_name)))F.fail('ชื่อไฟล์ไม่ถูกต้อง');if(input.note!==undefined&&(typeof input.note!=='string'||input.note.length>2000))F.fail('หมายเหตุยาวเกิน 2,000 ตัวอักษร');return json(res,200,{attachment:await this.rpc(actor,code,'edit',id,input)});}
  if(method==='DELETE'&&id&&!operation){await body(req,2048);const row=await this.rpc(actor,code,'delete',id);const removal=await this.provider.serverClient.storage.from('customer-attachments').remove([row.storage_path]);if(removal.error)F.fail('ซ่อนเอกสารแล้ว แต่ลบไฟล์ไม่สำเร็จ กรุณากดลบซ้ำเพื่อลองใหม่',503);await this.rpc(actor,code,'delete_complete',id);return json(res,200,{ok:true});}
  F.fail('ไม่รองรับคำขอเอกสารนี้',405);
 }
}
module.exports={CustomerAttachments,configuration,metadata,validateBytes,types};
