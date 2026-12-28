(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ProductVariantCore=factory();})(globalThis,function(){
 'use strict';
 const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
 const text=value=>{if(typeof value!=='string'||value.trim().length>100)throw Error('ความจุและสีต้องเป็นข้อความไม่เกิน 100 ตัวอักษร');return value.trim().normalize('NFC');};
 const folded=value=>text(value).toLowerCase(),key=(capacity,color)=>JSON.stringify([folded(capacity),folded(color)]);
 const unique=values=>{const seen=new Set();return values.map(text).filter(value=>value&&!seen.has(folded(value))&&seen.add(folded(value)));};
 const usable=product=>!!product&&!product.deletedAt&&product.active!==false&&!['sold','cancelled'].includes(product.status);
 const activeVariants=product=>(product?.variants||[]).filter(v=>v.active!==false);
 const details=(product,variant)=>[variant?.capacity??product?.capacity,variant?.color??product?.color,product?.description].filter(Boolean).join(' / ');
 const label=variant=>[variant.capacity,variant.color].filter(Boolean).join(' / ')||'ตัวเลือกมาตรฐาน';
 function combinations(capacities,colors,previous=[],options={}){
  let a=unique(capacities),b=unique(colors);if(!a.length&&options.noCapacity)a=[''];if(!b.length&&options.noColor)b=[''];
  const old=new Map(previous.map(v=>[key(v.capacity,v.color),v])),selected=new Set(),result=[];
  for(const capacity of a)for(const color of b){const k=key(capacity,color),existing=old.get(k);selected.add(k);result.push(existing?{...existing}:{id:crypto.randomUUID(),sku:'',sequence:0,capacity,color,active:true});}
  for(const variant of previous)if(!selected.has(key(variant.capacity,variant.color)))result.push({...variant,active:false});return result;
 }
 function normalize(product,previous=null){
  const variants=product.variants;if(!Array.isArray(variants)||!variants.length)throw Error('กรุณาเลือกความจุและสีให้ครบ หรือระบุว่าสินค้านี้ไม่มีตัวเลือกดังกล่าว');
  const old=new Map((previous?.variants||[]).map(v=>[v.id,v])),ids=new Set(),pairs=new Set();let sequence=Math.max(previous?.variant_sequence||0,...[...old.values()].map(v=>Number(v.sequence)||0));
  const flags={noCapacity:product.variant_options?.noCapacity===true,noColor:product.variant_options?.noColor===true},normalized=[];
  for(const source of variants){if(source.active!==undefined&&typeof source.active!=='boolean')throw Error('สถานะตัวเลือกสินค้าต้องเป็นค่าจริงหรือเท็จ');const v={id:typeof source.id==='string'?source.id.toLowerCase():source.id,sku:source.sku,sequence:source.sequence,capacity:text(source.capacity),color:text(source.color),active:source.active!==false};
   if(!uuid(v.id)||ids.has(v.id)||pairs.has(key(v.capacity,v.color)))throw Error('ตัวเลือกสินค้าหรือ UUID ซ้ำกัน');ids.add(v.id);pairs.add(key(v.capacity,v.color));
   if(v.active&&(!v.capacity&&!flags.noCapacity||!v.color&&!flags.noColor))throw Error('กรุณาระบุความจุและสีของตัวเลือกที่ใช้งาน');
   const before=old.get(v.id);if(before){if(key(before.capacity,before.color)!==key(v.capacity,v.color)||before.sku!==v.sku||before.sequence!==v.sequence)throw Error('ห้ามเปลี่ยน SKU หรือความจุ/สีของตัวเลือกที่บันทึกแล้ว');v.capacity=before.capacity;v.color=before.color;v.sku=before.sku;v.sequence=before.sequence;}
   else{v.sequence=++sequence;v.sku=product.id+'-'+String(sequence).padStart(2,'0');}normalized.push(v);
  }
  for(const before of old.values())if(!ids.has(before.id)){if(pairs.has(key(before.capacity,before.color)))throw Error('ตัวเลือกเดิมต้องใช้ UUID และ SKU เดิม');normalized.push({...before,active:false});}
  const byId=new Map(normalized.map(v=>[v.id,v])),oldPrices=new Map((previous?.prices||[]).map(p=>[p.id,p]));
  const prices=(product.prices||[]).map(p=>{const variant=p.variant_id||normalized.length===1&&normalized[0].id;if(!byId.has(variant))throw Error('กรุณาเลือกตัวเลือกสินค้าให้กับทุกราคา');if(oldPrices.get(p.id)?.variant_id&&oldPrices.get(p.id).variant_id!==variant)throw Error('ห้ามย้ายรายการราคาที่บันทึกแล้วไปยัง SKU อื่น');return {...p,variant_id:variant};});
  return {...product,variants:normalized,variant_sequence:sequence,variant_options:flags,prices};
 }
 function validateCatalog(products){const ids=new Set(),skus=new Set();for(const p of products)for(const v of p.variants||[]){if(!uuid(v.id)||ids.has(v.id)||typeof v.sku!=='string'||skus.has(v.sku.toLowerCase())||!Number.isSafeInteger(v.sequence)||v.sequence<1||v.sku!==p.id+'-'+String(v.sequence).padStart(2,'0'))throw Error('SKU หรือ UUID ไม่ถูกต้องหรือซ้ำกัน');ids.add(v.id);skus.add(v.sku.toLowerCase());}return true;}
 function prices(product,variantId=null){if(!usable(product))return [];const variants=new Map(activeVariants(product).map(v=>[v.id,v]));return (product.prices||[]).filter(p=>p.active&&Number.isFinite(p.price)&&p.price>0&&(!product.variants?.length||variants.has(p.variant_id))&&(!variantId||p.variant_id===variantId));}
 function contractSnapshot(product,price,requested={}){
  const variant=product.variants?.find(v=>v.id===price.variant_id);if(!variant||!usable(product)||variant.active===false||!price.active)throw Error('สินค้า ตัวเลือกสินค้า หรือราคาไม่พร้อมเปิดสัญญา');
  if(requested.variant_id&&requested.variant_id!==variant.id||requested.sku_snapshot&&requested.sku_snapshot!==variant.sku)throw Error('SKU ของสัญญาไม่ตรงกับรายการราคาที่เลือก');
  return {variant_id:variant.id,sku_snapshot:variant.sku,capacity_snapshot:variant.capacity,color_snapshot:variant.color,brand_snapshot:product.brand||'',model_snapshot:product.model||product.name,product_name:product.name,details:details(product,variant)};
 }
 return {uuid,text,folded,key,unique,usable,activeVariants,details,label,combinations,normalize,validateCatalog,prices,contractSnapshot};
});
