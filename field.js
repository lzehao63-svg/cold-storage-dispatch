'use strict';
(()=>{
 const $=id=>document.getElementById(id),fmt=(n,d=2)=>n.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function show(el,s){el.innerHTML=s;if(!reduce.matches)el.animate([{opacity:.4,transform:'translateY(2px)'},{opacity:1,transform:'none'}],{duration:180})}
 function msg(id,text,warn=false){const el=$(id);el.textContent=text;el.classList.toggle('bad',warn);el.hidden=!text}
 const metric=(name,value)=>'<div><span>'+name+'</span><b>'+value+'</b></div>';
 const band=h=>Field.names.indexOf(observations.tariff.find(r=>r[1]<=h&&h<r[2])[0]);
 const defaults=Object.freeze(Field.names.map(n=>observations.tariff.find(r=>r[0]===n)[3]));
 const time=i=>String(i%24).padStart(2,'0')+':00';
 const readings=()=>Field.names.map((n,i)=>$('v'+i).value===''?null:$('v'+i).valueAsNumber);
 let tariff=defaults;
 const rates=()=>tariff.slice();
 function valuesToForm(p,e=[]){
   tariff=p===defaults?defaults:Object.freeze(p.slice());
   $('priceBasis').textContent=(tariff===defaults?'7 月电价':'导入电价')+' · 元/度';
   Field.names.forEach((n,i)=>{
     const item=$('p'+i),price=String(tariff[i]);
     item.value=price;
     if(item.textContent!==price)show(item,price);
     $('v'+i).value=e[i]??'';
   });
 }
 const sensorNames=['库房最高温','回风最高温','回风测点温差'];
 const month=observations.power.slice(1,4).reduce((s,n)=>s+n,0);
 const stamp=i=>'2026-07-'+String(i+1).padStart(2,'0');
 let monthly=true,method="guard",view="afternoon",scan=null,chosen=null,state=null,chart=null,bill=null,serial=0;
 let meterInfo=null;
 const jump=i=>{
    $('date').value=Math.floor(i/24);$('hour').value=i%24;draw();
    $('replay').scrollIntoView({behavior:reduce.matches?'instant':'smooth'})
 };
 const panel=ShiftPanel({$,fmt,msg,show,metric,time,band,csv,jump});
 const noonPanel=NoonPanel({$,show,metric,fmt,time,csv,jump});
 const ahead=ForwardPanel({$,fmt,metric,show,msg,time,csv,band,jump,switchMethod:k=>{method=k;ahead.method(k);draw()}});
 if(['forward','shift','heat','noon','watch','valley','replay'].includes(location.hash.slice(1))){
   const anchor=$(location.hash.slice(1)),start=location.hash;
   let active=true;
   const cancel=()=>{active=false};for(const event of ['pointerdown','wheel','touchstart','keydown'])window.addEventListener(event,cancel,{once:true,passive:true});
   const control=new ResizeObserver(()=>{
     if(active&&location.hash===start&&anchor&&!anchor.hidden)anchor.scrollIntoView({block:'start',behavior:'instant'});
   });
   control.observe(document.querySelector('main'));setTimeout(()=>{control.disconnect();for(const event of ['pointerdown','wheel','touchstart','keydown'])window.removeEventListener(event,cancel)},4000)
 }
 $('counterTemplate').onclick=()=>{csv('制冷电表累计读数',CounterLog.blank(state.days));msg('notice','填写同一电表的累计度数。17 时可留空，其余时刻按电价交界点填写。用「导入 Excel / CSV」重新读入。')};
 const byHour=i=>state.pred[i-8*24];
 function csv(name,rows){
   const url=URL.createObjectURL(new Blob(['\ufeff'+Papa.unparse(rows)],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download=name+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)
 }
 for(const i of [3,2,1,0]){
   const n=Field.names[i];
   $('grid').insertAdjacentHTML('beforeend','<b>'+n+'</b><data id="p'+i+'"></data><input id="v'+i+'" type="number" min="0" step="any" placeholder="待填" aria-label="'+n+'电量">')
 }
 for(let h=0;h<24;h++)$('hour').add(new Option(time(h),h));
 function mode(useMonth){
    monthly=useMonth;
    $('monthly').hidden=!monthly;
    $('monthlyTab').setAttribute('aria-pressed',String(monthly));
    $('bandsTab').setAttribute('aria-pressed',String(!monthly));
    $('grid').classList.toggle('simple',monthly);
    $('source').hidden=monthly;
    $('template').lastChild.textContent=monthly?'月账单模板':'电表模板';
 }
 $('monthlyTab').onclick=()=>{mode(true);msg('notice','');assess()};
 $('bandsTab').onclick=()=>{mode(false);msg('notice','');assess()};
 $('monthly').oninput=()=>{serial++;msg('notice','');assess()};
 function assess(){
    assessBill();
    const options={state,scan,meterInfo,monthly,rates,readings,bill,base:month,step:+$('sensitivity').value};
    panel.update(options);ahead.update(options,method)
 }
 function assessBill(){
    const p=rates(),e=readings();$('save').disabled=true;
    try{
       const hasQ=$('q').value!=='',hasC=$('c').value!=='';
       if(monthly&&((hasQ&&($('q').valueAsNumber<=0||$('q').valueAsNumber>1e10))||(hasC&&($('c').valueAsNumber<=0||$('c').valueAsNumber>1e12))))throw Error('请核对数据，制冷电量和电量电费须为正数，单位为度和元');
       bill=monthly&&hasQ&&hasC?Thermal.month(p,$('q').valueAsNumber,$('c').valueAsNumber):Field.assess(p,monthly?null:e);
       if(monthly&&bill.q!=null){
          const r=bill,ok=r.range!==null;
          msg('state',ok?'需核对实际可调量':'等电量错峰不足',!ok);
          $('save').disabled=false;
          show($('meter'),metric('原均价 · 元/度',fmt(r.avg,5))+metric('需少付 · 元',fmt(r.target))+metric('错峰理论上限',fmt(r.cap)+'%'));
          msg('verdict',ok?'要少付 10%，理想条件下所需最低转移量在 '+fmt(r.range[0])+' 到 '+fmt(r.range[1])+' 度之间。':'即使全部移至最低价时段，距 10% 仍差 '+fmt(r.target-r.space)+' 元。',!ok);
          msg('why','同样的月账单可以对应不同的分时用电结构。按总用电量不变计算，价差最多可节省 '+fmt(r.space)+' 元。实际可调量仍需核对机组记录。');return
       }
    }catch(err){bill=null;msg('state','核对输入',true);$('meter').replaceChildren();msg('why','');msg('verdict',err.message,true);return}
    const r=bill,lo=Field.names[p.indexOf(r.lo)];
    if(r.q==null){
       const n=monthly?4:e.filter(v=>v===null).length;
       const plain=p.every((v,i)=>v===defaults[i]);
       msg('state',monthly?($('q').value&&'待填电量电费'||$('c').value&&'待填制冷电量'||'待填月账单'):n===4?'待补分时电量':'还差 '+n+' 档电量');
       show($('meter'),metric('原均价至少 · 元/度',fmt(r.limit,4))+metric('最大价差 · 元/度',fmt(r.spread,6))+metric('至少需转移 · 占比',r.cap>=.1?fmt(100*r.minFraction,2)+'%':'不可达'));
       const rule=r.cap<.1?'当前价差不足以靠等电量错峰降费 10%。':'只靠错峰降费 10%，原平均电价至少要达到 '+fmt(r.limit,4)+' 元/度。';
       msg('verdict',rule);
       if(monthly&&$('q').value){
          const q=$('q').valueAsNumber;
          msg('why','已填 '+fmt(q)+' 度。'+(r.cap>=.1?'按此电量，原电量电费至少要达到 '+fmt(Math.ceil(q*r.limit*100)/100)+' 元。':'')+'请补入同期实际电量电费。');return
       }
       if(monthly&&$('c').value){
          const c=$('c').valueAsNumber;
          msg('why','原电量电费 '+fmt(c)+' 元，降费目标 '+fmt(.1*c)+' 元。请补入同期制冷电量。');return
       }
       msg('why',plain&&!state.custom&&n===4?'七月表列制冷电量 '+fmt(month)+' 度，其中压缩机和蒸发冷按比例分摊。按此口径，理论上至少需转移 '+fmt(Math.ceil(month*r.minFraction),0)+' 度。实际可移量待核。':(monthly?'填写同一制冷回路的电量和对应电量电费，核算错峰上限。':'填齐四档电量后，按实际用电结构计算电费、错峰上限与所需转移量。'));
    }else{
       $('save').disabled=false;
       const ok=r.needed!=null;
       msg('state',ok?'需核对可调容量':'等电量错峰不足',!ok);
       show($('meter'),metric('原电量电费 · 元',fmt(r.cost))+metric('降费目标 · 元',fmt(r.target))+metric('错峰理论上限',fmt(r.rate)+'%'));
       msg('verdict',ok?'按当前电价和电量，至少需向'+lo+'段转移 '+fmt(Math.ceil(r.needed*100)/100)+' 度，才能达到 10% 目标。':'按全部电量移至最低价时段计算，仍距 10% 目标差 '+fmt(r.target-r.space)+' 元。',!ok);
       msg('why','合计 '+fmt(r.q)+' 度，均价 '+fmt(r.avg,4)+' 元/度。'+(ok?'按价差从大到小计，需转出'+r.moves.map(x=>Field.names[x.i]+' '+fmt(x.volume)+' 度').join('、')+'。实际可移量需核对机组与库温记录。':'纯错峰最多可少付 '+fmt(r.space)+' 元。'));
    }
 }
 function prediction(i){
    const a=byHour(i);
    if(!a||method==='base'||i<384)return a;
    const b=state.hybrid[i-192];
    return {...a,p:method==='candidate'?b.value:b.check};
 }
 $('method').onclick=e=>{
    if(!e.target.dataset.method)return;
    method=e.target.dataset.method;ahead.method(method);draw()
 };
 function draw(){
    const d=+$('date').value,h=+$('hour').value,idx=d*24+h,pt=prediction(idx),arr=state.values.slice(d*24,d*24+24);
    const p=rates(),prices=arr.map((_,k)=>Number.isFinite(p[band(k)])?p[band(k)]:null);
    const peaks=arr.map(Field.warm),fc=arr.map((_,k)=>prediction(d*24+k));
    const date=state.days[d];
    $('raw').hidden=state.custom;
    if(!state.custom)$('raw').href='requirements.html?v=direct1#temperature-'+(d+1);
    $('tag').textContent=state.custom?'本机导入':'七月实测';
    show($('tempMetrics'),metric(time(h)+' 实测 · ℃',fmt(peaks[h]))+metric('未来 3 小时预测 · ℃',pt?fmt(pt.p):'训练期')+metric('未来 3 小时实测 · ℃',pt?.actual!=null?fmt(pt.actual):'待回验')+metric('预测偏差 · ℃',pt?.actual!=null?((pt.p>pt.actual?'+':'')+fmt(pt.p-pt.actual)):'—'));
    const keys=pt?.flags.map(i=>sensorNames[i]).join('、');
    msg('warning',!pt?'前 8 天用于训练，保留原始观测。':keys?'建议复核　'+keys+'超过此前 7 天的第 95 百分位。请核对该时段的作业和机组记录。':'当前测点未触发复核信号。预测只反映历史操作下的温度变化。',!!keys);
    for(const el of $('method').children){
       el.disabled=idx<384&&el.dataset.method!=='base';
       el.setAttribute('aria-pressed',String(el.dataset.method===(idx<384?'base':method)))
    }
    const dual=state.hybrid[idx-192];
    msg('forecastType',!pt?'初始训练期':idx<384?'每日更新岭回归 · 偏差校准期':'原复核 '+fmt(byHour(idx).p)+' ℃　热响应 '+fmt(dual.value)+' ℃');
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
    state=data;state.hybrid=Thermal.hybrid(state.values,state.pred,Field.train);
    chosen=null;updateScan();
    $('date').replaceChildren(...state.days.map((s,i)=>new Option(s,i)));
    $('date').value=d;$('hour').value=16;assess();draw();
 }
 function restore(){
   serial++;meterInfo=null;panel.reset();$('noonTime').value='13';$('q').value='';$('c').value='';mode(true);method='guard';view='afternoon';$('sensitivity').value='0.1';valuesToForm(defaults);msg('notice','');msg('source','同一制冷回路，同一账期');
   const log={};
   for(const [key,arr] of [['incoming',observations.inbound],['outgoing',observations.outbound]])for(const [d,v]of arr){
      const rec=log[stamp(d-1)]??={};rec[key]=(rec[key]??0)+v
   }
   const t=observations.temperature;
   render({custom:false,values:t,pred:Field.forecast(t),days:Array.from({length:31},(_,i)=>stamp(i)),log},20);
 }
 $('grid').addEventListener('input',()=>{
   serial++;meterInfo=null;msg('notice','');msg('source','手工录入 · 同一账期');assess();
 });
 $('date').onchange=draw;$('hour').onchange=draw;$('reset').onclick=restore;
 $('template').onclick=()=>{if(monthly){csv('制冷月账单模板',[Logs.monthly,['','',...rates()]]);msg('notice','填写同一制冷回路的月用电量和电量电费，核对四档单价后导入。');return}csv('制冷分时电量模板',[Logs.template]);msg('notice','按时段开始时间填写区间电量，每 15 分钟或每小时一行，从零点起连续填写完整日。')};
 $('save').onclick=()=>monthly?csv('制冷月账单',[Logs.monthly,[bill.q,bill.cost,...rates()]]):csv('制冷分档输入',[Logs.four,...Field.names.map((n,i)=>[n,rates()[i],readings()[i]])]);
 $('upload').onclick=()=>$('files').click();
 $('files').onchange=async e=>{
    const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
    const id=++serial;msg('notice','正在本机读取…');
    try{
       const a=await Logs.read(files,band);if(id!==serial)return;
       // Only a complete tariff in this import can override July for this calculation.
       const importedRates=a.bill?.p??a.p??defaults;
       if(a.bill)Thermal.month(importedRates,a.bill.q,a.bill.c);
       meterInfo=a.meterInfo??null;
       $('q').value='';$('c').value='';
       if(a.bill){
          valuesToForm(importedRates);mode(true);$('q').value=a.bill.q;$('c').value=a.bill.c;
          msg('source','同一制冷回路，同一账期')
       }else if(a.volumes){
          mode(false);
          valuesToForm(importedRates,a.volumes);msg('source',a.period)
       }else if(a.values){
          valuesToForm(defaults);msg('source','同一制冷回路，同一账期')
       }
       if(a.values)render({...a,custom:true},Math.max(8,a.days.length-2));else{assess();draw()}
       msg('notice',[a.values?'已读取 '+a.days.length+' 天库温，完成 '+a.pred.filter(x=>x.actual!=null).length+' 个窗口回测。':'',a.bill?'已按月账单计算错峰空间。':a.volumes?'已按四档电价核算制冷电费。':'分时电量留空。'].join(''));
    }catch(e){if(id===serial)msg('notice','导入失败，原输入已保留。'+(/[\u4e00-\u9fff]/.test(e.message)?e.message:'请检查文件格式和表头。'),true)}
 };
 $('export').onclick=()=>csv('整点库温回测',[
   ['预测起点','实测最暖测点(℃)','预测未来3小时最高(℃)','实测未来3小时最高(℃)','预测减实测(℃)','复核信号','每日更新原预测(℃)','模型阶段','热响应估计(℃)','双模型复核(℃)'],
   ...state.pred.map(r=>[state.days[Math.floor(r.i/24)]+' '+time(r.i),Field.warm(state.values[r.i]),+r.p.toFixed(5),r.actual??'',r.actual===null?'':+(r.p-r.actual).toFixed(5),r.flags.map(j=>sensorNames[j]).join('、'),+r.raw.toFixed(6),r.i>=384?'高温复核估计':'偏差校准期',r.i>=384?+state.hybrid[r.i-192].value.toFixed(5):'',r.i>=384?+state.hybrid[r.i-192].check.toFixed(5):''])
 ]);
 const spanHour=i=>time(i)+'–'+time(i+1);
 const signed=x=>(x>0?'+':'')+fmt(x);
 const labelDir=v=>v<0?'同步降温':v>0?'同步升温':'其余';
 function selectBlock(i){
    chosen=i;
    const r=scan.trace[i],v=state.values;
    $('map').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.i===i)));
    $('chosenTitle').textContent=state.days[Math.floor(i/24)]+'　'+spanHour(i)+'　'+labelDir(r.dir);
    const holder=$('map').parentElement,cell=$('map').querySelector('button[aria-pressed="true"]');
    if(cell){
       const frame=holder.getBoundingClientRect(),rect=cell.getBoundingClientRect(),gutter=$('map').querySelector('b').offsetWidth;
       if(rect.right>frame.right-3||rect.left<frame.left+gutter+3)holder.scrollLeft+=rect.left-frame.left-(frame.width+gutter-rect.width)/2;
    }
    const room=Field.warm(v[i]),end=Field.warm(v[i+1]);
    show($('sensorValues'),'<span>最暖库温 '+fmt(room)+' → '+fmt(end)+' ℃</span><span>八点变化中位数 '+signed(r.delta)+' ℃</span><span>下降 '+r.down+' 支　上升 '+r.up+' 支</span>');
    $('ranking').querySelectorAll('tr').forEach(tr=>tr.classList.toggle('sel',+tr.dataset.i===i));
 }
 function updateScan(){
    const limit=+$('sensitivity').value,days=state.days;
    scan=Thermal.scan(state.values,limit);panel.watch(state,limit);noonPanel.update(state,limit);
    const {peak,cooling,active}=scan;
    $('heatTag').textContent=(state.custom?'导入数据':'七月')+' · 18:00–22:00';
    msg('observed',days.length+' 天的 '+peak.length+' 个尖峰区间中，'+cooling.length+' 个出现同步降温，分布在 '+active+' 天。可按时间核对师傅的启停或化霜记录。');
    $('scale').textContent='库房、回风各至少 3 支同向变化';
    const several=days[0].slice(0,7)!==days.at(-1).slice(0,7);
    $('map').classList.toggle('months',several);
    const axis='<b>日期</b>'+days.map(d=>'<span title="'+d+'">'+(several?d.slice(-5).replace('-','/'):d.slice(-2))+'</span>').join('');
    const list=[];
    for(let h=18;h<22;h++){
       list.push('<b>'+spanHour(h)+'</b>');
       for(let d=0;d<days.length;d++){
          const i=d*24+h,r=scan.trace[i],name=days[d]+' '+spanHour(i)+' '+labelDir(r.dir)+'　中位变化 '+signed(r.delta)+' ℃';
          list.push('<button type="button" data-i="'+i+'" data-dir="'+r.dir+'" title="'+name+'" aria-label="'+name+'"></button>')
       }
    }
    $('map').style.setProperty('--days',days.length);
    show($('map'),axis+list.join(''));
    const body=cooling.map(r=>{
       const i=r.i;
       return '<tr data-i="'+i+'"><td><button data-i="'+i+'">'+days[Math.floor(i/24)]+'</button></td><td>'+spanHour(i)+'</td><td>'+r.down+' / 8</td><td>'+fmt(-r.delta)+'</td><td>'+fmt(Field.warm(state.values[i]))+'</td><td>'+fmt(Field.warm(state.values[i+1]))+'</td></tr>'
    }).join('');
    $('ranking').innerHTML=body||'<tr><td colspan="6">未观察到符合条件的同步降温区间</td></tr>';
    msg('inspect','整点温差可定位待查时段。实际启停、用电量和可停机时长需结合设备记录核实。');
    selectBlock(chosen??cooling[0]?.i??peak[0].i);
    valley();
 }
 $('map').onclick=$('ranking').onclick=e=>{
    if(!e.target.dataset.i)return;
    selectBlock(+e.target.dataset.i);
    if(e.target.closest('#ranking'))$('chosen').scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'})
 };
 $('trace').onclick=()=>{
    $('date').value=Math.floor(chosen/24);$('hour').value=chosen%24;draw();
    $('replay').scrollIntoView({behavior:reduce.matches?'instant':'smooth'})
 };
 $('sensitivity').onchange=()=>{chosen=null;updateScan();assess()};
 function valley(){
    const isAM=view==='morning',rows=scan.days.map(a=>a[view]),r=rows.map(v=>v.rise);
    for(const b of $('window').children)b.setAttribute('aria-pressed',String(b.dataset.window===view));
    show($('valleyStats'),metric('谷末最暖中位数 · ℃',fmt(Thermal.median(rows.map(v=>v.base))))+
      metric('随后最高温中位数 · ℃',fmt(Thermal.median(rows.map(v=>v.high))))+
      metric('逐日温差中位数 · ℃',signed(Thermal.median(r)))+
      metric('高出至少 0.5 ℃ · 天',r.filter(x=>x>=.5).length+' / '+rows.length));
    msg('valleyNote',(isAM?'每天对比 07:00 与平段 08:00–10:00 三个整点的最高温。':'每天对比 14:00 与高价段 16:00–22:00 七个整点的最高温。')+'按原操作记录统计，0.5 ℃ 用于比较，不代表现场温限。');
    $('dayList').innerHTML=rows.map((v,k)=>'<tr><td><button data-d="'+k+'">'+state.days[k]+'</button></td><td>'+fmt(v.base)+'</td><td>'+fmt(v.high)+'</td><td>'+time(v.when)+'</td><td>'+signed(v.rise)+'</td></tr>').join('');
 }
 $('window').onclick=e=>{if(!e.target.dataset.window)return;view=e.target.dataset.window;valley()};
 $('dayList').onclick=e=>{
    if(e.target.dataset.d===undefined)return;
    $('date').value=+e.target.dataset.d;$('hour').value=view==='morning'?7:14;draw();
    $('replay').scrollIntoView({behavior:reduce.matches?'instant':'smooth'})
 };
 $('logExport').onclick=()=>{
   const limit=+$('sensitivity').value;
   csv('尖峰温度与操作核对',[
     ['日期','时段开始','时段截止','同向变化门槛℃','净变化分类','期初最暖℃','期末最暖℃','八点变化中位数℃','下降探头数','上升探头数',...['库房1','库房2','库房3','库房4','回风1','回风2','回风3','回风4'].map(n=>n+'温差℃'),'实际启停记录','化霜记录','现场备注'],
     ...scan.peak.map(r=>[state.days[Math.floor(r.i/24)],time(r.i),time(r.i+1),limit,labelDir(r.dir),Field.warm(state.values[r.i]),Field.warm(state.values[r.i+1]),+r.delta.toFixed(4),r.down,r.up,...r.diffs,'','',''])
   ])
 };

 restore();
})();
