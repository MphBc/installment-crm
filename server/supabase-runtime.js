'use strict';
const {AsyncLocalStorage}=require('node:async_hooks'),crypto=require('node:crypto');
const Config=require('../supabase-config.js'),Auth=require('./auth.js'),F=require('./finance.js');
const Mapping=require('./supabase-mapping.js'),{RequestStore}=require('./request-store.js'),{SupabaseAuth,result}=require('./supabase-auth.js');
class SupabaseRuntime{
 constructor(env,{clock=()=>new Date().toISOString(),clients}={}){
  const missing=['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY',...(!clients?['SUPABASE_SECRET_KEY']:[])].filter(name=>!String(env[name]||'').trim());
  if(missing.length)throw Error('Supabase startup missing environment variables: '+missing.join(', ')+'; no SQLite fallback');
  const config=Config.resolve(env);if(!config.enabled)throw Error('Supabase configuration required; no SQLite fallback');
  const secret=env.SUPABASE_SECRET_KEY;
  if(!clients&&(!secret||!(secret.startsWith('sb_secret_')||secret.split('.').length===3)))throw Error('SUPABASE_SECRET_KEY is required on the backend only');
  if(!clients&&secret&&!secret.startsWith('sb_secret_')){let role;try{role=JSON.parse(Buffer.from(secret.split('.')[1],'base64url').toString('utf8')).role;}catch{}if(role!=='service_role')throw Error('Legacy server credential must be service_role, never an anon or user token');}
  if(env.NODE_ENV==='production'&&env.CRM_SUPABASE_RPC_REVIEWED!=='true')throw Error('Review and verify the separate Supabase RPC SQL in staging, then set CRM_SUPABASE_RPC_REVIEWED=true before production startup');
  const timeoutFetch=(input,init={})=>fetch(input,{...init,signal:init.signal?AbortSignal.any([init.signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)});
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:timeoutFetch}};
  const sdk=clients?null:require('@supabase/supabase-js');
  this.publicClient=clients?.publicClient||sdk.createClient(config.url,config.publishableKey,options);
  this.serverClient=clients?.serverClient||sdk.createClient(config.url,secret,options);this.clock=clock;
  this.auth=new SupabaseAuth(this.publicClient,this.serverClient,{clock,invitation:require('./invitation-config.js').resolve(env)});this.scope=new AsyncLocalStorage();
  this.store=new Proxy({}, {get:(_,key)=>{const current=this.context()?.store;if(!current)throw Error('Supabase store requires an isolated authenticated request');const value=current[key];return typeof value==='function'?value.bind(current):value;}});
 }
 context(){return this.scope.getStore();}
 async snapshot(actor,key=null){return result(this.serverClient.rpc('crm_backend_snapshot',{p_actor:actor.id,p_session:actor.sessionId,p_request_key:key}));}
 async run(actor,req,callback){
  const snapshot=Mapping.decode(await this.snapshot(actor,req.headers['idempotency-key']||null)),store=new RequestStore(snapshot,actor,this.clock),current=store.getUser(actor.id);
  if(!current||current.disabled||!Auth.has(current,'read'))F.fail('บัญชีไม่มีสิทธิ์ใช้งาน',403);actor.role=current.role;
  return this.scope.run({actor,store,method:req.method,path:req.url,flushed:false},callback);
 }
 async flush(){
  const context=this.context();if(!context||context.flushed||!context.store.dirty)return null;
  const {actor,store}=context,request=store.requests.at(-1),key=request?.key||crypto.randomUUID();
  if(!store.pendingAudit.length)store.audit('request.noop',context.path,null,{idempotent:true},actor,this.clock());
  const changes=Mapping.encode(store,{actor,key,now:this.clock(),reason:context.input?.revision_reason||context.input?.adjustment_reason||context.input?.reason||'Reviewed server operation'});
  const committed=await result(this.serverClient.rpc('crm_backend_commit',{p_actor:actor.id,p_session:actor.sessionId,p_expected_revision:store.original.state.revision,p_key:key,p_request_hash:request?.hash||Auth.hash(context.method+' '+context.path+' '+key),p_operation:context.method+' '+context.path,p_changes:changes,p_result:request?.result||{ok:true}}));
  context.flushed=true;
  if(!committed.replayed&&Number.isSafeInteger(committed.revision))store.data.revision=committed.revision;
  if(committed.replayed){const fresh=Mapping.decode(await this.snapshot(actor));context.store=new RequestStore(fresh,actor,this.clock);}
  return committed;
 }
 async health(){const status=await result(this.serverClient.rpc('crm_backend_health',{}));if(status?.version!==1)throw Object.assign(Error('Supabase backend RPC version mismatch'),{status:503});return {service:'installment-crm',persistent:true,storageProvider:'supabase',database:'ok',authProvider:'supabase',rpcVersion:status.version,supabase:{configured:true,crudEnabled:true}};}
 close(){this.publicClient.removeAllChannels?.();this.serverClient.removeAllChannels?.();}
}
module.exports={SupabaseRuntime};
