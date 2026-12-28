'use strict';
const crypto=require('node:crypto'),F=require('./finance.js'),Override=require('../overdue-override-core.js');
const clone=F.copy;
class RequestStore{
 constructor(snapshot,actor,clock){
  this.data=clone(snapshot.state);this.original=clone(snapshot);this.actor=actor;this.clock=clock;
  this.variantSchema=snapshot.variantSchema||0;
  this.productChangeSchema=snapshot.productChangeSchema||0;
  this.aux=clone(snapshot.aux||{settings:{},policies:[],revisions:[],assessments:[]});
  this.aux.settings||={};this.aux.policies||=[];this.aux.revisions||=[];this.aux.assessments||=[];
  this.users=clone(snapshot.users||[]);this.audits=clone(snapshot.audits||[]);this.pendingAudit=[];this.requests=[];this.dirty=false;
 }
 state(){
  const result=clone(this.data),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date(this.clock()));
  result.policies=this.aux.policies.filter(p=>!p.contract_id).map(p=>clone(p.model));
  for(const c of result.contracts){const a=F.account(c,result.transactions,date);c.principal_remaining_cents=F.remaining(c,result.transactions);c.interest_outstanding_cents=a.outstanding_cents;c.interest_credit_cents=a.credit_cents;c.interest_policy_errors=a.errors;c.status=c.principal_remaining_cents>0||a.outstanding_cents>0?'active':a.errors.length||a.credit_cents>0?'review_required':'closed';}
  const refs=new Map();result.overdue_overrides=(result.overdue_overrides||[]).map(o=>{if(!refs.has(o.contract_id))refs.set(o.contract_id,Override.references(result.contracts.find(c=>c.id===o.contract_id),result.transactions));return {...o,relationship_status:o.status==='restored'?'restored':refs.get(o.contract_id).get(o.source_transaction_id)?.gap_reference===o.gap_reference?'matched':'needs_review'};});
  return result;
 }
 writeState(value){F.validateBusinessState(value);const revision=this.getSetting('revision',0);this.data=clone({...value,overdue_overrides:this.data.overdue_overrides||[]});this.setSetting('revision',revision+1);this.dirty=true;}
 getSetting(id,fallback){return id==='revision'?this.data.revision??fallback:this.aux.settings[id]??fallback;}
 setSetting(id,value){if(id==='revision')this.data.revision=value;else this.aux.settings[id]=clone(value);this.dirty=true;}
 getUser(id){return this.users.find(u=>u.id===id);}
 getIdempotency(actor,key){const prior=this.original.request;return prior?.actor_id===actor&&prior.request_key===key?{request_hash:prior.request_hash,response_json:JSON.stringify(prior.result)}:null;}
 putIdempotency(actor,key,hash,result,now){this.requests.push({actor,key,hash,result:clone(result),now});this.dirty=true;}
 newTransactionId(){const saved=Math.max(0,...this.data.transactions.map(t=>Number(t.id.match(/^TXN(\d{13})/)?.[1]||0)));RequestStore.lastTransactionTime=Math.max(Date.now(),(RequestStore.lastTransactionTime||0)+1,saved+1);return 'TXN'+RequestStore.lastTransactionTime+'-'+crypto.randomBytes(6).toString('hex');}
 atomic(callback){const saved=clone({data:this.data,aux:this.aux,pendingAudit:this.pendingAudit,requests:this.requests,dirty:this.dirty});try{return callback();}catch(e){Object.assign(this,saved);throw e;}}
 audit(action,id,before,after,actor,now){this.pendingAudit.push({action,entity_key:String(id),before:before==null?null:clone(before),after:after==null?null:clone(after),actor_id:actor.id,actor_name:actor.username,created_at:now});this.dirty=true;}
 addRevision(id,before,after,reason,actor,now){this.aux.revisions.push({transaction_id:id,before_json:JSON.stringify(before),after_json:JSON.stringify(after),reason,actor_id:actor,created_at:now});this.dirty=true;}
 assessment(contract,transactions,asOf,transactionId,actor,now){const a=F.account(contract,transactions,asOf);this.aux.assessments.push({id:crypto.randomUUID(),contract_id:contract.id,as_of:asOf,segments_json:JSON.stringify(a.segments),transaction_id:transactionId,actor_id:actor.id,created_at:now});this.dirty=true;return a;}
 listPolicies(contract){return this.aux.policies.filter(p=>(p.contract_id||null)===(contract||null)).sort((a,b)=>b.model.version-a.model.version).map(p=>({data_json:JSON.stringify(p.model)}));}
 getPolicy(id){const p=this.aux.policies.find(p=>p.model.id===id);return p?{id,contract_id:p.contract_id||null,version:p.model.version,data_json:JSON.stringify(p.model)}:undefined;}
 addPolicy(model,contract){this.aux.policies.push({contract_id:contract||null,model:clone(model)});this.dirty=true;}
 updatePolicy(model){const p=this.aux.policies.find(p=>p.model.id===model.id);if(!p)F.fail('ไม่พบนโยบาย',404);p.model=clone(model);this.dirty=true;}
 deletePolicy(id){this.aux.policies=this.aux.policies.filter(p=>p.model.id!==id);this.dirty=true;}
 referenceReason(id){const contains=v=>v===id||!!v&&typeof v==='object'&&Object.values(v).some(contains);for(const [rows,message] of [[this.data.contracts,'ถูกอ้างอิงในสัญญาแล้ว'],[this.original.allTransactions||this.data.transactions,'ถูกอ้างอิงในธุรกรรมแล้ว'],[this.aux.assessments,'ถูกนำไปคำนวณดอกเบี้ยแล้ว'],[this.aux.revisions,'จำเป็นต่อประวัติแก้ไขธุรกรรม']])if(rows.some(r=>contains(r)||Object.values(r).some(v=>typeof v==='string'&&(()=>{try{return contains(JSON.parse(v));}catch{return false;}})())))return message;return '';}
 getOverride(contract,source){return this.data.overdue_overrides?.find(o=>o.contract_id===contract&&o.source_transaction_id===source);}
 putOverride(row){this.data.overdue_overrides=(this.data.overdue_overrides||[]).filter(o=>!(o.contract_id===row.contract_id&&o.source_transaction_id===row.source_transaction_id));this.data.overdue_overrides.push(clone(row));this.dirty=true;}
 listAudits(before){const sorted=this.audits.slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id.localeCompare(a.id));const index=before?sorted.findIndex(a=>a.id===before):-1;if(before&&index<0)F.fail('Audit cursor no longer exists',400);return sorted.slice(index+1,index+201);}
 close(){}
}
module.exports={RequestStore};
