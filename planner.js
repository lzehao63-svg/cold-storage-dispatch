'use strict';
(()=>{
 const $=id=>document.getElementById(id), fmt=(n,k=2)=>n.toLocaleString('zh-CN',{minimumFractionDigits:k,maximumFractionDigits:k});
 const keys=['incoming','outgoing','initial','kw','lower','upper','adjust','outside','humidity','begin','finish','cooling'];
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const animate=el=>{if(!motion.matches)el.animate([{opacity:.3,transform:'translateY(2px)'},{opacity:1,transform:'none'}],{duration:190})};
 const msg=(id,t,warn=false)=>{const el=$(id);el.textContent=t;el.classList.toggle('bad',warn);el.hidden=!t};
 const sample={};
 for(let d=1;d<=31;d++){
   const v=sample['2026-07-'+String(d).padStart(2,'0')]={initial:Math.max(...observations.temperature[24*(d-1)].slice(0,4))};
   for(const [k,data] of [['incoming',observations.inbound],['outgoing',observations.outbound]]){
      const lines=data.filter(r=>r[0]===d);
      if(lines.length)v[k]=lines.reduce((s,r)=>s+r[1],0);
   }
 }
 let source=sample,origin='七月样本',manual=false,worker=null,timer=null,revision=0,result=null,config=null,chart=null,mode='minutes',fileID=0;
 const day0='2026-07-21',fresh=()=>Cooling.defaults(observations);
 for(let n=0;n<=60;n+=5)$('adjust').add(new Option(n?'± '+n+' 分钟':'0 分钟',n));
 function describe(){
    const day=$('date').value;
    $('source').textContent=origin+(manual?' · 已编辑':'');
    $('raw').hidden=source!==sample;
    if(source===sample)$('raw').href='requirements.html?v=day01#temperature-'+Number(day.slice(-2));
    const row=source?.[day]??{};
    const info=[];
    if(source){
      if(row.initial==null)info.push('起始库温默认 −18.9 ℃');
      if(row.incoming==null)info.push('入库缺记录，默认 0 箱');
      if(row.outgoing==null)info.push('出库缺记录，默认 0 箱');
    }
    $('explain').textContent=(!source?'已使用导入模板中的运行条件和逐时输入。':(source===sample?'示例取自七月的零点库温、出入库记录和分时电价。':'已按日期读取表中可用的库温和箱数，电价沿用当前设置。')+'机组、环境与原排程采用可编辑的模拟值。')+(info.length?info.join('，')+'。':'');
 }
 function writeRows(rows){
    $('edit').innerHTML=rows.map(({h,band,minutes,fixed,lock})=>{
      const t=Cooling.hour(h);
      return '<tr><td>'+t+'</td><td><select aria-label="'+t+' 电价档位">'+Cooling.rates.map((v,i)=>'<option value="'+i+'" '+(band===i?'selected':'')+'>'+v+'</option>').join('')+'</select></td>'+
      '<td><input type="number" min="0" max="60" step="5" value="'+minutes+'" aria-label="'+t+' 原开机分钟"></td>'+
      '<td><input type="number" min="0" max="10000" step="any" value="'+fixed+'" aria-label="'+t+' 固定用电量"></td>'+
      '<td><input type="checkbox" '+(lock?'checked':'')+' aria-label="'+t+' 化霜锁定"></td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>'
    }).join('');
 }
 function write(c){
    for(const k of keys)$(k).value=c[k];
    c.prices.forEach((v,i)=>$('rate'+i).value=v);
    writeRows(c.rows);
 }
 function choose(days,sel){
    $('date').replaceChildren(...days.map(d=>new Option(d,d)));
    $('date').value=sel;$('date').disabled=days.length===1;
 }
 function setDay(){
    const day=source[$('date').value];
    for(const k of ['initial','incoming','outgoing'])$(k).value=day[k]??fresh()[k];
    describe();schedule(0);
 }
 function reset(){
    fileID++;source=sample;origin='七月样本';manual=false;
    choose(Object.keys(source),day0);write(fresh());msg('notice','');setDay();
 }
 function read(){
    const c={date:$('date').value};
    for(const k of keys)c[k]=k==='adjust'?+$(k).value:$(k).valueAsNumber;
    c.prices=Cooling.rates.map((_,i)=>$('rate'+i).valueAsNumber);
    c.rows=Array.from($('edit').rows,(row,h)=>{
      const [b,m,f,l]=row.querySelectorAll('select,input');
      return {h,band:+b.value,minutes:m.valueAsNumber,fixed:f.valueAsNumber,lock:l.checked};
    });
    Cooling.validate(c);return c;
 }
 function save(name,rows){
    const url=URL.createObjectURL(new Blob(['\ufeff'+Papa.unparse(rows)],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 $('save').onclick=()=>{
    try{const c=read();save('排程输入-'+c.date+'.csv',ColdInputs.toRows(c));msg('notice','已导出当前 24 小时输入，修改后可重新导入。')}
    catch(e){msg('notice',e.message,true)}
 };
 $('upload').onclick=()=>$('files').click();
 $('files').onchange=async e=>{
    const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
    const tag=++fileID;
    msg('notice','正在本机读取文件…');
    try{
      const current=(()=>{try{return read()}catch{return fresh()}})();
      const data=await ColdInputs.read(files,current);
      if(tag!==fileID)return;
      manual=false;
      if(data.custom){
        const c=data.custom;source=null;origin='逐时模板';
        choose([c.date],c.date);write(c);describe();schedule(0);msg('notice','已导入 '+c.date+' 的 24 行输入和运行条件。');
      }else{
        source=data.records;origin='导入数据';
        const days=Object.keys(source).sort(),best=days.reduce((a,b)=>Object.keys(source[a]).length>=Object.keys(source[b]).length?a:b);
        choose(days,days.includes($('date').value)?$('date').value:best);
        setDay();msg('notice','已读取 '+data.labels.join('、')+'，共 '+days.length+' 天。其余参数保留当前值。');
      }
    }catch(e){if(tag===fileID)msg('notice','导入失败，原输入已保留。'+e.message,true)}
 };
 $('date').onchange=()=>{msg('notice','');setDay()};
 $('reset').onclick=()=>{reset();msg('notice','已恢复 7 月 21 日示例和默认运行条件。')};
 for(const zone of [document.querySelector('.controls'),$('edit')]){
   zone.addEventListener('input',e=>{
     if(e.target.id==='date'||!e.target.matches('input,select'))return;
     fileID++;manual=true;describe();msg('notice','');schedule(470);
   });
 }
 $('run').onclick=()=>{schedule(0);if(matchMedia('(max-width:750px)').matches)document.querySelector('.summary').scrollIntoView({block:'start',behavior:motion.matches?'instant':'smooth'})};
 function clear(){
    result=null;$('download').disabled=true;
    for(const id of ['before','after','delta','pct','oldTotal','newTotal'])$(id).textContent='—';
    $('pending').hidden=false;$('pending').textContent='正在计算…';$('graph').style.visibility='hidden';
    $('insight').textContent='正在比较各时段的开机安排';
    $('ticks').replaceChildren();
    for(const tr of $('edit').rows)for(const td of Array.from(tr.cells).slice(5))td.textContent='—';
 }
 function fail(err){
   msg('tableState',err,true);msg('state','待调整',true);msg('verdict',err,true);
   $('insight').textContent='请调整输入后重新试算';$('pending').textContent='当前输入没有可展示的排程';
   $('run').disabled=false;
 }
 function schedule(delay){
    const id=++revision;
    clearTimeout(timer);clear();msg('tableState','正在重算当日电费…');msg('state','正在试算');msg('verdict','正按当前输入计算 96 个时段');
    $('run').disabled=false;
    timer=setTimeout(()=>{
      try{
        config=read();
        if(!worker){
           worker=new Worker('work.js?v=day01');
           worker.onerror=()=>{worker?.terminate();worker=null;fail('求解器未加载，请刷新页面后重试。')};
           worker.onmessage=({data})=>{
             if(data.id!==revision)return;
             $('run').disabled=false;
             if(data.error){fail(data.error);return}
             result=data.result;render();
           };
        }
        $('run').disabled=true;worker.postMessage({id,config});
      }catch(e){fail(e.message)}
    },delay);
 }
 function render(){
    const {base:a,next:b,pct,saving,optimal}=result;
    const valid=!a.bad&&pct!=null;
    $('pctLabel').textContent='模拟降费率';
    $('pct').textContent=valid?fmt(pct)+'%':'—';
    $('before').textContent=fmt(a.cost);$('after').textContent=fmt(b.cost);
    $('deltaLabel').textContent=valid?'节省 · 元':'费用差 · 元';$('delta').textContent=fmt(saving);
    msg('state',optimal?'已按输入重算':'已生成限时可行解');
    const gap=10-pct;
    const target=gap>0?'距离 10% 目标还差 '+(gap<.005?'不足 0.01':fmt(gap))+' 个百分点':'达到 10% 模拟目标';
    msg('verdict',(a.bad?'原排程有 '+a.bad+' 个时段库温越界，仅列费用差':pct===null?'原电费为零，降费率不适用':target)+'。优化后库温 '+fmt(b.min)+' 至 '+fmt(b.max)+' ℃。',!!a.bad);
    msg('tableState','当日电费 '+fmt(a.cost)+' 元 → '+fmt(b.cost)+' 元'+(valid?'　模拟降费 '+fmt(pct)+'%':a.bad?'　原排程库温越界':'　原电费为零'),!!a.bad);
    $('download').disabled=false;
    animate($('kpis'));draw();tables();
 }
 function draw(){
    const settings={minutes:['逐时开机时长','分钟',0],cost:['逐时电费','元',2],kwh:['逐时用电量','度',1],temp:['库温变化','℃',2]};
    const [title,unit,precision]=settings[mode];$('chartTitle').textContent=title;
    if(!result)return;
    const {base:a,next:b}=result;
    const isT=mode==='temp';
    const total=r=>isT?fmt(r.min)+' 至 '+fmt(r.max)+' ℃':fmt(r[mode],precision)+' '+unit;
    $('oldTotal').textContent=total(a);$('newTotal').textContent=total(b);
    $('pending').hidden=true;$('graph').style.visibility='visible';
    const labels=Array.from({length:isT?97:24},(_,i)=>isT?Cooling.clock(i):Cooling.hour(i));
    const datasets=[a,b].map((r,i)=>({
      label:i?'优化后':'原排程',data:isT?[config.initial,...r.trace.map(t=>t.temp)]:r.hourRows.map(t=>t[mode]),
      backgroundColor:i?'#1968df':'#a9c1e0',borderColor:i?'#1968df':'#91adcf',borderRadius:3,pointRadius:0,pointHoverRadius:3,borderWidth:isT?2:0,categoryPercentage:.83,barPercentage:.94
    }));
    if(isT)for(const [label,v] of [['上限',config.upper],['下限',config.lower]])datasets.push({label,data:labels.map(()=>v),borderDash:[5,5],borderColor:'#c77b40',borderWidth:1,pointRadius:0,pointHoverRadius:0});
    chart?.destroy();
    chart=new Chart($('graph'),{type:isT?'line':'bar',data:{labels,datasets},options:{
       responsive:true,maintainAspectRatio:false,animation:motion.matches?false:{duration:260},
       interaction:{intersect:false,mode:'index'},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c.dataset.label+'  '+fmt(c.raw,precision)+' '+unit}}},
       scales:{x:{grid:{display:false},ticks:{autoSkip:false,callback:function(i){return i%((isT?4:1)*(this.width<540?4:2))===0?this.getLabelForValue(i):null},maxRotation:0,color:'#607a98'}},
          y:{beginAtZero:!isT,grid:{color:'#e9f0fa'},border:{display:false},ticks:{maxTicksLimit:6,color:'#607a98'}}}
    }});
    const diff=Cooling.rates.map(()=>0);
    for(const r of a.hourRows)diff[config.rows[r.h].band]+=b.hourRows[r.h].minutes-r.minutes;
    const names=['谷段','平段','高峰','尖峰'];
    const moves=diff.map((n,i)=>({n,i})).filter(r=>r.n).sort((x,y)=>x.n-y.n).map(({n,i})=>names[i]+(n<0?'少开 ':'多开 ')+Math.abs(n)+' 分钟');
    const change=b.kwh-a.kwh;
    $('insight').textContent=(moves.length?moves.join('，'):'各电价档的总开机时长保持不变')+'。全天用电'+(Math.abs(change)<.005?'量不变':(change<0?'减少 ':'增加 ')+fmt(Math.abs(change),1)+' 度')+'。';
    animate($('insight'));
 }
 function matrix(){
    const {base:a,next:b}=result;
    return a.trace.map((r,i)=>{
      const n=b.trace[i],hour=config.rows[i>>2];
      return [Cooling.clock(i),config.prices[hour.band],r.minutes,n.minutes,...[r.kwh,n.kwh,r.cost,n.cost,r.temp,n.temp].map(v=>+v.toFixed(6))];
    })
 }
 function tables(){
    const {base:a,next:b}=result;
    for(const [h,r] of b.hourRows.entries()){
      const t=$('edit').rows[h].cells,o=a.hourRows[h],d=r.minutes-o.minutes;
      [r.minutes,(d>0?'+':'')+d,fmt(o.cost),fmt(r.cost),fmt(r.temp)].forEach((v,i)=>t[5+i].textContent=v);
      t[6].className=d<0?'good':'';
    }
    $('ticks').innerHTML=matrix().map((arr,i)=>'<tr>'+arr.map((v,j)=>'<td'+(j===8&&a.trace[i].violation?' class="bad"':'')+'>'+(j<4?v:fmt(v))+'</td>').join('')+'</tr>').join('');
 }
 $('download').onclick=()=>{
   if(!result)return;
   const rows=matrix().map((r,i)=>[config.date,...r,Cooling.rates[config.rows[i>>2].band],+config.rows[i>>2].lock,result.base.trace[i].violation?'越界':'范围内']);
   save('模拟排程-'+config.date+'.csv',[['日期','时段开始','电价(元/度)','原开机分钟','优化开机分钟','原电量(度)','优化电量(度)','原电费(元)','优化电费(元)','原期末库温(℃)','优化期末库温(℃)','电价档位','化霜锁定','原排程温度状态'],...rows]);
 };
 for(const group of ['tabs','detail'])$(group).onclick=e=>{
   const button=e.target.closest('button');if(!button||button.getAttribute('aria-pressed')==='true')return;
   $(group).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===button?'true':'false'));
   if(group==='tabs'){mode=button.dataset.mode;draw();return}
   const hour=button.dataset.view==='hour';$('hour').hidden=!hour;$('quarter').hidden=hour;
   $('tableTitle').textContent=hour?'逐时输入与排程':'运行明细';
   $('hint').textContent=hour?'可以直接修改下表。原开机时长按 5 分钟递增，勾选化霜时段后保留该小时原排程。':'每行展示 15 分钟内的运行时长、用电、电费与时段末库温。';
 };
 reset();
})();
