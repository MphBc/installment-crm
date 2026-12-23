'use strict';
function resolve(env={}){
 const origin=env.CRM_APP_ORIGIN||'http://127.0.0.1:'+(env.PORT||3000);
 if(env.NODE_ENV==='production'&&!env.CRM_PASSWORD_REDIRECT_URL)throw Error('Set CRM_PASSWORD_REDIRECT_URL to the frontend set-password.html URL');
 const redirect=new URL(env.CRM_PASSWORD_REDIRECT_URL||'/set-password.html',origin);
 if(redirect.username||redirect.password||redirect.search||redirect.hash||!redirect.pathname.endsWith('/set-password.html')||redirect.protocol!=='https:'&&!(redirect.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(redirect.hostname))||env.NODE_ENV==='production'&&redirect.protocol!=='https:')throw Error('Invalid CRM_PASSWORD_REDIRECT_URL');
 const minimum=Number(env.CRM_AUTH_MIN_PASSWORD_LENGTH||8);if(!Number.isSafeInteger(minimum)||minimum<8||minimum>128)throw Error('CRM_AUTH_MIN_PASSWORD_LENGTH must be 8-128');
 return Object.freeze({redirectTo:redirect.href,minimum});
}
module.exports={resolve};
