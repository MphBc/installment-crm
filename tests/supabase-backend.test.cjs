'use strict';
// Contract tests use a fake remote transport, NEVER a live Supabase project.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const M=require('../server/supabase-mapping.js'),{RequestStore}=require('../server/request-store.js');
const {SupabaseRuntime}=require('../server/supabase-runtime.js'),{createApplication}=require('../server/app.js');
const F=require('../server/finance.js'),Display=require('../transaction-display-core.js');
const clock=()=> '2026-01-06T05:00:00Z',actorId=crypto.randomUUID(),sessionId=crypto.randomUUID();
const env={SUPABASE_URL:'https://test-project.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test-only'};
const copy=x=>structuredClone(x),ok=data=>({data:copy(data),error:null}),bad=code=>({data:null,error:{code}});
function emptyTables(){const tables=Object.fromEntries(M.TABLES.map(t=>[t,[]]));tables.profiles=[{id:actorId,display_name:'admin@example.test',role:'admin',is_active:true,created_at:clock()}];return tables;}
function seed(){return {revision:0,products:[{id:'P1',name:'Product',details:'256GB',status:'available',prices:[{id:'PR1',name:'Normal',price:19700,totalCost:12000,active:true}]}],customers:[{id:'2501',name:'Sample Customer',age:30}],contracts:[{id:'C1',customer_id:'2501',product_id:'P1',price_id:'PR1',product_name:'Product',details:'256GB',price_name_snapshot:'Normal',base_price_snapshot:19700,sale_price:19700,cost_snapshot:12000,start_date:'2026-01-04',frequency:'daily',due_day:null,minimum_payment:200,interest_accounting_mode:'recorded',interest_policy_history:[]}],transactions:[],overdue_overrides:[],payment_methods:{cash:'Cash'},document_templates:[]};}
function remote(variants=false,productChanges=false){
 let currentSessionId=sessionId;
 let tables=emptyTables(),requests=new Map(),sessions=new Map(),tokenCounter=0,commits=0,failCommit=false,failRead=false,snapshotReads=0;
 const tokens=new Map();const profile=()=>tables.profiles[0];
 const token=()=>{const exp=Date.parse(clock())/1000+3600,payload={sub:actorId,session_id:currentSessionId,exp,nonce:++tokenCounter},access='test.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.signature';tokens.set(access,true);return {access_token:access,refresh_token:'refresh-'+tokenCounter,expires_at:exp};};
 const publicClient={auth:{getUser:async jwt=>tokens.has(jwt)?ok({user:{id:actorId,email:'admin@example.test'}}):bad('invalid'),signInWithPassword:async input=>{if(input.password!=='test-password')return bad('invalid');if(tokenCounter)currentSessionId=crypto.randomUUID();return ok({session:token()});},refreshSession:async()=>ok({session:token()})}};
 const serverClient={auth:{admin:{signOut:async()=>ok({}),createUser:async()=>ok({user:{id:crypto.randomUUID()}}),updateUserById:async()=>ok({})}},from(table){return {select(){return this;},eq(field,value){this.field=field;this.value=value;return this;},async maybeSingle(){if(failRead)return bad('NETWORK');if(table==='profiles')return ok(tables.profiles.find(r=>r[this.field]===this.value)||null);if(table==='app_settings')return ok(sessions.has(this.value)?{value:sessions.get(this.value)}:null);throw Error('Unexpected table read');}};},async rpc(name,p){
  if(name==='crm_backend_health')return ok({version:1});
  if(name==='crm_backend_attachment'&&p.p_action==='count')return ok({count:2});
  if(name==='crm_backend_password_state'){const prior=sessions.get('crm.internal/session/'+p.p_session);if(prior?.revoked)return {data:null,error:{code:'42501',message:'Session revoked'}};return ok({ready:true,completed:false});}
  if(name==='crm_backend_session'){const key='crm.internal/session/'+p.p_session,prior=sessions.get(key);if(prior?.revoked)return bad('42501');if(p.p_action!=='register'&&!prior)return bad('42501');const next={user_id:p.p_actor,expires_at:new Date(Date.parse(clock())+86400000).toISOString(),started_at:prior?.started_at||clock(),last_activity_at:p.p_action==='touch'?clock():prior?.last_activity_at||clock(),revoked:p.p_action==='revoke',policy_version:2};if(['register','touch','revoke'].includes(p.p_action))sessions.set(key,next);return ok({ok:true,policy_version:2});}
  if(name==='crm_backend_profile')return ok({ok:true});
  if(name==='crm_backend_snapshot'){snapshotReads++;if(failRead)return bad('NETWORK');return ok({tables,...(variants?{catalog_variant_version:1}:{}),...(productChanges?{contract_product_change_version:1}:{}),request:requests.get(p.p_actor+'/'+p.p_request_key)||null});}
  if(name!=='crm_backend_commit')throw Error('Unexpected RPC '+name);
  if(failCommit)return bad('NETWORK');
  const key=p.p_actor+'/'+p.p_key,previous=requests.get(key);if(previous)return previous.request_hash===p.p_request_hash?ok({replayed:true,result:previous.result}):bad('23505');
  const revision=tables.app_settings.find(r=>r.key==='crm.internal/runtime')?.value.revision||0;if(p.p_expected_revision!==revision)return bad('40001');
  const next=copy(tables);for(const [table,rows] of Object.entries(p.p_changes.rows)){for(const row of rows){const index=next[table].findIndex(r=>r.id===row.id);if(index<0)next[table].push(row);else next[table][index]={...next[table][index],...row};}}
  for(const row of p.p_changes.deleted_transactions){const t=next.transactions.find(t=>t.id===row.id);t.status='void';t.deleted_at=clock();}
  for(const id of p.p_changes.void_interest){const t=next.interest_records.find(t=>t.id===id);t.voided_at=clock();t.void_reason=p.p_changes.reason;}
  for(const id of p.p_changes.inactive_prices)next.product_prices.find(r=>r.id===id).is_active=false;
  next.app_settings=next.app_settings.filter(r=>r.key!=='crm.internal/runtime');next.app_settings.push({key:'crm.internal/runtime',value:{revision:revision+1,aux:p.p_changes.aux}});
  for(const event of p.p_changes.audits)next.audit_logs.push({id:crypto.randomUUID(),actor_id:p.p_actor,action:event.action,entity_key:event.entity_key,before_data:event.before,after_data:event.after,created_at:clock()});
  // Same shared JS validator as the application; NOT a substitute for DB/RLS tests.
  M.decode({tables:next,...(variants?{catalog_variant_version:1}:{})});tables=next;commits++;requests.set(key,{actor_id:p.p_actor,request_key:p.p_key,request_hash:p.p_request_hash,result:p.p_result});return ok({replayed:false,revision:revision+1,result:p.p_result});
 }};
 return {clients:{publicClient,serverClient},get tables(){return tables;},get commits(){return commits;},get snapshotReads(){return snapshotReads;},profile,revokeSessions(){for(const value of sessions.values())value.revoked=true;},set failCommit(v){failCommit=v;},set failRead(v){failRead=v;},async seed(){const base=M.decode({tables}),store=new RequestStore(base,{id:actorId},clock);store.data=seed();const changes=M.encode(store,{actor:{id:actorId},key:crypto.randomUUID(),now:clock()});for(const [t,rows] of Object.entries(changes.rows))if(rows.length)tables[t]=copy(rows);tables.app_settings=[{key:'crm.internal/runtime',value:{revision:0,aux:store.aux}}];if(variants){const p=tables.products[0],id=crypto.randomUUID();p.next_variant_seq=1;tables.product_variants=[{id,product_id:p.id,sku:'P1-01',sequence_no:1,capacity:'256GB',color:'Blue',is_active:true,created_at:clock(),metadata:{}}];tables.product_prices[0].variant_id=id;for(const c of tables.contracts)Object.assign(c,{variant_id:null,sku_snapshot:null,capacity_snapshot:null,color_snapshot:null});}}};
}
async function setup({sameOrigin=false,variants=false,productChanges=false}={}){const db=remote(variants,productChanges);await db.seed();const runtime=new SupabaseRuntime(env,{clients:db.clients,clock}),app=createApplication({storageProvider:'supabase',supabaseRuntime:runtime,supabaseEnv:env,clock,allowedOrigins:['https://mphbc.github.io']});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);let credentials={},cookie='';
 async function req(path,method='GET',body,key=crypto.randomUUID()){const r=await fetch(origin+path,{method,headers:{Origin:sameOrigin?origin:'https://mphbc.github.io',...(cookie?{Cookie:cookie}:{}),...(credentials.accessToken?{Authorization:'Bearer '+credentials.accessToken,'X-CSRF-Token':credentials.csrf}:{}),'Content-Type':'application/json','Idempotency-Key':key},...(body===undefined?{}:{body:JSON.stringify(body)})});const setCookie=r.headers.get('set-cookie');if(setCookie)cookie=setCookie.split(';')[0];return {status:r.status,setCookie,...await r.json()};}
 const login=await req('/api/login','POST',{username:'admin@example.test',password:'test-password'});assert.equal(login.status,200,JSON.stringify(login));credentials=login;
 return {db,runtime,app,req,get credentials(){return credentials;},dropAccess(){credentials={};},async refresh(){credentials=await req('/api/refresh','POST',{refreshToken:credentials.refreshToken});return credentials;},close:()=>app.close()};
}
const payment=(extra={})=>({contract_id:'C1',transaction_type:'payment',principal_amount:500,interest_amount:0,transaction_date:'2026-01-06',transaction_time:'10:00',payment_method:'cash',...extra});
const card=(extra={})=>{const p=payment({received_amount:500,proposed_interest_amount:246.25,require_interest_confirmation:true,interest_card:{adjusted_days:1,rate:1.25,base_amount:19700,manual_amount:false,reason:'',receivable_confirmed:true,allocation_order:'interest_first'},...extra});delete p.principal_amount;delete p.interest_amount;return p;};
test('Supabase customer soft deletion reuses existing metadata/CAS/audit and rolls back a failed remote commit',async()=>{
 const a=await setup();try{let state=(await a.req('/api/state')).state;const added=await a.req('/api/catalog','POST',{revision:state.revision,customers:[...state.customers,{id:'0',name:'Unused customer'}]});assert.equal(added.status,200,JSON.stringify(added));state=added.state;const uuid=a.db.tables.customers.find(c=>c.customer_code==='0').id,prior=copy(a.db.tables),input={revision:state.revision,customer_delete:{customer_id:'0',reason:'Duplicate customer'}};
 a.db.failCommit=true;assert.equal((await a.req('/api/catalog','POST',input)).status,503);assert.deepEqual(a.db.tables,prior);a.db.failCommit=false;
 const key=crypto.randomUUID(),deleted=await a.req('/api/catalog','POST',input,key);assert.equal(deleted.status,200,JSON.stringify(deleted));const stored=a.db.tables.customers.find(c=>c.id===uuid);assert.equal(stored.metadata.crm.model.deletedBy,actorId);assert.equal(stored.metadata.crm.model.deleteReason,'Duplicate customer');assert.ok(stored.metadata.crm.model.deletedAt);assert.deepEqual(a.db.tables.contracts,prior.contracts);assert.deepEqual(a.db.tables.transactions,prior.transactions);assert.equal((await a.req('/api/catalog','POST',input,key)).replayed,true);assert.ok((await a.req('/api/state')).state.customers.find(c=>c.id==='0').deletedAt);
 }finally{await a.close();}
});
test('Supabase archives/restores active financial customers without changing cash, debt, snapshots or files',async()=>{
 const stableContracts=rows=>rows.map(row=>{const c=copy(row);for(const key of ['principal_remaining_cents','interest_outstanding_cents','interest_credit_cents','interest_policy_errors','status'])delete c.metadata.crm.model[key];return c;});const a=await setup();try{const paymentResult=await a.req('/api/transactions','POST',card());assert.equal(paymentResult.status,200,JSON.stringify(paymentResult));let state=paymentResult.state;const prior=copy(a.db.tables),check=await a.req('/api/customers/2501/delete-check');assert.equal(check.can_delete,true);assert.equal(check.attachments,2);assert.equal(check.financial_records,1);assert.ok(check.outstanding_balance>0);
  const reportPath='/api/reports/financial?from=2026-01-01&to=2026-01-06',before=(await a.req(reportPath)).report;assert.ok(before?.kpis);
  const removed=await a.req('/api/catalog','POST',{revision:state.revision,customer_delete:{customer_id:'2501',reason:'Archive reviewed active account'}});assert.equal(removed.status,200,JSON.stringify(removed));assert.deepEqual(stableContracts(a.db.tables.contracts),stableContracts(prior.contracts));assert.deepEqual(a.db.tables.transactions,prior.transactions);assert.deepEqual(a.db.tables.interest_records,prior.interest_records);assert.deepEqual((await a.req(reportPath)).report.kpis,before.kpis);assert.equal((await a.req('/api/transactions','POST',payment())).status,409);assert.ok((await a.req('/api/customers/archived')).customers.some(c=>c.id==='2501'));
  const restore={revision:removed.state.revision,customer_restore:{customer_id:'2501',reason:'Restore same account'}},deletedTables=copy(a.db.tables);a.db.failCommit=true;assert.equal((await a.req('/api/catalog','POST',restore)).status,503);assert.deepEqual(a.db.tables,deletedTables);a.db.failCommit=false;
  const key=crypto.randomUUID(),restored=await a.req('/api/catalog','POST',restore,key);assert.equal(restored.status,200,JSON.stringify(restored));assert.equal(restored.state.customers.find(c=>c.id==='2501').deletedAt,null);assert.equal((await a.req('/api/catalog','POST',restore,key)).replayed,true);assert.deepEqual(stableContracts(a.db.tables.contracts),stableContracts(prior.contracts));assert.deepEqual(a.db.tables.transactions,prior.transactions);assert.deepEqual(a.db.tables.interest_records,prior.interest_records);assert.deepEqual((await a.req(reportPath)).report.kpis,before.kpis);assert.ok(a.db.tables.audit_logs.some(e=>e.action==='customer.restore'&&e.actor_id===actorId));
  a.db.profile().role='cashier';assert.equal((await a.req('/api/customers/archived')).status,403);assert.equal((await a.req('/api/catalog','POST',{revision:restored.state.revision,customer_restore:{customer_id:'2501',reason:'Denied'}})).status,403);
 }finally{await a.close();}
});
test('unpaid product edits persist canonical SKU/price/cost revisions through Supabase, reload and idempotent atomic commit',async()=>{
 const a=await setup({variants:true,productChanges:true});try{let state=(await a.req('/api/state')).state;const V=require('../product-variant-core.js'),variants=V.combinations(['512GB'],['Black']),product={id:'P2',name:'New Device',brand:'Brand',model:'Model',status:'available',variants,prices:[{id:'PR2',name:'Lower',variant_id:variants[0].id,price:10000,totalCost:6100,purchasePrice:6000,shippingCost:100,active:true},{id:'PR3',name:'Higher',variant_id:variants[0].id,price:30000,totalCost:16000,active:true},{id:'PR4',name:'Same',variant_id:variants[0].id,price:19700,totalCost:10000,active:true}]};
  const catalog=await a.req('/api/catalog','POST',{revision:state.revision,products:[...state.products,product]});assert.equal(catalog.status,200,JSON.stringify(catalog));state=catalog.state;assert.equal((await a.req('/api/contracts/C1/product-change-check')).allowed,true);const original=copy(state.contracts[0]),canonicalId=a.db.tables.contracts[0].id;
  for(const [index,price] of product.prices.entries()){const change={contract_id:'C1',product_id:'P2',variant_id:variants[0].id,price_id:price.id,sale_price:price.price,expected_base_price:price.price,confirm_undelivered:true,reason:'Reviewed undelivered product change'},input={revision:state.revision,contract_product_changes:[change]};
   if(index===0){const prior=copy(a.db.tables);a.db.failCommit=true;assert.equal((await a.req('/api/catalog','POST',input)).status,503);assert.deepEqual(a.db.tables,prior);a.db.failCommit=false;assert.equal((await a.req('/api/catalog','POST',{...input,contract_product_changes:[{...change,confirm_undelivered:false}]})).status,400);}
   const key=crypto.randomUUID(),saved=await a.req('/api/catalog','POST',input,key);assert.equal(saved.status,200,JSON.stringify(saved));state=saved.state;const contract=state.contracts[0];assert.equal(contract.product_id,'P2');assert.equal(contract.price_id,price.id);assert.equal(contract.sale_price,price.price);assert.equal(contract.cost_snapshot,price.totalCost);assert.equal(contract.capacity_snapshot,'512GB');assert.equal(contract.color_snapshot,'Black');assert.equal(contract.product_revisions.length,index+1);assert.equal(contract.product_revisions.at(-1).actor_id,actorId);assert.equal(contract.start_date,original.start_date);assert.equal(contract.frequency,original.frequency);assert.equal(contract.minimum_payment,original.minimum_payment);assert.equal(contract.principal_remaining_cents,price.price*100);assert.equal(a.db.tables.contracts[0].id,canonicalId);assert.equal(a.db.tables.transactions.length,0);assert.equal(a.db.tables.interest_records.length,0);assert.equal(a.db.tables.contracts[0].product_id,a.db.tables.products.find(p=>p.legacy_product_id==='P2').id);assert.equal(a.db.tables.contracts[0].price_id,a.db.tables.product_prices.find(p=>p.legacy_price_id===price.id).id);assert.equal((await a.req('/api/catalog','POST',input,key)).replayed,true);assert.equal((await a.req('/api/state')).state.contracts[0].price_id,price.id);
  }
  assert.equal(a.db.tables.audit_logs.filter(e=>e.action==='contract.product_change').length,3);
  a.db.profile().role='cashier';const redacted=(await a.req('/api/state')).state;assert.equal(redacted.contracts[0].cost_snapshot,undefined);assert.equal(redacted.contracts[0].product_revisions[0].before.cost_snapshot,undefined);assert.equal(redacted.contracts[0].product_revisions[0].after.cost_breakdown_snapshot,undefined);a.db.profile().role='admin';
  const received=await a.req('/api/transactions','POST',payment({principal_amount:100,interest_amount:0}));assert.equal(received.status,200,JSON.stringify(received));assert.equal((await a.req('/api/contracts/C1/product-change-check')).allowed,false);const before=copy(a.db.tables);assert.equal((await a.req('/api/catalog','POST',{revision:received.state.revision,contract_product_changes:[{contract_id:'C1',product_id:'P1',price_id:'PR1',sale_price:19700,expected_base_price:19700,confirm_undelivered:true,reason:'Must not overwrite ledger'}]})).status,409);assert.deepEqual(a.db.tables,before);
 }finally{await a.close();}
 const blocked=await setup({variants:true});try{const state=(await blocked.req('/api/state')).state;assert.equal((await blocked.req('/api/contracts/C1/product-change-check')).allowed,false);assert.equal((await blocked.req('/api/catalog','POST',{revision:state.revision,contract_product_changes:[{contract_id:'C1'}]})).code,'CONTRACT_PRODUCT_SQL_REQUIRED');}finally{await blocked.close();}
});
async function reviewed(a,path,method,input){const review=await a.req(path,method,input);assert.equal(review.code,'EFFECTS_REVIEW_REQUIRED',JSON.stringify(review));return a.req(path,method,{...input,confirm_effects:true,effects_token:review.adjustment.review_token});}

test('Supabase images retain original metadata, serve private cached thumbnails without another catalog snapshot and check fresh disabled profiles',async()=>{
 const a=await setup();try{const sharp=require('sharp'),png=await sharp({create:{width:400,height:300,channels:3,background:'red'}}).png().toBuffer(),source='data:image/png;base64,'+png.toString('base64'),state=(await a.req('/api/state')).state,saved=await a.req('/api/catalog','POST',{revision:state.revision,products:state.products.map(p=>({...p,images:[source],color:'Blue',color_images:[{color:'Blue',image:source}]}))});assert.equal(saved.status,200,JSON.stringify(saved));const ref=saved.state.products[0].images[0];assert.ok(!JSON.stringify(saved.state).includes('base64'));assert.equal(a.db.tables.products[0].metadata.crm.model.images[0],source);const reads=a.db.snapshotReads,origin='http://127.0.0.1:'+a.app.server.address().port,headers={Origin:'https://mphbc.github.io',Authorization:'Bearer '+a.credentials.accessToken};assert.equal((await fetch(origin+ref,{headers})).status,200);assert.equal(a.db.snapshotReads,reads);a.db.profile().is_active=false;assert.equal((await fetch(origin+ref,{headers})).status,403);assert.equal(a.db.snapshotReads,reads);}finally{await a.close();}
});

test('old Supabase schema rejects variant writes explicitly without fallback or partial catalog changes',async()=>{
 const a=await setup();try{const state=(await a.req('/api/state')).state,before=copy(a.db.tables);assert.equal(state.catalog_capabilities.product_variants,false);const V=require('../product-variant-core.js'),product={...state.products[0],variants:V.combinations(['256GB'],['Blue'])};const denied=await a.req('/api/catalog','POST',{revision:state.revision,products:[product]});assert.equal(denied.status,503);assert.equal(denied.code,'PRODUCT_VARIANTS_MIGRATION_REQUIRED');assert.deepEqual(a.db.tables,before);}finally{await a.close();}
});
test('14-table Supabase adapter commits SKU/prices/audit atomically, preserves IDs, rejects conflicts, redacts costs and never rewrites legacy snapshots',async()=>{
 const a=await setup({variants:true});try{
  const V=require('../product-variant-core.js'),initial=(await a.req('/api/state')).state;assert.equal(initial.catalog_capabilities.product_variants,true);const oldContract=copy(initial.contracts[0]),productId=a.db.tables.products[0].id,priceId=a.db.tables.product_prices[0].id;
  const variants=V.combinations(['256GB','512GB'],['Blue','Silver']),p={id:'P2',name:'Variant product',status:'available',variants,prices:variants.map((v,i)=>({id:'PR'+i,variant_id:v.id,name:'Installment',price:20000+i*100,purchasePrice:10000+i*50,shippingCost:100,otherCost:0,supplierDiscount:0,totalCost:10100+i*50,active:true}))},body={revision:initial.revision,products:[...initial.products,p]},key=crypto.randomUUID();
  let saved=await a.req('/api/catalog','POST',body,key);assert.equal(saved.status,200,JSON.stringify(saved));const after=copy(a.db.tables),commits=a.db.commits;assert.equal(a.db.tables.product_variants.length,5);assert.equal(a.db.tables.product_prices.length,5);assert.ok(a.db.tables.audit_logs.some(r=>r.action==='catalog.update'));assert.deepEqual(saved.state.contracts[0],oldContract);assert.equal(a.db.tables.products.find(r=>r.legacy_product_id==='P1').id,productId);assert.equal(a.db.tables.product_prices.find(r=>r.legacy_price_id==='PR1'&&r.product_id===productId).id,priceId);
  assert.equal((await a.req('/api/catalog','POST',body,key)).status,200);assert.equal(a.db.commits,commits);assert.deepEqual(a.db.tables,after);
  const current=saved.state,expand=color=>current.products.map(r=>r.id==='P2'?{...r,variants:[...r.variants,...V.combinations(['1TB'],[color])]}:r),results=await Promise.all([a.req('/api/catalog','POST',{revision:current.revision,products:expand('Red')}),a.req('/api/catalog','POST',{revision:current.revision,products:expand('Black')})]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(a.db.tables.product_variants.length,6);
  const selected=(await a.req('/api/state')).state,product=selected.products.find(p=>p.id==='P2'),price=product.prices[2],snapshot=V.contractSnapshot(product,price),contract={...oldContract,id:'C2',customer_id:'2502',product_id:product.id,price_id:price.id,...snapshot,price_name_snapshot:price.name,base_price_snapshot:price.price,sale_price:price.price,cost_snapshot:price.totalCost};const created=await a.req('/api/catalog','POST',{revision:selected.revision,customers:[...selected.customers,{id:'2502',name:'New Customer'}],contracts:[...selected.contracts,contract]});assert.equal(created.status,200,JSON.stringify(created));const canonical=a.db.tables.contracts.find(c=>c.contract_no==='C2');assert.equal(canonical.variant_id,snapshot.variant_id);assert.equal(canonical.sku_snapshot,snapshot.sku_snapshot);assert.equal(canonical.cost_snapshot,price.totalCost);assert.equal(canonical.price_id,a.db.tables.product_prices.find(p=>p.product_id===canonical.product_id&&p.legacy_price_id===price.id).id);
  const latest=created.state,before=copy(a.db.tables);a.db.failCommit=true;assert.equal((await a.req('/api/catalog','POST',{revision:latest.revision,products:latest.products.map(r=>r.id==='P2'?{...r,name:'Should rollback'}:r)})).status,503);assert.deepEqual(a.db.tables,before);a.db.failCommit=false;
  a.db.profile().role='cashier';const cashState=(await a.req('/api/state')).state;assert.equal(cashState.products.find(p=>p.id==='P2').prices[0].purchasePrice,undefined);assert.equal((await a.req('/api/catalog','POST',{revision:cashState.revision,products:cashState.products})).status,403);
  const catalogBefore=copy([a.db.tables.products,a.db.tables.product_prices,a.db.tables.product_variants]);assert.equal((await a.req('/api/transactions','POST',payment())).status,200);assert.deepEqual([a.db.tables.products,a.db.tables.product_prices,a.db.tables.product_variants],catalogBefore);
 }finally{await a.close();}
});

test('financial dashboard aggregates through Supabase snapshot once per request, respects roles and fails closed without writes',async()=>{
 const a=await setup({sameOrigin:true});try{
  const before=copy(a.db.tables),commits=a.db.commits,reads=a.db.snapshotReads,initial=await a.req('/api/reports/financial?from=2026-01-01&to=2026-01-06');assert.equal(initial.status,200,JSON.stringify(initial));assert.equal(a.db.snapshotReads,reads+1);assert.equal(initial.report.kpis.cost,12000);assert.equal(initial.report.kpis.grossProfit,7700);assert.equal(initial.report.kpis.cash,0);assert.equal(initial.report.kpis.debt,19700);assert.equal(a.db.commits,commits);assert.deepEqual(a.db.tables,before);
  const saved=await a.req('/api/transactions','POST',payment());assert.equal(saved.status,200,JSON.stringify(saved));const updated=await a.req('/api/reports/financial');assert.equal(updated.report.kpis.cash,500);assert.equal(updated.report.kpis.debt,19200);
  a.db.profile().role='manager';assert.equal((await a.req('/api/reports/financial')).status,200);a.db.profile().role='viewer';assert.equal((await a.req('/api/reports/financial')).status,403);a.db.profile().role='admin';a.db.failRead=true;assert.equal((await a.req('/api/reports/financial')).status,503);a.db.failRead=false;a.db.profile().is_active=false;assert.equal((await a.req('/api/reports/financial')).status,403);
 }finally{await a.close();}
});
test('Supabase startup requires server credentials and reviewed RPC acknowledgement; no SQLite fallback',()=>{
 assert.throws(()=>new SupabaseRuntime(env),/SECRET_KEY/);
 assert.throws(()=>new SupabaseRuntime({...env,NODE_ENV:'production'},{clients:remote().clients}),/Review/);
});

test('Supabase persists configurable customer codes with existing UUIDs and rolls back allocation on commit failure',async()=>{
 const a=await setup();try{
  const initial=(await a.req('/api/state')).state;assert.equal(initial.customer_code.next,'2502');const oldId=a.db.tables.customers[0].id;
  const settings=await a.req('/api/settings','POST',{customer_code_next:'0',expected_revision:initial.revision});assert.equal(settings.status,200);
  const make=(state,id,mode)=>({revision:state.revision,customers:[...state.customers,{id,name:'Additional member'}],contracts:state.contracts,customer_code_request:{mode,customer_index:state.customers.length}});
  const saved=await a.req('/api/catalog','POST',make(settings.state,'0','suggested'));assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.customer_code,'0');assert.equal(saved.state.customer_code.next,'1');assert.equal(a.db.tables.customers.find(c=>c.customer_code==='2501').id,oldId);assert.match(a.db.tables.customers.find(c=>c.customer_code==='0').id,/^[a-f0-9-]{36}$/);
  const high=await a.req('/api/catalog','POST',make(saved.state,'90000','manual'));assert.equal(high.state.customer_code.next,'1');assert.equal(a.db.tables.app_settings.find(s=>s.key==='crm.internal/runtime').value.aux.settings.customer_code_running,'1');
  const before=copy(a.db.tables);a.db.failCommit=true;assert.equal((await a.req('/api/catalog','POST',make(high.state,'1','suggested'))).status,503);assert.deepEqual(a.db.tables,before);a.db.failCommit=false;
  a.db.profile().role='manager';assert.equal((await a.req('/api/settings','POST',{customer_code_next:'0',expected_revision:high.state.revision})).status,403);
 }finally{await a.close();}
});

test('same-origin Supabase login uses HttpOnly refresh cookie, restores after lost memory and cannot restore after logout',async()=>{
 const a=await setup({sameOrigin:true});try{
  assert.equal(a.credentials.cookieSession,true);assert.equal(a.credentials.refreshToken,undefined);
  const first=await a.refresh();assert.match(first.setCookie,/HttpOnly/);assert.match(first.setCookie,/SameSite=Strict/);assert.match(first.setCookie,/Max-Age=604800/);assert.doesNotMatch(first.setCookie,/; Secure/);
  a.dropAccess();const restored=await a.req('/api/session');assert.equal(restored.status,200);assert.equal(restored.cookieSession,true);assert.ok(restored.accessToken);assert.equal(restored.refreshToken,undefined);assert.equal(restored.authProvider,'supabase');
  await a.refresh();const logout=await a.req('/api/logout','POST',{});assert.equal(logout.status,200);assert.match(logout.setCookie,/Max-Age=0/);
  a.dropAccess();assert.equal((await a.req('/api/session')).status,401);
 }finally{await a.close();}
});
test('reset-revoked session restore returns 401 and clears cookie; fresh password login can create a new session',async()=>{
 const a=await setup({sameOrigin:true});try{a.db.revokeSessions();a.dropAccess();const restored=await a.req('/api/session');assert.equal(restored.status,401,JSON.stringify(restored));assert.equal(restored.code,'SESSION_INVALID');assert.match(restored.setCookie,/Max-Age=0/);const fresh=await a.req('/api/login','POST',{username:'admin@example.test',password:'test-password'});assert.equal(fresh.status,200,JSON.stringify(fresh));assert.equal(fresh.user.role,'admin');assert.match(fresh.setCookie,/HttpOnly/);}
 finally{await a.close();}
});

test('Supabase automatic delete preview never commits; one confirmation atomically voids and audits',async()=>{
 const a=await setup();try{
  const saved=await a.req('/api/transactions','POST',payment()),id=saved.transaction.id,path='/api/transactions/'+id,commits=a.db.commits,audits=a.db.tables.audit_logs.length;
  const base={expected_revision:saved.state.revision,manage_independently:true,delete_flow:'automatic'};
  const preview=await a.req(path,'DELETE',{...base,preview_only:true});assert.equal(preview.code,'EFFECTS_REVIEW_REQUIRED',JSON.stringify(preview));assert.equal(preview.adjustment.confirmations_required,1);assert.equal(a.db.commits,commits);assert.equal(a.db.tables.audit_logs.length,audits);
  const done=await a.req(path,'DELETE',{...base,revision_reason:'Correct mistaken receipt',confirm_effects:true,effects_token:preview.adjustment.review_token});assert.equal(done.status,200,JSON.stringify(done));assert.equal(a.db.commits,commits+1);assert.equal(done.state.transactions.length,0);assert.equal(a.db.tables.transactions[0].status,'void');assert.ok(a.db.tables.audit_logs.length>audits);
 }finally{await a.close();}
});
test('mapping roundtrips snapshots and refuses missing tables, legacy ledger and financial metadata disagreement',async()=>{
 const db=remote();await db.seed();const decoded=M.decode({tables:db.tables});assert.equal(decoded.state.contracts[0].cost_snapshot,12000);assert.equal(decoded.state.products[0].prices[0].totalCost,12000);
 const broken=copy(db.tables);delete broken.interest_records;assert.throws(()=>M.decode({tables:broken}),/incomplete/);
 broken.interest_records=[];broken.contracts[0].sale_price=1;assert.throws(()=>M.decode({tables:broken}),/disagrees/);
 const store=new RequestStore(decoded,{id:actorId},clock),imported=seed();delete imported.revision;store.writeState(imported);assert.equal(store.state().revision,1);
});
test('login verifies real user/profile on every request, expires, refreshes and revokes sessions',async()=>{
 const a=await setup();try{assert.equal(a.credentials.authProvider,'supabase');assert.equal((await a.req('/api/health')).storageProvider,'supabase');const old=a.credentials.accessToken;assert.equal((await a.refresh()).status,200);assert.notEqual(a.credentials.accessToken,old);assert.equal((await a.req('/api/state')).status,200);
 a.db.profile().is_active=false;assert.equal((await a.req('/api/state')).status,403);a.db.profile().is_active=true;a.db.profile().role='staff';assert.equal((await a.req('/api/state')).status,403);a.db.profile().role='admin';assert.equal((await a.req('/api/logout','POST',{})).status,200);assert.equal((await a.req('/api/state')).status,401);
 }finally{await a.close();}
});
test('verified JWT identity/expiry and persistent revocation are checked independently of token decoding',async()=>{
 const a=await setup();try{
  const expired=new SupabaseRuntime(env,{clients:a.db.clients,clock:()=> '2026-01-06T07:00:00Z'});
  await assert.rejects(()=>expired.auth.verify(a.credentials.accessToken),e=>e.status===401);
  await assert.rejects(()=>a.runtime.auth.verify('test.'+Buffer.from(JSON.stringify({sub:actorId,exp:9999999999,session_id:sessionId})).toString('base64url')+'.forged'),e=>e.status===401);
  assert.equal((await a.req('/api/logout','POST',{})).status,200);
  const restarted=new SupabaseRuntime(env,{clients:a.db.clients,clock});await assert.rejects(()=>restarted.auth.verify(a.credentials.accessToken),e=>e.status===401);
 }finally{await a.close();}
});
test('payment, audit and idempotency commit together; failure leaves remote ledger unchanged',async()=>{
 const a=await setup();try{a.db.failCommit=true;const failed=await a.req('/api/transactions','POST',payment());assert.equal(failed.status,503,JSON.stringify(failed));assert.equal(a.db.tables.transactions.length,0);assert.equal(a.db.commits,0);a.db.failCommit=false;
 const key=crypto.randomUUID(),saved=await a.req('/api/transactions','POST',payment(),key);assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.state.contracts[0].principal_remaining_cents,1920000);assert.equal(a.db.tables.transactions.length,1);assert.equal(a.db.tables.audit_logs.filter(r=>r.action==='transaction.create').length,1);
 const again=await a.req('/api/transactions','POST',payment(),key);assert.equal(again.status,200);assert.equal(again.replayed,true);assert.equal(a.db.commits,1);assert.equal((await a.req('/api/transactions','POST',payment({principal_amount:600}),key)).status,409);
 a.db.failRead=true;assert.equal((await a.req('/api/state')).status,503);
 }finally{await a.close();}
});
test('concurrent commits serialize with revision conflicts, avoiding two unreviewed payments',async()=>{
 const a=await setup();try{const results=await Promise.all([a.req('/api/transactions','POST',payment()),a.req('/api/transactions','POST',payment())]);assert.ok(results.every(r=>[200,409].includes(r.status)),JSON.stringify(results));assert.equal(a.db.tables.transactions.length,results.filter(r=>r.status===200).length);
 const actor=await a.runtime.auth.verify(a.credentials.accessToken),snapshot=await a.runtime.snapshot(actor),run=()=>a.runtime.run(actor,{method:'POST',url:'/api/catalog',headers:{}},async()=>{const store=a.runtime.store;store.audit('catalog.update','business',null,{},actor,clock());await new Promise(r=>setTimeout(r,10));return a.runtime.flush();});
 const r=await Promise.allSettled([run(),run()]);assert.equal(r.filter(x=>x.status==='rejected'&&x.reason.status===409).length,1);
 assert.equal(M.decode(snapshot).state.contracts[0].sale_price,19700);
 }finally{await a.close();}
});
test('confirmed interest allocates first, discount/waiver preserve cash and statement matches shared core',async()=>{
 const a=await setup();try{const saved=await a.req('/api/transactions','POST',card());assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.transaction.interest_amount,246.25);assert.equal(saved.transaction.principal_amount,253.75);assert.equal(a.db.tables.interest_records[0].amount,246.25);assert.equal(a.db.tables.transactions[0].amount,500);
 const discount=await a.req('/api/transactions','POST',payment({transaction_type:'discount',amount:100,note:'Approved price correction'}));assert.equal(discount.status,200,JSON.stringify(discount));const mapped=M.decode({tables:a.db.tables}),state=mapped.state;assert.equal(F.remaining(state.contracts[0],state.transactions),1934625);
 const before=Display.build(state.contracts[0],state.transactions),after=Display.build(saved.state.contracts[0],discount.state.transactions);assert.deepEqual(before,after);
 }finally{await a.close();}
 const b=await setup();try{const saved=await b.req('/api/transactions','POST',card({received_amount:100}));assert.equal(saved.status,200,JSON.stringify(saved));const waiver=await b.req('/api/transactions','POST',payment({transaction_type:'interest_waiver',amount:146.25,note:'Approved waiver'}));assert.equal(waiver.status,200,JSON.stringify(waiver));assert.equal(waiver.state.contracts[0].principal_remaining_cents,1970000);assert.equal(waiver.state.contracts[0].interest_outstanding_cents,0);}finally{await b.close();}
});
test('independent receipt edit, fee edit/void and receipt void keep original cash/snapshots and audited history',async()=>{
 const a=await setup();try{const saved=await a.req('/api/transactions','POST',card()),t=saved.transaction,fee=t.interest_records[0],path='/api/transactions/'+t.id+'/interest/'+fee.id;
 const edited=await reviewed(a,path,'PATCH',{amount:150,adjusted_days:1,rate:1.25,base_amount:19700,revision_reason:'Review fee',expected_revision:saved.state.revision});assert.equal(edited.status,200,JSON.stringify(edited));assert.equal(edited.transaction.amount,500);assert.equal(edited.transaction.principal_amount,350);
 const removed=await reviewed(a,path,'DELETE',{revision_reason:'Waive fee assessment',expected_revision:edited.state.revision});assert.equal(removed.status,200,JSON.stringify(removed));assert.equal(removed.transaction.amount,500);assert.equal(removed.transaction.interest_amount,0);assert.ok(a.db.tables.interest_records[0].voided_at);
 const receipt=await reviewed(a,'/api/transactions/'+t.id,'DELETE',{manage_independently:true,expected_revision:removed.state.revision,revision_reason:'Void receipt'});assert.equal(receipt.status,200,JSON.stringify(receipt));assert.equal(receipt.state.contracts[0].principal_remaining_cents,1970000);assert.ok(a.db.tables.audit_logs.some(e=>e.action==='transaction.delete'));
 }finally{await a.close();}
});
test('cashier cost redaction and permission checks survive mapping and reject direct privileged operations',async()=>{
 const a=await setup();try{a.db.profile().role='cashier';const state=await a.req('/api/state');assert.equal(state.status,200);assert.equal(state.state.contracts[0].cost_snapshot,undefined);assert.equal(state.state.products[0].prices[0].totalCost,undefined);
 assert.equal((await a.req('/api/transactions','POST',payment({transaction_type:'discount',amount:100,note:'Unauthorized'}))).status,403);assert.equal((await a.req('/api/users')).status,403);const saved=await a.req('/api/transactions','POST',payment());assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.state.contracts[0].cost_snapshot,undefined);
 }finally{await a.close();}
});
test('templates/settings persist through adapter; immutable versions, source snapshots and 13 tables remain intact',async()=>{
 const a=await setup();try{const template={id:'consent',active:false,versions:[{version:1,name:'Consent',body:'Hello {{customer.name}}',created_at:clock()}]},saved=await a.req('/api/document-templates','POST',{revision:0,templates:[template]});assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(a.db.tables.contract_templates.length,1);
 const settings=await a.req('/api/settings','POST',{settings:{'app.sample':'example'}});assert.equal(settings.status,200,JSON.stringify(settings));assert.equal((await a.req('/api/settings')).settings['app.sample'],'example');const denied=await a.req('/api/document-templates','POST',{revision:settings.state.revision,templates:[{...template,versions:[{...template.versions[0],body:'Changed old text'}]}]});assert.equal(denied.status,400);assert.equal(a.db.tables.products.length,1);assert.equal(a.db.tables.customers.length,1);assert.equal(a.db.tables.contracts[0].cost_snapshot,12000);
 }finally{await a.close();}
});
test('generated document snapshots and overdue overrides persist without changing the financial ledger',async()=>{
 const a=await setup();try{
  const template={id:'consent',active:true,versions:[{version:1,name:'Consent',body:'Contract snapshot',created_at:clock()}]},templates=await a.req('/api/document-templates','POST',{revision:0,templates:[template]});assert.equal(templates.status,200);
  const snapshot={template_id:'consent',template_version:1,template:template.versions[0],variables:{'customer.name':'Sample Customer'},created_at:clock()};
  const contracts=copy(templates.state.contracts);contracts[0].document_versions={consent:snapshot};const docs=await a.req('/api/catalog','POST',{revision:templates.state.revision,contracts});assert.equal(docs.status,200,JSON.stringify(docs));assert.equal(a.db.tables.contract_documents.length,1);assert.equal(a.db.tables.contract_documents[0].template_id,a.db.tables.contract_templates[0].id);
  const saved=await a.req('/api/transactions','POST',payment()),O=require('../overdue-override-core.js'),c=saved.state.contracts[0],ref=O.references(c,saved.state.transactions).get(saved.transaction.id);
  const edit=await a.req('/api/contracts/C1/overdue/'+saved.transaction.id,'PATCH',{action_type:'edit',adjusted_days:0,adjusted_periods:0,reason:'Correct displayed period',expected_revision:saved.state.revision,expected_gap_reference:ref.gap_reference});assert.equal(edit.status,200,JSON.stringify(edit));assert.equal(a.db.tables.payment_gap_overrides.length,1);assert.deepEqual(edit.state.transactions,saved.state.transactions);assert.deepEqual(edit.state.contracts[0].document_versions.consent,snapshot);assert.equal(a.db.tables.contract_documents.length,1);
 }finally{await a.close();}
});
