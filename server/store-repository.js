'use strict';
// Data access only; the existing domain controller and finance cores stay shared.
function attach(store){
 const db=store.db;
 return Object.assign(store,{
  getUser:id=>db.prepare('SELECT * FROM users WHERE id=?').get(id),
  getIdempotency:(actor,key)=>db.prepare('SELECT * FROM idempotency_keys WHERE actor_id=? AND request_key=?').get(actor,key),
  putIdempotency:(actor,key,hash,result,now)=>db.prepare('INSERT INTO idempotency_keys VALUES(?,?,?,?,?)').run(actor,key,hash,JSON.stringify(result),now),
  addRevision:(id,before,after,reason,actor,now)=>db.prepare('INSERT INTO transaction_revisions(transaction_id,before_json,after_json,reason,actor_id,created_at) VALUES(?,?,?,?,?,?)').run(id,JSON.stringify(before),JSON.stringify(after),reason,actor,now),
  listPolicies:contract=>db.prepare('SELECT data_json FROM interest_policies WHERE contract_id IS ? ORDER BY version DESC').all(contract||null),
  getPolicy:id=>db.prepare('SELECT * FROM interest_policies WHERE id=?').get(id),
  addPolicy:(p,contract)=>db.prepare('INSERT INTO interest_policies VALUES(?,?,?,?,?,?,?)').run(p.id,contract||null,p.version,p.status,p.effective_date,p.approved_by,JSON.stringify(p)),
  updatePolicy:p=>db.prepare('UPDATE interest_policies SET status=?,effective_date=?,approved_by=?,data_json=? WHERE id=?').run(p.status,p.effective_date,p.approved_by,JSON.stringify(p),p.id),
  deletePolicy:id=>db.prepare('DELETE FROM interest_policies WHERE id=?').run(id),
  getOverride:(contract,source)=>db.prepare('SELECT * FROM overdue_overrides WHERE contract_id=? AND source_transaction_id=?').get(contract,source),
  putOverride:row=>{const keys=['id','contract_id','source_transaction_id','gap_reference','period_start','period_end','original_days','original_periods','adjusted_days','adjusted_periods','action_type','status','reason','created_at','updated_at','updated_by'];return db.prepare(`INSERT INTO overdue_overrides (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')}) ON CONFLICT(contract_id,source_transaction_id) DO UPDATE SET ${keys.filter(k=>!['id','contract_id','source_transaction_id','created_at'].includes(k)).map(k=>k+'=excluded.'+k).join(',')}`).run(...keys.map(k=>row[k]));},
  listAudits:before=>db.prepare('SELECT audit_events.*,users.username AS actor_name FROM audit_events JOIN users ON users.id=audit_events.actor_id WHERE audit_events.id<? ORDER BY audit_events.id DESC LIMIT 200').all(before)
 });
}
module.exports={attach};
