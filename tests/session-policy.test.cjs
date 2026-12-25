'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {valid,DAY}=require('../server/session-policy.js'),Cookie=require('../server/session-cookie.js');
test('persistent session enforces immutable seven-day lifetime and 24-hour inactivity at exact boundaries',()=>{
 const started=Date.parse('2026-12-01T00:00:00Z'),actor={id:'member'},base={policy_version:2,user_id:actor.id,revoked:false,started_at:new Date(started).toISOString(),last_activity_at:new Date(started).toISOString(),expires_at:new Date(started+DAY).toISOString()};
 assert.equal(valid(base,actor,started+DAY-1),true);assert.equal(valid(base,actor,started+DAY),false);
 const active={...base,last_activity_at:new Date(started+6*DAY).toISOString(),expires_at:new Date(started+7*DAY).toISOString()};
 assert.equal(valid(active,actor,started+7*DAY-1),true);assert.equal(valid(active,actor,started+7*DAY),false);
 for(const update of [{revoked:true},{policy_version:1},{started_at:'invalid'},{last_activity_at:new Date(started+DAY).toISOString()},{user_id:'different'}])assert.equal(valid({...base,...update},actor,started),false);
});
test('cookie is host-only HttpOnly/Strict, Secure on HTTPS, persistent and safely cleared',()=>{
 let header;const res={setHeader(name,value){assert.equal(name,'Set-Cookie');header=value;}};
 Cookie.set(res,'fixture-only','https://future-ak-one.onrender.com');assert.match(header,/; Secure/);assert.match(header,/HttpOnly; SameSite=Strict; Path=\/api; Max-Age=604800/);assert.doesNotMatch(header,/Domain=/);
 Cookie.set(res,null,'http://127.0.0.1:3000');assert.match(header,/Max-Age=0/);assert.doesNotMatch(header,/; Secure/);
 assert.equal(Cookie.read({headers:{cookie:'crm_refresh=fixture-only'}}),'fixture-only');assert.equal(Cookie.read({headers:{cookie:'crm_refresh=%'}}),null);
});
