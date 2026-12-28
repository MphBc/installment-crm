'use strict';
const crypto=require('node:crypto'),assert=require('node:assert/strict');
function fakeProvider(){
 const rows=new Map(),objects=new Map(),audits=[],profiles=new Map([['admin',{id:crypto.randomUUID(),role:'admin'}],['cashier',{id:crypto.randomUUID(),role:'cashier'}],['viewer',{id:crypto.randomUUID(),role:'viewer'}]]),customer=crypto.randomUUID();let uploads=0,failFinish=false,failRemove=false;
 const error=code=>({error:{code}});
 const provider={store:{},context:()=>null,flush:async()=>null,close(){},serverClient:{supabaseUrl:'https://storage.invalid',storage:{from:bucket=>({
  async upload(path,bytes){uploads++;if(objects.has(path))return {error:{statusCode:409}};objects.set(path,Buffer.from(bytes));return {data:{path}};},
  async download(path){return objects.has(path)?{data:new Blob([objects.get(path)])}:{error:{statusCode:404}};},
  async remove(paths){if(failRemove)return {error:{statusCode:503}};paths.forEach(p=>objects.delete(p));return {data:[]};},
  async createSignedUrl(path){return {data:{signedUrl:'https://storage.invalid/storage/v1/object/sign/'+bucket+'/'+path+'?token=private-test-only'}};}
 })},async rpc(name,p){
  assert.equal(name,'crm_backend_attachment');const role=[...profiles.values()].find(x=>x.id===p.p_actor)?.role;if(!role)return error('42501');if(!['0','1'].includes(p.p_customer_code))return error('P0002');const {p_action:a,p_id:id,p_data:d}=p,row=rows.get(id);
  if(row&&row.customer_code!==p.p_customer_code)return error('P0002');if(['reserve','upload','finish','release'].includes(a)&&role==='viewer'||['edit','delete','delete_complete'].includes(a)&&role!=='admin')return error('42501');
  const active=[...rows.values()].filter(r=>r.customer_code===p.p_customer_code&&r.storage_state==='ready');
  if(a==='count')return {data:{count:active.length}};if(a==='list')return {data:{count:active.length,items:[...rows.values()].filter(r=>r.customer_code===p.p_customer_code&&['ready','deleting'].includes(r.storage_state)).slice(p.p_offset,p.p_offset+20),has_more:false}};
  if(a==='reserve'){if(row){if(row.created_by!==p.p_actor||row.sha256!==d.sha256||row.deleted_at)return error('23505');return {data:row};}const next={...d,id,customer_code:p.p_customer_code,customer_id:customer,storage_path:'customers/'+customer+'/'+id+'.'+d.extension,created_by:p.p_actor,created_at:new Date().toISOString(),updated_at:new Date().toISOString(),storage_state:'pending'};rows.set(id,next);return {data:next};}
  if(!row)return error('P0002');
  if(a==='upload'){if(row.lease)return error('40001');row.lease=d.lease_token;return {data:{...row}};}
  if(a==='release'){if(row.lease===d.lease_token)delete row.lease;return {data:row};}
  if(a==='finish'){if(failFinish){failFinish=false;return error('unavailable');}if(!objects.has(row.storage_path))return error('22023');if(row.storage_state!=='ready'){row.storage_state='ready';audits.push('upload');}return {data:row};}
  if(a==='get')return row.storage_state==='ready'?{data:row}:error('P0002');
  if(a==='edit'){if(row.updated_at!==d.expected_updated_at)return error('40001');Object.assign(row,d,{updated_at:new Date(Date.now()+1000).toISOString()});audits.push('edit');return {data:row};}
  if(a==='delete'){if(!row.deleted_at){row.deleted_at=new Date().toISOString();row.storage_state='deleting';audits.push('delete');}return {data:row};}
  if(a==='delete_complete'){if(objects.has(row.storage_path))return error('22023');row.storage_state='deleted';return {data:row};}throw Error('Unexpected RPC');
 }},auth:{async verify(token){const actor=profiles.get(token);if(!actor||actor.disabled)throw Object.assign(Error('Denied'),{status:401});return {...actor,accessToken:token,sessionId:crypto.randomUUID(),csrf_hash:require('../server/auth.js').hash('csrf')};}}};
 return {provider,rows,objects,audits,profiles,get uploads(){return uploads;},failNextFinish(){failFinish=true;},failStorageDelete(value){failRemove=value;}};
}
module.exports={fakeProvider};
