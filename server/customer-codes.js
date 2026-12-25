'use strict';
const Code=require('../customer-code-core.js'),F=require('./finance.js');
function configuration(store,state){return Code.config(store.getSetting(Code.key,null),state.customers);}
function allocate(store,state,input,actor,now){
 const request=input.customer_code_request;if(request==null){
  if(Array.isArray(input.customers)&&input.customers.some(c=>!state.customers.some(old=>old.id===c.id))&&store.getSetting(Code.key,null)==null)store.setSetting(Code.key,Code.pointer(null,state.customers));
  return null;
 }
 if(!request||!['suggested','manual'].includes(request.mode)||!Array.isArray(input.customers)||!Number.isSafeInteger(request.customer_index)||request.customer_index!==input.customers.length-1)F.fail('คำขอจัดสรรรหัสลูกค้าไม่ถูกต้อง');
 const raw=input.customers[request.customer_index],requested=Code.normalize(raw?.id),before=Code.pointer(store.getSetting(Code.key,null),state.customers),assigned=Code.available(request.mode==='suggested'?before:requested,state.customers);
 const existing=input.customers.slice(0,request.customer_index);if(existing.length!==state.customers.length||state.customers.some(c=>!existing.some(item=>item.id===c.id)))F.fail('ข้อมูลลูกค้าเปลี่ยนแปลง กรุณาโหลดใหม่',409,{code:'STALE_STATE'});
 raw.id=assigned;
 const newContracts=(input.contracts||[]).filter(c=>!state.contracts.some(old=>old.id===c.id)&&c.customer_id===requested);
 if(newContracts.length>1)F.fail('รหัสลูกค้าหนึ่งรหัสมีสัญญาได้สูงสุดหนึ่งรายการ รวมสัญญาที่ปิดยอดแล้ว');
 for(const c of input.contracts||[]){if(!state.contracts.some(old=>old.id===c.id)&&c.customer_id===requested){c.customer_id=assigned;for(const snapshot of Object.values(c.document_versions||{}))if(snapshot.variables){snapshot.variables['customer.code']=assigned;snapshot.variables['contract.code']=c.id;}}}
 const next=request.mode==='suggested'?Code.increment(assigned):before;
 store.setSetting(Code.key,next);store.audit('customer_code.allocate',assigned,null,{requested,assigned,mode:request.mode,before,next},actor,now);
 return assigned;
}
module.exports={Code,configuration,allocate};
