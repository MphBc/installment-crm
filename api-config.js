(function(root){
  'use strict';
  function endpoint(path){
    if(!/^\/api\/[A-Za-z0-9/?=&%_.+-]+$/.test(path)||path.includes('..'))throw Error('Invalid API path');
    const value=String(root.CRM_PUBLIC_CONFIG?.apiBaseUrl||'').trim();
    if(!value){if(location.hostname.endsWith('.github.io'))throw Error('ยังไม่ได้ตั้ง apiBaseUrl ใน frontend-config.js เป็น HTTPS URL ของ Render');return path;}
    const url=new URL(value);if(url.username||url.password||url.pathname!=='/'||url.search||url.hash||url.protocol!=='https:'&&!(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw Error('API Base URL must be an HTTPS origin');
    if(location.protocol==='https:'&&url.protocol!=='https:')throw Error('Production API must use HTTPS');return url.origin+path;
  }
  root.CRMApi=Object.freeze({endpoint});
})(globalThis);
