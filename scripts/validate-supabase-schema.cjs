'use strict';
const fs=require('node:fs'),path=require('node:path'),Config=require('../supabase-config.js');
function csv(text){
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(field.replace(/\r$/,''));field='';if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[];}}else field+=c;}
  if(quoted)throw Error('Unterminated CSV field');if(field||row.length){row.push(field.replace(/\r$/,''));rows.push(row);}const header=rows.shift();return rows.map(r=>Object.fromEntries(header.map((h,i)=>[h.replace(/^\uFEFF/,''),r[i]||''])));
}
const normalize=t=>String(t).toLowerCase().replace(/timestamp with time zone/g,'timestamptz').replace(/\s/g,'');
function validate(dictionary,snapshot){
  const issues=[],tables=snapshot?.tables;
  if(!Array.isArray(tables))throw Error('Expected JSON report.tables from inspect-supabase-schema.sql');
  for(const name of Config.tables){
    const table=tables.find(t=>t.name===name);if(!table?.exists){issues.push({table:name,issue:'missing_table'});continue;}
    if(table.rls_enabled!==true)issues.push({table:name,issue:'rls_not_enabled'});
    if(!table.policies?.length)issues.push({table:name,issue:'no_policies_or_deny_all'});
    for(const row of dictionary.filter(r=>r.table_name===name)){
      const column=table.columns?.find(c=>c.name===row.column_name);
      if(!column){issues.push({table:name,column:row.column_name,issue:'missing_column'});continue;}
      if(normalize(column.type)!==normalize(row.data_type))issues.push({table:name,column:row.column_name,issue:'different_type',expected:row.data_type,actual:column.type});
      if(row.key_type.includes('PK')&&!table.primary_key?.includes(row.column_name))issues.push({table:name,column:row.column_name,issue:'missing_primary_key'});
      if(row.key_type.includes('UQ')&&!table.constraints?.some(c=>c.type==='u'&&new RegExp('\\('+row.column_name+'\\)').test(c.definition.replace(/"/g,''))))issues.push({table:name,column:row.column_name,issue:'unique_constraint_requires_review'});
      if(row.references&&!table.foreign_keys?.some(f=>f.column===row.column_name&&f.references===(row.references.startsWith('auth.')?row.references:'public.'+row.references)))issues.push({table:name,column:row.column_name,issue:'foreign_key_mismatch',expected:row.references});
    }
  }
  return {scope:'dictionary_vs_exported_metadata_only',tableCount:tables.length,issues,rlsVerified:false,crudReady:false,requiresManualReview:['Policy predicates/roles and anonymous denial','Two-user cross-access and profile role escalation','CHECK/enums, nullable/defaults, triggers, private Storage','Existing CRM compatibility gaps in docs/supabase-integration.md']};
}
if(require.main===module){
  try{const file=process.argv[2];if(!file)throw Error('Usage: node scripts/validate-supabase-schema.cjs <exported-report.json>');let report=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));if(Array.isArray(report))report=report[0]?.report;if(report?.report)report=report.report;if(typeof report==='string')report=JSON.parse(report);const dictionary=csv(fs.readFileSync(path.join(__dirname,'../docs/supabase-data-dictionary-v2.csv'),'utf8')),result=validate(dictionary,report);console.log(JSON.stringify(result,null,2));if(result.issues.length)process.exitCode=1;}catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={csv,validate};
