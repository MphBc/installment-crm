'use strict';
// Public connection/metadata only. Never queries customer/financial rows without Auth.
const fs=require('node:fs'),path=require('node:path'),Config=require('../supabase-config.js');
async function check(config,request=fetch){
  if(!config.enabled)throw Error('Supabase is not configured');
  const headers={apikey:config.publishableKey};
  const auth=await request(config.url+'/auth/v1/settings',{headers,signal:AbortSignal.timeout(15000)});
  const result={project:config.url,authEndpointStatus:auth.status,metadataStatus:null,tables:[],rlsVerified:false,authenticatedReadTested:false,businessRowsRead:0};
  if(!auth.ok)return result;
  const metadata=await request(config.url+'/rest/v1/',{headers:{...headers,Accept:'application/openapi+json'},signal:AbortSignal.timeout(15000)});
  result.metadataStatus=metadata.status;
  if(metadata.ok){const schema=await metadata.json();const definitions=schema.definitions||schema.components?.schemas||{};
    result.tables=Config.tables.map(table=>({table,exposedInMetadata:Object.hasOwn(definitions,table),columns:Object.keys(definitions[table]?.properties||{})}));
  }
  return result;
}
if(require.main===module){
  const envFile=path.join(__dirname,'../.env');if(fs.existsSync(envFile))process.loadEnvFile(envFile);
  Promise.resolve().then(()=>check(Config.resolve(process.env))).then(result=>{console.log(JSON.stringify(result,null,2));if(result.authEndpointStatus!==200||result.metadataStatus!==200)process.exitCode=1;}).catch(error=>{console.error('Supabase check failed: '+error.message);process.exitCode=1;});
}
module.exports={check};
