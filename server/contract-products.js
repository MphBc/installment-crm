'use strict';
const F=require('./finance.js'),Financial=require('../contract-financial-core.js'),Variants=require('../product-variant-core.js');
const fields=['product_id','price_id','variant_id','sku_snapshot','capacity_snapshot','color_snapshot','brand_snapshot','model_snapshot','product_name','details','price_name_snapshot','base_price_snapshot','sale_price','cost_snapshot','cost_breakdown_snapshot'];
const snapshot=c=>Object.fromEntries(fields.map(key=>[key,c[key]??null]));
function check(store,state,id){
 const contract=state.contracts.find(c=>c.id===id);if(!contract)F.fail('ไม่พบสัญญา',404);
 const history=store.original?.allTransactions||store.db.prepare('SELECT data_json FROM transactions WHERE contract_id=?').all(id).map(r=>JSON.parse(r.data_json));
 const hasHistory=history.some(t=>t.contract_id===id)||!!store.original?.tables?.interest_records?.some(r=>r.contract_id===store.original.tables.contracts.find(c=>c.contract_no===id)?.id);
 const reason=state.customers.find(c=>c.id===contract.customer_id)?.deletedAt?'กรุณากู้คืนลูกค้าก่อนเปลี่ยนสินค้า':hasHistory?'สัญญามีประวัติธุรกรรม ต้องใช้ Contract Revision ซึ่งระบบยังไม่รองรับ':contract.delivered_at||contract.delivery_status==='delivered'?'ส่งมอบเครื่องแล้ว ต้องใช้ Workflow เปลี่ยนเครื่อง':contract.legal_interest_terms?'ต้องทบทวนเงื่อนไขดอกเบี้ยที่อนุมัติก่อนเปลี่ยนสินค้า':'';
 return {allowed:!reason,reason,requires_undelivered_confirmation:true};
}
function apply(store,state,changes,actor,now){
 if(!Array.isArray(changes)||!changes.length||changes.length>state.contracts.length)F.fail('ข้อมูลเปลี่ยนสินค้าไม่ถูกต้อง');
 if(store.original&&store.productChangeSchema!==1)F.fail('กรุณา Review และรัน SQL Contract Product Edit ก่อนใช้งาน',503,{code:'CONTRACT_PRODUCT_SQL_REQUIRED'});
 const seen=new Set();for(const change of changes){
  if(!change||typeof change.contract_id!=='string'||seen.has(change.contract_id))F.fail('สัญญาเปลี่ยนสินค้าซ้ำหรือไม่ถูกต้อง');seen.add(change.contract_id);
  const eligibility=check(store,state,change.contract_id);if(!eligibility.allowed)F.fail(eligibility.reason,409,{code:'CONTRACT_PRODUCT_BLOCKED'});
  if(change.confirm_undelivered!==true||typeof change.reason!=='string'||!change.reason.trim()||change.reason.trim().length>1000)F.fail('กรุณายืนยันว่ายังไม่ส่งมอบเครื่องและระบุเหตุผลเปลี่ยนสินค้า');
  const contract=state.contracts.find(c=>c.id===change.contract_id),product=state.products.find(p=>p.id===change.product_id),price=product?.prices?.find(p=>p.id===change.price_id&&p.active!==false);
  if(!product||product.deletedAt||product.active===false||['sold','cancelled'].includes(product.status)||!price)F.fail('สินค้า/รายการราคาไม่พร้อมใช้งาน');
  if(change.expected_base_price!==price.price)F.fail('รายการราคาเปลี่ยนแล้ว กรุณาเปิดฟอร์มใหม่เพื่อตรวจสอบ',409,{code:'CONTRACT_PRICE_CHANGED'});
  let sale;try{sale=F.Core.cents(change.sale_price);}catch{F.fail('ราคาตามสัญญาต้องเป็นจำนวนเงินไม่เกิน 2 ตำแหน่งทศนิยม');}if(sale<=0)F.fail('ราคาตามสัญญาต้องมากกว่า 0');
  const before=snapshot(contract),cost=Financial.costSnapshot(price),next={product_id:product.id,price_id:price.id,product_name:product.name,details:[product.capacity??product.details,product.color,product.description].filter(Boolean).join(' / '),variant_id:null,sku_snapshot:product.sku||product.id,capacity_snapshot:product.capacity||'',color_snapshot:product.color||'',brand_snapshot:product.brand||'',model_snapshot:product.model||product.name,price_name_snapshot:price.name,base_price_snapshot:price.price,sale_price:sale/100,cost_snapshot:cost.totalCost,cost_breakdown_snapshot:cost.breakdown};
  if(product.variants?.length){try{Object.assign(next,Variants.contractSnapshot(product,price,{variant_id:change.variant_id}));}catch(error){F.fail(error.message);}}
  const beforeFinancial=Financial.calculate(contract,state.transactions),afterFinancial=Financial.calculate({...contract,...next},state.transactions);
  if(afterFinancial.outstandingPrincipal<0)F.fail('ยอดส่งเกินราคาสินค้าใหม่ ต้องจัดการยอดส่วนเกินก่อนบันทึก');
  const revision={version:(contract.product_revisions?.length||0)+1,before,after:snapshot(next),reason:change.reason.trim(),confirmed_undelivered:true,actor_id:actor.id,created_at:now,balance_before:beforeFinancial.outstandingBalance,balance_after:afterFinancial.outstandingBalance};
  Object.assign(contract,next);contract.product_revisions=[...(contract.product_revisions||[]),revision];
  store.audit('contract.product_change',contract.id,{customer_id:contract.customer_id,...before,balance:beforeFinancial.outstandingBalance},{customer_id:contract.customer_id,...revision.after,balance:afterFinancial.outstandingBalance,revision},actor,now);
 }
}
module.exports={fields,snapshot,check,apply};
