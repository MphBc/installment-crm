'use strict';
const F=require('./finance.js'),equal=require('node:util').isDeepStrictEqual;
const deletionFields=['deletedAt','deletedBy','deleteReason','restoredAt','restoredBy','restoreReason'];
function requireAdmin(store,actor){const user=store.getUser(actor?.id);if(!user||user.disabled||user.role!=='admin')F.fail('เฉพาะ Admin เท่านั้นที่ลบลูกค้าได้',403);}
function inspect(store,state,id){
 const customer=state.customers.find(c=>c.id===id);if(!customer)F.fail('ไม่พบลูกค้า',404);
 const related=state.contracts.filter(c=>c.customer_id===id),ids=new Set(related.map(c=>c.id));
 const active=related.filter(c=>!['closed','cancelled','void'].includes(c.status)).length;
 // Include voided/deleted receipts and noncash audit anchors, never only the visible ledger.
 const history=store.original?store.original.allTransactions.filter(t=>ids.has(t.contract_id)).length:related.reduce((n,c)=>n+Number(store.db.prepare('SELECT count(*) AS n FROM transactions WHERE contract_id=?').get(c.id).n),0);
 const reason=customer.deletedAt?'ลูกค้าถูกลบแล้ว':'';
 const balance=related.reduce((sum,c)=>{const account=F.account(c,state.transactions,new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date()));return sum+F.remaining(c,state.transactions)+account.outstanding_cents;},0);
 return {can_delete:!reason,reason,customer_id:id,customer_name:customer.name,contracts:related.length,active_contracts:active,financial_records:history,outstanding_balance:balance/100};
}
function restore(store,state,input,actor,now){
 requireAdmin(store,actor);if(!input||typeof input.customer_id!=='string'||typeof input.reason!=='string'||!input.reason.trim()||input.reason.trim().length>1000)F.fail('กรุณาระบุเหตุผลการกู้คืน ไม่เกิน 1,000 ตัวอักษร');
 const customer=state.customers.find(c=>c.id===input.customer_id);if(!customer)F.fail('ไม่พบลูกค้า',404);if(!customer.deletedAt)F.fail('ลูกค้าไม่ได้อยู่ในรายการที่ลบ',409);
 const before=F.copy(customer);Object.assign(customer,{deletedAt:null,deletedBy:null,deleteReason:null,restoredAt:now,restoredBy:actor.id,restoreReason:input.reason.trim()});
 store.writeState(state);store.audit('customer.restore',customer.id,before,customer,actor,now);return {ok:true,restored_customer_id:customer.id};
}
function remove(store,state,input,actor,now){
 requireAdmin(store,actor);if(!input||typeof input.customer_id!=='string'||typeof input.reason!=='string'||!input.reason.trim()||input.reason.trim().length>1000)F.fail('กรุณาระบุเหตุผลการลบ ไม่เกิน 1,000 ตัวอักษร');
 const check=inspect(store,state,input.customer_id);if(!check.can_delete)F.fail(check.reason,409,{code:'CUSTOMER_DELETE_BLOCKED'});
 const customer=state.customers.find(c=>c.id===input.customer_id),before=F.copy(customer);
 Object.assign(customer,{deletedAt:now,deletedBy:actor.id,deleteReason:input.reason.trim()});
 store.writeState(state);store.audit('customer.soft_delete',customer.id,before,customer,actor,now);return {ok:true,deleted_customer_id:customer.id};
}
function guardChanges(before,after){
 for(const row of after){const old=before.find(c=>c.id===row.id);if(deletionFields.some(k=>(row[k]??null)!==(old?.[k]??null)))F.fail('สถานะลบลูกค้าเปลี่ยนได้ผ่านคำสั่งลบของ Admin เท่านั้น',403);
  if(old?.deletedAt&&!equal(old,row))F.fail('ไม่สามารถแก้ไขลูกค้าที่ถูกลบแล้ว',409);
 }
}
module.exports={requireAdmin,inspect,remove,restore,guardChanges};
