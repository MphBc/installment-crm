// Opt-in diagnostics only. No app initialization, hydration, writes or SQLite fallback.
(function(root){
  'use strict';
  let pending=null,client=null;
  const status={phase:'idle',error:null};
  const listeners=new Set();
  function emit(phase,error=null){status.phase=phase;status.error=error;for(const listener of listeners){try{listener({...status});}catch{}}}
  function loadSDK(){
    if(root.supabase?.createClient)return Promise.resolve(root.supabase);
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=root.CRMSupabaseConfig.sdkPath;script.async=true;
      const timer=setTimeout(()=>{script.remove();reject(Error('Supabase SDK load timeout'));},15000);
      script.onload=()=>{clearTimeout(timer);if(root.supabase?.createClient)resolve(root.supabase);else{script.remove();reject(Error('Supabase SDK unavailable'));}};
      script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Unable to load Supabase SDK'));};document.head.append(script);
    });
  }
  async function boundedFetch(input,init={}){
    const timeout=AbortSignal.timeout(15000),signal=init.signal?AbortSignal.any([init.signal,timeout]):timeout;
    return fetch(input,{...init,signal});
  }
  async function getClient(){
    if(client)return client;if(pending)return pending;
    emit('loading');
    pending=(async()=>{
      const response=await boundedFetch(typeof CRMApi!=='undefined'?CRMApi.endpoint('/api/supabase/config'):'/api/supabase/config',{credentials:'same-origin'});
      if(!response.ok)throw Error('Cannot load Supabase configuration');
      const config=await response.json();
      const safe=root.CRMSupabaseConfig.resolve({SUPABASE_URL:config.url,SUPABASE_PUBLISHABLE_KEY:config.publishableKey});
      if(!safe.enabled){emit('disabled');throw Error('Supabase is not configured; existing SQLite storage is unchanged');}
      const sdk=await loadSDK();
      client=sdk.createClient(safe.url,safe.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:boundedFetch}});
      emit('ready');return client;
    })().catch(error=>{pending=null;if(status.phase!=='disabled')emit('error',error.message);throw error;});
    return pending;
  }
  async function authenticate(email,password){
    emit('authenticating');try{const sdk=await getClient(),result=await sdk.auth.signInWithPassword({email,password});if(result.error)throw result.error;emit('authenticated');return result.data.user;}catch(error){emit('error',error.message);throw error;}
  }
  async function verifiedUser(sdk){const result=await sdk.auth.getUser();if(result.error||!result.data?.user)throw Error('Supabase login required; the existing SQLite session is not a Supabase identity');return result.data.user;}
  async function checkConnection(){
    try{
      const sdk=await getClient();emit('checking');await verifiedUser(sdk);
      const tables=[];
      for(const table of root.CRMSupabaseConfig.tables){
        // HEAD returns no customer/financial records. Zero visible rows does NOT prove RLS correctness.
        const {error}=await sdk.from(table).select(table==='app_settings'?'key':'id',{head:true}).limit(0);
        tables.push({table,status:error?'error':'readable',code:error?.code||null});
      }
      const result={tables,schemaVerified:false,rlsVerified:false};emit(tables.some(t=>t.status==='error')?'error':'checked',tables.some(t=>t.status==='error')?'Some table probes failed; inspect result codes':null);return result;
    }catch(error){emit('error',error.message);throw error;}
  }
  async function signOut(){const sdk=await getClient(),result=await sdk.auth.signOut({scope:'local'});if(result.error)throw result.error;emit('ready');}
  root.CRMSupabase=Object.freeze({getClient,authenticate,signOut,checkConnection,getStatus:()=>({...status}),subscribe(listener){listeners.add(listener);listener({...status});return()=>listeners.delete(listener);}});
})(globalThis);
