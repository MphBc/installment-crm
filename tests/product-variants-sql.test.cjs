'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// Static regression only: this does not execute SQL or validate PostgreSQL semantics.
function guardBodies(sql){
 const definitions=[...sql.matchAll(/EXECUTE \$ddl\$([\s\S]*?)\$ddl\$;/g)];
 assert.equal(definitions.length,4,'All four dynamic CREATE FUNCTION statements must be present');
 return definitions.map(([,definition])=>{const body=definition.match(/AS \$body\$([\s\S]*?)\$body\$\s*$/);assert.ok(body,'The complete inner $body$ delimiter must precede the outer $ddl$ delimiter');assert.match(body[1],/END;\s*$/);return body[1];});
}
test('variant migration keeps inner and outer dollar-quote delimiters separate in all four guards',()=>{
 const sql=fs.readFileSync(path.join(__dirname,'../supabase/product-variants/02_schema_migration.sql'),'utf8');
 assert.equal(guardBodies(sql).length,4);
 assert.throws(()=>guardBodies(sql.replace(/\$body\$\s+\$ddl\$;/g,'$body$ddl$;')),/complete inner/,'The original overlapping delimiter must fail this regression');
});

// Optional isolated PostgreSQL/WASM check. Point to a temporary PGlite install;
// no application dependency, Supabase connection, credentials or shop data.
test('PostgreSQL compiles all four guards and enforces SKU identity/counter/price/contract checks',{skip:!process.env.CRM_PGLITE_MODULE},async()=>{
 const {PGlite}=require(process.env.CRM_PGLITE_MODULE),db=new PGlite();
 try{
  await db.exec(`CREATE SCHEMA crm_migration;
   CREATE TABLE products(id uuid PRIMARY KEY,legacy_product_id text,next_variant_seq integer,name text,is_active boolean,status text);
   CREATE TABLE product_variants(id uuid PRIMARY KEY,product_id uuid,sku text,sequence_no integer,capacity text,color text,is_active boolean);
   CREATE TABLE product_prices(id uuid PRIMARY KEY,product_id uuid,variant_id uuid,name text,sale_price numeric,total_cost numeric,is_active boolean);
   CREATE TABLE contracts(id uuid PRIMARY KEY,product_id uuid,price_id uuid,variant_id uuid,sku_snapshot text,capacity_snapshot text,color_snapshot text,product_name_snapshot text,price_name_snapshot text,base_price_snapshot numeric,cost_snapshot numeric);
   INSERT INTO contracts(id) VALUES('00000000-0000-0000-0000-000000000099');`);
  const sql=fs.readFileSync(path.join(__dirname,'../supabase/product-variants/02_schema_migration.sql'),'utf8'),definitions=[...sql.matchAll(/EXECUTE \$ddl\$([\s\S]*?)\$ddl\$;/g)].map(m=>m[1]);
  for(const ddl of definitions)await db.exec(ddl);
  const broken=definitions[0].replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION').replace('||(CASE WHEN','||CASE WHEN').replace(' END) OR NEW.sequence_no',' END OR NEW.sequence_no');
  await assert.rejects(db.exec(broken),error=>error.code==='42601');
  for(const [ddl] of sql.matchAll(/CREATE TRIGGER crm_(?:variant_identity|variant_counter|price_variant|contract_variant)_guard[^;]+;/g))await db.exec(ddl);
  const p='00000000-0000-0000-0000-000000000001',v='00000000-0000-0000-0000-000000000002',v10='00000000-0000-0000-0000-000000000010',price='00000000-0000-0000-0000-000000000003',c='00000000-0000-0000-0000-000000000004';
  await db.query("INSERT INTO products VALUES($1,'P0001',10,'Phone',true,'available')",[p]);
  await db.query("INSERT INTO product_variants VALUES($1,$2,'P0001-01',1,'256GB','Blue',true)",[v,p]);
  await db.query("INSERT INTO product_variants VALUES($1,$2,'P0001-10',10,'512GB','Blue',true)",[v10,p]);
  await assert.rejects(db.query("UPDATE product_variants SET sku='P0001-02' WHERE id=$1",[v]),/immutable/);
  await assert.rejects(db.query("UPDATE product_variants SET capacity='1TB' WHERE id=$1",[v]),/immutable/);
  await assert.rejects(db.query('DELETE FROM product_variants WHERE id=$1',[v]),/Retire/);
  await assert.rejects(db.query('UPDATE products SET next_variant_seq=9 WHERE id=$1',[p]),/decrease/);
  await assert.rejects(db.query("INSERT INTO product_variants VALUES(gen_random_uuid(),$1,'P0001-11',11,'1TB','Blue',true)",[p]),/allocation/);
  await db.query("INSERT INTO product_prices VALUES($1,$2,$3,'Installment',30000,20000,true)",[price,p,v]);
  await assert.rejects(db.query('UPDATE product_prices SET variant_id=$1 WHERE id=$2',[v10,price]),/must not move/);
  const insert="INSERT INTO contracts VALUES($1,$2,$3,$4,$5,'256GB','Blue','Phone','Installment',30000,20000)";
  await assert.rejects(db.query(insert,[c,p,price,v,'P0001-99']),/snapshots/);
  await db.query(insert,[c,p,price,v,'P0001-01']);
  await assert.rejects(db.query("UPDATE contracts SET color_snapshot='Silver' WHERE id=$1",[c]),/immutable/);
  await db.query('UPDATE product_variants SET is_active=false WHERE id=$1',[v]);
  await assert.rejects(db.query(insert,['00000000-0000-0000-0000-000000000005',p,price,v,'P0001-01']),/unavailable/);
  await db.exec("INSERT INTO contracts(id) VALUES('00000000-0000-0000-0000-000000000099') ON CONFLICT(id) DO UPDATE SET id=excluded.id");
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM contracts')).rows[0].n,2);
 }finally{await db.close();}
});
