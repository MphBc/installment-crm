'use strict';
function parseOrigin(value,name){
  const url=new URL(value);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error(name+' must be an origin without a path');
  if(url.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error(name+' must use HTTPS');return url.origin;
}
function resolve(env=process.env){
  if((env.RENDER==='true'||env.RENDER_EXTERNAL_URL)&&env.NODE_ENV!=='production')throw Error('Render requires NODE_ENV=production and explicit CRM_STORAGE_PROVIDER; refusing SQLite defaults');
  const production=env.NODE_ENV==='production',port=Number(env.PORT||3000);
  if(!Number.isSafeInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
  const provider=env.CRM_STORAGE_PROVIDER||(production?'':'sqlite');
  if(!['sqlite','supabase'].includes(provider))throw Error('Set CRM_STORAGE_PROVIDER explicitly to sqlite or supabase (Supabase deployment: CRM_STORAGE_PROVIDER=supabase); no fallback is allowed');
  const origin=parseOrigin(env.CRM_APP_ORIGIN||(env.RENDER_EXTERNAL_URL)||`http://127.0.0.1:${port}`,'CRM_APP_ORIGIN');
  if(production&&!origin.startsWith('https://'))throw Error('Production CRM_APP_ORIGIN must be HTTPS');
  const allowedOrigins=(env.CRM_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean).map(s=>parseOrigin(s,'CRM_ALLOWED_ORIGINS'));
  if(provider==='sqlite'&&production&&(!env.CRM_DATA_DIR||env.CRM_SQLITE_PERSISTENT_CONFIRMED!=='true'))throw Error('SQLite production requires an explicitly confirmed persistent disk; no ephemeral fallback is allowed');
  return {production,port,origin,allowedOrigins,provider,host:env.HOST||(production?'0.0.0.0':'127.0.0.1')};
}
module.exports={resolve,parseOrigin};
