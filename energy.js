'use strict';
(()=>{
 const $=id=>document.getElementById(id),txt=(id,t)=>$(id).textContent=t;
 const {temperature:T,inbound,outbound,power,tariff}=observations;
 const prices=WindowAudit.stamps(744,tariff);
 const n=(x,d=2)=>x.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
 const sum=a=>a.reduce((s,x)=>s+x,0),start=d=>(d-1)*24;
 const peak=(i,k=0)=>Math.max(...T[i].slice(k,k+4));
 const cool=i=>[0,4].every(k=>T[i].slice(k,k+4).filter((v,j)=>Math.round(10*v)-Math.round(10*T[i+1][j+k])>=1).length>=3);
 const state=d=>({d,out:sum(outbound.filter(a=>a[0]===d).map(a=>a[1])),qty:inbound.filter(a=>a[0]===d).length,initial:peak(start(d))});
 const usable=Array.from({length:30},(_,i)=>state(i+1)).filter(day=>!day.qty&&day.out>0);
 // Match only on pre-outcome attributes. Never rank on observed energy or cooling duration.
 const pairs=usable.flatMap(a=>usable.filter(b=>a.d<b.d&&(b.d-a.d)%7===0).map(b=>({
   days:[a,b],tempDiff:Math.abs(Math.round(10*a.initial)-Math.round(10*b.initial)),
   volDiff:Math.abs(a.out-b.out)/Math.max(a.out,b.out)
 }))).sort((x,y)=>x.tempDiff-y.tempDiff||x.volDiff-y.volDiff);
 const name=d=>'7 月 '+d+' 日';
 pairs.forEach(({days:[a,b]},i)=>$('days').add(new Option(name(a.d)+' 和 '+b.d+' 日',i)));
 txt('rule','7 月 1–30 日有出库、无入库单，且星期相同的日期组成 '+pairs.length+' 对。优先选零点最高库温最接近的两天，再按出库量相对差排序。出库差值除以较大值。7 月 31 日缺少次日记录。');
 let meter=null,span=31,chart=null;
 const pair=()=>pairs[Number($('days').value)];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function figures(){
   const kwh=meter?sum(meter):sum(power.slice(1,4));
   for(const [id,x] of [['total',kwh],['target',kwh*.9],['saving',kwh*.1]]){
     txt(id,n(x));const u=document.createElement('span');u.textContent='度';$(id).append(u);
   }
   txt('basis',meter?'7 月制冷用电 · 电表':'7 月制冷用电 · 含分摊');
   txt('source',meter?'按导入的 744 小时用电量重算。按 7 月分时电价折合 '+n(sum(meter.map((q,i)=>q*prices[i])))+' 元。':
    '风机用电 '+n(power[1])+' 度，压缩机和蒸发冷分摊 '+n(power[2]+power[3])+' 度。估算错峰节费还需逐时电量。');
   $('remove').hidden=!meter;
   $('meterOption').disabled=!meter;$('meterOption').textContent=meter?'用电量 度':'用电量（需电表）';
   if(!meter&&$('probe').value==='8')$('probe').value='0';
 }
 const stamp=h=>((h>=24?'次日 ':'')+String(h%24).padStart(2,'0')+':00');
 function plot(days){
   const k=Number($('probe').value),electric=k===8;
   const hours=Array.from({length:span+(electric?0:1)},(_,i)=>i);
   const datasets=days.map(({d},j)=>{
     const c=j?'#00836f':'#2164d1';
     return {label:name(d),data:hours.map(h=>electric?meter[start(d)+h]:peak(start(d)+h,k)),pointRadius:2,pointHoverRadius:4,pointHitRadius:14,borderWidth:2,backgroundColor:c,borderColor:c};
   });
   const labels=hours.map(stamp);
   $('trend').setAttribute('aria-label',datasets.map(v=>v.label).join('和')+'逐时'+$('probe').selectedOptions[0].textContent);
   if(chart){chart.data={labels,datasets};chart.options.scales.y.beginAtZero=electric;chart.update(reduced.matches?'none':undefined);return}
   chart=new Chart($('trend'),{type:'line',data:{labels,datasets},options:{
     maintainAspectRatio:false,animation:reduced.matches?false:{duration:260},interaction:{intersect:false,mode:'index'},
     plugins:{legend:{display:false},tooltip:{callbacks:{label:i=>i.dataset.label+'  '+n(i.parsed.y,$('probe').value==='8'?2:1)+($('probe').value==='8'?' 度':' ℃')}}},
     scales:{x:{ticks:{maxTicksLimit:8,maxRotation:0,color:'#4c637e'},grid:{display:false}},
     y:{beginAtZero:electric,ticks:{maxTicksLimit:6,color:'#4c637e'},grid:{color:'#e7eef7'},border:{display:false}}}
   }});
 }
 function table(id,rows){
   const el=$(id);el.replaceChildren();
   const head=el.createTHead(),body=el.createTBody();
   rows.forEach((row,i)=>{
     const r=(i?body:head).insertRow();
     row.forEach((s,j)=>{
       const cell=document.createElement(i&&j?'td':'th');
       if(!i||!j)cell.scope=i?'row':'col';
       cell.textContent=s;r.append(cell);
     });
   });
 }
 function render(){
   const {days,volDiff,tempDiff}=pair();
   const series=days.map(({d,out,initial})=>{
     const i=start(d),q=meter?.slice(i,i+span);
     return {d,out,initial,end:peak(i+span),cool:sum(Array.from({length:span},(_,h)=>+cool(i+h))),
       kwh:q&&sum(q),fee:q&&sum(q.map((v,h)=>v*prices[i+h]))};
   });
   const [a,b]=series;
   txt('why','两天均为周'+'日一二三四五六'[new Date(Date.UTC(2026,6,a.d)).getUTCDay()]+'，当天无入库单，出库箱数相差 '+n(volDiff*100,1)+'%，零点最高库温'+(tempDiff?'相差 '+n(tempDiff/10,1)+' ℃':'相同')+'。');
   $('legend').replaceChildren();
   series.forEach(v=>{const s=document.createElement('span');s.append(document.createElement('i'),name(v.d));$('legend').append(s)});
   const row=(title,fn)=>[title,...series.map(fn)],temp=x=>n(x,1)+' ℃';
   table('facts',[row('对比项',v=>name(v.d)),row('当天出库',v=>n(v.out,0)+' 箱'),row('零点最高库温',v=>temp(v.initial)),
    row(span===31?'次日 7 点最高':'次日零点最高',v=>temp(v.end)),row('同步降温',v=>v.cool+' 小时'),
    row('制冷用电',v=>meter?n(v.kwh)+' 度':'待导入'),row('分时电费',v=>meter?n(v.fee)+' 元':'待导入')]);
   const gap=Math.abs(a.cool-b.cool),endDiff=Math.abs(a.end-b.end);
   txt('inference',meter?'同期用电相差 '+n(Math.abs(a.kwh-b.kwh))+' 度，按 7 月电价相差 '+n(Math.abs(a.fee-b.fee))+' 元。两天均为历史运行记录。':
    '同步降温'+(gap?'相差 '+gap+' 小时':'时数相同')+'，末次最高库温'+(endDiff?'相差 '+n(endDiff,1)+' ℃':'相同')+'。需对照面板手记和电表，确认机组实际开了多久、用了多少电。');
   const parts=[[0,7],[7,16],[16,23],[23,24],...(span===31?[[24,31]]:[])];
   const segment=(d,l,r)=>Array.from({length:r-l},(_,h)=>start(d)+l+h);
   const hours=(d,l,r)=>sum(segment(d,l,r).map(i=>+cool(i)));
   const title=meter?'用电量':'同步降温';
   table('periods',[['时段',...days.map(v=>name(v.d)+' '+title)],...parts.map(([l,r])=>[
     stamp(l)+' – '+stamp(r),...days.map(({d})=>meter?n(sum(segment(d,l,r).map(i=>meter[i])))+' 度':hours(d,l,r)+' 小时')
   ])]);
   const early=hours(b.d,0,16)-hours(a.d,0,16);
   if(!meter&&early!==0&&Math.sign(early)===Math.sign(b.cool-a.cool)&&Math.abs(early)<=gap){
     txt('inference',name(early>0?b.d:a.d)+'多出 '+gap+' 个同步降温小时，其中 '+Math.abs(early)+' 个在当天 16 点前。末次最高库温相差 '+n(endDiff,1)+' ℃。先查面板手记与电表，确认实际运行时长和用电。');
   }
   $('day').setAttribute('aria-pressed',span===24);$('next').setAttribute('aria-pressed',span===31);
   plot(days);
 }
 $('days').onchange=render;$('probe').onchange=()=>plot(pair().days);
 $('day').onclick=()=>{span=24;render()};$('next').onclick=()=>{span=31;render()};
 $('export').onclick=()=>{
   const rows=[['时间','库温1℃','库温2℃','库温3℃','库温4℃','回风1℃','回风2℃','回风3℃','回风4℃','本小时同步降温','电价(元/度)','本小时电量(度)','本小时电费(元)','面板实际操作(待填)']];
   for(const {d} of pair().days)for(let h=0;h<=span;h++){
     const i=start(d)+h,last=h===span,t=new Date(Date.UTC(2026,6,1,i)).toISOString().slice(0,16).replace('T',' ');
     rows.push([t,...T[i].slice(0,8),last?'':cool(i)?'是':'否',last?'':prices[i],last||!meter?'':meter[i],last||!meter?'':(meter[i]*prices[i]).toFixed(6),'']);
   }
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob(['\ufeff'+Papa.unparse(rows)],{type:'text/csv;charset=utf-8'}));
   a.download='301库7月'+pair().days.map(x=>x.d).join('日与')+'日逐时对照.csv';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 let version=0;
 $('import').onclick=()=>{$('error').hidden=true;$('meter').showModal()};
 $('close').onclick=()=>$('meter').close();
 $('meter').onclose=()=>{version++;$('choose').disabled=false};
 $('choose').onclick=()=>$('file').click();
 $('remove').onclick=()=>{meter=null;figures();render()};
 $('file').onchange=async()=>{
   const f=$('file').files[0];$('file').value='';if(!f)return;
   const v=++version;$('choose').disabled=true;$('error').hidden=true;
   try{
     const {hourly,start}=await WindowAudit.read(f);
     if(v!==version)return;
     if(start!==Date.UTC(2026,6,1)||hourly.length!==744||hourly.some(x=>!Number.isFinite(x)||x<0)||!Number.isFinite(sum(hourly))||sum(hourly)<=0)
       throw Error('请导入 2026 年 7 月同一制冷回路完整有效的 744 小时或 2,976 个 15 分钟区间电量。');
     meter=hourly;$('meter').close();$('probe').value='8';figures();render();
   }catch(e){if(v===version){txt('error',/[\u4e00-\u9fa5]/.test(e.message)?e.message:'读取失败，请按电表模板填写。');$('error').hidden=false}}
   finally{if(v===version)$('choose').disabled=false}
 };
 figures();render();
 function review(result){
   if(result?.status==='no_plan'&&typeof result.reason==='string'){
     txt('planState','保留原计划。'+result.reason.slice(0,850));return;
   }
   const check=ok=>{if(!ok)throw Error('请选择完整的节电排程 result.json，包含 9 组模型结果、现场许可编号和恢复时段。')};
   const valid=s=>typeof s==='string'&&s.trim()&&s.length<=120;
   const eq=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<1e-5;
   const r=result,cases=r?.cases,steps=r?.proposed;
   check(r?.status==='research_only'&&r.objective==='energy'&&['timing_only','duration','target_c'].includes(r.adjustment)&&valid(r.scope)&&valid(r.approval_ref)&&
     Array.isArray(cases)&&cases.length===9&&new Set(cases.map(c=>c.model)).size===9&&
     Array.isArray(steps)&&steps.length>=2&&steps.length<=96&&r.measured_kwh_savings_pct===null&&r.measured_savings_pct===null);
   const firstRecovery=steps.findIndex(s=>s.recovery);
   check(firstRecovery>0&&steps.some(s=>s.reference_mode!==s.review_mode));
   const rows=[['起始时间','原档位','候选档位','面板预设','功率范围 kW','阶段']];
   steps.forEach((s,i)=>{
     check(valid(s.start)&&/^\d{4}-\d\d-\d\dT\d\d:(00|15|30|45):00$/.test(s.start)&&
       Date.parse(s.start+'Z')===Date.parse(steps[0].start+'Z')+i*900000&&
       valid(s.reference_mode)&&valid(s.review_mode)&&valid(s.approved_setting?.preset_ref)&&
       (r.adjustment==='target_c'?Number.isFinite(s.approved_setting.target_c):s.approved_setting.target_c===null)&&
       s.recovery===(i>=firstRecovery)&&(!s.recovery||s.reference_mode===s.review_mode)&&
       Array.isArray(s.kw_range)&&s.kw_range.length===2&&s.kw_range.every(v=>Number.isFinite(v)&&v>=-1e-6)&&s.kw_range[0]<=s.kw_range[1]);
     rows.push([s.start.slice(0,16).replace('T',' '),s.reference_mode,s.review_mode,s.approved_setting.preset_ref+(s.approved_setting.target_c===null?'':' '+s.approved_setting.target_c+' ℃'),s.kw_range.map(v=>n(v)).join(' – '),s.recovery?'恢复':'调节']);
   });
   for(const c of cases){
     for(const field of ['reference','candidate']){
       const power=c[field+'_kw'];
       check(Array.isArray(power)&&power.length===steps.length&&power.every(v=>Number.isFinite(v)&&v>=-1e-6)&&eq(sum(power)/4,c[field+'_kwh']));
     }
     for(const unit of ['kwh','yuan']){
       const net=c['net_'+unit],lower=c['stressed_net_'+unit];
       check(eq(c['reference_'+unit]-c['candidate_'+unit],net)&&Number.isFinite(lower)&&lower<=net+1e-6);
     }
   }
   const q=Math.min(...cases.map(c=>c.stressed_net_kwh)),f=Math.min(...cases.map(c=>c.stressed_net_yuan));
   check(q>1e-7&&f>=-1e-8&&eq(q,r.worst_stressed_net_kwh)&&eq(f,r.worst_stressed_net_yuan));
   txt('planName',r.scope+' · 许可编号 '+r.approval_ref);
   const pretty=v=>v>0&&v<.01?'不足 0.01':n(Math.max(0,v));
   txt('planScore','本次 '+steps.length*15+' 分钟，含 '+(steps.length-firstRecovery)*15+' 分钟恢复期。扣除历史误差后，9 组预测中最小节电量为 '+pretty(q)+' 度，最小节费额为 '+pretty(f)+' 元。');
   table('schedule',rows);$('planView').hidden=false;
   txt('planState','离线预测 · 供师傅复核，设备未执行。实测节电率以试点验收为准。');
 }
 $('loadPlan').onclick=()=>$('resultFile').click();
 $('resultFile').onchange=async()=>{
   const file=$('resultFile').files[0];$('resultFile').value='';if(!file)return;
   $('loadPlan').disabled=true;$('planView').hidden=true;$('schedule').replaceChildren();$('planState').classList.remove('bad');
   try{
     if(file.size>4*1024*1024)throw Error('文件过大，请选择本次计划的 result.json。');
     review(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
   }catch(e){
     txt('planState',e instanceof SyntaxError||!/[\u4e00-\u9fa5]/.test(e.message)?'结果文件读取失败，请选择本机程序生成的 result.json。':e.message);
     $('planState').classList.add('bad');
   }finally{$('loadPlan').disabled=false}
 };
})();
