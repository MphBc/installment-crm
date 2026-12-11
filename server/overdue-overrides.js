'use strict';
const crypto=require('node:crypto'),Core=require('../overdue-override-core.js'),F=require('./finance.js');
function update(store,state,contractId,sourceId,input,actor,now,method){
  if(input.expected_revision!==state.revision)F.fail('ข้อมูลเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่ก่อนแก้ไข',409,{code:'STALE_STATE'});
  const contract=state.contracts.find(c=>c.id===contractId);if(!contract)F.fail('ไม่พบสัญญา',404);
  const old=store.db.prepare('SELECT * FROM overdue_overrides WHERE contract_id=? AND source_transaction_id=?').get(contractId,sourceId)||null;
  const action=method==='DELETE'?'void':input.action_type;if(!['edit','waive','void','restore'].includes(action))F.fail('ประเภทการปรับขาดส่งไม่ถูกต้อง');
  const reason=typeof input.reason==='string'?input.reason.trim():'';if(!reason||reason.length>1000)F.fail('กรุณาระบุเหตุผลไม่เกิน 1,000 ตัวอักษร');
  const raw=Core.references(contract,state.transactions).get(sourceId);
  if(action==='restore'&&!old)F.fail('ไม่พบรายการปรับขาดส่ง',404);
  if(action!=='restore'&&(!raw||input.expected_gap_reference!==raw.gap_reference))F.fail('ช่วงขาดส่งเปลี่ยนแปลงแล้ว กรุณาเปิดรายการใหม่เพื่อตรวจสอบ',409,{code:'GAP_CHANGED'});
  const days=action==='edit'?input.adjusted_days:0,periods=action==='edit'?(contract.frequency==='daily'?days:input.adjusted_periods):0;
  if(action==='edit'&&(!Number.isSafeInteger(days)||days<0||days>1000000||!Number.isSafeInteger(periods)||periods<0||periods>1000000))F.fail('วันและงวดต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 1,000,000');
  const row=action==='restore'?{...old,status:'restored',reason,updated_at:now,updated_by:actor.id}:{id:old?.id||crypto.randomUUID(),contract_id:contractId,source_transaction_id:sourceId,gap_reference:raw.gap_reference,period_start:raw.period_start,period_end:raw.period_end,original_days:raw.original_days,original_periods:raw.original_periods,adjusted_days:days,adjusted_periods:periods,action_type:action,status:'active',reason,created_at:old?.created_at||now,updated_at:now,updated_by:actor.id};
  const keys=['id','contract_id','source_transaction_id','gap_reference','period_start','period_end','original_days','original_periods','adjusted_days','adjusted_periods','action_type','status','reason','created_at','updated_at','updated_by'];
  store.db.prepare(`INSERT INTO overdue_overrides (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')}) ON CONFLICT(contract_id,source_transaction_id) DO UPDATE SET ${keys.filter(k=>!['id','contract_id','source_transaction_id','created_at'].includes(k)).map(k=>k+'=excluded.'+k).join(',')}`).run(...keys.map(k=>row[k]));
  store.setSetting('revision',state.revision+1);store.audit('overdue.'+action,row.id,old,row,actor,now);
  const related=state.transactions.filter(t=>t.contract_id===contractId).flatMap(t=>(t.interest_records||[]).filter(r=>t.id===sourceId||raw?.period_start&&r.period_start===raw.period_start).map(r=>({transaction_id:t.id,record_id:r.id,amount:r.amount_cents/100})));
  return {override:row,related_interest:related};
}
module.exports={update};
