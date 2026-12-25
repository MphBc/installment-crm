'use strict';
const NAME='crm_refresh';
function read(req){const part=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(NAME+'='));if(!part)return null;try{const value=decodeURIComponent(part.slice(NAME.length+1));return value.length>0&&value.length<=4096?value:null;}catch{return null;}}
function set(res,token,origin){res.setHeader('Set-Cookie',`${NAME}=${token?encodeURIComponent(token):''}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${token?604800:0}${origin.startsWith('https:')?'; Secure':''}`);}
module.exports={read,set};
