'use strict';
(()=>{
 const {cases,bounds,conflicts}=rhythm.focus;
 const A=WindowAudit,p=A.stamps(T.length,observations.tariff),all=cases.map((e,i)=>({...e,i})).sort((a,b)=>b.priority-a.priority||a.a-b.a);
 const gains=[A.margins(p,cases.filter(c=>c.priority)),A.margins(p,cases),A.margins(p)];
 const bands=['优先 46 段','全部 91 段','全月任意小时'];
 const num=(n,d=2)=>n.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
 const pct=n=>Math.abs(n-.10)<.00005&&Math.abs(n-.10)>1e-10?(n<.10?'略低于 10%':'略高于 10%'):num(n*100)+'%';
 const pad=n=>String(n).padStart(2,'0');
 const label=(a,b)=>(Math.floor(a/24)+1)+' 日 '+pad(a%24)+'–'+(Math.floor(b/24)>Math.floor(a/24)?(b%24===0?'24':'次日 '+pad(b%24)):pad(b%24))+' 时';
 for(const r of all)$('pick').add(new Option((r.priority?'优先':'其他')+' · '+label(r.a,r.b),r.i));
 $('pick').value=cases.findIndex(r=>r.a===16*24+22);
 function inspect(){
   const i=Number($('pick').value),{a,b,step}=cases[i];
   const rows=p.slice(a,b).map((v,j)=>[a+j,a+j+step,v,p[a+j+step]]);
   const hourly=(t,rate)=>'<span><i>'+(Math.floor(t/24)>Math.floor(a/24)?'次日 ':'')+pad(t%24)+' 时</i> '+num(rate,6)+'</span>';
   $('comparePrice').innerHTML='<div class="headRate"><span>原时段</span><span>'+(step===1?'延后':'提前')+'一小时</span><span>单价降幅</span></div>'+
     rows.map(([s,t,x,y])=>'<div>'+hourly(s,x)+hourly(t,y)+'<b>'+pct(1-y/x)+'</b></div>').join('');
   $('caseNote').textContent='实测最高库温从 '+warm[a].toFixed(1)+' ℃ 变为 '+warm[b].toFixed(1)+' ℃。'+
     (conflicts.some(pair=>pair.includes(i))?'7 月 28 日两段对照共用 13–14 时。':'')+'单价按元/度计，实际节费取决于各小时用电量。';
 }
 inspect();$('pick').onchange=()=>swap(inspect);
 let serial=0,measured=null;
 const area=$('outlook'),q=$('totalEnergy'),m=$('peakEnergy');
 const peakBox=$('peakCheck'),scope=['46','91','all'];
 function withLimit(Q,M,hourly,cost){
   const thresholds=scope.map(k=>Q/rhythm.net.capacity[k].hours);
   const values=hourly?[cases.filter(r=>r.priority),cases,undefined].map(x=>NetBill.cappedCost(hourly,p,x)):null;
   const ruled=thresholds.map((v,i)=>values?values[i]<.1*cost-1e-7:M&&M<v-1e-7);
   const idx=ruled.lastIndexOf(true);
   const caption=idx===2?'即使放宽到全月任意小时，也达不到 10%。':idx>=0?'只调'+bands[idx]+'达不到 10%。':M?'上限未排除 10%，实际降幅待验证。':'请核对原最大小时用量。';
   peakBox.innerHTML='<strong>调后每小时用电不超过原最大值</strong><div class="gateStats">'+thresholds.map((v,i)=>'<div>'+bands[i]+'<strong>'+(values?pct(values[i]/cost):num(v)+' 度')+'</strong>'+(values?'最多省 '+num(values[i])+' 元':'达到目标所需的原峰值')+'</div>').join('')+'</div>'+caption;
 }
 function message(text,error=false){
   peakBox.innerHTML='';
   area.classList.toggle('bad',error);area.textContent=text;
   $('saveAnalysis').hidden=true;
 }
 function limits(){
   ReviewCosts.update(null);
   const Q=sum(observations.power.slice(1,4));
   message('不限制调后小时用量时，七月表列制冷用电量为 '+num(Q)+' 度，含分摊量。若与计费电表一致，只调这 91 段要省下整月 10%，原最大整点小时用量至少约为 '+num(bounds[1].peakLimit.peak)+' 度。仅调优先 46 段，门槛约为 '+num(bounds[0].peakLimit.peak)+' 度。超过门槛仍需核对分时电量。');
   withLimit(Q);
 }
 function show(){
   ReviewCosts.update(measured);
   const actual=measured!==null;
   if(!q.validity.valid||!m.validity.valid)return message('请核对用电量，只填写正数。',true);
   if(!q.value&&!m.value)return limits();
   const Q=q.valueAsNumber,M=m.valueAsNumber;
   if((q.value&&!(Q>0&&Q<=1e10))||(m.value&&!(M>0&&M<=1e10)))return message('用电量需大于零且不超过 100 亿度。',true);
   if(!q.value)return message('填入同一电表七月总用电量后计算。');
   if(!m.value){message('不限制调后小时用量时，仅调 91 段要达到 10%，原最大小时用量至少约 '+num(Q/bounds[1].peakLimit.effectiveHours)+' 度。');withLimit(Q);return}
   const rows=gains.map(g=>actual?A.actual(p,g,measured):{ratio:A.optimistic(p,g,Q,M)});
   const no=rows.reduce((last,r,i)=>r.ratio<.10-1e-10?i:last,-1);
   const remark=['三种范围的理论上限均达到 10%，实际降幅待试点核验。','只调 46 段达不到 10%，其余两种范围仍需核验。','只调这 91 段达不到 10%，需另查其他时段。','按七月价表，整月等量前后移一小时也达不到 10%。'][no+1];
   const intro=actual?'按 744 小时实测电量和七月价表重算，电量电费 '+num(rows[0].cost)+' 元，目标节省 '+num(.1*rows[0].cost)+' 元。':'按月总量和最大整点小时用量推算，仅用于排除达不到目标的范围。';
   message('');
   area.innerHTML='<strong>不限制调后小时用量</strong><div>'+intro+'</div><div class="caps">'+rows.map((r,i)=>'<div>'+bands[i]+'<b>'+pct(r.ratio)+'</b>'+(actual?'最多省 '+num(r.maxSaving)+' 元':'降费上限')+'</div>').join('')+'</div><strong>'+remark+'</strong>';
   withLimit(Q,M,measured,rows[0].cost);
   $('saveAnalysis').hidden=!actual;
 }
 const reset=()=>{serial++;measured=null;q.value=m.value='';$('chooseMeter').value='';limits()};
 for(const el of [q,m])el.oninput=()=>{serial++;measured=null;try{show()}catch(err){message(err.message,true)}};
 $('clearBill').onclick=()=>swap(reset);
 $('importMeter').onclick=()=>$('chooseMeter').click();
 $('chooseMeter').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   const id=++serial;
   message('正在本机核对时间和电量…');
   try{
     const rec=await A.read(file);
     if(id!==serial)return;
     if(rec.start!==Date.UTC(2026,6,1)||rec.hourly.length!==p.length)throw Error('本页对应 2026 年 7 月，需覆盖 7 月 1 日至 31 日的 744 小时');
     const r=A.actual(p,gains[2],rec.hourly);
     const safe=v=>Number(v.toFixed(8));
     measured=rec.hourly;q.value=safe(r.kwh);m.value=safe(r.max);show();
   }catch(err){
     if(id===serial){
       reset();message('明细未导入。'+(/[\u4e00-\u9fff]/.test(err.message)?err.message:'请核对工作表格式。'),true);
     }
   }
 };
 $('saveAnalysis').onclick=()=>{
   if(!measured)return;
   const data=[['时段开始','实测用电量(度)','原单价(元/度)','电量电费(元)','不限制调后小时用量-优先46段降费上限(元)','不限制调后小时用量-全部91段降费上限(元)','不限制调后小时用量-全月相邻换时降费上限(元)']];
   measured.forEach((e,i)=>data.push(['2026-07-'+pad(1+Math.floor(i/24))+' '+pad(i%24)+':00',e,p[i],e*p[i],...gains.map(g=>g[i]*e)].map(x=>typeof x==='number'?Number(x.toFixed(8)):x)));
   const url=URL.createObjectURL(new Blob(['\ufeff',Papa.unparse(data)],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='七月逐小时电费与相邻调时上限.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 };
 limits();
})();
