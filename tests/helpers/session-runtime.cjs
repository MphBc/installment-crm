'use strict';
// Simulated Supabase Auth/RPC only. HTTP app, cookies and frontend are real.
const crypto=require('node:crypto'),{SupabaseRuntime}=require('../../server/supabase-runtime.js'),Mapping=require('../../server/supabase-mapping.js'),Policy=require('../../server/session-policy.js');
module.exports=function(){
 let time=Date.now(),active=true,offline=false;const id=crypto.randomUUID(),tokens=new Map(),refresh=new Map(),registry=new Map();
 const clock=()=>new Date(time).toISOString(),ok=data=>({data,error:null}),bad=(code='42501',status=401)=>({data:null,error:{code,status}});
 function session(sid){const access='fixture.'+Buffer.from(JSON.stringify({sub:id,session_id:sid,exp:Math.floor(time/1000)+3600})).toString('base64url')+'.signature',rt=crypto.randomUUID();tokens.set(access,sid);refresh.set(rt,sid);return {access_token:access,refresh_token:rt,expires_at:Math.floor(time/1000)+3600};}
 const profile=()=>({id,display_name:'Member',role:'admin',is_active:active,created_at:clock()});
 const pub={removeAllChannels(){},auth:{async getUser(token){if(offline)return bad('NETWORK',503);return tokens.has(token)?ok({user:{id,email:'member@example.test'}}):bad('invalid');},async signInWithPassword({password}){return password==='fixture-password'?ok({session:session(crypto.randomUUID())}):bad('invalid');},async refreshSession({refresh_token}){if(offline)return bad('NETWORK',503);return refresh.has(refresh_token)?ok({session:session(refresh.get(refresh_token))}):bad('invalid');}}};
 const server={removeAllChannels(){},auth:{admin:{async signOut(token){const sid=tokens.get(token);for(const [rt,s] of refresh)if(s===sid)refresh.delete(rt);return ok({});}}},from(table){return {select(){return this;},eq(key,value){this.value=value;return this;},async maybeSingle(){if(offline)return bad('NETWORK',503);return ok(table==='profiles'?profile():registry.has(this.value)?{value:registry.get(this.value)}:null);}};},async rpc(name,p){
  if(offline)return bad('NETWORK',503);
  if(name==='crm_backend_health')return ok({version:1});
  if(name==='crm_backend_password_state')return ok({ready:true});
  if(name==='crm_backend_session'){
   const key='crm.internal/session/'+p.p_session,prior=registry.get(key),actor={id};if(!active||prior?.revoked||p.p_action!=='register'&&!prior)return bad();
   if(prior&&p.p_action!=='revoke'&&!Policy.valid(prior,actor,time))return bad();
   const started=prior?.started_at||clock(),last=p.p_action==='touch'?clock():prior?.last_activity_at||clock(),expires=new Date(Math.min(Date.parse(started)+7*Policy.DAY,Date.parse(last)+Policy.DAY)).toISOString();
   const value={user_id:id,policy_version:2,started_at:started,last_activity_at:last,expires_at:expires,revoked:p.p_action==='revoke'};
   if(['register','touch','revoke'].includes(p.p_action))registry.set(key,value);return ok({ok:true,policy_version:2});
  }
  if(name==='crm_backend_snapshot'){const tables=Object.fromEntries(Mapping.TABLES.map(t=>[t,[]]));tables.profiles=[profile()];return ok({tables});}
  throw Error('Unexpected test RPC');
 }};
 const env={SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture_only'};
 return {runtime:new SupabaseRuntime(env,{clock,clients:{publicClient:pub,serverClient:server}}),env,clock,advance(ms){time+=ms;},set active(value){active=value;},set offline(value){offline=value;}};
};
