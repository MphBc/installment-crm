'use strict';
// Private operator CLI only; never served to browsers. No schema/role/financial changes.
const fs=require('node:fs'),crypto=require('node:crypto'),V=require('../product-variant-core.js'),F=require('../server/finance.js'),M=require('../server/supabase-mapping.js'),{RequestStore}=require('../server/request-store.js');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function validateSource(source){
 if(source.format!=='crm-product-import-preview-v1'||!Array.isArray(source.products)||!source.products.length||!/^[a-f0-9]{64}$/.test(source.source_sha256||''))throw Error('รูปแบบไฟล์ตรวจสอบไม่ถูกต้อง');
 const names=new Set();let rows=0;for(const product of source.products){if(typeof product.model!=='string'||!product.model.trim()||!Array.isArray(product.variants)||!product.variants.length)throw Error('ชื่อรุ่นหรือตัวเลือกไม่ครบ');const name=product.model.trim().normalize('NFC').toLowerCase();if(names.has(name))throw Error('ชื่อรุ่นซ้ำในไฟล์');names.add(name);const options=new Set();for(const row of product.variants){if(typeof row.proposed_option!=='string'||row.proposed_option.length>100)throw Error('รายละเอียดความจุไม่ถูกต้อง');const key=row.proposed_option.trim().normalize('NFC').toLowerCase();if(options.has(key))throw Error('ตัวเลือกซ้ำในรุ่น '+product.model);options.add(key);if(F.Core.cents(row.sale_price)<=0)throw Error('ราคาต้องมากกว่า 0');rows++;}}
 return {models:source.products.length,variants:rows,prices:rows};
}
function buildProducts(source,existing=[]){
 validateSource(source);const existingNames=new Set(existing.flatMap(p=>[p.name,p.model].filter(Boolean).map(s=>s.trim().normalize('NFC').toLowerCase())));let sequence=existing.reduce((max,p)=>/^P\d+$/.test(p.id)&&BigInt(p.id.slice(1))>max?BigInt(p.id.slice(1)):max,0n);
 return source.products.map(item=>{
  if(existingNames.has(item.model.trim().normalize('NFC').toLowerCase()))throw Error('มีชื่อสินค้านี้อยู่แล้ว จะไม่เขียนทับ: '+item.model);
  const id='P'+String(++sequence).padStart(4,'0'),options=item.variants.map(r=>r.proposed_option.trim()),flags={noColor:true,noCapacity:options.some(s=>!s)},variants=options.map(capacity=>({id:crypto.randomUUID(),capacity,color:'',active:true}));
  const product={id,name:item.model.trim(),model:item.model.trim(),brand:'',capacity:options.filter(Boolean).join(' / '),details:options.filter(Boolean).join(' / '),status:'available',images:[],variant_options:flags,variants,prices:item.variants.map((row,index)=>({id:'PR'+String(index+1).padStart(3,'0'),name:'ราคาพื้นฐาน',variant_id:variants[index].id,price:row.sale_price,totalCost:null,active:true})),source_import:{file:source.source_file,sha256:source.source_sha256,mapping:'basic-v1',source_rows:item.variants.map(r=>r.source_row)}};
  return V.normalize(product);
 });
}
async function checked(promise){const r=await promise;if(r.error)throw Object.assign(Error('Supabase operation failed ('+(r.error.code||r.error.status||'unavailable')+')'),{code:r.error.code});return r.data;}
function verifyCatalog(source,state){
 const counts=validateSource(source),imported=state.products.filter(p=>p.source_import?.sha256===source.source_sha256&&p.source_import?.mapping==='basic-v1');
 if(imported.length!==counts.models||imported.reduce((n,p)=>n+p.variants.length,0)!==counts.variants||imported.reduce((n,p)=>n+p.prices.length,0)!==counts.prices)throw Error('จำนวนสินค้าที่อ่านกลับไม่ตรง ต้องตรวจสอบก่อน Retry');
 for(const item of source.products){const product=imported.find(p=>p.name===item.model.trim()&&p.model===item.model.trim());if(!product)throw Error('ชื่อหรือรุ่นที่อ่านกลับไม่ตรง');for(const row of item.variants){const variant=product.variants.find(v=>v.capacity===row.proposed_option.trim()&&v.color===''),price=product.prices.find(p=>p.variant_id===variant?.id);if(!variant||!price||price.name!=='ราคาพื้นฐาน'||price.price!==row.sale_price||price.totalCost!==null||Object.hasOwn(price,'purchasePrice'))throw Error('ความจุ ราคา หรือต้นทุนที่อ่านกลับไม่ตรง');}}
 return imported;
}
async function importProducts(client,operatorId,source){
 const counts=validateSource(source),profile=await checked(client.from('profiles').select('id,display_name,role,is_active').eq('id',operatorId).maybeSingle());
 if(!profile||profile.id!==operatorId||profile.role!=='admin'||profile.is_active!==true)throw Error('ต้องเป็น Admin ที่เปิดใช้งานจริง');
 const user=await checked(client.auth.admin.getUserById(operatorId));if(user?.user?.id!==operatorId||!user.user.email_confirmed_at)throw Error('Admin ต้องเชื่อมกับ Supabase Auth ที่ยืนยันอีเมลแล้ว');
 // A server-key-authorized operator job gets its OWN registry context, never another browser's session.
 // It cannot authenticate to HTTP without an Auth JWT, and is revoked in finally.
 const session=crypto.randomUUID(),key='xlsx-basic-v1-'+source.source_sha256.slice(0,48),inputHash=hash(JSON.stringify({mapping:'basic-v1',source:source.source_sha256,rows:source.products.map(p=>[p.model,p.variants.map(v=>[v.proposed_option,v.sale_price])])}));let registered=false;
 try{
  await checked(client.rpc('crm_backend_session',{p_actor:operatorId,p_session:session,p_expires_at:new Date(Date.now()+300000).toISOString(),p_action:'register'}));registered=true;
  const payload=await checked(client.rpc('crm_backend_snapshot',{p_actor:operatorId,p_session:session,p_request_key:key})),snapshot=M.decode(payload);if(snapshot.variantSchema!==1)throw Error('Product Variants RPC ไม่พร้อมใช้งาน');
  if(snapshot.request){if(snapshot.request.request_hash!==inputHash)throw Error('คำขอนำเข้าเดิมใช้ข้อมูลคนละชุด');verifyCatalog(source,snapshot.state);return {...counts,revision:snapshot.state.revision,replayed:true,already_imported:true,verified:true};}
  const actor={id:operatorId,username:(profile.display_name||'Admin')+' / Excel operator',role:'admin'},store=new RequestStore(snapshot,actor,()=>new Date().toISOString()),products=buildProducts(source,snapshot.state.products);
  store.data.products=[...store.data.products,...products];V.validateCatalog(store.data.products);F.validateBusinessState(store.data);store.setSetting('revision',snapshot.state.revision+1);
  store.audit('catalog.xlsx_import',source.source_sha256,{products:snapshot.state.products.length},{...counts,source_file:source.source_file,source_sha256:source.source_sha256,columns:['name','model','capacity','base_price'],cost_unknown:true,no_color:true,operator_mode:'server-maintenance'},actor,new Date().toISOString());
  const changes=M.encode(store,{actor,key,now:new Date().toISOString()});for(const [table,rows] of Object.entries(changes.rows))if(!['products','product_variants','product_prices'].includes(table)&&rows.length)throw Error('พบข้อมูลเดิมที่ต้อง Reconcile: '+table+' — ยังไม่นำเข้า');
  if(changes.deleted_transactions.length||changes.void_interest.length||changes.inactive_prices.length)throw Error('คำขอต้องไม่เปลี่ยนประวัติเดิม');
  const committed=await checked(client.rpc('crm_backend_commit',{p_actor:operatorId,p_session:session,p_expected_revision:snapshot.state.revision,p_key:key,p_request_hash:inputHash,p_operation:'POST /api/catalog',p_changes:changes,p_result:{ok:true,...counts,source_sha256:source.source_sha256}}));
  const after=M.decode(await checked(client.rpc('crm_backend_snapshot',{p_actor:operatorId,p_session:session,p_request_key:key}))),imported=verifyCatalog(source,after.state);
  for(const table of ['customers','contracts','transactions','interest_records','payment_gap_overrides','contract_documents'])if(JSON.stringify(after.tables[table])!==JSON.stringify(snapshot.tables[table]))throw Error('ข้อมูลนอก Catalog เปลี่ยนระหว่างนำเข้า กรุณาตรวจสอบ');
  return {...counts,revision:after.state.revision,replayed:!!committed.replayed,verified:true,product_ids:imported.map(p=>p.id)};
 }finally{if(registered){try{await checked(client.rpc('crm_backend_session',{p_actor:operatorId,p_session:session,p_expires_at:new Date(Date.now()+300000).toISOString(),p_action:'revoke'}));}catch{process.stderr.write('Operator session revocation could not be confirmed; inspect server registry.\n');}}}
}
module.exports={validateSource,buildProducts,verifyCatalog,importProducts};
if(require.main===module)(async()=>{
 const file=process.argv[2],operatorId=process.argv[3],source=JSON.parse(fs.readFileSync(file,'utf8'));if(!process.argv.includes('--apply')){const products=buildProducts(source);F.validateBusinessState({products,customers:[],contracts:[],transactions:[]});console.log(JSON.stringify({...validateSource(source),mode:'preview',database_written:false}));return;}
 if(!/^[a-f0-9-]{36}$/i.test(operatorId||''))throw Error('ระบุ Admin profiles.id จริง');
 const {createClient}=require('@supabase/supabase-js'),url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;if(!url||!key)throw Error('Server Supabase configuration missing');
 if(!process.env.CRM_IMPORT_EXPECTED_PROJECT_REF||new URL(url).hostname!==process.env.CRM_IMPORT_EXPECTED_PROJECT_REF+'.supabase.co')throw Error('กำหนด CRM_IMPORT_EXPECTED_PROJECT_REF ให้ตรงกับ Project ที่ตรวจสอบก่อนนำเข้า');
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init={})=>fetch(input,{...init,signal:AbortSignal.timeout(20000)})}});
 console.log(JSON.stringify(await importProducts(client,operatorId,source)));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
