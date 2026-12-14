/* Binds the power screening, authorised interval allocation and one-shift audit. */
'use strict';
const ShiftPanel=({$,fmt,msg,show,metric,time,band,csv,jump})=>{
 let solver,triage,version=0,auditId=0,delay,conf=null,curve=[],windowH=4,possible=[],output=[],slots=[];
 const endTime=i=>i%24===23?'24:00':time(i+1);
 const label=i=>time(i)+'–'+endTime(i);
 const dated=i=>Flex.text(conf.dates,i).slice(5)+'–'+endTime(i);
 const interval=()=> $('scope').value==='both'?'前后最多相隔 ':'最多提前 ';
 const deltaTime=a=>Math.abs(a.i-a.j);
 const button=(i,title)=>'<button class="linkTime" data-hour="'+i+'">'+title+'</button>';
 const resetPlan=()=>{output=[];$('solved').disabled=true;$('planList').hidden=true;msg('planStatus','')};
 function stop(s){
   for(const b of $('horizons').children){b.lastElementChild.textContent='…';b.setAttribute('aria-pressed',String(+b.value===windowH));b.setAttribute('aria-label',interval()+b.value+' 小时')}
   msg('flexStatus',s,true);$('flexResults').hidden=true;
   for(const x of ['pairFile','pairLoad','frontier','routeList'])$(x).disabled=true;
 }
 function candidates(){
   const p=conf.price;
   return Flex.nearest(conf,windowH).map(a=>({...a,delta:conf.delta[a.i]??null,spread:p[a.i%24]-p[a.j%24]}))
     .sort((a,b)=>b.spread-a.spread||(a.delta??100)-(b.delta??100)||deltaTime(a)-deltaTime(b)||a.i-b.i);
 }
 function draw(){
   if(!conf||!curve.length)return;
   for(const b of $('horizons').children){
     const t=curve[+b.value-1],label=t.k==null?'不可达':fmt(t.k,1);
     b.setAttribute('aria-pressed',String(+b.value===windowH));
     b.setAttribute('aria-label',interval()+b.value+' 小时，'+label+(t.k==null?'':' 千瓦'));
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
   const later=possible.filter(a=>a.j>a.i).length;
   const overnight=possible.filter(a=>Math.floor(a.j/24)!==Math.floor(a.i/24)).length;
   const nights=new Map();
   for(const a of possible){
     if(Math.floor(a.i/24)===Math.floor(a.j/24))continue;
     if(!nights.has(a.j))nights.set(a.j,[]);
     nights.get(a.j).push(a);
   }
   $('overnight').hidden=!nights.size;
   $('overnight').onclick=()=>csv('跨日补冷核对',[['来源日期','源时段个数','各源时段起点','最近谷电起点','八点温差中位数℃','实际制冷记录','化霜与作业','对应补冷记录','现场核实意见'],...[...nights].sort((a,b)=>b[1].length-a[1].length||a[0]-b[0]).map(([j,set])=>{
      const group=set.slice().sort((a,b)=>a.i-b.i);
      return [conf.dates[Math.floor(group[0].i/24)],group.length,group.map(a=>time(a.i)).join('、'),Flex.text(conf.dates,j),group.map(a=>fmt(a.delta)).join('、'),'','','','']
   })]);
   const breakdown=conf.both?'最近谷电时段对应提前 '+(possible.length-later)+' 个、延后 '+later+' 个，其中 '+overnight+' 个跨日，指向 '+nights.size+' 个接收小时。':'';
   msg('flexWhy',k==null?fail:interval()+windowH+' 小时，至少有一个小时需要增用或减用约 '+fmt(k,1)+' 度电。'+breakdown+'现场可调能力仍需核实。',k==null);
   $('bestPairs').innerHTML=possible.slice(0,5).map(a=>'<tr><td>'+button(a.i,dated(a.i))+'</td><td>'+(conf.both?dated(a.j):label(a.j))+'</td><td>'+Flex.direction(a)+' '+deltaTime(a)+' 小时</td><td>'+fmt(a.spread,6)+'</td><td>'+(a.delta==null?'—':fmt(a.delta)+' ℃')+'</td></tr>').join('')||'<tr><td colspan="5">间隔内没有更便宜的对应时段</td></tr>';
 }
 function send(approved){
   if(!solver){
     solver=new Worker('flex-worker.js?v=pilot1');
     solver.onmessage=({data:{id,error,result}})=>{
       if(id!==version)return;
       if(error){if(curve.length)msg('planStatus',error,true);else stop(error);return}
       if(Array.isArray(result)){curve=result;draw();return}
       const {moves,saving,cost}=result;
       output=moves.sort((a,b)=>a.j-b.j||a.i-b.i);
       $('solved').disabled=!output.length;
       msg('planStatus','核定组合内最多可少付 '+fmt(saving)+' 元，占原电费 '+fmt(100*saving/cost)+'%。'+(saving+.00001>=.1*cost?'计算结果达到目标，待现场验证。':'距离 10% 还差 '+fmt(.1*cost-saving)+' 元。'));
       $('planList').hidden=!output.length;
       $('planList').innerHTML='<table><thead><tr><th>接收时间</th><th>补入 · 度</th><th>原时段</th><th>方向</th><th>减用 · 度</th><th>价差收益 · 元</th></tr></thead><tbody>'+output.map(a=>'<tr><td>'+Flex.text(conf.dates,a.j)+'</td><td>'+fmt(a.add)+'</td><td>'+Flex.text(conf.dates,a.i)+'</td><td>'+Flex.direction(a)+' '+deltaTime(a)+' 小时</td><td>'+fmt(a.take)+'</td><td>'+fmt(a.saving)+'</td></tr>').join('')+'</tbody></table>';
     };
     solver.onerror=()=>{stop('求解器未能启动，请检查网络后重试');solver?.terminate();solver=null};
   }
   solver.postMessage({id:version,c:conf,approved,h:windowH});
 }
 function refresh(){
   const {state,scan,meterInfo,monthly,rates,readings,bill,base,step}=last;
   version++;clearTimeout(delay);resetPlan();curve=[];conf=null;stop('正在按 12 个时间范围核算…');$('flexStatus').classList.remove('bad');
   $('basis').textContent='待核算';$('flexOrigin').textContent='';
   $('thresholdLink').textContent=$('scope').value==='peak'?'查看八测点记录':'同步降温 ≥ '+step+' ℃';
   const p=rates(),price=Array.from({length:24},(_,i)=>p[band(i)]),dates=state.days,scope=$('scope').value;
   if(!bill||!p.every(Number.isFinite))return stop('请先核对上方账单与单价');
   if(p.some((v,i)=>i>0&&v<p[i-1]))return stop('此项复核按谷、平、高峰、尖峰单价依次不降低计算，请核对电价');
   if(meterInfo&&!monthly&&(meterInfo.start!==dates[0]||meterInfo.hours!==dates.length*24))return stop('电表与库温日期未对齐。请同时导入同一期间的两份记录。');
   const q=bill.q??(monthly?$('q').valueAsNumber:null);
   const fallback=!state.custom&&bill.q==null&&(monthly?!$('q').value&&!$('c').value:readings().every(e=>e===null));
   if(!(q>0)&&!fallback)return stop('请填入与库温记录同期的制冷电量或完整分档数据');
   const both=scope==='both',wide=both||scope==='wide';
   const src=(wide?scan.trace:scan.peak).filter(a=>scope==='peak'||a.dir===-1&&(!wide||price[a.i%24]>p[0])).map(a=>a.i).sort((a,b)=>a-b);
   if(!src.length)return stop('当前范围没有符合条件的时段');
   const meter=!monthly?meterInfo?.hourly:null;
   conf={src,dates,wide,both,price,delta:scan.trace.map(a=>a.delta),q:fallback?base:q,blocks:monthly?null:meterInfo?.blocks,cost:bill.cost??null,meter,volumes:monthly?null:readings(),band:price.map((v,i)=>band(i))};
   $('basis').textContent=fallback?'表列分摊量 · 理论下限':meter?'已计入分时电量':conf.blocks?'已计入抄表差额':bill.cost?'已计入原电费':'只有总电量 · 理论下限';
   $('flexOrigin').textContent=dates[0]+' 至 '+dates.at(-1)+'　'+fmt(conf.q)+' 度　'+(both?'非谷电时段可匹配账期内较早或较晚的谷电小时，跨日共用接收额度。':wide?'非谷电时段只配当日更早的谷电小时。':'尖峰时段只配当日 18 时前更低价的小时。')+(fallback?'暂无同口径电费。':'');
   delay=setTimeout(()=>send(null),90);
 }
 let last;
 function update(config){last=config;refresh()}
 $('scope').onchange=refresh;
 for(const h of Flex.horizons){
   const b=document.createElement('button');b.value=h;b.innerHTML='<span>'+h+' h</span><small>…</small>';b.setAttribute('aria-pressed',String(h===windowH));b.setAttribute('aria-label',interval()+h+' 小时');
   b.onclick=()=>{if(windowH===h)return;windowH=h;resetPlan();if(curve.length)version++;for(const el of $('horizons').children)el.setAttribute('aria-pressed',String(el===b));draw()};
   $('horizons').append(b);
 }
 const stamp=i=>Flex.text(conf.dates,i);
 $('frontier').onclick=()=>csv('降费目标与调节门槛',[['范围','制冷电量(度)','原电量电费(元)',conf.both?'前后最大间隔(小时)':'最多提前(小时)','可配谷电(小时)','调节门槛(kW)','口径'],...curve.map(r=>[$('scope').selectedOptions[0].textContent,conf.q,conf.cost??'',r.h,r.eligible,r.k==null?'不可达':+r.k.toFixed(5),$('basis').textContent])]);
 const way=(a,head='方向')=>conf.both?[a?Flex.direction(a):head]:[];
 $('routeList').onclick=()=>csv('优先核对时段',[['原时段开始','待核对低价时段开始','相隔小时',...way(),'每度价差','八点温差中位数℃','实际操作记录','化霜记录','现场备注'],...possible.map(a=>[stamp(a.i),stamp(a.j),deltaTime(a),...way(a),+a.spread.toFixed(6),a.delta??'','','',''])]);
 $('pairFile').onclick=()=>csv('可调电量现场核定',[Flex.fieldsFor(conf),...Flex.links(conf,windowH).map(a=>[stamp(a.i),stamp(a.j),'','','',...way(a)])]);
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
 $('solved').onclick=()=>csv('核定时段移峰排程',[[conf.both?'转至':'提前至','补入电量(度)','原时段','减少电量(度)','电费差额(元)',...way()],...output.map(a=>[stamp(a.j),a.add,stamp(a.i),a.take,a.saving,...way(a)])]);
 for(const k of ['bestPairs','watchRows'])$(k).onclick=e=>{const b=e.target.closest('button[data-hour]');if(b)jump(+b.dataset.hour)};
 const names={fixed:'固定时刻',simple:'历史均温',once14:'14 时选定',roll1:'提前一小时滚动',roll0:'整点滚动核对'};
 const times=r=>r.y.flatMap((yes,i)=>yes?[time(i+18)]:[]).join('、')||'无';
 function watch(state,step){
   const id=++auditId;
   $('watch').hidden=state.days.length<17;
   if($('watch').hidden)return;
   $('watchCsv').disabled=true;$('watchRows').replaceChildren();$('watchScores').replaceChildren();msg('watchSummary','正在按天回测…');
   if(!triage){
     triage=new Worker('watch-worker.js?v=pilot1');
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
 function reset(){$('scope').value=new URLSearchParams(location.search).get('scope')==='both'?'both':'wide';windowH=4}
 return {update,watch,reset};
};
