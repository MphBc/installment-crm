'use strict';
// Explicit copy, not an install lifecycle hook. The app needs no bundler or CDN.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),packageRoot=path.join(root,'node_modules','@supabase','supabase-js');
const pkg=JSON.parse(fs.readFileSync(path.join(packageRoot,'package.json'),'utf8'));
if(pkg.version!==require('../package.json').dependencies['@supabase/supabase-js'])throw Error('SDK version does not match pinned dependency');
const source=path.join(packageRoot,'dist','umd','supabase.js'),target=path.join(root,'vendor','supabase.js');
fs.copyFileSync(source,target);fs.copyFileSync(path.join(packageRoot,'LICENSE'),path.join(root,'vendor','supabase-LICENSE'));
fs.writeFileSync(path.join(root,'vendor','supabase-package.json'),JSON.stringify({name:pkg.name,version:pkg.version,license:pkg.license,sha256:crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')},null,2)+'\n');
console.log('Vendored Supabase SDK '+pkg.version);
