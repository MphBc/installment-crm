'use strict';
const {DatabaseSync}=require('node:sqlite'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const F=require('./finance.js');
function openDatabase(filename,{clock=()=>new Date().toISOString(),now=clock()}={}){
  fs.mkdirSync(path.dirname(filename),{recursive:true});const db=new DatabaseSync(filename);
  db.exec('PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA busy_timeout=5000;');db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=2').get()){
    db.exec('BEGIN IMMEDIATE');try{db.exec(fs.readFileSync(path.join(__dirname,'migration-2.sql'),'utf8'));db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');db.close();throw error;}
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=3').get()){
    db.exec('BEGIN IMMEDIATE');try{db.exec(fs.readFileSync(path.join(__dirname,'migration-3.sql'),'utf8'));db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');db.close();throw error;}
  }
  const getSetting=(id,fallback)=>{const row=db.prepare('SELECT data_json FROM settings WHERE id=?').get(id);return row?JSON.parse(row.data_json):fallback;};
  const setSetting=(id,value)=>db.prepare('INSERT INTO settings VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json').run(id,JSON.stringify(value));
  if(!getSetting('policy_initialized',false)&&!db.prepare('SELECT id FROM interest_policies LIMIT 1').get()){
    const p={id:'POLICY-DEFAULT',version:1,status:'disabled',enabled:false,rate:F.Core.config.referenceRate,period:'',day_count:'actual_calendar',basis:'overdue_installment_principal',allocation_order:'',effective_date:now.slice(0,10),approved_by:null,approved_at:null};
    db.prepare('INSERT INTO interest_policies VALUES(?,?,?,?,?,?,?)').run(p.id,null,p.version,p.status,p.effective_date,null,JSON.stringify(p));
  }
  setSetting('policy_initialized',true);
  function state(){
    const rows=table=>db.prepare(`SELECT data_json FROM ${table}`).all().map(row=>JSON.parse(row.data_json));
    const result={revision:getSetting('revision',0),products:rows('products'),customers:rows('customers'),contracts:rows('contracts'),transactions:db.prepare('SELECT data_json FROM transactions WHERE deleted_at IS NULL').all().map(row=>JSON.parse(row.data_json)),policies:db.prepare('SELECT data_json FROM interest_policies WHERE contract_id IS NULL ORDER BY version').all().map(row=>JSON.parse(row.data_json)),payment_methods:getSetting('payment_methods',{transfer:'โอนเงิน',cash:'เงินสด',other:'อื่น ๆ'})};
    const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date(clock()));
    for(const c of result.contracts){const a=F.account(c,result.transactions,date);c.principal_remaining_cents=F.remaining(c,result.transactions);c.interest_outstanding_cents=a.outstanding_cents;c.interest_credit_cents=a.credit_cents;c.interest_policy_errors=a.errors;c.status=c.principal_remaining_cents>0||a.outstanding_cents>0?'active':a.errors.length||a.credit_cents>0?'review_required':'closed';}
    const Override=require('../overdue-override-core.js'),references=new Map();result.overdue_overrides=db.prepare('SELECT * FROM overdue_overrides ORDER BY created_at,id').all().map(o=>{
      if(!references.has(o.contract_id)){const c=result.contracts.find(c=>c.id===o.contract_id);references.set(o.contract_id,Override.references(c,result.transactions));}
      return {...o,relationship_status:o.status==='restored'?'restored':references.get(o.contract_id).get(o.source_transaction_id)?.gap_reference===o.gap_reference?'matched':'needs_review'};
    });return result;
  }
  function writeState(value){
    F.validateBusinessState(value);
    for(const row of value.products)db.prepare('INSERT INTO products VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json').run(row.id,JSON.stringify(row));
    for(const row of value.customers)db.prepare('INSERT INTO customers VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json').run(row.id,JSON.stringify(row));
    for(const row of value.contracts)db.prepare('INSERT INTO contracts VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json').run(row.id,row.customer_id,F.Core.cents(row.sale_price),JSON.stringify(row));
    const ids=new Set(value.transactions.map(t=>t.id));
    for(const row of db.prepare('SELECT id FROM transactions WHERE deleted_at IS NULL').all())if(!ids.has(row.id))db.prepare('UPDATE transactions SET deleted_at=? WHERE id=?').run(new Date().toISOString(),row.id);
    for(const row of value.transactions)db.prepare('INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET transaction_type=excluded.transaction_type,transaction_date=excluded.transaction_date,amount_cents=excluded.amount_cents,principal_cents=excluded.principal_cents,interest_cents=excluded.interest_cents,data_json=excluded.data_json').run(row.id,row.contract_id,row.transaction_type,row.transaction_date,F.Core.cents(row.amount),Math.max(0,F.Core.principalCents(row)),F.Core.cents(row.interest_amount||0),null,JSON.stringify(row));
    setSetting('payment_methods',value.payment_methods||state().payment_methods);setSetting('revision',getSetting('revision',0)+1);
  }
  function atomic(callback){db.exec('BEGIN IMMEDIATE');try{const value=callback();db.exec('COMMIT');return value;}catch(error){db.exec('ROLLBACK');throw error;}}
  function audit(action,id,before,after,actor,now){db.prepare('INSERT INTO audit_events(action,entity_id,before_json,after_json,actor_id,created_at) VALUES(?,?,?,?,?,?)').run(action,id,before==null?null:JSON.stringify(before),after==null?null:JSON.stringify(after),actor.id,now);}
  let lastTransactionTime=0;
  function newTransactionId(){
    const saved=db.prepare('SELECT COALESCE(MAX(CAST(substr(id,4,13) AS INTEGER)),0) AS n FROM transactions WHERE id GLOB \'TXN[0-9]*\'').get().n;
    lastTransactionTime=Math.max(Date.now(),lastTransactionTime+1,saved+1);
    return 'TXN'+String(lastTransactionTime)+'-'+crypto.randomBytes(6).toString('hex');
  }
  function assessment(contract,transactions,asOf,transactionId,actor,now){
    const a=F.account(contract,transactions,asOf);db.prepare('INSERT INTO interest_assessments VALUES(?,?,?,?,?,?,?,?,?,?)').run(crypto.randomUUID(),contract.id,asOf,a.accrued_cents,a.paid_cents,a.waived_cents,JSON.stringify(a.segments),transactionId,actor.id,now);return a;
  }
  return require('./store-repository.js').attach({db,state,writeState,atomic,audit,newTransactionId,assessment,getSetting,setSetting,close:()=>db.close()});
}
module.exports={openDatabase};
