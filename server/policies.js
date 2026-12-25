'use strict';
const Core=require('../policy-settings-core.js');
function referenceReason(db,id){
  if(typeof db.referenceReason==='function')return db.referenceReason(id);
  const sources=[['contracts','data_json','ถูกอ้างอิงในสัญญาแล้ว'],['transactions','data_json','ถูกอ้างอิงในธุรกรรมแล้ว'],['interest_assessments','segments_json','ถูกนำไปคำนวณดอกเบี้ยแล้ว'],['transaction_revisions','before_json','จำเป็นต่อประวัติแก้ไขธุรกรรม'],['transaction_revisions','after_json','จำเป็นต่อประวัติแก้ไขธุรกรรม']];
  for(const [table,column,reason] of sources)if(db.prepare(`SELECT 1 FROM ${table},json_tree(${table}.${column}) AS j WHERE j.type='text' AND j.value=? LIMIT 1`).get(id))return reason;
  return '';
}
function currentPolicy(history,date){return history.filter(p=>p.effective_date<=date).sort((a,b)=>a.effective_date.localeCompare(b.effective_date)||a.version-b.version).at(-1);}
function history(store,contractId,date){
  return (store.listPolicies?store.listPolicies(contractId):store.db.prepare('SELECT data_json FROM interest_policies WHERE contract_id IS ? ORDER BY version DESC').all(contractId||null)).map(row=>JSON.parse(row.data_json)).map((p,index,list)=>{
    const reason=referenceReason(typeof store.referenceReason==='function'?store:store.db,p.id),current=currentPolicy(list,date),inUse=current?.id===p.id&&p.status!=='disabled';
    return {...p,referenced:!!reason,can_edit:!reason,can_delete:!reason&&!inUse,lock_reason:reason||(inUse?'กำลังใช้งาน กรุณาปิดหรือเปลี่ยนนโยบายก่อนลบ':''),duplicate_of:list.find(other=>other.id!==p.id&&other.version<p.version&&Core.equal(p,other))?.id||null};
  });
}
module.exports={...Core,referenceReason,currentPolicy,history};
