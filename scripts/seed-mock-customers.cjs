'use strict';
// Explicit sample import only. Never runs during application startup.
const {randomUUID}=require('node:crypto');
const F=require('../server/finance.js');
function makeMockState(today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date())){
  const day=offset=>F.Core.dayAfter(today,offset);
  const models=[['iPhone 16 Pro','256GB',49900,39000],['iPad Gen11','128GB / WiFi',18900,14000],['iPhone 14','128GB',20900,16000],['Samsung Galaxy A56','256GB',15900,12000],['OPPO Reno13','256GB',16900,13000]];
  const products=models.map(([name,capacity,price,cost],i)=>({id:'P'+String(i+1).padStart(4,'0'),name,model:name,brand:i<3?'Apple':i===3?'Samsung':'OPPO',capacity,color:'สีตัวอย่าง',status:'available',purchasePrice:cost,shippingCost:0,otherCost:0,supplierDiscount:0,totalCost:cost,salePrice:price,prices:[{id:'PR'+String(i+1).padStart(3,'0'),name:'ราคาทดสอบ',price,purchasePrice:cost,shippingCost:0,otherCost:0,supplierDiscount:0,totalCost:cost,active:true,effective_date:day(-90)}]}));
  const aliases=['สมชาย','วิภา','ธนา','มาลี','กิตติ','อรทัย','ปรีชา','นิดา','วรพล','สุดา'];
  const customers=aliases.map((name,i)=>({id:String(9001+i),name:`ลูกค้าทดสอบ ${String(i+1).padStart(2,'0')} · ${name}`,age:25+i,nationality:'ไทย',phone:'08x-xxx-'+String(i+1).padStart(4,'0')}));
  const contracts=[],transactions=[];
  for(let i=0;i<10;i++){
    const product=products[i%products.length],price=product.prices[0],frequency=i===7?'weekly':i===8?'monthly':'daily';
    const dueDate=day(i===7?3:7),dueDay=frequency==='daily'?null:frequency==='weekly'?new Date(dueDate+'T00:00:00Z').getUTCDay():Number(dueDate.slice(8));
    const contract={id:'C'+String(i+1).padStart(3,'0'),customer_id:customers[i].id,product_id:product.id,product_name:product.name,details:product.capacity,price_id:price.id,price_name_snapshot:price.name,base_price_snapshot:price.price,sale_price:price.price,cost_snapshot:price.totalCost,start_date:day(i===8?-1:-70-i),frequency,due_day:dueDay,minimum_payment:frequency==='monthly'?1000:frequency==='weekly'?500:200,installment_type:'ผ่อนปกติ',interest_policy_history:[],status:'active'};
    contracts.push(contract);
    const lastOffset=i<4?[-2,-6,-19,-49][i]:-1;
    const receipt=(offset,amount,time='10:00',type='payment')=>transactions.push({id:'MOCK-'+String(i+1).padStart(2,'0')+'-'+String(transactions.length+1).padStart(3,'0'),contract_id:contract.id,customer_id:contract.customer_id,transaction_type:type,transaction_date:day(offset),transaction_time:time,amount,interest_amount:0,payment_method:type==='payment'?'cash':null,channel:type==='payment'?'เงินสด':'',note:type==='discount'?'ส่วนลดทดสอบ ไม่ใช่รายการจริง':'ข้อมูลทดสอบ ไม่ใช่การรับเงินจริง',installment_count:type==='payment'?1:0});
    if(i===9){receipt(-1,price.price-500);receipt(-1,500,'10:05','discount');}
    else if(i!==8){receipt(-65-i,200);receipt(-60-i,i%2?300:500);receipt(lastOffset,i%3===0?500:200);if(i===2)receipt(lastOffset,200,'10:05','discount');}
    F.replay(contract,transactions);
  }
  const state={products,customers,contracts,transactions,payment_methods:{cash:'เงินสด',transfer:'โอนเงิน'}};
  F.validateBusinessState(state);return state;
}
async function seed(){
  const origin=new URL(process.env.CRM_APP_ORIGIN||'http://127.0.0.1:3000').origin;
  const password=process.env.CRM_ADMIN_PASSWORD;if(!password)throw Error('Set CRM_ADMIN_PASSWORD before importing mock data');
  const login=await fetch(origin+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:process.env.CRM_ADMIN_USERNAME||'admin',password})});
  if(!login.ok)throw Error('Login failed: '+login.status);
  const session=await login.json(),cookie=login.headers.get('set-cookie').split(';')[0];
  if(['customers','contracts','transactions','products'].some(key=>session.state[key].length))throw Error('Mock import requires empty business data; existing records were not changed');
  const state=makeMockState();
  const imported=await fetch(origin+'/api/import',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,'X-CSRF-Token':session.csrf,'Idempotency-Key':randomUUID()},body:JSON.stringify({state})});
  const result=await imported.json();if(!imported.ok)throw Error(result.error||'Import failed');
  const final=await(await fetch(origin+'/api/state',{headers:{Cookie:cookie}})).json();
  console.log(JSON.stringify({customers:final.state.customers.length,contracts:final.state.contracts.length,transactions:final.state.transactions.length,products:final.state.products.length}));
}
module.exports={makeMockState};
if(require.main===module)seed().catch(error=>{console.error(error.message);process.exitCode=1;});
