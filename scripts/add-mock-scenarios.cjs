'use strict';
// Explicit, append-only sample data. Never loaded by the application.
const {createHash}=require('node:crypto'),Core=require('../interest-core.js');
const sampleNote='ข้อมูลทดสอบชุดใหม่ ไม่ใช่การรับเงินจริง';
function makePlan(state,today){
  if(!Core.dateOK(today))throw Error('Invalid mock date');
  const batch='ทดสอบใหม่ '+today,day=n=>Core.dayAfter(today,n);
  const next=(rows,prefix,min=1)=>Math.max(min,...rows.map(r=>Number(String(r.id).replace(new RegExp('^'+prefix),''))||0))+1;
  let customerId=next(state.customers,'',9100),productId=next(state.products,'P',0),contractId=next(state.contracts,'C',0);
  const specs=[
    ['ถึงกำหนดวันนี้',20900,[[-8,200],[-5,500],[-1,500]]],
    ['ขาดส่ง 1 วัน · รอยืนยันดอกเบี้ย',20900,[[-8,200],[-5,500],[-2,500]]],
    ['ขาดส่ง 3 วัน',10900,[[-7,400],[-4,500]]],
    ['ยืนยันดอกเบี้ยแล้ว · รับ 500',20900,[[-8,200],[-5,500],[-2,500]],'fee500'],
    ['ดอกเบี้ยค้างรับ · รับ 100',20900,[[-8,200],[-5,500],[-2,500]],'fee100'],
    ['ขาดส่งแต่ดอกเบี้ย 0',12900,[[-6,400],[-3,500],[0,500]]],
    ['ส่วนลดและยอดผ่อน',10900,[[-6,400],[-1,500]],'discount'],
    ['ปิดยอดด้วยส่วนลด',14900,[[0,14800]],'closed'],
    ['รายสัปดาห์ · ยังไม่ถึงกำหนด',24900,[[-10,500],[-4,500]],'weekly'],
    ['รายเดือน · วันสิ้นเดือน',18900,[],'monthly']
  ];
  const products=[],customers=[],contracts=[],operations=[];
  specs.forEach(([label,sale,receipts,kind],index)=>{
    const name=batch+' · '+String(index+1).padStart(2,'0')+' · '+label;
    const existing=state.customers.find(c=>c.name===name),customer=existing||{id:String(customerId++),name,age:25+index,nationality:'ไทย',phone:'08x-mock-'+String(index+1).padStart(2,'0')};
    let contract=existing&&state.contracts.find(c=>c.customer_id===existing.id);
    if(existing&&!contract)throw Error('Existing mock customer has no contract');
    if(!existing){
      const id='P'+String(productId++).padStart(4,'0'),product={id,name:'สินค้าทดสอบใหม่ '+String(index+1).padStart(2,'0'),brand:'ทดสอบ',model:'ตัวอย่าง '+(index+1),capacity:'256GB',status:'available',prices:[{id:'PR1',name:'ราคาทดสอบ',price:sale,purchasePrice:Math.round(sale*.7),totalCost:Math.round(sale*.7),active:true}]};
      const monthlyStart=day(1-Number(today.slice(8))),lastMonthEnd=Core.dayAfter(monthlyStart,-1);
      contract={id:'C'+String(contractId++).padStart(3,'0'),customer_id:customer.id,product_id:product.id,product_name:product.name,details:product.capacity,price_id:'PR1',price_name_snapshot:'ราคาทดสอบ',base_price_snapshot:sale,sale_price:sale,cost_snapshot:product.prices[0].totalCost,start_date:kind==='monthly'?lastMonthEnd.slice(0,8)+'01':day(-20),frequency:kind==='weekly'?'weekly':kind==='monthly'?'monthly':'daily',due_day:kind==='weekly'?new Date(day(3)+'T00:00:00Z').getUTCDay():kind==='monthly'?31:null,minimum_payment:kind==='weekly'?500:kind==='monthly'?1000:200,installment_type:'ผ่อนปกติ'};
      products.push(product);customers.push(customer);contracts.push(contract);
    }
    const add=(step,input)=>operations.push({key:createHash('sha256').update(batch+'|'+customer.id+'|'+step).digest('hex'),input:{contract_id:contract.id,transaction_date:today,transaction_time:'14:00',note:sampleNote,...input}});
    const payments=kind==='monthly'?[[Core.dayAfter(today.slice(0,8)+'01',-1),1000]]:receipts.map(([offset,amount])=>[day(offset),amount]);
    payments.forEach(([date,amount],n)=>add('payment-'+n,{transaction_type:'payment',principal_amount:amount,interest_amount:0,payment_method:'cash',transaction_date:date,transaction_time:'10:00'}));
    if(kind==='fee500'||kind==='fee100')add('confirmed-interest',{transaction_type:'payment',received_amount:kind==='fee500'?500:100,proposed_interest_amount:246.25,require_interest_confirmation:true,payment_method:'cash',interest_card:{adjusted_days:1,rate:Core.config.referenceRate,base_amount:19700,manual_amount:false,reason:'',receivable_confirmed:true,allocation_order:Core.config.receiptAllocationOrder}});
    if(kind==='discount'||kind==='closed')add('discount',{transaction_type:'discount',amount:kind==='closed'?100:200,note:sampleNote+' · '+(kind==='closed'?'ส่วนลดปิดยอด':'โปรโมชั่นตัวอย่าง')});
  });
  return {batch,products,customers,contracts,operations};
}
async function client({origin,username,password}){
  let cookie='',csrf='';
  async function request(route,input,key){
    const response=await fetch(origin+route,{method:input?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(input?{'X-CSRF-Token':csrf,'Idempotency-Key':key||require('node:crypto').randomUUID()}:{} )},...(input?{body:JSON.stringify(input)}:{})});
    if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
    const result=await response.json();if(!response.ok)throw Error(result.error||'Request failed: '+response.status);if(result.csrf)csrf=result.csrf;return result;
  }
  const login=await request('/api/login',{username,password});if(login.user.role!=='admin')throw Error('Mock scenarios require admin');return {request,state:login.state};
}
async function appendScenarios(api,today){
  const before=(await api.request('/api/state')).state,plan=makePlan(before,today);
  if(before.policies.some(p=>p.status==='active'))throw Error('This mock set requires no global Active policy; existing policies were not changed');
  if(plan.customers.length)await api.request('/api/catalog',{revision:before.revision,products:[...before.products,...plan.products],customers:[...before.customers,...plan.customers],contracts:[...before.contracts,...plan.contracts]});
  for(const operation of plan.operations)await api.request('/api/transactions',operation.input,operation.key);
  const after=(await api.request('/api/state')).state;
  for(const row of before.transactions)if(JSON.stringify(after.transactions.find(t=>t.id===row.id))!==JSON.stringify(row))throw Error('An existing transaction changed; inspect the backup');
  const selected=after.customers.filter(c=>c.name.startsWith(plan.batch+' · '));
  return {batch:plan.batch,addedCustomers:plan.customers.length,totalCustomers:after.customers.length,addedTransactions:after.transactions.length-before.transactions.length,customers:selected.map(c=>({id:c.id,name:c.name,contract:after.contracts.find(k=>k.customer_id===c.id)?.id}))};
}
async function main(){
  if(!process.env.CRM_ADMIN_PASSWORD)throw Error('Set CRM_ADMIN_PASSWORD before adding mock scenarios');
  const api=await client({origin:new URL(process.env.CRM_APP_ORIGIN||'http://127.0.0.1:3000').origin,username:process.env.CRM_ADMIN_USERNAME||'admin',password:process.env.CRM_ADMIN_PASSWORD});
  const result=await appendScenarios(api,new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date()));console.log(JSON.stringify(result,null,2));
}
module.exports={makePlan,appendScenarios,client};
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
