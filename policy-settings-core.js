(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./interest-core.js'):root.InterestCore);if(typeof module==='object'&&module.exports)module.exports=api;else root.PolicySettingsCore=api;})(globalThis,function(Core){
  'use strict';
  // Compare business settings only, excluding identity, version and approval timestamps.
  function settings(p={}){
    const result={status:p.status||(p.enabled?'preview':'disabled'),rate:Number(p.rate??Core.config.referenceRate),period:p.period||'',effective_date:p.effective_date||'',kind:p.kind||'default',basis:p.basis||'overdue_installment_principal',day_count:p.day_count||'actual_calendar',day_inclusion:p.day_inclusion||'exclude_event_date',allocation_order:p.allocation_order||'',contract_type:String(p.contract_type||'').trim(),legal_review_reference:String(p.legal_review_reference||'').trim()};
    for(const key of ['contract_type_confirmed','rate_confirmed','basis_confirmed','default_confirmed','allocation_confirmed'])result[key]=p[key]===true;
    return result;
  }
  const fingerprint=p=>JSON.stringify(settings(p));
  return {settings,fingerprint,equal:(a,b)=>fingerprint(a)===fingerprint(b)};
});
