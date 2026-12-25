(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CustomerCodeCore=api;})(globalThis,function(){
 'use strict';
 const key='customer_code_running',limit=10n**30n-1n;
 function normalize(value){if(typeof value==='number'&&(!Number.isSafeInteger(value)||value<0))throw Error('รหัสลูกค้าต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป');const text=String(value??'').trim();if(!/^\d{1,30}$/.test(text))throw Error('กรอกรหัสลูกค้าเป็นจำนวนเต็ม 0 ขึ้นไป ไม่เกิน 30 หลัก');return BigInt(text).toString();}
 function increment(value){const next=BigInt(normalize(value))+1n;if(next>limit)throw Error('รหัสลูกค้าเกินขอบเขต 30 หลัก');return String(next);}
 function pointer(stored,customers=[]){if(stored!==null&&stored!==undefined)return normalize(stored);let max=-1n;for(const c of customers){const value=BigInt(normalize(c.id));if(value>max)max=value;}if(max===limit)throw Error('รหัสลูกค้าเกินขอบเขต 30 หลัก');return String(max+1n);}
 function available(start,customers=[]){const used=new Set(customers.map(c=>normalize(c.id)));let id=normalize(start);while(used.has(id))id=increment(id);return id;}
 function config(stored,customers=[]){const next=pointer(stored,customers);return {next,suggested:available(next,customers),configured:stored!==null&&stored!==undefined};}
 return {key,normalize,increment,pointer,available,config};
});
