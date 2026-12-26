'use strict';
// Actual browser/HTTP/UI; session runtime is simulated by the parent runner.
module.exports=async function(c){
 const fs=require('node:fs'),path=require('node:path'),files=[],base=path.resolve(__dirname,'../assets/brand'),prefix='.loading-fixture-'+process.pid+'-'+Date.now();
 const wait=async expression=>{for(let i=0;i<80;i++){if(await c.evaluate(expression))return;await new Promise(r=>setTimeout(r,50));}throw Error('Brand loading test timed out');};
 try{
  for(const [width,height] of [[1440,900],[768,1024],[390,844]]){
   await c.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
   console.log(await c.evaluate(`(()=>{
    window.brandOriginalFetch=fetch;window.brandRequests=0;window.fetch=async(...args)=>{if(String(args[0]).endsWith('/api/session')){brandRequests++;await new Promise(r=>window.brandRelease=r);}return brandOriginalFetch(...args);};
    window.brandPending=initializeBackend();initializeBackend();
    const panel=el('backendRestorePanel'),box=panel.querySelector('.brand-loading-content').getBoundingClientRect(),style=getComputedStyle(panel),logo=el('brandLoadingLogo'),bar=el('brandLoadingProgress'),probe=document.createElement('span');document.body.append(probe);probe.style.color='var(--primary)';const purple=getComputedStyle(probe).color;probe.style.color='var(--surface)';const white=getComputedStyle(probe).color;probe.remove();
    if(panel.hidden||!el('backendLogin').hidden||!document.querySelector('.app').inert||brandRequests!==1)throw Error('Duplicate loader/Login flash/private data');
    if(style.backgroundColor!==white||getComputedStyle(logo).backgroundColor!==purple||getComputedStyle(bar.firstElementChild).backgroundColor!==purple||el('brandLoadingFallback').textContent!=='F'||bar.hasAttribute('aria-valuenow'))throw Error('Brand theme/false percentage');
    if(Math.abs(box.x+box.width/2-innerWidth/2)>1||Math.abs(box.y+box.height/2-innerHeight/2)>1||document.documentElement.scrollWidth>innerWidth+1)throw Error('Brand centering/overflow');
    return 'PASS initial/session loading, purple theme, centered responsive layout, private app guard and no duplicate requests '+innerWidth;
   })()`));
   if(width===390){await c.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});if(!await c.evaluate("getComputedStyle(el('brandLoadingProgress').firstElementChild).animationName==='none'"))throw Error('Reduced motion ignored');await c.send('Emulation.setEmulatedMedia',{features:[]});}
   await c.evaluate('brandRelease();brandPending');await c.evaluate('window.fetch=brandOriginalFetch');
   if(!await c.evaluate("el('backendRestorePanel').hidden&&crmBackend.authenticated&&!document.querySelector('.app').inert"))throw Error('Ready did not immediately hide loading');
  }
  const svg=path.join(base,prefix+'.svg');fs.writeFileSync(svg,'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="32"><rect width="96" height="32"/></svg>',{flag:'wx'});files.push(svg);
  for(const format of ['png','webp']){const data=await c.evaluate(`(()=>{const canvas=document.createElement('canvas');canvas.width=96;canvas.height=32;return canvas.toDataURL('image/${format}').split(',')[1];})()`),file=path.join(base,prefix+'.'+format);fs.writeFileSync(file,Buffer.from(data,'base64'),{flag:'wx'});files.push(file);}
  await c.evaluate('window.brandOriginalConfig=CRM_PUBLIC_CONFIG');
  for(const format of ['svg','png','webp']){
   const url='assets/brand/'+prefix+'.'+format;
   await c.evaluate(`globalThis.CRM_PUBLIC_CONFIG={...brandOriginalConfig,brandLogoUrl:${JSON.stringify(url)}};BrandLoading.show()`);
   await wait("el('brandLoadingImage').complete&&el('brandLoadingImage').naturalWidth>0&&!el('brandLoadingImage').hidden");
   if(!await c.evaluate("getComputedStyle(el('brandLoadingImage')).objectFit==='contain'&&el('brandLoadingLogo').offsetWidth===64&&el('brandLoadingLogo').offsetHeight===64&&el('brandLoadingFallback').hidden"))throw Error('Logo size/aspect '+format);
  }
  await c.evaluate("globalThis.CRM_PUBLIC_CONFIG={...brandOriginalConfig,brandLogoUrl:'assets/brand/no-such-loading-fixture.svg'};BrandLoading.show()");
  await wait("el('brandLoadingImage').complete&&el('brandLoadingImage').hidden&&!el('brandLoadingFallback').hidden");
  console.log('PASS real PNG/SVG/WebP assets, contain/fixed logo size, missing image fallback and reduced motion');
  await c.evaluate('globalThis.CRM_PUBLIC_CONFIG=brandOriginalConfig;BrandLoading.hide()');
  console.log(await c.evaluate(`(async()=>{
   const original=fetch;window.fetch=(...args)=>String(args[0]).endsWith('/api/session')?Promise.reject(new TypeError('Simulated network outage')):original(...args);
   try{await initializeBackend();if(!crmBackend.authenticated||el('backendRestorePanel').hidden||!el('brandLoadingProgress').hidden||el('backendRestorePanel').querySelector('button').hidden||!el('backendLogin').hidden)throw Error('Network error logged out or kept spinning');}
   finally{window.fetch=original;}
   await initializeBackend();if(!el('backendRestorePanel').hidden)throw Error('Retry did not restore');
   const timeout=AbortSignal.timeout;let deadline;
   try{AbortSignal.timeout=ms=>{deadline=ms;return AbortSignal.abort(new DOMException('Simulated deadline','TimeoutError'));};await initializeBackend();if(deadline!==20000||!crmBackend.authenticated||el('backendRestorePanel').querySelector('button').hidden||!el('brandLoadingProgress').hidden)throw Error('Timeout not bounded/retryable');}finally{AbortSignal.timeout=timeout;}
   await initializeBackend();
   const show=BrandLoading.show;let fullScreenCalls=0;BrandLoading.show=()=>{fullScreenCalls++;show.call(BrandLoading);};try{await backendRequest('/api/state');if(fullScreenCalls)throw Error('CRUD used fullscreen loading');}finally{BrandLoading.show=show;}
   return 'PASS network/timeout stop animation, preserve Session and retry; ordinary APIs do not show Brand Loading';
  })()`));
 }finally{
  await c.evaluate('window.fetch=window.brandOriginalFetch||window.fetch;if(window.brandOriginalConfig)globalThis.CRM_PUBLIC_CONFIG=brandOriginalConfig;BrandLoading.hide()').catch(()=>{});
  for(const file of files)if(path.dirname(file)===base&&path.basename(file).startsWith(prefix))fs.unlinkSync(file);
 }
};
