'use strict';
const DAY=86400000;
function valid(record,actor,now){
 const started=Date.parse(record?.started_at),active=Date.parse(record?.last_activity_at),expires=Date.parse(record?.expires_at);
 return record?.policy_version===2&&record.user_id===actor.id&&record.revoked===false&&[started,active,expires,now].every(Number.isFinite)&&started<=now+60000&&active<=now+60000&&now<started+7*DAY&&now<active+DAY&&now<expires;
}
module.exports={valid,DAY};
