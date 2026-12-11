(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./interest-core.js'),require('./overdue-override-core.js'));else root.TransactionDisplayCore=factory(root.InterestCore,root.OverdueOverrideCore);})(globalThis,function(Core,Override){
  'use strict';
  function compare(a,b){return a.dateTime.localeCompare(b.dateTime)||a.transactionId.localeCompare(b.transactionId,undefined,{numeric:true})||a.priority-b.priority||a.id.localeCompare(b.id);}
  function events(contract,transactions){
    const result=[];for(const t of transactions.filter(t=>t.contract_id===contract.id)){
      const date=t.transaction_date+' '+(t.transaction_time||''),base={transactionId:t.id,contractId:contract.id,groupId:t.id,transaction:t};
      if(t.transaction_type==='payment'&&t.payment_gap?.missedDays>0)result.push({...base,id:'overdue:'+t.id,rowType:'overdue',dateTime:date,priority:0});
      for(const r of t.interest_records||[])if(r.amount_cents>0)result.push({...base,id:'interest:'+r.id,recordId:r.id,record:r,rowType:'interest',dateTime:(r.transaction_date||t.transaction_date)+' '+(r.transaction_time??t.transaction_time??''),priority:1});
      if(t.entry_mode!=='interest_anchor')result.push({...base,id:'transaction:'+t.id,rowType:t.transaction_type==='discount'&&t.discount_kind==='promotion'?'promotion':t.transaction_type,dateTime:date,priority:2});
    }return result.sort(compare);
  }
  const dateLabel=t=>t.transaction_date.split('-').reverse().join('/')+(t.transaction_time?' '+t.transaction_time.slice(0,5):'');
  function build(contract,transactions,{methods={},legacyInterest=null,overrides=[]}={}){
    let principal=Core.cents(contract.sale_price),interest=0;const prefix=[];
    return events(contract,transactions).map(event=>{
      const t=event.transaction,type=event.rowType,before=principal+Math.max(0,interest);let amount=null,label='',method='-',editable=true,deletable=true,overdue=null;
      if(type==='overdue'){const raw=Override.snapshot(contract,t),effective=Override.resolve(raw,overrides.find(o=>o.contract_id===contract.id&&o.source_transaction_id===t.id));overdue={raw,...effective};label=`ขาดส่ง ${effective.days} วัน`+(['weekly','monthly'].includes(contract.frequency)&&effective.periods?` (${effective.periods} งวด)`:'');}
      else if(type==='interest'){amount=-event.record.amount_cents;interest+=event.record.amount_cents;label='ดอกเบี้ย';}
      else{
        if(type==='payment'){amount=Core.cents(t.amount);principal-=Core.principalCents(t);interest-=Core.cents(t.interest_amount||0);label=dateLabel(t);method=methods[t.payment_method]||t.channel||'-';}
        else if(type==='discount'||type==='promotion'){amount=Core.cents(t.amount);principal-=amount;label=String(t.note||'').trim()||(type==='promotion'?'โปรโมชั่น':'ส่วนลด');}
        else if(type==='interest_waiver'){amount=Core.cents(t.amount);interest-=amount;label=String(t.note||'').trim()||'ยกเว้นดอกเบี้ย';}
        else{label='ปรับปรุงดอกเบี้ย';editable=deletable=false;}
        prefix.push(t);if(contract.interest_accounting_mode!=='recorded'&&legacyInterest)interest=legacyInterest(t,prefix);
      }
      return {...event,overdue,label,displayLabel:label,displayAmount:amount===null?null:amount/100,balanceBefore:before/100,balanceAfter:(principal+Math.max(0,interest))/100,remainingPrincipal:principal/100,remainingInterest:Math.max(0,interest)/100,paymentMethod:method,note:type==='interest'?event.record.note||event.record.calculation?.override_reason||'':t.note||'',editable,deletable};
    }).filter(row=>!row.overdue||!row.overdue.hidden&&(row.overdue.days>0||row.overdue.periods>0));
  }
  function latest(rows,limit){if(!Number.isSafeInteger(limit)||limit<1)throw Error('จำนวนแถวต้องเป็นจำนวนเต็มมากกว่า 0');const groups=new Map();for(const row of rows){if(!groups.has(row.groupId))groups.set(row.groupId,[]);groups.get(row.groupId).push(row);}const ordered=[...groups.values()].sort((a,b)=>compare(a.at(-1),b.at(-1))),selected=new Set();let count=0;for(let i=ordered.length-1;i>=0;i--){if(count+ordered[i].length>limit)break;count+=ordered[i].length;selected.add(ordered[i][0].groupId);}return rows.filter(r=>selected.has(r.groupId));}
  return {events,compare,build,latest};
});
