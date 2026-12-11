(function(root,factory){const value=factory();if(typeof module==='object'&&module.exports)module.exports=value;else root.CRMSupabaseConfig=value;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const tables=Object.freeze(['profiles','customers','products','contracts','transactions','payment_gap_overrides','payment_methods','contract_documents','contract_templates','app_settings','audit_logs']);
  function resolve(input={}){
    const url=String(input.SUPABASE_URL||'').trim(),key=String(input.SUPABASE_PUBLISHABLE_KEY||'').trim();
    if(!url&&!key)return Object.freeze({enabled:false,url:'',publishableKey:''});
    if(!url||!key)throw Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must both be configured');
    let parsed;try{parsed=new URL(url);}catch{throw Error('Invalid SUPABASE_URL');}
    if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=='/')throw Error('SUPABASE_URL must be an HTTPS project origin');
    // Accept only the requested new publishable format, never a secret/JWT service key.
    if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Only sb_publishable_ keys are allowed; secret and service_role keys are forbidden');
    return Object.freeze({enabled:true,url:parsed.origin,publishableKey:key});
  }
  return Object.freeze({tables,resolve,sdkPath:'/vendor/supabase.js'});
});
