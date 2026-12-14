/* Binds the power screening, authorised interval allocation and one-shift audit. */
'use strict';
const ShiftPanel=({$,fmt,msg,show,metric,time,band,csv,jump})=>{
 let solver,triage,version=0,auditId=0,delay,conf=null,curve=[],windowH=4,possible=[],output=[],slots=[];
 const label=i=>time(i)+'–'+time(i+1);
 const hourPair=a=>Flex.text(conf.dates,a.i).slice(5)+'–'+time(a.i+1);
 const tariff=c=>c.price;
 const button=(i,title)=>'<button class="linkTime" data-hour="'+i+'">'+title+'</button>';
 const resetPlan=()=>{output=[];$('solved').disabled=true;$('planList').hidden=true;msg('planStatus','')};
 function stop(s){
   for(const b of $('horizons').children){b.lastElementChild.textContent='…';b.setAttribute('aria-pressed',String(+b.value===windowH));b.setAttribute('aria-label','最多提前 '+b.value+' 小时')}
   msg('flexStatus',s,true);$('flexResults').hidden=true;
   for(const x of ['pairFile','pairLoad','frontier','routeList'])$(x).disabled=true;
 }
 function candidates(){
   const distinct=new Map(),p=tariff(conf);
   for(const a of Flex.links(conf,windowH)){
     const prev=distinct.get(a.i);
     if(!prev||p[a.j%24]<p[prev.j%24])distinct.set(a.i,a);
   }
   return Array.from(distinct.values(),a=>({...a,delta:conf.delta[a.i]??null,spread:p[a.i%24]-p[a.j%24]}))
     .sort((a,b)=>b.spread-a.spread||(a.delta??100)-(b.delta??100)||(a.i-a.j)-(b.i-b.j)||a.i-b.i);
 }
 function draw(){
   if(!conf||!curve.length)return;
   for(const b of $('horizons').children){
     const t=curve[+b.value-1],label=t.k==null?'不可达':fmt(t.k,1);
     b.setAttribute('aria-pressed',String(+b.value===windowH));
     b.setAttribute('aria-label','最多提前 '+b.value+' 小时，'+label+(t.k==null?'':' 千瓦'));
     b.lastElementChild.textContent=label;
   }
   const r=curve[windowH-1];
   possible=candidates();
   $('flexResults').hidden=false;msg('flexStatus','');
   $('frontier').disabled=false;$('routeList').disabled=!possible.length;
   $('pairFile').disabled=$('pairLoad').disabled=!possible.length;
   const k=r.k;
   show($('flexMetric'),metric('可配低价时段 · 小时',possible.length+' / '+conf.src.length)+(conf.wide?metric('其中高峰和尖峰 · 小时',possible.filter(a=>conf.band[a.i%24]>=2).length):metric('其中能配谷电 · 小时',r.eligible))+metric('调节门槛 · kW',k==null?'不可达':fmt(k,1)));
   const best=Math.max(0,...possible.map(a=>a.spread/conf.price[a.i%24]));
   const fail=best>0&&best<.1?'即使全月用电都按现有组合中最有利的价差转移，降幅也只有 '+fmt(100*best)+'%。':'当前范围内，等电量转移不足以降费 10%。';
   msg('flexWhy',k==null?fail:'最多提前 '+windowH+' 小时，至少有一个小时需要增用或减用约 '+fmt(k,1)+' 度电。现场可调能力仍需核实。',k==null);
   $('bestPairs').innerHTML=possible.slice(0,5).map(a=>'<tr><td>'+button(a.i,hourPair(a))+'</td><td>'+label(a.j)+'</td><td>'+(a.i-a.j)+' 小时</td><td>'+fmt(a.spread,6)+'</td><td>'+(a.delta==null?'—':fmt(a.delta)+' ℃')+'</td></tr>').join('')||'<tr><td colspan="5">没有更早且更便宜的对应时段</td></tr>';
 }
 function send(approved){
   if(!solver){
     solver=new Worker('flex-worker.js?v=move1');
     solver.onmessage=({data:{id,error,result}})=>{
       if(id!==version)return;
       if(error){if(curve.length)msg('planStatus',error,true);else stop(error);return}
       if(Array.isArray(result)){curve=result;draw();return}
       const {moves,saving,cost}=result;
       output=moves.sort((a,b)=>a.j-b.j||a.i-b.i);
       $('solved').disabled=!output.length;
       msg('planStatus','核定组合内最多可少付 '+fmt(saving)+' 元，占原电费 '+fmt(100*saving/cost)+'%。'+(saving+.00001>=.1*cost?'计算结果达到目标，待现场验证。':'距离 10% 还差 '+fmt(.1*cost-saving)+' 元。'));
       $('planList').hidden=!output.length;
       $('planList').innerHTML='<table><thead><tr><th>提前至</th><th>补入 · 度</th><th>原时段</th><th>减用 · 度</th><th>价差收益 · 元</th></tr></thead><tbody>'+output.map(a=>'<tr><td>'+Flex.text(conf.dates,a.j)+'</td><td>'+fmt(a.add)+'</td><td>'+time(a.i)+'</td><td>'+fmt(a.take)+'</td><td>'+fmt(a.saving)+'</td></tr>').join('')+'</tbody></table>';
     };
     solver.onerror=()=>{stop('求解器未能启动，请检查网络后重试');solver?.terminate();solver=null};
   }
   solver.postMessage({id:version,c:conf,approved,h:windowH});
 }
 function refresh(){
   const {state,scan,meterInfo,monthly,rates,readings,bill,base,step}=last;
   version++;clearTimeout(delay);resetPlan();curve=[];conf=null;stop('正在按 12 个提前范围核算…');$('flexStatus').classList.remove('bad');
   $('basis').textContent='待核算';$('flexOrigin').textContent='';
   $('thresholdLink').textContent=$('scope').value==='peak'?'查看八测点记录':'同步降温 ≥ '+step+' ℃';
   const p=rates(),price=Array.from({length:24},(_,i)=>p[band(i)]),dates=state.days,scope=$('scope').value;
   if(!bill||!p.every(Number.isFinite))return stop('请先核对上方账单与单价');
   if(p.some((v,i)=>i>0&&v<p[i-1]))return stop('此项复核按谷、平、高峰、尖峰单价依次不降低计算，请核对电价');
   if(meterInfo&&!monthly&&(meterInfo.start!==dates[0]||meterInfo.hours!==dates.length*24))return stop('电表与库温日期未对齐。请同时导入同一期间的两份记录。');
   const q=bill.q??(monthly?$('q').valueAsNumber:null);
   const fallback=!state.custom&&bill.q==null&&(monthly?!$('q').value&&!$('c').value:readings().every(e=>e===null));
   if(!(q>0)&&!fallback)return stop('请填入与库温记录同期的制冷电量或完整分档数据');
   const wide=scope==='wide';
   const src=(wide?scan.trace:scan.peak).filter(a=>scope==='peak'||a.dir===-1&&(!wide||price[a.i%24]>p[0])).map(a=>a.i).sort((a,b)=>a-b);
   if(!src.length)return stop('当前范围没有符合条件的时段');
   const meter=!monthly?meterInfo?.hourly:null;
   conf={src,dates,wide,price,delta:scan.trace.map(a=>a.delta),q:fallback?base:q,blocks:monthly?null:meterInfo?.blocks,cost:bill.cost??null,meter,volumes:monthly?null:readings(),band:price.map((v,i)=>band(i))};
   $('basis').textContent=fallback?'表列分摊量 · 理论下限':meter?'已计入分时电量':conf.blocks?'已计入抄表差额':bill.cost?'已计入原电费':'只有总电量 · 理论下限';
   $('flexOrigin').textContent=dates[0]+' 至 '+dates.at(-1)+'　'+fmt(conf.q)+' 度　'+(wide?'非谷电时段只配当日更早的谷电小时。':'尖峰时段只配当日 18 时前更低价的小时。')+(fallback?'暂无同口径电费。':'');
   delay=setTimeout(()=>send(null),90);
 }
 let last;
 function update(config){last=config;refresh()}
 $('scope').onchange=refresh;
 for(const h of Flex.horizons){
   const b=document.createElement('button');b.value=h;b.innerHTML='<span>'+h+' h</span><small>…</small>';b.setAttribute('aria-pressed',String(h===windowH));b.setAttribute('aria-label','最多提前 '+h+' 小时');
   b.onclick=()=>{if(windowH===h)return;windowH=h;resetPlan();if(curve.length)version++;for(const el of $('horizons').children)el.setAttribute('aria-pressed',String(el===b));draw()};
   $('horizons').append(b);
 }
 const stamp=i=>Flex.text(conf.dates,i);
 $('frontier').onclick=()=>csv('降费目标与调节门槛',[['范围','制冷电量(度)','原电量电费(元)','最多提前(小时)','可配谷电(小时)','调节门槛(kW)','口径'],...curve.map(r=>[$('scope').selectedOptions[0].textContent,conf.q,conf.cost??'',r.h,r.eligible,r.k==null?'不可达':+r.k.toFixed(5),$('basis').textContent])]);
 $('routeList').onclick=()=>csv('优先核对时段',[['原时段开始','待核对低价时段开始','相隔小时','每度价差','八点温差中位数℃','实际操作记录','化霜记录','现场备注'],...possible.map(a=>[stamp(a.i),stamp(a.j),a.i-a.j,+a.spread.toFixed(6),a.delta??'','','',''])]);
 $('pairFile').onclick=()=>csv('可调电量现场核定',[Flex.fields,...Flex.links(conf,windowH).map(a=>[stamp(a.i),stamp(a.j),'','',''])]);
 $('pairLoad').onclick=()=>$('pairLocal').click();
 $('pairLocal').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   const id=++version;resetPlan();
   try{
     if(!conf?.cost)throw Error('请先填写同期电费和电量，或导入分时电量');
     if(file.size>5000000)throw Error('核定表请控制在 5 MB 以内');
     const raw=Papa.parse(await file.text(),{skipEmptyLines:'greedy'});if(id!==version)return;
     if(raw.errors.length)throw Error('请核对核定表 CSV 格式');
     const approved=Flex.parse(raw.data,conf,windowH);
     msg('planStatus','正在核算 '+approved.pairs.length+' 个已确认组合…');
     send(approved);
   }catch(err){if(id===version)msg('planStatus',err.message,true)}
 };
 $('solved').onclick=()=>csv('核定时段移峰排程',[['提前至','补入电量(度)','原时段','减少电量(度)','电费差额(元)'],...output.map(a=>[stamp(a.j),a.add,stamp(a.i),a.take,a.saving])]);
 for(const k of ['bestPairs','watchRows'])$(k).onclick=e=>{const b=e.target.closest('button[data-hour]');if(b)jump(+b.dataset.hour)};
 const names={fixed:'固定时刻',simple:'历史均温',once14:'14 时选定',roll1:'提前一小时滚动',roll0:'整点滚动核对'};
 const times=r=>r.y.flatMap((yes,i)=>yes?[time(i+18)]:[]).join('、')||'无';
 function watch(state,step){
   const id=++auditId;
   $('watch').hidden=state.days.length<17;
   if($('watch').hidden)return;
   $('watchCsv').disabled=true;$('watchRows').replaceChildren();$('watchScores').replaceChildren();msg('watchSummary','正在按天回测…');
   if(!triage){
     triage=new Worker('watch-worker.js?v=move1');
     triage.onerror=()=>{msg('watchSummary','核对模型加载失败，请刷新后重试',true);triage?.terminate();triage=null};
   }
   triage.onmessage=({data})=>{
     if(data.id!==auditId)return;
     if(data.error)return msg('watchSummary',data.error,true);
     slots=data.slots;$('watchCsv').disabled=false;
     const n=slots.length;
     msg('watchSummary',state.days[16]+' 至 '+state.days.at(-1)+'，每天选择一个小时核对。命中按八测点同步降温 ≥ '+step+' ℃ 统计。');
     show($('watchScores'),Object.entries(names).map(([k,name])=>{
       const count=slots.reduce((s,r)=>s+r.hit[k],0);
       return '<div><span>'+name+'</span><i style="--score:'+100*count/n+'%"></i><b>'+count+' / '+n+' 天</b></div>'
     }).join(''));
     $('watchRows').innerHTML=slots.map(r=>'<tr><td>'+state.days[r.day-1]+'</td><td>'+times(r)+'</td>'+Object.keys(names).map(k=>'<td>'+button((r.day-1)*24+r.chosen[k],time(r.chosen[k])+(r.hit[k]?' 命中':''))+'</td>').join('')+'</tr>').join('');
     $('watchCsv').onclick=()=>csv('逐日尖峰核对',[['日期','实际同步降温起点',...Object.values(names).flatMap(t=>[t,t+'命中'])],...slots.map(r=>[state.days[r.day-1],times(r),...Object.keys(names).flatMap(k=>[time(r.chosen[k]),r.hit[k]])])]);
   };
   triage.postMessage({id,data:state.values,step});
 }
 function reset(){$('scope').value='wide';windowH=4}
 return {update,watch,reset};
};
