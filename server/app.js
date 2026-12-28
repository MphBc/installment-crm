'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const openDatabase=(...args)=>require('./database.js').openDatabase(...args),backup=(...args)=>require('node:sqlite').backup(...args);
const Auth=require('./auth.js'),F=require('./finance.js');
const root=path.resolve(__dirname,'..'),today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
const Policies=require('./policies.js');
const SupabaseConfig=require('../supabase-config.js');
const SessionCookie=require('./session-cookie.js');
const CustomerCodes=require('./customer-codes.js');
const CustomerDeletion=require('./customer-deletion.js');
const ContractProducts=require('./contract-products.js');
const publicFiles=new Set(['index.html','ui-theme.css','crm.js','customer-payments.js','overdue-interest.js','transaction-summary.js','customer-wizard.js','contract-documents.js','interest-core.js','payment-gap-core.js','backend-client.js']);
publicFiles.add('policy-settings-core.js');publicFiles.add('interest-settings.js');
publicFiles.add('interest-card-core.js');publicFiles.add('editable-interest.js');
publicFiles.add('interest-booking-core.js');
publicFiles.add('contract-financial-core.js');publicFiles.add('contract-financial-ui.js');
publicFiles.add('transaction-display-core.js');publicFiles.add('transaction-management.js');
publicFiles.add('overdue-override-core.js');publicFiles.add('overdue-overrides-ui.js');
publicFiles.add('payment-behavior-core.js');publicFiles.add('payment-behavior-ui.js');
publicFiles.add('supabase-config.js');publicFiles.add('supabase-client.js');
publicFiles.add('frontend-config.js');publicFiles.add('api-config.js');
publicFiles.add('set-password.html');publicFiles.add('set-password.js');publicFiles.add('set-password.css');
publicFiles.add('forgot-password.html');publicFiles.add('forgot-password.js');publicFiles.add('auth-flow.css');
publicFiles.add('customer-code-core.js');
publicFiles.add('financial-dashboard.js');
publicFiles.add('product-variant-core.js');publicFiles.add('product-variants.js');publicFiles.add('product-images.js');publicFiles.add('searchable-dropdown.js');
publicFiles.add('customer-attachments.js');
function createApplication({filename,origin='http://127.0.0.1:3000',clock=()=>new Date().toISOString(),supabaseEnv=process.env,allowedOrigins=[],storageProvider='sqlite',supabaseRuntime=null,productVariants=false}={}){
  const imageStore=new (require('./product-images.js').ProductImages)();
  const serveProductImage=async(actor,url,res)=>{if(!Auth.has(actor,'read'))F.fail('Image access denied',403);const hash=url.pathname.split('/').at(-1),size=url.searchParams.get('size')||'thumb';if(!['thumb','original'].includes(size))F.fail('Invalid image size');let image;try{image=await imageStore.get(hash,size);}catch{F.fail('Image unavailable',404);}if(!image)F.fail('Image unavailable',404);res.writeHead(200,{'Content-Type':image.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});res.end(image.bytes);};
  const supabaseConfig=SupabaseConfig.resolve(supabaseEnv);
  const permittedOrigins=new Set(allowedOrigins.map(value=>require('./deployment-config.js').parseOrigin(value,'allowedOrigins')));
  const provider=supabaseRuntime||(storageProvider==='supabase'?new (require('./supabase-runtime.js').SupabaseRuntime)(supabaseEnv,{clock}):null);
  const attachments=new (require('./customer-attachments.js').CustomerAttachments)(provider,{env:supabaseEnv});
  const Reset=require('./password-reset.js'),resetLimiter=new Reset.PasswordResetLimiter();
  const store=provider?provider.store:openDatabase(filename,{now:clock(),clock}),loginAttempts=new Map();let expectedOrigin=new URL(origin).origin,authInFlight=0;
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date(clock()));
  const json=async(res,status,value)=>{
    try{if(provider&&status<400){const committed=await provider.flush();if(committed?.replayed)value={...committed.result,state:publicState(provider.context().actor),replayed:true};else if(committed&&value.state)value={...value,state:publicState(provider.context().actor)};}}
    catch(error){status=error.status||503;value={error:error.message,code:error.code||'SUPABASE_COMMIT_FAILED'};}
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));
  };
  function requirePermission(actor,permission){const current=store.getUser(actor?.id||'');if(!current||!Auth.has({...actor,...current},permission))F.fail('ไม่มีสิทธิ์ดำเนินการนี้',403);}
  const variantsEnabled=()=>provider?store.variantSchema===1:productVariants;
  function publicState(actor){const state=store.state(),current=store.getUser(actor?.id||'');imageStore.project(state.products);state.catalog_capabilities={product_variants:variantsEnabled()};state.customer_code=CustomerCodes.configuration(store,state);if(current&&Auth.has({...actor,...current},'financials'))return state;const fields=['cost_snapshot','cost_breakdown_snapshot','purchasePrice','shippingCost','otherCost','supplierDiscount','totalCost','expectedProfit'];for(const c of state.contracts){for(const key of fields)delete c[key];for(const revision of c.product_revisions||[])for(const stage of ['before','after'])for(const key of fields)if(revision[stage])delete revision[stage][key];}for(const p of state.products){for(const key of fields)delete p[key];for(const price of p.prices||[])for(const key of fields)delete price[key];}return state;}
  const sessionCookie=req=>(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('crm_session='))?.slice(12);
  const sessionToken=req=>/^Bearer [a-f0-9]{64}$/.test(req.headers.authorization||'')?req.headers.authorization.slice(7):sessionCookie(req);
  function session(req){
    const raw=sessionToken(req);if(!raw)return null;
    return store.db.prepare('SELECT users.*,sessions.csrf_hash,sessions.token_hash FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires_at>? AND users.disabled=0').get(Auth.hash(raw),Date.now());
  }
  async function body(req,maxBytes=1024*1024){
    let size=0;const parts=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes)F.fail('ข้อมูลเกินขนาดที่อนุญาต',413);parts.push(chunk);}
    let value;try{value=JSON.parse(Buffer.concat(parts).toString('utf8')||'{}');}catch{F.fail('JSON ไม่ถูกต้อง');}
    if(!value||typeof value!=='object'||Array.isArray(value))F.fail('ข้อมูลต้องเป็น JSON object');
    const check=(item,depth=0)=>{if(depth>40)F.fail('ข้อมูลซ้อนกันลึกเกินขอบเขต');if(item&&typeof item==='object')for(const key of Object.keys(item)){if(['__proto__','prototype','constructor'].includes(key))F.fail('ชื่อ field ไม่ถูกต้อง');check(item[key],depth+1);}};check(value);if(provider?.context())provider.context().input=value;return value;
  }
  function mutate(actor,req,input,action){
    const key=req.headers['idempotency-key'];if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{16,100}$/.test(key))F.fail('ต้องมี Idempotency Key ที่ถูกต้อง');
    const requestHash=Auth.hash(req.method+' '+req.url+' '+JSON.stringify(input));
    return store.atomic(()=>{
      requirePermission(actor,'read');
      if(req.url.startsWith('/api/policies'))requirePermission(actor,'policy');
      if(req.url==='/api/import')requirePermission(actor,'catalog');
      if(/\/terms$/.test(req.url))requirePermission(actor,'terms');
      if(req.url.startsWith('/api/transactions'))requirePermission(actor,req.method==='PATCH'?'edit':req.method==='DELETE'?'delete':input.transaction_type==='interest_waiver'?'waiver':input.transaction_type==='discount'?'discount':'payments');
      const previous=store.getIdempotency(actor.id,key);
      if(previous){if(previous.request_hash!==requestHash)F.fail('Idempotency Key นี้ถูกใช้กับข้อมูลอื่นแล้ว',409);return {...JSON.parse(previous.response_json),state:publicState(actor),replayed:true};}
      const result=action(store.state()),response={...result,state:publicState(actor)};
      store.putIdempotency(actor.id,key,requestHash,result,clock());return response;
    });
  }
  function adjustment(state,contract,before,input,actor,sourceTransactionId){
    const difference=F.reconciliation(contract,before,state.transactions,today());
    // Every backdated edit/delete with a changed historical assessment is explicit.
    const isHistorical=input.transaction_date<today()&&before.some(t=>t.contract_id===contract.id);
    if(!isHistorical||!difference.requires_adjustment)return null;
    difference.review_token=Auth.hash(JSON.stringify({contract:contract.id,source:before.some(t=>t.id===sourceTransactionId)?sourceTransactionId:'new-transaction',difference,ledger:F.Core.ordered(before.filter(t=>t.contract_id===contract.id)).map(t=>[t.id,t.transaction_date,t.transaction_time,t.amount,t.interest_amount,t.transaction_type,t.interest_records])}));
    if(!input.confirm_adjustment||input.adjustment_token!==difference.review_token||!String(input.adjustment_reason||'').trim())F.fail('รายการย้อนหลังทำให้ดอกเบี้ยเปลี่ยน ต้องตรวจผลต่างและระบุเหตุผล',409,{code:'ADJUSTMENT_REQUIRED',adjustment:difference});
    requirePermission(actor,'edit');const id=store.newTransactionId();
    // The primary transaction may not yet be flushed; avoid sharing its ID.
    const adjustmentId=id===sourceTransactionId?'ADJ'+crypto.randomUUID():id;
    const row={id:adjustmentId,transaction_id:adjustmentId,contract_id:contract.id,customer_id:contract.customer_id,transaction_type:'interest_adjustment',transaction_date:today(),transaction_time:new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()),amount:Math.abs(difference.difference_cents)/100,interest_amount:0,interest_delta_cents:difference.difference_cents,source_transaction_id:sourceTransactionId,adjustment_before_cents:difference.before_cents,adjustment_after_cents:difference.after_cents,interest_credit_cents:difference.credit_cents,note:String(input.adjustment_reason).trim(),actor_id:actor.id,actor_name:actor.username,created_at:clock()};
    state.transactions.push(row);return row;
  }
  function validateDeletePreview(input,method){
    if(input.preview_only!==undefined&&typeof input.preview_only!=='boolean')F.fail('preview_only must be a boolean');
    if(input.preview_only===true&&(method!=='DELETE'||input.delete_flow!=='automatic'||input.manage_independently!==true))F.fail('Preview requires the automatic managed deletion workflow');
  }
  function reviewManagement(state,contract,before,input,sourceId,options={}){
    const automatic=options.automaticDelete&&input.delete_flow==='automatic';
    const clean=F.copy(input);for(const key of ['confirm_effects','effects_token'])delete clean[key];
    if(automatic)for(const key of ['preview_only','revision_reason','adjustment_reason','final_confirmation_token'])delete clean[key];
    const token=Auth.hash(JSON.stringify({revision:state.revision,sourceId,before,input:clean,...(automatic?{actor:options.actorId,target:options.recordId||null,asOf:today()}: {})})),after=state.transactions,prior=new Map(before.map(t=>[t.id,t])),allocations=after.filter(t=>t.contract_id===contract.id&&t.transaction_type==='payment'&&prior.has(t.id)&&(t.principal_amount!==prior.get(t.id).principal_amount||t.interest_amount!==prior.get(t.id).interest_amount)).map(t=>({id:t.id,cash:t.amount,before_principal:F.Core.principalCents(prior.get(t.id))/100,after_principal:F.Core.principalCents(t)/100,before_interest:prior.get(t.id).interest_amount||0,after_interest:t.interest_amount||0}));
    const balance=list=>(F.remaining(contract,list)+F.account(contract,list,'9999-12-31').outstanding_cents)/100;
    const review={before_balance:balance(before),after_balance:balance(after),allocations,review_token:token,...(automatic?require('./deletion-review.js').inspect(contract,before,after,{sourceId,recordId:options.recordId,asOf:today(),overrides:state.overdue_overrides}):{})};
    if(input.preview_only===true||input.confirm_effects!==true||input.effects_token!==token)F.fail('กรุณาตรวจผลกระทบและยืนยันก่อนบันทึก',409,{code:'EFFECTS_REVIEW_REQUIRED',adjustment:review});
    if(automatic&&review.requires_extra_confirmation){
      const finalToken=Auth.hash(JSON.stringify({review:token,reason:input.revision_reason,phase:'final-delete'}));
      if(input.final_confirmation_token!==finalToken)F.fail('กรุณายืนยันผลกระทบล่าสุดก่อนลบ',409,{code:'DELETE_FINAL_CONFIRMATION_REQUIRED',adjustment:{...review,final_confirmation_token:finalToken}});
    }
    return review;
  }
  function auditManaged(before,after,actor,reason){for(const old of before){const next=after.find(t=>t.id===old.id)||null;if(JSON.stringify(old)!==JSON.stringify(next)){store.addRevision(old.id,old,next,reason,actor.id,clock());store.audit('transaction.reallocate',old.id,old,next,actor,clock());}}}
  async function handler(req,res){
    try{
      const url=new URL(req.url,expectedOrigin),method=req.method;
      if(url.pathname.startsWith('/api/')){
        if(req.headers.host!==new URL(expectedOrigin).host)F.fail('Host ไม่ถูกต้อง',403);
        const requestOrigin=req.headers.origin,crossOrigin=!!requestOrigin&&requestOrigin!==expectedOrigin;
        if(requestOrigin&&requestOrigin!==expectedOrigin&&!permittedOrigins.has(requestOrigin))F.fail('Origin ไม่ถูกต้อง',403);
        if(requestOrigin){res.setHeader('Access-Control-Allow-Origin',requestOrigin);res.setHeader('Vary','Origin');}
        if(method==='OPTIONS'){
          if(!requestOrigin)F.fail('Origin required',403);
          const requested=(req.headers['access-control-request-headers']||'').toLowerCase().split(',').map(v=>v.trim()).filter(Boolean);
          if(!['GET','POST','PATCH','DELETE'].includes(req.headers['access-control-request-method'])||requested.some(v=>!['authorization','content-type','x-csrf-token','idempotency-key'].includes(v)))F.fail('Unsupported preflight',403);
          res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE','Access-Control-Allow-Headers':'Authorization, Content-Type, X-CSRF-Token, Idempotency-Key','Access-Control-Max-Age':'600'});res.end();return;
        }
        if(method!=='GET'&&!requestOrigin)F.fail('Origin ไม่ถูกต้อง',403);
        if(url.pathname==='/api/health'&&method==='GET'){if(provider)return json(res,200,await provider.health());store.db.prepare('SELECT 1').get();return json(res,200,{service:'installment-crm',persistent:true,storageProvider:'sqlite',database:'ok',schema:store.db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get().version,supabase:{configured:supabaseConfig.enabled,crudEnabled:false}});}
        if(url.pathname==='/api/supabase/config'&&method==='GET')return json(res,200,provider?{...supabaseConfig,authProvider:'supabase'}:supabaseConfig);
        if(url.pathname==='/api/auth/forgot-password'&&method==='POST'){
          if(!provider)F.fail('ฟังก์ชันนี้ต้องเชื่อมต่อ Supabase Auth',503);
          const input=await body(req,2048),email=Reset.normalizeEmail(input.email);
          if(!email||Object.keys(input).some(key=>key!=='email'))F.fail('กรุณาระบุอีเมลให้ถูกต้อง');
          const retry=resetLimiter.consume(req.socket.remoteAddress,email);
          if(retry){res.setHeader('Retry-After',String(retry));return json(res,429,{error:'ขอรีเซ็ตถี่เกินไป กรุณารอสักครู่แล้วลองใหม่',retry_after_seconds:retry});}
          return json(res,200,await provider.auth.requestPasswordReset(email));
        }
        if(provider&&method==='POST'&&['/api/auth/password/context','/api/auth/password/complete'].includes(url.pathname)){
          const input=await body(req,1024);if(Object.keys(input).length)F.fail('ไม่รับรหัสผ่าน Role หรือรหัสผู้ใช้ผ่าน Endpoint นี้');
          const token=(req.headers.authorization||'').match(/^Bearer (\S+)$/)?.[1];
          return json(res,200,url.pathname.endsWith('/context')?await provider.auth.passwordContext(token):await provider.auth.completePassword(token));
        }
        if(url.pathname==='/api/login'&&method==='POST'){
          const input=await body(req,16384),ip=req.socket.remoteAddress,key=ip+'|'+String(input.username).slice(0,100),attempt=loginAttempts.get(key)||{count:0,until:0};
          if(attempt.count>=8&&attempt.until>Date.now())F.fail('เข้าสู่ระบบไม่สำเร็จหลายครั้ง กรุณารอ 15 นาที',429);
          if(provider){
            if(authInFlight>=2)F.fail('กำลังตรวจสอบบัญชี กรุณาลองใหม่',429);authInFlight++;
            try{const login=await provider.auth.login(input.username,input.password);loginAttempts.delete(key);const credentials={...login.credentials};if(!crossOrigin){SessionCookie.set(res,credentials.refreshToken,expectedOrigin);delete credentials.refreshToken;credentials.cookieSession=true;}return await provider.run(login.actor,req,()=>json(res,200,{user:Auth.publicUser(login.actor),...credentials,capabilities:F.capabilities,state:publicState(login.actor)}));}
            catch(error){loginAttempts.set(key,{count:attempt.until>Date.now()?attempt.count+1:1,until:Date.now()+900000});throw error;}
            finally{authInFlight--;}
          }
          const user=store.db.prepare('SELECT * FROM users WHERE username=?').get(String(input.username||''));
          if(authInFlight>=2)F.fail('กำลังตรวจสอบบัญชี กรุณาลองใหม่',429);authInFlight++;let verified;try{verified=await Auth.verifyPassword(input.password,user);}finally{authInFlight--;}
          if(!verified||user.disabled){loginAttempts.set(key,{count:attempt.until>Date.now()?attempt.count+1:1,until:Date.now()+900000});F.fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',401);}
          loginAttempts.delete(key);const token=crypto.randomBytes(32).toString('hex'),csrf=Auth.hash(token+'|csrf');
          store.db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(Auth.hash(token),user.id,Auth.hash(csrf),Date.now()+8*3600000);
          res.setHeader('Set-Cookie',`crm_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${expectedOrigin.startsWith('https:')?'; Secure':''}`);
          store.audit('login',user.id,null,{username:user.username},user,clock());return json(res,200,{user:Auth.publicUser(user),csrf,...(crossOrigin?{accessToken:token}:{}),capabilities:F.capabilities,state:publicState(user)});
        }
        if(provider&&((url.pathname==='/api/refresh'&&method==='POST')||(url.pathname==='/api/session'&&method==='GET'&&!req.headers.authorization&&SessionCookie.read(req)))){
          const input=method==='POST'?await body(req,16384):{},cookieToken=!crossOrigin&&SessionCookie.read(req),refreshToken=cookieToken||input.refreshToken;if(!refreshToken)F.fail('กรุณาเข้าสู่ระบบใหม่',401);
          try{const login=await provider.auth.login('',refreshToken,{refresh:true}),credentials={...login.credentials};
            if(cookieToken){SessionCookie.set(res,credentials.refreshToken,expectedOrigin);delete credentials.refreshToken;credentials.cookieSession=true;}
            if(method==='GET'){await provider.auth.verify(login.actor.accessToken);return await provider.run(login.actor,req,()=>json(res,200,{user:Auth.publicUser(login.actor),...credentials,capabilities:F.capabilities,state:publicState(login.actor)}));}
            return json(res,200,{user:Auth.publicUser(login.actor),...credentials,capabilities:F.capabilities});
          }catch(error){if(cookieToken&&(error.status===401||error.code==='ACCOUNT_DISABLED'))SessionCookie.set(res,null,expectedOrigin);throw error;}
        }
        if(url.pathname.startsWith('/api/customers/')&&url.pathname.includes('/attachments')){
          const actor=provider?await provider.auth.verify((req.headers.authorization||'').match(/^Bearer (\S+)$/)?.[1]):session(req);if(!actor)F.fail('กรุณาเข้าสู่ระบบ',401);
          if(method!=='GET'&&Auth.hash(String(req.headers['x-csrf-token']||''))!==actor.csrf_hash)F.fail('CSRF Token ไม่ถูกต้อง',403);
          return await attachments.handle({actor,req,res,url,json,body});
        }
        if(provider&&!provider.context()){const token=(req.headers.authorization||'').match(/^Bearer (\S+)$/)?.[1],verified=await provider.auth.verify(token);if(method==='GET'&&/^\/api\/product-images\/[a-f0-9]{64}$/.test(url.pathname)&&imageStore.has(url.pathname.split('/').at(-1)))return await serveProductImage(verified,url,res);return await provider.run(verified,req,()=>handler(req,res));}
        const actor=provider?provider.context().actor:session(req);if(!actor)F.fail('กรุณาเข้าสู่ระบบ',401);
        if(method==='GET'&&/^\/api\/product-images\/[a-f0-9]{64}$/.test(url.pathname)){if(!imageStore.has(url.pathname.split('/').at(-1)))imageStore.restore(url.pathname.split('/').at(-1),store.state().products);return await serveProductImage(actor,url,res);}
        if(method==='GET'&&url.pathname==='/api/session'){
          const csrf=Auth.hash((provider?actor.accessToken:sessionToken(req))+'|csrf');
          return json(res,200,{user:Auth.publicUser(actor),csrf,capabilities:F.capabilities,state:publicState(actor)});
        }
        if(method!=='GET'&&Auth.hash(String(req.headers['x-csrf-token']||''))!==actor.csrf_hash)F.fail('CSRF Token ไม่ถูกต้อง',403);
        if(url.pathname==='/api/logout'&&method==='POST'){if(provider){await provider.auth.logout(actor);SessionCookie.set(res,null,expectedOrigin);return json(res,200,{ok:true});}store.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(actor.token_hash);res.setHeader('Set-Cookie','crm_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return json(res,200,{ok:true});}
        if(url.pathname==='/api/state'&&method==='GET')return json(res,200,{state:publicState(actor),user:Auth.publicUser(actor),capabilities:F.capabilities});
        const deleteCheck=url.pathname.match(/^\/api\/customers\/([0-9]{1,30})\/delete-check$/);
        if(deleteCheck&&method==='GET'){CustomerDeletion.requireAdmin(store,actor);const check=CustomerDeletion.inspect(store,store.state(),deleteCheck[1]);check.attachments=provider?(await attachments.rpc(actor,deleteCheck[1],'count')).count:0;return json(res,200,check);}
        if(url.pathname==='/api/customers/archived'&&method==='GET'){CustomerDeletion.requireAdmin(store,actor);return json(res,200,{customers:store.state().customers.filter(c=>c.deletedAt).map(c=>({id:c.id,name:c.name,deletedAt:c.deletedAt,deleteReason:c.deleteReason}))});}
        const productCheck=url.pathname.match(/^\/api\/contracts\/([^/]+)\/product-change-check$/);
        if(productCheck&&method==='GET'){requirePermission(actor,'payments');const result=ContractProducts.check(store,store.state(),decodeURIComponent(productCheck[1]));if(provider&&store.productChangeSchema!==1&&result.allowed){result.allowed=false;result.reason='กรุณา Review และรัน SQL Contract Product Edit ก่อนใช้งาน';}return json(res,200,result);}
        if(provider&&url.pathname==='/api/document-templates'&&method==='POST'){
          requirePermission(actor,'catalog');const input=await body(req);return json(res,200,mutate(actor,req,input,state=>{
            if(input.revision!==state.revision)F.fail('ข้อมูลเปลี่ยนแปลง กรุณาโหลดใหม่',409,{code:'STALE_STATE'});
            if(!Array.isArray(input.templates)||input.templates.length>100)F.fail('ข้อมูลเทมเพลตไม่ถูกต้อง');
            const ids=new Set();for(const t of input.templates){if(typeof t.id!=='string'||ids.has(t.id)||!Array.isArray(t.versions)||!t.versions.length)F.fail('เทมเพลตไม่ถูกต้อง');ids.add(t.id);let last=0;for(const v of t.versions){if(!Number.isSafeInteger(v.version)||v.version<=last||typeof v.name!=='string'||!v.name.trim()||typeof v.body!=='string'||v.body.length>100000)F.fail('เวอร์ชันเทมเพลตไม่ถูกต้อง');last=v.version;}}
            for(const old of state.document_templates||[]){const next=input.templates.find(t=>t.id===old.id);if(!next||old.versions.some(v=>JSON.stringify(v)!==JSON.stringify(next.versions.find(n=>n.version===v.version))))F.fail('ห้ามลบหรือแก้ข้อความเทมเพลตเวอร์ชันเก่า');}
            store.writeState({...state,document_templates:input.templates});store.audit('templates.update','templates',state.document_templates,input.templates,actor,clock());return {ok:true};
          }));
        }
        if(url.pathname==='/api/settings'&&method==='GET'){requirePermission(actor,'catalog');const state=store.state();return json(res,200,{settings:store.getSetting('public_settings',{}),revision:state.revision,customer_code:CustomerCodes.configuration(store,state)});}
        if(url.pathname==='/api/settings'&&method==='POST'){
          requirePermission(actor,'catalog');const input=await body(req);return json(res,200,mutate(actor,req,input,state=>{
            if(Object.hasOwn(input,'customer_code_next')){
              if(actor.role!=='admin')F.fail('เฉพาะ Admin เท่านั้นที่ตั้งรหัสลูกค้าได้',403);
              if(input.expected_revision!==state.revision)F.fail('ข้อมูลถูกแก้ไข กรุณาโหลดใหม่',409,{code:'STALE_STATE'});
              const value=CustomerCodes.Code.normalize(input.customer_code_next),before=store.getSetting(CustomerCodes.Code.key,null);
              store.setSetting(CustomerCodes.Code.key,value);store.setSetting('revision',state.revision+1);store.audit('customer_code.update','customer_code',before,value,actor,clock());return {ok:true};
            }
            if(!input.settings||typeof input.settings!=='object'||Array.isArray(input.settings)||Object.keys(input.settings).some(k=>!/^app\.[a-zA-Z0-9_.-]{1,80}$/.test(k)))F.fail('ใช้เฉพาะ Settings ที่ขึ้นต้น app. ไม่ใช่ Financial Policy');
            if(input.expected_revision!==undefined&&input.expected_revision!==state.revision)F.fail('ข้อมูลถูกแก้ไข กรุณาโหลดข้อมูลล่าสุด',409,{code:'STALE_STATE'});
            if(Object.hasOwn(input.settings,'app.company_name')&&(typeof input.settings['app.company_name']!=='string'||!input.settings['app.company_name'].trim()||input.settings['app.company_name'].length>200))F.fail('ชื่อบริษัทต้องมีความยาว 1–200 ตัวอักษร');
            const before=store.getSetting('public_settings',{});store.setSetting('public_settings',input.settings);store.setSetting('revision',state.revision+1);store.audit('settings.update','settings',before,input.settings,actor,clock());return {ok:true};
          }));
        }
        if(method==='GET'&&/^\/api\/reports\/financial(?:\.(?:xlsx|csv))?$/.test(url.pathname)){
          requirePermission(actor,'financials');const Dashboard=require('./financial-dashboard.js'),state=store.state();
          if(url.searchParams.has('revision')&&String(state.revision)!==url.searchParams.get('revision'))F.fail('ข้อมูลเปลี่ยนแล้ว กรุณาอัปเดตรายงานก่อนส่งออก',409);
          const report=Dashboard.build(state,url.searchParams,today(),clock());
          if(url.pathname.endsWith('.xlsx')||url.pathname.endsWith('.csv')){const excel=url.pathname.endsWith('.xlsx'),bytes=excel?require('./profit-report.js').workbook(Dashboard.exportRows(report),'Financial report'):Dashboard.csv(report);res.writeHead(200,{'Content-Type':excel?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="financial-report.'+(excel?'xlsx':'csv')+'"','Cache-Control':'no-store'});res.end(bytes);return;}
          return json(res,200,{report});
        }
        if(method==='GET'&&/^\/api\/reports\/contracts(?:\.xlsx|\/[^/]+)?$/.test(url.pathname)){
          requirePermission(actor,'financials');const asOf=url.searchParams.get('as_of')||today();if(!F.Core.dateOK(asOf)||asOf>today())F.fail('Invalid report date');const Reports=require('./profit-report.js'),rows=Reports.rows(store.state(),asOf);
          if(url.pathname.endsWith('.xlsx')){const bytes=Reports.xlsx(Reports.filter(rows,url.searchParams));res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="contract-profit.xlsx"','Cache-Control':'no-store'});res.end(bytes);return;}
          const id=url.pathname.split('/')[4];if(id){const financial=rows.find(r=>r.contractId===decodeURIComponent(id));if(!financial)F.fail('ไม่พบสัญญา',404);return json(res,200,{financial});}return json(res,200,{rows:Reports.filter(rows,url.searchParams)});
        }
        if(url.pathname==='/api/backup'&&method==='GET'){
          if(provider){requirePermission(actor,'backup');store.audit('database.backup','supabase',null,{format:'business-json'},actor,clock());await provider.flush();res.writeHead(200,{'Content-Type':'application/json','Content-Disposition':'attachment; filename="crm-supabase-backup.json"','Cache-Control':'no-store'});res.end(JSON.stringify({format:'installment-crm-supabase-business-v1',exported_at:clock(),state:store.state()}));return;}
          requirePermission(actor,'backup');const target=path.join(path.dirname(filename),'backup-download-'+crypto.randomUUID()+'.sqlite');
          try{await backup(store.db,target);requirePermission(actor,'backup');store.audit('database.backup','database',null,{downloaded:true},actor,clock());}
          catch(error){if(fs.existsSync(target))fs.unlinkSync(target);throw error;}
          res.writeHead(200,{'Content-Type':'application/vnd.sqlite3','Content-Disposition':`attachment; filename="crm-backup-${today()}.sqlite"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
          const stream=fs.createReadStream(target);stream.once('close',()=>{if(fs.existsSync(target))fs.unlinkSync(target);});stream.once('error',()=>res.destroy());res.once('close',()=>stream.destroy());stream.pipe(res);return;
        }
        if(url.pathname==='/api/users'&&method==='GET'){requirePermission(actor,'users');return json(res,200,{users:provider?store.users:store.db.prepare('SELECT id,username,role,disabled,created_at FROM users').all()});}
        const invitationMatch=url.pathname.match(/^\/api\/users\/([^/]+)\/invitation$/);
        if(provider&&invitationMatch&&method==='POST'){
          requirePermission(actor,'users');const input=await body(req,1024);if(Object.keys(input).length)F.fail('ไม่รับ Email หรือ Redirect URL จากคำขอนี้');
          return json(res,200,await provider.auth.resendInvitation(decodeURIComponent(invitationMatch[1]),actor));
        }
        if(url.pathname==='/api/users'&&method==='POST'){
          if(provider){requirePermission(actor,'users');return json(res,201,await provider.auth.createUser(await body(req),actor));}
          requirePermission(actor,'users');const input=await body(req);if(!/^[a-zA-Z0-9_.-]{3,80}$/.test(input.username||'')||!['admin','manager','cashier','viewer'].includes(input.role))F.fail('ชื่อหรือบทบาทผู้ใช้ไม่ถูกต้อง');
          const password=await Auth.passwordRecord(input.password),id=crypto.randomUUID();store.atomic(()=>{requirePermission(actor,'users');store.db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(id,input.username,password.password_hash,password.salt,input.role,0,clock());store.audit('user.create',id,null,{username:input.username,role:input.role},actor,clock());});return json(res,201,{id});
        }
        const userMatch=url.pathname.match(/^\/api\/users\/([^/]+)$/);
        if(userMatch&&method==='PATCH'){
          if(provider){requirePermission(actor,'users');return json(res,200,await provider.auth.updateUser(decodeURIComponent(userMatch[1]),await body(req),actor));}
          requirePermission(actor,'users');const input=await body(req),password=input.password?await Auth.passwordRecord(input.password):null;
          if(input.disabled!=null&&typeof input.disabled!=='boolean')F.fail('สถานะบัญชีต้องเป็น boolean');
          store.atomic(()=>{
            requirePermission(actor,'users');const user=store.db.prepare('SELECT * FROM users WHERE id=?').get(decodeURIComponent(userMatch[1]));if(!user)F.fail('ไม่พบบัญชี',404);
            const role=input.role||user.role,disabled=input.disabled==null?user.disabled:input.disabled===true?1:0;
            if(!['admin','manager','cashier','viewer'].includes(role))F.fail('บทบาทไม่ถูกต้อง');
            if(user.role==='admin'&&!user.disabled&&(role!=='admin'||disabled)&&store.db.prepare("SELECT count(*) AS n FROM users WHERE role='admin' AND disabled=0").get().n<=1)F.fail('ต้องเหลือผู้ดูแลที่ใช้งานได้อย่างน้อยหนึ่งบัญชี');
            store.db.prepare('UPDATE users SET role=?,disabled=?,password_hash=?,salt=? WHERE id=?').run(role,disabled,password?.password_hash||user.password_hash,password?.salt||user.salt,user.id);
            store.db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);store.audit('user.update',user.id,{...Auth.publicUser(user),disabled:user.disabled},{username:user.username,role,disabled,password_changed:!!password},actor,clock());
          });return json(res,200,{ok:true});
        }
        if(url.pathname==='/api/audit'&&method==='GET'){
          if(provider){requirePermission(actor,'edit');return json(res,200,{events:store.listAudits(url.searchParams.get('before'))});}
          requirePermission(actor,'edit');const before=Number(url.searchParams.get('before')||Number.MAX_SAFE_INTEGER);if(!Number.isSafeInteger(before)||before<=0)F.fail('ตัวกรองประวัติไม่ถูกต้อง');
          return json(res,200,{events:store.db.prepare('SELECT audit_events.*,users.username AS actor_name FROM audit_events JOIN users ON users.id=audit_events.actor_id WHERE audit_events.id<? ORDER BY audit_events.id DESC LIMIT 200').all(before)});
        }
        if(url.pathname==='/api/import'&&method==='POST'){
          requirePermission(actor,'catalog');const input=await body(req,20*1024*1024);return json(res,200,mutate(actor,req,input,state=>{
            if(input.state?.products?.some(p=>p.variants?.length))F.fail('ไฟล์ที่มี SKU ต้องผ่านกระบวนการนำเข้าที่ตรวจสอบแล้ว ไม่ใช้ Legacy Import');
            if(state.contracts.length||state.customers.length||state.transactions.length||state.products.length)F.fail('นำเข้าได้เฉพาะฐานข้อมูลว่าง',409);
            const imported=F.copy(input.state);if(!imported||!Array.isArray(imported.contracts)||!Array.isArray(imported.customers)||!Array.isArray(imported.products)||!Array.isArray(imported.transactions))F.fail('ข้อมูลนำเข้าไม่ครบ');
            if(imported.transactions.some(t=>t.interest_records?.length))F.fail('ข้อมูลมีหนี้ดอกเบี้ยที่บันทึกแล้ว กรุณาใช้ SQLite Backup หรือกระบวนการย้ายข้อมูลที่ตรวจสอบแล้ว');
            for(const contract of imported.contracts){delete contract.legal_interest_terms;contract.interest_policy_history=(contract.interest_policy_history||[]).map((p,index)=>{
              if(!F.Core.dateOK(p.effective_date))F.fail('วันที่ในประวัติ Policy นำเข้าไม่ถูกต้อง');F.Core.rateUnits(p.rate);
              if(p.enabled&&!['daily','weekly','monthly','yearly'].includes(p.period))F.fail('รอบอัตราในประวัติ Policy นำเข้าไม่ครบ');
              return {...p,id:String(p.id||'MIGRATED-'+crypto.randomUUID()),version:Number.isSafeInteger(p.version)?p.version:index+1,rate:Number(p.rate),kind:p.kind==='regular'?'regular':'default',status:p.enabled?'preview':'disabled',collection_enabled:false,basis:'remaining_principal_preview',approved_by:null,approved_at:null,contract_type_confirmed:false,rate_confirmed:false,basis_confirmed:false,default_confirmed:false,allocation_confirmed:false};
            });}
            imported.payment_methods=input.state.payment_methods||state.payment_methods;store.writeState(imported);store.audit('prototype.import','business',null,{customers:imported.customers.length,contracts:imported.contracts.length,transactions:imported.transactions.length},actor,clock());return {ok:true};
          }));
        }
        if(url.pathname==='/api/catalog'&&method==='POST'){
          const input=await body(req,20*1024*1024);if(input.products){requirePermission(actor,'catalog');const old=store.state().products;try{input.products=await Promise.all(input.products.map(product=>imageStore.prepare(product,old.find(p=>p.id===product.id))));}catch(error){F.fail(error.message);}}return json(res,200,mutate(actor,req,input,state=>{
            if(input.revision!==state.revision)F.fail('ข้อมูลถูกแก้ไขจากหน้าต่างอื่น กรุณาโหลดข้อมูลล่าสุด',409,{code:'STALE_STATE'});
            if(input.customer_delete){if(Object.keys(input).some(k=>!['revision','customer_delete'].includes(k)))F.fail('คำสั่งลบลูกค้าต้องแยกจากการแก้ไขข้อมูล');return CustomerDeletion.remove(store,state,input.customer_delete,actor,clock());}
            if(input.customer_restore){if(Object.keys(input).some(k=>!['revision','customer_restore'].includes(k)))F.fail('คำสั่งกู้คืนลูกค้าต้องแยกจากการแก้ไขข้อมูล');return CustomerDeletion.restore(store,state,input.customer_restore,actor,clock());}
            if(input.customer_code_request)requirePermission(actor,'payments');
            const allocated=CustomerCodes.allocate(store,state,input,actor,clock());
            const after={...state,transactions:F.copy(state.transactions)},before=F.copy(state.transactions),createdDiscounts=[];
            if(input.products){requirePermission(actor,'catalog');const Variants=require('../product-variant-core.js');
              if(variantsEnabled()&&state.products.some(old=>!input.products.some(p=>p.id===old.id)))F.fail('ต้องเก็บสินค้าที่บันทึกแล้วไว้ ใช้การปิดใช้งานแทนการลบ Record');
              if(!variantsEnabled()&&input.products.some(p=>p.variants?.length))F.fail('ระบบตัวเลือกสินค้ายังไม่พร้อมใช้งาน กรุณาตรวจสอบ Migration ที่แยกไว้',503,{code:'PRODUCT_VARIANTS_MIGRATION_REQUIRED'});
              try{after.products=input.products.map(p=>{const old=state.products.find(row=>row.id===p.id);if(variantsEnabled()&&!p.variants?.length){if(old?.variants?.length)throw Error('ห้ามนำตัวเลือกสินค้าที่บันทึกแล้วออกจากระบบ');const flags={noCapacity:!p.capacity,noColor:!p.color};p={...p,variant_options:flags,variants:Variants.combinations(p.capacity?[p.capacity]:[],p.color?[p.color]:[],[],flags)};}if(!p.variants?.length)return p;const next=Variants.normalize(p,old),Financial=require('../contract-financial-core.js');next.prices=next.prices.map(price=>({...price,totalCost:Financial.costSnapshot(price).totalCost}));return next;});Variants.validateCatalog(after.products);}catch(error){F.fail(error.message);}
            }
            if(input.payment_methods){requirePermission(actor,'payments');for(const [key,label] of Object.entries(input.payment_methods))if(!/^[a-zA-Z0-9_-]{1,80}$/.test(key)||typeof label!=='string'||!label.trim()||label.length>100)F.fail('ช่องทางชำระไม่ถูกต้อง');after.payment_methods=input.payment_methods;}
            if(input.customers){requirePermission(actor,'payments');for(const old of state.customers)if(!input.customers.some(c=>c.id===old.id))F.fail('ไม่รองรับการลบข้อมูลลูกค้าที่อ้างอิง');CustomerDeletion.guardChanges(state.customers,input.customers);after.customers=input.customers;}
            if(input.contracts){requirePermission(actor,'payments');const history=state.policies;
              for(const old of state.contracts)if(!input.contracts.some(c=>c.id===old.id))F.fail('ห้ามลบสัญญาที่อ้างอิง');
              after.contracts=input.contracts.map(raw=>{
                const old=state.contracts.find(c=>c.id===raw.id);
                if(old){for(const key of ['customer_id','product_id','price_id','product_name','details','price_name_snapshot','base_price_snapshot','sale_price','cost_snapshot','cost_breakdown_snapshot','variant_id','sku_snapshot','capacity_snapshot','color_snapshot','brand_snapshot','model_snapshot'])if((!['cost_snapshot','cost_breakdown_snapshot'].includes(key)||Auth.has(actor,'financials')||Object.hasOwn(raw,key))&&JSON.stringify(raw[key])!==JSON.stringify(old[key]))F.fail('ห้ามเปลี่ยน snapshot สัญญาเดิม');
                  const allowed=['start_date','installment_type','frequency','due_day','minimum_payment','document_versions'];const next=F.copy(old);for(const key of allowed)if(Object.hasOwn(raw,key))next[key]=raw[key];
                  if(provider&&Object.hasOwn(raw,'document_versions'))for(const [key,value] of Object.entries(old.document_versions||{}))if(!require('node:util').isDeepStrictEqual(value,raw.document_versions?.[key]))F.fail('ห้ามแก้หรือลบ Document Snapshot เดิม');
                  if(['start_date','frequency','due_day'].some(key=>JSON.stringify(next[key])!==JSON.stringify(old[key]))&&old.legal_interest_terms)F.fail('สัญญามีเงื่อนไขดอกเบี้ยที่อนุมัติแล้ว ต้องทบทวนเงื่อนไขก่อนเปลี่ยนรอบ');return next;}
                if(after.customers.find(c=>c.id===raw.customer_id)?.deletedAt)F.fail('ไม่สามารถเปิดสัญญาให้ลูกค้าที่ถูกลบแล้ว',409);
                const product=after.products.find(p=>p.id===raw.product_id),price=product?.prices?.find(p=>p.id===raw.price_id&&p.active);if(!product||product.deletedAt||['sold','cancelled'].includes(product.status)||!price)F.fail('สินค้า/รายการราคาไม่พร้อมเปิดสัญญา');
                if(raw.base_price_snapshot!==price.price||raw.price_name_snapshot!==price.name)F.fail('รายการราคามีการเปลี่ยนแปลง กรุณาตรวจสอบราคาใหม่ก่อนบันทึก',409,{code:'CONTRACT_PRICE_CHANGED'});
                if(Auth.has(actor,'financials')&&raw.cost_snapshot!==price.totalCost)F.fail('snapshot ต้นทุนไม่ตรงกับข้อมูลฝั่ง Server');
                const next=F.copy(raw);next.brand_snapshot=product.brand||'';next.model_snapshot=product.model||product.name;if(product.variants?.length){try{Object.assign(next,require('../product-variant-core.js').contractSnapshot(product,price,raw));}catch(error){F.fail(error.message);}}else{next.product_name=product.name;next.details=[product.capacity??product.details,product.color,product.description].filter(Boolean).join(' / ');}
                delete next.legal_interest_terms;const cost=require('../contract-financial-core.js').costSnapshot(price);next.cost_snapshot=cost.totalCost;next.cost_breakdown_snapshot=cost.breakdown;next.interest_accounting_mode='recorded';next.interest_policy_history=F.copy(history);return next;
              });
            }
            if(input.contract_product_changes){requirePermission(actor,'payments');ContractProducts.apply(store,after,input.contract_product_changes,actor,clock());}
            for(const discount of input.initial_discounts||[]){
              requirePermission(actor,'discount');if(state.contracts.some(c=>c.id===discount.contract_id))F.fail('ส่วนลดเริ่มต้นใช้ได้เฉพาะสัญญาใหม่');
              const contract=after.contracts.find(c=>c.id===discount.contract_id);if(!contract)F.fail('ไม่พบสัญญาสำหรับส่วนลด');
              let id=store.newTransactionId();while(after.transactions.some(t=>t.id===id))id=store.newTransactionId();
              const row=F.candidateTransaction({contract,transactions:after.transactions,input:{transaction_type:'discount',amount:discount.amount,note:discount.note,transaction_date:contract.start_date,transaction_time:'00:00'},actor,id,now:clock(),methods:state.payment_methods});after.transactions.push(row);createdDiscounts.push(row);
            }
            for(const contract of after.contracts)F.replay(contract,after.transactions);
            for(const contract of after.contracts){const diff=F.reconciliation(contract,before,after.transactions,today());if(diff.requires_adjustment&&state.contracts.find(c=>c.id===contract.id)?.legal_interest_terms)F.fail('การแก้ข้อมูลส่งผลดอกเบี้ย ต้องทบทวนรายการก่อน',409);}
            store.writeState(after);
            for(const row of createdDiscounts){store.audit('transaction.create',row.id,null,row,actor,clock());store.assessment(after.contracts.find(c=>c.id===row.contract_id),after.transactions,today(),row.id,actor,clock());}
            for(const c of after.contracts){const old=state.contracts.find(row=>row.id===c.id);if(JSON.stringify(old)!==JSON.stringify(c))store.audit(old?'contract.update':'contract.create',c.id,old||null,c,actor,clock());}
            store.audit('catalog.update','business',{revision:state.revision},{revision:state.revision+1},actor,clock());return {ok:true,...(allocated!==null?{customer_code:allocated}:{})};
          }));
        }
        if(url.pathname==='/api/policies'&&method==='POST'){
          requirePermission(actor,'policy');const input=await body(req);return json(res,200,mutate(actor,req,input,state=>{
            const contract=input.contract_id?state.contracts.find(c=>c.id===input.contract_id):null;if(input.contract_id&&!contract)F.fail('ไม่พบสัญญา');
            const history=contract?contract.interest_policy_history||[]:state.policies,current=history.slice().sort((a,b)=>a.version-b.version).at(-1);
            F.Core.rateUnits(input.policy?.rate);
            if(current&&Policies.equal(input.policy,current))return {policy:current,unchanged:true};
            if(input.expected_fingerprint&&input.expected_fingerprint!==Policies.fingerprint(current))F.fail('นโยบายถูกเปลี่ยนจากหน้าต่างอื่น กรุณาโหลดข้อมูลล่าสุด',409);
            const sequenceKey='policy_sequence:'+(contract?.id||'defaults'),version=Math.max(store.getSetting(sequenceKey,0),0,...history.map(p=>p.version||0))+1;
            const policy=F.normalizePolicy(input.policy,'POL'+crypto.randomUUID(),version,actor,clock());store.setSetting(sequenceKey,version);
            store.addPolicy(policy,contract?.id||null);
            if(contract){contract.interest_policy_history=[...history,policy].sort((a,b)=>a.effective_date.localeCompare(b.effective_date)||a.version-b.version);store.writeState(state);}
            else store.setSetting('revision',state.revision+1);
            store.audit('policy.append',policy.id,null,policy,actor,clock());return {policy};
          }));
        }
        const policyMatch=url.pathname.match(/^\/api\/policies\/([^/]+)$/);
        if(url.pathname==='/api/policies'&&method==='GET'){
          const contractId=url.searchParams.get('contract_id');if(contractId&&!store.state().contracts.some(c=>c.id===contractId))F.fail('ไม่พบสัญญา',404);
          return json(res,200,{policies:Policies.history(store,contractId,today())});
        }
        if(policyMatch&&['PATCH','DELETE'].includes(method)){
          requirePermission(actor,'policy');const input=await body(req);return json(res,200,mutate(actor,req,input,state=>{
            const row=store.getPolicy(decodeURIComponent(policyMatch[1]));if(!row)F.fail('ไม่พบนโยบาย',404);
            const original=JSON.parse(row.data_json),reason=Policies.referenceReason(provider?store:store.db,row.id);
            if(reason)F.fail(reason+' กรุณาสร้างเวอร์ชันใหม่',409);
            if(input.expected_fingerprint!==Policies.fingerprint(original))F.fail('นโยบายถูกเปลี่ยน กรุณาโหลดข้อมูลล่าสุด',409);
            if(method==='DELETE'){
              const history=Policies.history(store,row.contract_id,today()),entry=history.find(p=>p.id===row.id);
              if(!entry.can_delete)F.fail(entry.lock_reason,409);
              store.setSetting('policy_sequence:'+(row.contract_id||'defaults'),Math.max(row.version,store.getSetting('policy_sequence:'+(row.contract_id||'defaults'),0)));store.deletePolicy(row.id);store.audit('policy.delete',row.id,original,null,actor,clock());
              store.setSetting('revision',state.revision+1);return {deleted:true};
            }
            F.Core.rateUnits(input.policy?.rate);
            if(Policies.equal(input.policy,original))return {policy:original,unchanged:true};
            const policy=F.normalizePolicy(input.policy,row.id,row.version,actor,clock());
            const duplicate=Policies.history(store,row.contract_id,today()).find(p=>p.id!==row.id&&Policies.equal(p,policy));if(duplicate)F.fail('มีการตั้งค่านี้อยู่แล้วในประวัติ',409);
            store.updatePolicy(policy);
            store.audit('policy.update',row.id,original,policy,actor,clock());store.setSetting('revision',state.revision+1);return {policy};
          }));
        }
        const termsMatch=url.pathname.match(/^\/api\/contracts\/([^/]+)\/terms$/);
        if(termsMatch&&method==='POST'){
          requirePermission(actor,'terms');const input=await body(req);return json(res,200,mutate(actor,req,input,state=>{
            const contract=state.contracts.find(c=>c.id===decodeURIComponent(termsMatch[1]));if(!contract)F.fail('ไม่พบสัญญา',404);
            const before=F.copy(contract);contract.legal_interest_terms={...F.copy(input.terms),approved_by:actor.id,approved_at:clock()};
            const mapped=F.attachPrincipalAllocations(contract,state.transactions),errors=F.Core.validateTerms(contract,mapped);if(errors.length)F.fail(errors.join(' · '));
            if(state.transactions.some(t=>t.contract_id===contract.id&&(t.interest_amount>0||t.transaction_type==='interest_waiver')))F.fail('มีประวัติดอกเบี้ยจริงแล้ว ต้องใช้กระบวนการ migration/adjustment ที่ทบทวนแล้วก่อนเปลี่ยนฐาน',409);
            state.transactions=mapped;store.writeState(state);store.audit('contract.legal_terms',contract.id,before,contract,actor,clock());return {ok:true};
          }));
        }
        const overdueOverrideMatch=url.pathname.match(/^\/api\/contracts\/([^/]+)\/overdue\/([^/]+)$/);
        if(overdueOverrideMatch&&['PATCH','DELETE'].includes(method)){
          const input=await body(req);return json(res,200,mutate(actor,req,input,state=>{
            requirePermission(actor,method==='DELETE'||input.action_type==='void'?'delete':'edit');if(input.action_type==='waive')requirePermission(actor,'waiver');
            return require('./overdue-overrides.js').update(store,state,decodeURIComponent(overdueOverrideMatch[1]),decodeURIComponent(overdueOverrideMatch[2]),input,actor,clock(),method);
          }));
        }
        const quoteMatch=url.pathname.match(/^\/api\/contracts\/([^/]+)\/quote$/);
        if(quoteMatch&&method==='POST'){const input=await body(req),state=store.state(),contract=state.contracts.find(c=>c.id===decodeURIComponent(quoteMatch[1]));if(!contract)F.fail('ไม่พบสัญญา',404);return json(res,200,F.quote(contract,state.transactions,input.date,input.time,input.exclude_id));}
        const interestMatch=url.pathname.match(/^\/api\/transactions\/([^/]+)\/interest\/([^/]+)$/);
        if(interestMatch&&['PATCH','DELETE'].includes(method)){
          const input=await body(req);requirePermission(actor,method==='DELETE'?'delete':'edit');
          validateDeletePreview(input,method);
          return json(res,200,mutate(actor,req,input,state=>{
            if(input.expected_revision!==state.revision)F.fail('ข้อมูลเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่',409,{code:'STALE_STATE'});
            const sourceId=decodeURIComponent(interestMatch[1]),recordId=decodeURIComponent(interestMatch[2]),source=state.transactions.find(t=>t.id===sourceId),contract=state.contracts.find(c=>c.id===source?.contract_id);if(!contract)F.fail('ไม่พบสัญญา',404);
            if(method==='PATCH'&&F.Core.cents(input.amount)>0)requirePermission(actor,'policy');
            const before=F.copy(state.transactions),M=require('./transaction-management.js'),preview=method==='DELETE'&&input.delete_flow==='automatic'&&input.preview_only===true;
            const result=M.mutateInterest({contract,transactions:state.transactions,sourceId,recordId,input:preview?{...input,revision_reason:'Automatic deletion impact preview'}:input,method,actor,now:clock()});
            if(contract.legal_interest_terms)state.transactions=F.attachPrincipalAllocations(contract,state.transactions);F.validateBusinessState(state);F.replay(contract,state.transactions);
            const review=reviewManagement(state,contract,before,input,sourceId,{automaticDelete:method==='DELETE',recordId,actorId:actor.id});store.writeState(state);auditManaged(before,state.transactions,actor,String(input.revision_reason));store.audit(method==='DELETE'||!result.after?'interest.void':'interest.edit',recordId,result.before,result.after,actor,clock());store.assessment(contract,state.transactions,today(),sourceId,actor,clock());return {transaction:state.transactions.find(t=>t.id===sourceId),review};
          }));
        }
        const txMatch=url.pathname.match(/^\/api\/transactions(?:\/([^/]+))?$/);
        if(txMatch&&['POST','PATCH','DELETE'].includes(method)){
          const input=await body(req);requirePermission(actor,method==='PATCH'?'edit':method==='DELETE'?'delete':input.transaction_type==='interest_waiver'?'waiver':input.transaction_type==='discount'?'discount':'payments');
          validateDeletePreview(input,method);
          return json(res,200,mutate(actor,req,input,state=>{
            const original=txMatch[1]?state.transactions.find(t=>t.id===decodeURIComponent(txMatch[1])):null;
            if(method!=='POST'&&!original)F.fail('ไม่พบรายการ',404);if(original?.transaction_type==='interest_adjustment')F.fail('รายการปรับดอกเบี้ยแก้หรือลบไม่ได้ ใช้รายการชดเชยที่ตรวจสอบแล้ว');
            if(method==='POST'&&txMatch[1])F.fail('เส้นทางไม่ถูกต้อง',404);
            const contract=state.contracts.find(c=>c.id===(original?.contract_id||input.contract_id));if(!contract)F.fail('ไม่พบสัญญา',404);
            if(method==='POST'&&state.customers.find(c=>c.id===contract.customer_id)?.deletedAt)F.fail('Customer is deleted',409);
            const preview=method==='DELETE'&&input.delete_flow==='automatic'&&input.preview_only===true;
            if(method==='DELETE'&&input.delete_flow==='automatic'&&!preview&&(typeof input.revision_reason!=='string'||!input.revision_reason.trim()||input.revision_reason.length>1000))F.fail('กรุณาระบุเหตุผลการลบไม่เกิน 1,000 ตัวอักษร');
            if(original&&!preview&&!String(input.revision_reason||input.adjustment_reason||'').trim())F.fail('กรุณาระบุเหตุผลแก้ไขหรือลบ');
            const before=F.copy(state.transactions),id=original?.id||store.newTransactionId();let row=null;
            if(input.manage_independently&&input.expected_revision!==state.revision)F.fail('ข้อมูลเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่',409,{code:'STALE_STATE'});
            if(input.manage_independently&&original&&method==='PATCH'){
              if(input.transaction_type!==original.transaction_type)F.fail('แก้ไขข้ามประเภทรายการไม่ได้ กรุณายกเลิกรายการเดิมแล้วบันทึกใหม่');
              if(original.transaction_type==='payment'){if(input.received_amount===undefined)F.fail('กรุณาระบุยอดรับเงินจริง');input.preserve_interest_records=true;delete input.interest_card;delete input.proposed_interest_amount;}
            }
            if(method==='DELETE'&&input.manage_independently&&(original.interest_records||[]).length){row={...original,transaction_type:'interest_adjustment',entry_mode:'interest_anchor',amount:0,interest_amount:0,principal_amount:0,voided_payment:{...F.copy(original),voided_by:actor.id,voided_at:clock(),void_reason:input.revision_reason}};state.transactions=state.transactions.map(t=>t.id===id?row:t);}
            else if(method==='DELETE')state.transactions=state.transactions.filter(t=>t.id!==original.id);
            else{row=F.candidateTransaction({contract,transactions:state.transactions,input,actor,id,now:clock(),original,methods:state.payment_methods});state.transactions=state.transactions.filter(t=>t.id!==id);state.transactions.push(row);}
            if(input.manage_independently&&contract.interest_accounting_mode==='recorded')require('./transaction-management.js').reallocate(contract,state.transactions);
            if(contract.legal_interest_terms)state.transactions=F.attachPrincipalAllocations(contract,state.transactions);
            F.validateBusinessState(state);F.replay(contract,state.transactions);
            if(row)row=state.transactions.find(t=>t.id===id);
            if(input.delete_flow==='automatic'&&method==='DELETE'&&input.manage_independently!==true)F.fail('Automatic deletion requires the managed review workflow');
            const added=input.manage_independently?(reviewManagement(state,contract,before,input,id,{automaticDelete:method==='DELETE',actorId:actor.id}),null):adjustment(state,contract,before,{...input,transaction_date:original?.transaction_date||input.transaction_date},actor,id);
            store.writeState(state);
            if(input.manage_independently)auditManaged(before,state.transactions,actor,String(input.revision_reason));
            if(original&&!input.manage_independently)store.addRevision(original.id,original,row,String(input.revision_reason||input.adjustment_reason),actor.id,clock());
            store.assessment(contract,state.transactions,today(),method==='DELETE'?null:id,actor,clock());store.audit('transaction.'+(method==='DELETE'?'delete':original?'edit':'create'),id,original,row,actor,clock());
            if(added)store.audit('interest.adjustment',added.id,null,added,actor,clock());return {transaction:row,adjustment:added};
          }));
        }
        F.fail('ไม่พบ API',404);
      }
      if(method!=='GET'&&method!=='HEAD')F.fail('ไม่รองรับ Method',405);
      const relative=decodeURIComponent(url.pathname==='/'?'index.html':url.pathname.slice(1));
      if(!publicFiles.has(relative)&&!(relative.startsWith('vendor/')&&!relative.includes('..')&&/\.(js|ttf|txt|md|json)$/.test(relative))&&!/^assets\/brand\/[A-Za-z0-9_.-]+\.(png|svg|webp)$/i.test(relative))F.fail('ไม่พบไฟล์',404);
      const publicFilename=path.resolve(root,relative);if(!publicFilename.startsWith(root+path.sep)||!fs.existsSync(publicFilename)||!fs.statSync(publicFilename).isFile())F.fail('ไม่พบไฟล์',404);
      const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8','.json':'application/json'};
      res.writeHead(200,{'Content-Type':types[path.extname(publicFilename).toLowerCase()],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Content-Security-Policy':`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' blob: data:; connect-src 'self' blob:${supabaseConfig.enabled?' '+supabaseConfig.url:''}; object-src 'none'; frame-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`,'Referrer-Policy':'same-origin'});if(method==='HEAD')res.end();else fs.createReadStream(publicFilename).on('error',()=>res.destroy()).pipe(res);
    }catch(error){if(!res.headersSent)json(res,error.status||400,{error:error.status||error.message&&!/SQLITE|constraint|UNIQUE|CHECK|FOREIGN KEY/i.test(error.message)?error.message:'ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจข้อมูลอ้างอิง',...(error.code?{code:error.code}:{}),...(error.adjustment?{adjustment:error.adjustment}:{})});else res.end();}
  }
  async function createAdmin(username,password){
    if(provider)F.fail('สร้างบัญชีใน Supabase Auth และ Profile ตามคู่มือ ไม่ใช้ init-admin ของ SQLite');
    if(store.db.prepare('SELECT id FROM users LIMIT 1').get())F.fail('มีผู้ใช้แล้ว ใช้ผู้ดูแลเดิมเพื่อเพิ่มบัญชี');if(!/^[a-zA-Z0-9_.-]{3,80}$/.test(username||''))F.fail('ชื่อผู้ใช้ไม่ถูกต้อง');const record=await Auth.passwordRecord(password),id=crypto.randomUUID();
    store.db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(id,username,record.password_hash,record.salt,'admin',0,clock());return id;
  }
  const server=http.createServer(handler);server.requestTimeout=30000;server.headersTimeout=10000;let closed=false;
  return {server,store,createAdmin,ready:()=>provider?provider.health():Promise.resolve(),setOrigin:value=>{expectedOrigin=new URL(value).origin;},close:()=>{if(closed)return Promise.resolve();closed=true;return new Promise(resolve=>{server.close(()=>{if(provider)provider.close();else store.close();resolve();});server.closeAllConnections();});}};
}
module.exports={createApplication};
