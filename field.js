'use strict';
(()=>{
 const $=id=>document.getElementById(id),fmt=(n,d=2)=>n.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function show(el,s){el.innerHTML=s;if(!reduce.matches)el.animate([{opacity:.4,transform:'translateY(2px)'},{opacity:1,transform:'none'}],{duration:180})}
 function msg(id,text,warn=false){const el=$(id);el.textContent=text;el.classList.toggle('bad',warn);el.hidden=!text}
 const metric=(name,value)=>'<div><span>'+name+'</span><b>'+value+'</b></div>';
 const band=h=>Field.names.indexOf(observations.tariff.find(r=>r[1]<=h&&h<r[2])[0]);
 const defaults=Field.names.map(n=>observations.tariff.find(r=>r[0]===n)[3]);
 const time=i=>String(i%24).padStart(2,'0')+':00';
 const readings=()=>Field.names.map((n,i)=>$('v'+i).value===''?null:$('v'+i).valueAsNumber);
 const rates=()=>Field.names.map((n,i)=>$('p'+i).valueAsNumber);
 const valuesToForm=(p,e=[])=>Field.names.forEach((n,i)=>{$('p'+i).value=p[i];$('v'+i).value=e[i]??''});
 const sensorNames=['库房最高温','回风最高温','回风测点温差'];
 const month=observations.power.slice(1,4).reduce((s,n)=>s+n,0);
 const stamp=i=>'2026-07-'+String(i+1).padStart(2,'0');
 let state=null,chart=null,bill=null,serial=0;
 const byHour=i=>state.pred[i-8*24];
 function csv(name,rows){
   const url=URL.createObjectURL(new Blob(['\ufeff'+Papa.unparse(rows)],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download=name+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)
 }
 for(const i of [3,2,1,0]){
   const n=Field.names[i];
   $('grid').insertAdjacentHTML('beforeend','<b>'+n+'</b><input id="p'+i+'" type="number" min="0" max="100" step="any" aria-label="'+n+'单价"><input id="v'+i+'" type="number" min="0" step="any" placeholder="待填" aria-label="'+n+'电量">')
 }
 for(let h=0;h<24;h++)$('hour').add(new Option(time(h),h));
 function assess(){
    const p=rates(),e=readings();$('save').disabled=true;
    try{bill=Field.assess(p,e)}catch(err){bill=null;msg('state','核对输入',true);$('meter').replaceChildren();msg('why','');msg('verdict',err.message,true);return}
    const r=bill,lo=Field.names[p.indexOf(r.lo)];
    if(r.q==null){
       const n=e.filter(v=>v===null).length;
       const plain=p.every((v,i)=>v===defaults[i]);
       msg('state',n===4?'待补分时电量':'还差 '+n+' 档电量');
       show($('meter'),metric('原均价至少 · 元/度',fmt(r.limit,4))+metric('最大价差 · 元/度',fmt(r.spread,6))+metric('至少需转移 · 占比',r.cap>=.1?fmt(100*r.minFraction,2)+'%':'不可达'));
       const rule=r.cap<.1?'当前价差不足以靠等电量错峰降费 10%。':'只靠错峰降费 10%，原平均电价至少要达到 '+fmt(r.limit,4)+' 元/度。';
       msg('verdict',rule);
       msg('why',plain&&!state.custom&&n===4?'七月表列制冷电量 '+fmt(month)+' 度，其中压缩机和蒸发冷按比例分摊。按此口径，理论上至少需转移 '+fmt(Math.ceil(month*r.minFraction),0)+' 度。实际降费率待分时电量核算。':'填齐四档电量后，按实际用电结构计算电费、错峰上限与所需转移量。');
    }else{
       $('save').disabled=false;
       const ok=r.needed!=null;
       msg('state',ok?'需核对可调容量':'等电量错峰不足',!ok);
       show($('meter'),metric('原电量电费 · 元',fmt(r.cost))+metric('降费目标 · 元',fmt(r.target))+metric('错峰理论上限',fmt(r.rate)+'%'));
       msg('verdict',ok?'按当前电价和电量，至少需向'+lo+'段转移 '+fmt(Math.ceil(r.needed*100)/100)+' 度，才能达到 10% 目标。':'按全部电量移至最低价时段计算，仍距 10% 目标差 '+fmt(r.target-r.space)+' 元。',!ok);
       msg('why','合计 '+fmt(r.q)+' 度，均价 '+fmt(r.avg,4)+' 元/度。'+(ok?'按价差从大到小计，需转出'+r.moves.map(x=>Field.names[x.i]+' '+fmt(x.volume)+' 度').join('、')+'。实际可移量需核对机组与库温记录。':'纯错峰最多可少付 '+fmt(r.space)+' 元。'));
    }
 }
 function draw(){
    const d=+$('date').value,h=+$('hour').value,idx=d*24+h,pt=byHour(idx),arr=state.values.slice(d*24,d*24+24);
    const p=rates(),prices=arr.map((_,k)=>Number.isFinite(p[band(k)])?p[band(k)]:null);
    const peaks=arr.map(Field.warm),fc=arr.map((_,k)=>byHour(d*24+k));
    const date=state.days[d];
    $('raw').hidden=state.custom;
    if(!state.custom)$('raw').href='requirements.html?v=field1#temperature-'+(d+1);
    $('tag').textContent=state.custom?'本机导入':'七月实测';
    show($('tempMetrics'),metric(time(h)+' 实测 · ℃',fmt(peaks[h]))+metric('未来 3 小时预测 · ℃',pt?fmt(pt.p):'训练期')+metric('未来 3 小时实测 · ℃',pt?.actual!=null?fmt(pt.actual):'待回验')+metric('预测偏差 · ℃',pt?.actual!=null?((pt.p>pt.actual?'+':'')+fmt(pt.p-pt.actual)):'—'));
    const keys=pt?.flags.map(i=>sensorNames[i]).join('、');
    msg('warning',!pt?'前 8 天用于训练，保留原始观测。':keys?'建议复核　'+keys+'超过此前 7 天的第 95 百分位。请核对该时段的作业和机组记录。':'当前测点未触发复核信号。预测只反映历史操作下的温度变化。',!!keys);
    msg('forecastType',!pt?'初始训练期':idx<384?'每日更新岭回归 · 偏差校准期':'高温复核估计 · 原预测 '+fmt(pt.raw)+' ℃');
    const act=state.log[date]||{};
    msg('activity','当日单据　入库 '+(act.incoming==null?'未见记录':fmt(act.incoming,0)+' 箱')+'　出库 '+(act.outgoing==null?'未见记录':fmt(act.outgoing,0)+' 箱'));
    const span=pt?[h+1,h+3]:null;
    const marks=Array.from({length:pt?Math.max(24,h+4):24},(_,i)=>i);
    for(let i=24;i<marks.length;i++){
       const a=state.values[d*24+i];
       peaks.push(a?Field.warm(a):null);
       prices.push(Number.isFinite(p[band(i%24)])?p[band(i%24)]:null)
    }
    const predicted=marks.map(i=>pt&&span[0]<=i&&i<=span[1]?pt.p:null);
    const lines=[
      {label:'实测最暖测点 · ℃',data:peaks,borderColor:'#155fcc',backgroundColor:'#155fcc',pointRadius:marks.map(i=>i===h?5:2),borderWidth:2.4,tension:0},
      {label:'预测未来 3 小时最高温 · ℃',data:predicted,borderColor:'#b06a0a',backgroundColor:'#b06a0a',borderDash:[5,4],pointRadius:2.5,borderWidth:2},
      {label:'电价 · 元/度',type:'bar',order:2,yAxisID:'price',data:prices,backgroundColor:'#e2edf9',hoverBackgroundColor:'#c9dcf8',barPercentage:1,categoryPercentage:.95,borderRadius:3}];
    const labels=marks.map(i=>i<24?time(i):"次日 "+time(i));
    if(chart){chart.data.labels=labels;chart.data.datasets=lines;chart.update(reduce.matches?'none':undefined)}
    else chart=new Chart($('chart'),{type:'line',data:{labels,datasets:lines},options:{
       maintainAspectRatio:false,responsive:true,animation:reduce.matches?false:{duration:200},interaction:{intersect:false,mode:'index'},
       onClick:(_,els)=>{if(els.length&&els[0].index<24){$('hour').value=els[0].index;draw()}},
       plugins:{legend:{display:false}},scales:{
          y:{grid:{color:'#e8eff8'},border:{display:false},ticks:{maxTicksLimit:6,callback:v=>v+'°'}},
          price:{position:'right',beginAtZero:true,grid:{display:false},border:{display:false},ticks:{maxTicksLimit:5}},
          x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:false,callback:function(v){return v%(this.width<570?6:2)===0?time(v):null}}}
       }
    }});
    $('table').innerHTML=marks.slice(0,24).map(i=>'<tr class="'+(i===h?'sel':'')+'"><td>'+time(i)+'</td><td>'+(prices[i]??'—')+'</td><td>'+fmt(peaks[i])+'</td><td>'+(pt?fmt(fc[i].p):'—')+'</td><td>'+(fc[i]?.actual!=null?fmt(fc[i].actual):'—')+'</td><td>'+(fc[i]?.flags.map(j=>sensorNames[j]).join('、')||'—')+'</td></tr>').join('');
 }
 function render(data,d){
    state=data;
    $('date').replaceChildren(...state.days.map((s,i)=>new Option(s,i)));
    $('date').value=d;$('hour').value=16;assess();draw();
 }
 function restore(){
   serial++;valuesToForm(defaults);msg('notice','');msg('source','同一制冷回路，同一账期');
   const log={};
   for(const [key,arr] of [['incoming',observations.inbound],['outgoing',observations.outbound]])for(const [d,v]of arr){
      const rec=log[stamp(d-1)]??={};rec[key]=(rec[key]??0)+v
   }
   const t=observations.temperature;
   render({custom:false,values:t,pred:Field.forecast(t),days:Array.from({length:31},(_,i)=>stamp(i)),log},20);
 }
 $('grid').addEventListener('input',e=>{
   serial++;msg('notice','');
   if(e.target.id.startsWith('v'))msg('source','手工录入 · 同一账期');
   assess();if(e.target.id.startsWith('p'))draw();
 });
 $('date').onchange=draw;$('hour').onchange=draw;$('reset').onclick=restore;
 $('template').onclick=()=>{csv('制冷分时电量模板',[Logs.template]);msg('notice','按时段开始时间填写区间电量，每 15 分钟或每小时一行，从零点起连续填写完整日。')};
 $('save').onclick=()=>csv('制冷分档输入',[Logs.four,...Field.names.map((n,i)=>[n,rates()[i],readings()[i]])]);
 $('upload').onclick=()=>$('files').click();
 $('files').onchange=async e=>{
    const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
    const id=++serial;msg('notice','正在本机读取…');
    try{
       const a=await Logs.read(files,band);if(id!==serial)return;
       if(a.volumes){
          valuesToForm(a.p||rates(),a.volumes);msg('source',a.period)
       }else if(a.values){
          valuesToForm(rates());msg('source','同一制冷回路，同一账期')
       }
       if(a.values)render({...a,custom:true},Math.max(8,a.days.length-2));else{assess();draw()}
       msg('notice',[a.values?'已读取 '+a.days.length+' 天库温，完成 '+a.pred.filter(x=>x.actual!=null).length+' 个窗口回测。':'',a.volumes?'已按四档电价核算制冷电费。':'分时电量留空。'].join(''));
    }catch(e){if(id===serial)msg('notice','导入失败，原输入已保留。'+(/[\u4e00-\u9fff]/.test(e.message)?e.message:'请检查文件格式和表头。'),true)}
 };
 $('export').onclick=()=>csv('整点库温回测',[
   ['预测起点','实测最暖测点(℃)','预测未来3小时最高(℃)','实测未来3小时最高(℃)','预测减实测(℃)','复核信号','每日更新原预测(℃)','模型阶段'],
   ...state.pred.map(r=>[state.days[Math.floor(r.i/24)]+' '+time(r.i),Field.warm(state.values[r.i]),+r.p.toFixed(5),r.actual??'',r.actual===null?'':+(r.p-r.actual).toFixed(5),r.flags.map(j=>sensorNames[j]).join('、'),+r.raw.toFixed(6),r.i>=384?'高温复核估计':'偏差校准期'])
 ]);
 restore();
})();
