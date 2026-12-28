const paymentBehaviorCache=new Map();
const paymentBehaviorState={customerId:null,contractId:null,analysis:null,preset:'all',chartType:'bar',generation:0,point:null};
const paymentBehaviorIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 3v17h17M8 16v-5m5 5V7m5 9V4"/></svg>';
function paymentBehaviorButton(customerId){return `<button type="button" id="customerPaymentBehavior" class="history-summary-button" data-payment-behavior="${escapeHtml(customerId)}" ${customerContracts(customerId).length?'':'disabled'}>${paymentBehaviorIcon}พฤติกรรมการส่งยอด</button>`;}
const behaviorOldHistoryHeader=paymentHistoryHeader;
paymentHistoryHeader=function(...args){const markup=behaviorOldHistoryHeader(...args);return args[3]?markup.replace('<button type="button" id="customerHistorySummary"',paymentBehaviorButton(args[1])+'<button type="button" id="customerHistorySummary"'):markup;};
function calculatePaymentBehavior(contractId,asOfDate=todayBangkok()){
  const contract=contracts.find(c=>c.id===contractId);if(!contract)return {available:false,reason:'ไม่พบสัญญา',slots:[]};
  const overrides=typeof overdueOverrides==='function'?overdueOverrides():[],version=JSON.stringify([contractFinancialVersion,transactions.length,typeof crmBackend!=='undefined'?crmBackend.revision:0,asOfDate,contract,overrides.filter(o=>o.contract_id===contractId)]),cached=paymentBehaviorCache.get(contractId);
  if(cached?.version===version)return cached.value;
  const legacy=contract.interest_accounting_mode!=='recorded',account=legacy?calculateInterestAccount(contract,asOfDate,transactions.filter(t=>t.contract_id===contractId&&t.transaction_date<=asOfDate)):null,options=legacy?{account:{outstanding_cents:moneyCents(account.outstanding||0),collectible:account.collection_enabled},legacyInterest:(t,prefix)=>moneyCents(calculateInterestAccount(contract,t.transaction_date,prefix).outstanding||0)}:{};
  const value=PaymentBehaviorCore.calculate(contract,transactions,overrides,asOfDate,options);paymentBehaviorCache.set(contractId,{version,value});return value;
}
function buildPaymentBehaviorTrend(contractId,dateRange){const analysis=calculatePaymentBehavior(contractId),range=dateRange===undefined?PaymentBehaviorCore.range(analysis):dateRange.valid===undefined?PaymentBehaviorCore.range(analysis,'custom',dateRange):dateRange;return PaymentBehaviorCore.trend(analysis,range);}
const behaviorOldInvalidate=invalidateContractFinancials;
invalidateContractFinancials=function(...args){paymentBehaviorCache.clear();return behaviorOldInvalidate(...args);};
function behaviorDate(date){return date?date.split('-').reverse().join('/'):'—';}
function behaviorPercent(value){return value===null||!Number.isFinite(value)?'ยังไม่มีข้อมูล':value.toFixed(1)+'%';}
function behaviorDuration(value){if(!value)return '—';return [value.years?value.years+' ปี':'',value.months?value.months+' เดือน':'',!value.years&&!value.months?value.days+' วัน':''].filter(Boolean).join(' ');}
function openPaymentBehavior(customerId,contractId=''){
  const list=customerContracts(customerId);if(!list.length)return;
  Object.assign(paymentBehaviorState,{customerId,contractId:list.find(c=>c.id===(contractId||customerHistoryContractId))?.id||list[0].id,preset:'all',chartType:'bar',analysis:null,point:null});
  el('paymentBehaviorContractField').hidden=list.length===1;el('paymentBehaviorContract').replaceChildren(...list.map(c=>new Option('#'+c.id+' · '+c.product_name,c.id)));el('paymentBehaviorContract').value=paymentBehaviorState.contractId;
  el('paymentBehaviorRange').value='all';openModal('paymentBehaviorModal');renderPaymentBehavior();
}
async function renderPaymentBehavior(){
  const state=paymentBehaviorState,generation=++state.generation;el('paymentBehaviorLoading').hidden=false;el('paymentBehaviorBody').hidden=true;el('paymentBehaviorError').textContent='';hideBehaviorTooltip();
  await new Promise(resolve=>requestAnimationFrame(resolve));if(generation!==state.generation||!el('paymentBehaviorModal').classList.contains('open'))return;
  try{
    const contract=contracts.find(c=>c.id===state.contractId&&c.customer_id===state.customerId),customer=customers.find(c=>c.id===state.customerId);if(!contract||!customer)throw Error('ไม่พบข้อมูลสัญญา');
    const analysis=calculatePaymentBehavior(contract.id);state.analysis=analysis;if(!analysis.available)throw Error(analysis.reason);
    el('behaviorCustomerName').textContent=customer.name+' · #'+customer.id;el('behaviorProduct').textContent=contract.product_name+' · '+({daily:'รายวัน',weekly:'รายสัปดาห์',monthly:'รายเดือน'}[contract.frequency]||'');el('behaviorDuration').textContent='ระยะเวลาที่ผ่อน: '+behaviorDuration(analysis.duration)+(analysis.closed?' · ปิดสัญญาแล้ว':'');
    const progress=analysis.financial.netProgress,rate=analysis.onTimePaymentRate;el('behaviorNetProgress').textContent=behaviorPercent(progress);el('behaviorNetRing').style.strokeDasharray=analysis.financial.progressWidth+' 100';el('behaviorNetRing').style.opacity=analysis.financial.progressWidth>0?'1':'0';el('behaviorNetGraphic').setAttribute('aria-label','เปอร์เซ็นต์ผ่อน '+behaviorPercent(progress));
    el('behaviorTarget').hidden=analysis.handoverTarget===null;el('behaviorTarget').textContent=analysis.handoverTarget===null?'':analysis.financial.deliveryProgress>=analysis.handoverTarget?'เกณฑ์รับเครื่องเดิม: ถึง 30%':'เกณฑ์รับเครื่องเดิม: ยังไม่ถึง 30%';el('behaviorTarget').title='คงเกณฑ์รับเครื่องเดิมแยกจากเปอร์เซ็นต์ผ่อน ต้อง Review นโยบายก่อนเปลี่ยนการนับส่วนลด';
    el('behaviorOnTimeRate').textContent=analysis.statisticsAvailable?behaviorPercent(rate):'รอยืนยันรอบ';el('behaviorGauge').style.strokeDasharray=(rate===null?0:Math.max(0,Math.min(100,rate)))+' 100';el('behaviorGauge').style.opacity=rate>0?'1':'0';el('behaviorGaugeGraphic').classList.toggle('is-empty',rate===null);el('behaviorGaugeGraphic').setAttribute('aria-label','ชำระตรงรอบ '+(analysis.statisticsAvailable?behaviorPercent(rate):'รอยืนยันข้อมูลรอบที่ปรับ'));
    el('behaviorEligible').textContent=analysis.statisticsAvailable?'ส่งยอด '+money(analysis.onTimeInstallments)+' / '+money(analysis.eligibleDueInstallments)+' งวด':'ตรวจสอบรอบที่ปรับก่อนคำนวณเปอร์เซ็นต์';el('behaviorWaived').hidden=!analysis.waivedInstallments;el('behaviorWaived').textContent='ยกเว้น '+money(analysis.waivedInstallments)+' งวด';
    const daily=contract.frequency==='daily',unit=daily?'วัน':'งวด';el('behaviorOverdueTotal').textContent=money(daily?analysis.totalOverdueDays:analysis.totalOverdueInstallments);el('behaviorOverdueUnit').textContent=unit;el('behaviorOverdueCount').textContent=money(analysis.overdueOccurrences);el('behaviorOverdueLongest').textContent=money(daily?analysis.longestOverdueDays:analysis.longestOverdueStreak);el('behaviorLongestUnit').textContent=unit;
    el('behaviorDataNotice').textContent=analysis.notes.map(note=>note.replace(/\d{4}-\d{2}-\d{2}/g,behaviorDate)).join(' · ');el('behaviorDataNotice').hidden=!analysis.notes.length;
    for(const id of ['behaviorFrom','behaviorTo']){el(id).min=analysis.start;el(id).max=analysis.end;}if(!el('behaviorFrom').value||el('behaviorFrom').value<analysis.start||el('behaviorFrom').value>analysis.end)el('behaviorFrom').value=analysis.start;if(!el('behaviorTo').value||el('behaviorTo').value>analysis.end||el('behaviorTo').value<analysis.start)el('behaviorTo').value=analysis.end;
    el('paymentBehaviorBody').hidden=false;renderPaymentBehaviorTrend();
  }catch(error){el('paymentBehaviorError').textContent=error.message;}finally{if(generation===state.generation)el('paymentBehaviorLoading').hidden=true;}
}
function changeBehaviorContract(){paymentBehaviorState.contractId=el('paymentBehaviorContract').value;paymentBehaviorState.preset='all';el('paymentBehaviorRange').value='all';renderPaymentBehavior();}
function changeBehaviorRange(){paymentBehaviorState.preset=el('paymentBehaviorRange').value;renderPaymentBehaviorTrend();}
function changeBehaviorChart(type){if(!['bar','line'].includes(type))return;paymentBehaviorState.chartType=type;renderPaymentBehaviorTrend();}
function renderPaymentBehaviorTrend(){
  const state=paymentBehaviorState,analysis=state.analysis;if(!analysis?.available)return;hideBehaviorTooltip();
  el('behaviorCustomRange').hidden=state.preset!=='custom';const range=PaymentBehaviorCore.range(analysis,state.preset,{from:el('behaviorFrom').value,to:el('behaviorTo').value}),trend=PaymentBehaviorCore.trend(analysis,range);state.trend=trend;
  el('behaviorRangeError').textContent=range.error||'';el('behaviorRangeLabel').textContent=range.valid&&!range.empty?behaviorDate(range.from)+' – '+behaviorDate(range.to):'ไม่มีช่วงเวลาที่ทับซ้อนกับอายุสัญญา';
  el('behaviorGranularity').textContent=trend.unit?'จัดกลุ่ม'+({day:'รายวัน',week:'รายสัปดาห์',month:'รายเดือน',year:'รายปี'}[trend.unit]):'';
  document.querySelectorAll('[data-behavior-chart]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.behaviorChart===state.chartType)));
  el('behaviorTrendEmpty').hidden=trend.available;el('behaviorTrendEmpty').textContent=trend.reason||'ไม่มีงวดที่ถึงกำหนดในช่วงเวลานี้';el('behaviorTrendScroll').hidden=!trend.available;el('behaviorTrendScroll').innerHTML=trend.available?behaviorChartSvg(trend,state.chartType):'';
  el('behaviorTrendWarning').hidden=!trend.points.some(p=>p.unknownInstallments);el('behaviorTrendWarning').textContent='เว้นช่วงที่ยังระบุรอบปรับขาดส่งไม่ได้ กรุณาตรวจสอบข้อมูล';
}
function behaviorPointLabel(point){return [behaviorDate(point.start)+' – '+behaviorDate(point.end),'ถึงกำหนด '+point.totalDueInstallments+' งวด','ตรงรอบ '+point.onTimeInstallments+' งวด','ขาดส่ง '+point.missedInstallments+' งวด','ยกเว้น '+point.waivedInstallments+' งวด','ตรงรอบ '+behaviorPercent(point.onTimePaymentRate),'ขาดส่ง '+behaviorPercent(point.missedPaymentRate),'เปอร์เซ็นต์ตรงรอบ/ขาดส่ง: ฐาน '+point.eligibleDueInstallments+' งวด ไม่รวมยกเว้น','กราฟแท่ง: ฐาน '+point.totalDueInstallments+' งวด รวมยกเว้น',point.unknownInstallments?'รอยืนยัน '+point.unknownInstallments+' งวด':''].filter(Boolean).join('\n');}
function behaviorChartSvg(trend,type){
  const points=trend.points,width=Math.max(640,points.length*64+80),height=250,x=i=>56+i*(width-92)/Math.max(1,points.length),y=value=>200-value*1.8;
  let svg=`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="แนวโน้มการส่งยอด ${type==='bar'?'กราฟแท่ง':'กราฟเส้น'}"><g class="behavior-axis">${[0,25,50,75,100].map(value=>`<path d="M42 ${y(value)}H${width-12}"/><text x="34" y="${y(value)+4}" text-anchor="end">${value}%</text>`).join('')}</g>`;
  if(type==='line')for(const [field,cls] of [['onTimePaymentRate','behavior-line-ontime'],['missedPaymentRate','behavior-line-missed']]){let path='',started=false;for(let i=0;i<points.length;i++){const value=points[i][field];if(value===null||!points[i].available){started=false;continue;}path+=(started?'L':'M')+(x(i)+16)+' '+y(value)+' ';started=true;}svg+=`<path class="${cls}" d="${path}"/>`;}
  const stride=Math.max(1,Math.ceil(points.length/12));
  svg+=points.map((point,i)=>{const left=x(i),tooltip=escapeHtml(behaviorPointLabel(point));let content='';
    if(type==='bar'&&point.stacked){let top=200;for(const [key,cls] of [['ontime','behavior-fill-ontime'],['missed','behavior-fill-missed'],['waived','behavior-fill-waived']]){const value=point.stacked[key],h=value*1.8;top-=h;if(!h)continue;content+=`<rect class="${cls}" x="${left}" y="${top}" width="32" height="${h}"/>`+(h>=28?`<text class="behavior-bar-percent" x="${left+16}" y="${top+h/2+4}" text-anchor="middle">${Math.round(value)}%</text>`:'');}}
    else if(type==='line'&&point.available)for(const [field,cls] of [['onTimePaymentRate','behavior-fill-ontime'],['missedPaymentRate','behavior-fill-line-missed']]){if(point[field]!==null)content+=`<circle class="${cls}" cx="${left+16}" cy="${y(point[field])}" r="4"/>`;}
    if(!content)content=`<path class="behavior-no-point" d="M${left+10} 196h12"/>`;
    const label=trend.unit==='year'?point.key.slice(0,4):trend.unit==='month'?point.key.slice(5,7)+'/'+point.key.slice(0,4):point.start.slice(8,10)+'/'+point.start.slice(5,7);
    return `<g tabindex="0" role="button" data-behavior-point="${i}" aria-label="${tooltip}" aria-describedby="paymentBehaviorTooltip"><rect class="behavior-point-hit" x="${left-5}" y="12" width="44" height="194"/>${content}${i%stride===0||i===points.length-1?`<text class="behavior-x-label" x="${left+16}" y="226" text-anchor="middle">${label}</text>`:''}</g>`;
  }).join('');return svg+'</svg>';
}
function showBehaviorTooltip(target){const index=Number(target.dataset.behaviorPoint),point=paymentBehaviorState.trend?.points[index];if(!point)return;paymentBehaviorState.point=index;const tip=el('paymentBehaviorTooltip');tip.textContent=behaviorPointLabel(point);tip.hidden=false;const rect=target.getBoundingClientRect(),bounds=tip.getBoundingClientRect();tip.style.left=Math.max(12,Math.min(innerWidth-bounds.width-12,rect.left))+'px';tip.style.top=Math.max(12,Math.min(innerHeight-bounds.height-12,rect.top-bounds.height-10))+'px';}
function hideBehaviorTooltip(){el('paymentBehaviorTooltip').hidden=true;paymentBehaviorState.point=null;}
document.addEventListener('click',event=>{const open=event.target.closest('[data-payment-behavior]');if(open&&!open.disabled)return openPaymentBehavior(open.dataset.paymentBehavior);const type=event.target.closest('[data-behavior-chart]');if(type)return changeBehaviorChart(type.dataset.behaviorChart);const point=event.target.closest('[data-behavior-point]');if(point)return showBehaviorTooltip(point);hideBehaviorTooltip();});
el('behaviorTrendScroll').addEventListener('pointerover',event=>{const point=event.target.closest('[data-behavior-point]');if(point)showBehaviorTooltip(point);});
el('behaviorTrendScroll').addEventListener('pointerleave',hideBehaviorTooltip);el('behaviorTrendScroll').addEventListener('scroll',hideBehaviorTooltip);
el('behaviorTrendScroll').addEventListener('focusin',event=>{const point=event.target.closest('[data-behavior-point]');if(point)showBehaviorTooltip(point);});
el('behaviorTrendScroll').addEventListener('focusout',hideBehaviorTooltip);el('behaviorTrendScroll').addEventListener('keydown',event=>{const point=event.target.closest('[data-behavior-point]');if(point&&['Enter',' '].includes(event.key)){event.preventDefault();showBehaviorTooltip(point);}});
const behaviorOldHydrate=hydrateBackendState;
hydrateBackendState=function(...args){paymentBehaviorCache.clear();const result=behaviorOldHydrate(...args);if(el('paymentBehaviorModal').classList.contains('open'))renderPaymentBehavior();return result;};
const behaviorOldRefresh=refreshAfterTransactionChange;
refreshAfterTransactionChange=function(...args){const result=behaviorOldRefresh(...args);if(el('paymentBehaviorModal').classList.contains('open'))renderPaymentBehavior();return result;};
