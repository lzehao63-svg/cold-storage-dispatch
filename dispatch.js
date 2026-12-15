'use strict';
(()=>{
 const $=id=>document.getElementById(id),txt=(id,v)=>{$(id).textContent=v},html=(id,v)=>{$(id).innerHTML=v};
 const list=n=>Array.from({length:n},(_,i)=>i);
 const {temperature:T,tariff}=observations;
 const billingKwh=observations.power.slice(1,4).reduce((s,v)=>s+v,0);
 const P=WindowAudit.stamps(744,tariff);
 const warm=T.map(t=>Math.max(...t.slice(0,4))), cool=list(743).map(i=>[0,4].every(k=>list(4).filter(j=>Math.round(10*T[i][k+j])-Math.round(10*T[i+1][k+j])>=1).length>=3));
 const fmt=(x,d=2)=>x.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
 const clock=h=>String(h%24).padStart(2,'0')+':00';
 const date=h=>'7 月 '+(1+Math.floor(h/24))+' 日';
 function period(a,b,full=false){
   const delta=Math.floor(b/24)-Math.floor(a/24);
   return (full?date(a)+' ':'')+clock(a)+'–'+(b%24===0?'24:00':(delta?'次日 ':'')+clock(b));
 }
 const step=n=>n?(n<0?'提前 ':'推后 ')+Math.abs(n)+' 小时':'保持原时段';
 const directions={both:'自动选择',early:'只提前',late:'只推后'};
 const fresh=()=>({span:2,direction:'both',probe:'room',blocked:[],rules:{}});
 let cfg=fresh(),meter=null,useMeter=false,seq=0,worker=null,timer=null,run=null,page=0,focusHour=22,blocked=[],reading=0,restoreFocus=null;
 const amount=x=>/^\d{1,10}(\.\d{1,2})?$/.test(x);
 const reduce=matchMedia('(prefers-reduced-motion:reduce)');
 function animate(id){if(!reduce.matches&&$(id).animate)$(id).animate([{opacity:.4,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:190})}
 function note(id,s=''){txt(id,s);$(id).hidden=!s}
 function report(s=''){note('report',s)}
 function has(a){return Object.prototype.hasOwnProperty.call(cfg.rules,a)}
 const spans=()=>cfg.blocked.length===24?'全天':cfg.blocked.length?cfg.blocked.length+' 小时':'全部可调';
 function sync(){
  for(const k of ['span','direction'])for(const b of $(k).children){
    b.setAttribute('aria-pressed',String(String(cfg[k])===b.dataset.value));b.disabled=k==='direction'&&cfg.span===0
  }
  txt('blocked',spans());txt('lockCount',Object.keys(cfg.rules).length+' 段');
  $('limits').disabled=!Object.keys(cfg.rules).length;
  $('probe').options[2].disabled=!meter;$('probe').value=useMeter?'meter':cfg.probe;
  $('bill').readOnly=useMeter;
  txt('billKind',useMeter?'电表核算':'选填 · 元');
  txt('origin',useMeter?'使用已导入的 744 小时分时电量':'依据 744 条温度记录，假设全月热负荷固定');
  if(useMeter)$('bill').value=fmt(meter.cost);
 }
 function change(){
  $('save').disabled=true;
  const id=++seq;run=null;clearTimeout(timer);sync();report();$('export').disabled=true;
  $('failure').hidden=true;$('rows').inert=true;$('timeline').inert=true;
  $('headline').closest('section').setAttribute('aria-busy','true');
  document.querySelector('.planner').classList.add('pending');
  txt('ratio','计算中');txt('margin','—');txt('amount','—');$('fill').style.width='0';
  txt('conclusion','正在重新计算全月可调整的时段…');
  const locked=[],picks={};
  for(const [k,v]of Object.entries(cfg.rules)){if(v===0)locked.push(+k);else picks[k]=v}
  const args={id,temperatures:T,tariff,billingKwh,span:cfg.span,direction:cfg.direction,probe:cfg.probe,locked,picks,blocked:cfg.blocked,hourly:useMeter?meter.hourly:null};
  try{
   if(!worker){
    worker=new Worker('solver-worker.js?v=yuan1');
    worker.onerror=()=>fail('求解器未载入，请检查网络后重试。');
    worker.onmessage=e=>{
     if(e.data.id!==seq)return;
     if(e.data.error)return fail(e.data.error);
     clearTimeout(timer);run=e.data;document.querySelector('.planner').classList.remove('pending');$('headline').closest('section').setAttribute('aria-busy','false');
     $('rows').inert=false;$('timeline').inert=false;$('save').disabled=false;
     paintMoney();renderDay();renderRows();animate('ratio');
     if(id===1&&location.hash==='#evenings'&&$('scope').value==='evenings')$('evenings').scrollIntoView({block:'start'});
     if(restoreFocus!=null){const s=document.querySelector('[data-start="'+restoreFocus+'"]');if(s)s.focus({preventScroll:true});restoreFocus=null}
    };
   }
   worker.postMessage(args);timer=setTimeout(()=>{if(!run&&id===seq)fail('求解超时，请检查网络后重试。')},48000)
  }catch(e){fail('无法开启本机计算，请使用新版浏览器。')}
 }
 function fail(reason){
   if(worker)worker.terminate();worker=null;clearTimeout(timer);run=null;
   txt('ratio','未完成');txt('conclusion','');txt('failReason',reason);$('failure').hidden=false;
   $('headline').closest('section').setAttribute('aria-busy','false');
   html('rows','');html('timeline','');txt('hourInfo','');txt('summary','');$('paginate').hidden=true;$('export').disabled=true;
 }
 function costs(){
   const clean=s=>/^\d{1,3}(?:[,，]\d{3})+(?:\.\d{1,2})?$/.test(s)?s.replace(/[,，]/g,''):s;
   const b=clean($('bill').value.trim()),e=clean($('extra').value.trim());
   const modelOnly=run.cost==null&&b===''&&run.estimate!=null;
   const cost=run.cost??(b!==''?Number(b):run.estimate?.before??null),extra=e===''?null:Number(e);
   const error=!useMeter&&b&&(!amount(b)||+b<=0)?'请填写大于 0 的月电费，最多两位小数。':
     e&&!amount(e)?'增费应为非负金额，最多两位小数。':e&&cost==null?'请填写原电费或导入电表，再扣除增费。':'';
   return {modelOnly,cost,extra,error,net:cost===null?null:cost*run.ratio-(extra||0),ratio:run.ratio-(error||!cost?0:(extra||0)/cost)}
 }
 function paintMoney(){
   if(!run)return;
   const {modelOnly,cost,extra,error,ratio,net}=costs();
   const diff=100*ratio-10,chosen=run.candidates.filter(c=>c.chosen),active=chosen.length;
   note('billError',error);$('export').disabled=!!error;
   txt('headline',useMeter?'按电表测算整月错峰':'整月错峰节费');
   txt('rateLabel',extra!=null&&!error?'扣除增费后上限':'理论节费上限');
   txt('ratio',fmt(100*ratio)+'%');
   txt('marginLabel',diff<0?'距 10% 至少还差':'高出 10% 的理论空间');
   txt('margin',(Math.abs(diff)>1e-7&&Math.abs(diff)<.005?'不足 0.01':fmt(Math.abs(diff)))+' 个百分点');
   txt('moneyLabel',net!=null&&net<0?'费用至少增加':useMeter?'按电表计算的金额上限':modelOnly?'按月表测算的节费上限':'按账单折算的节费上限');
   txt('amount',error?'检查金额':net===null?'待填账单':fmt(Math.abs(net))+' 元');
   $('amount').classList.toggle('compact',$('amount').textContent.length>10);
   const scale=Math.max(15,ratio*110);$('fill').style.width=Math.max(0,ratio*10000/scale)+'%';$('targetMark').style.left=1000/scale+'%';
   const allowed=run.candidates.filter(c=>c.steps.length&&(!has(c.a)||c.steps.includes(cfg.rules[c.a]))).length;
   let brief='可选 '+allowed+' 段，选中 '+active+' 段。提前 '+chosen.filter(c=>c.chosen<0).length+' 段，推后 '+chosen.filter(c=>c.chosen>0).length+' 段。';
   if(!active)brief='当前条件下保留原排程。';
   if(!error&&cost!==null)brief+=(modelOnly?'同样用 '+fmt(billingKwh)+' 度（含分摊），模型电费':useMeter?'按电表测算，电费':'按录入账单折算，电费')+'由 '+fmt(cost)+' 元变为 '+fmt(cost-net)+' 元。';
   if(error)brief+='金额未计入。';
   else if(extra!==null)brief+='已扣除 '+fmt(extra)+' 元增费。';
   else brief+='未扣额外预冷和补冷费用。';
   txt('conclusion',brief+(diff<0?'仅靠当前调时达不到目标。':'实际节费待试点。'));
 }
 function renderDay(){
   if(!run)return;
   const d=+$('day').value,s=(d-1)*24,N=Math.min(26,744-s);
   $('prev').disabled=d===1;$('next').disabled=d===31;
   $('temperature').href='requirements.html?v=shift1#temperature-'+d;
   txt('temperature','实测最高库温  '+fmt(Math.max(...warm.slice(s,s+24)),1)+' ℃');
   const moved=new Set(),source=new Set();
   for(const r of run.candidates)if(r.chosen)for(let i=r.a;i<r.b;i++){source.add(i);moved.add(i+r.chosen)}
   const points=warm.slice(s,s+N),low=Math.floor(Math.min(...points)),high=Math.ceil(Math.max(...points))+(Math.ceil(Math.max(...points))===low?1:0);
   const dots=points.map((q,i)=>[100*(i+.5)/N,5+43*(high-q)/(high-low)]);
   const svg='<svg viewBox="0 0 100 53" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="#2575dc" stroke-width="2" vector-effect="non-scaling-stroke" points="'+dots.map(d=>d.join(',')).join(' ')+'"/></svg>';
   const colors={'谷':'cheap','平':'flat','高峰':'high','尖峰':'spike'};
   const band=i=>tariff.find(t=>t[1]<=i%24&&t[2]>i%24)[0];
   const cell=(h,c)=>'<i class="'+c+(h>=24?' tomorrow':'')+'"></i>';
   const data=list(N);
   const row=(name,content,extra='')=>'<span>'+name+'</span><div class="rail '+extra+'">'+content+'</div>';
   const graph=row('库温 ℃',svg+dots.map(([x,y])=>'<i style="left:'+x+'%;top:'+y*100/53+'%"></i>').join(''),'spark')+
     row('分时电价',data.map(h=>cell(h,colors[band(h)])).join(''),'bands')+
     row('原降温',data.map(h=>cell(h,cool[s+h]?'past':s+h===743?'none':'')).join(''))+
     row('候选时段',data.map(h=>cell(h,moved.has(s+h)?'move':cool[s+h]&&!source.has(s+h)?'past':s+h===743?'none':'')).join(''))+
     row('',data.map(h=>'<b>'+(h%4?'':h===24?'次日':h)+'</b>').join(''),'ticks');
   $('timeline').style.setProperty('--n',N);html('timeline',graph+'<div id="seek"><div id="pointer"></div><input type="range" aria-label="查看整点温度与电价" id="hour" min="0" max="'+(N-1)+'"></div>');
   const hr=$('hour');
   function focus(n){
    focusHour=Math.min(N-1,Math.max(0,n));const i=s+focusHour;hr.value=focusHour;
    $('pointer').style.left=(100*focusHour/N)+'%';
    const words=[(focusHour>=24?'次日 ':'')+clock(i),fmt(warm[i],1)+' ℃',band(i)+'电 '+fmt(P[i],6)+' 元/度'];
    if(useMeter)words.push(fmt(meter.hourly[i])+' 度');
    txt('hourInfo',words.join('　'));hr.setAttribute('aria-valuetext',words.join('，'))
   }
   hr.oninput=()=>focus(+hr.value);
   const at=e=>{const b=hr.getBoundingClientRect();focus(Math.floor(N*(e.clientX-b.left)/b.width))};
   hr.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)at(e)};hr.onpointerdown=at;focus(focusHour);
 }
 function maxDiff(c){
   return c.chosen?Math.max(...list(c.b-c.a).map(t=>P[c.a+t]-P[c.a+t+c.chosen])):0;
 }
 function renderRows(){
  if(!run)return;
  const d=+$('day').value,val=$('scope').value;
  const nights=val==='evenings';
  const keep=run.candidates.filter(c=>nights?c.nightHours.length>0:val==='day'?Math.floor(c.a/24)+1===d:val==='special'?has(c.a):val==='changed'?c.chosen!==0:true);
  const size=nights?31:10;
  const max=Math.max(1,Math.ceil(keep.length/size));page=Math.min(max-1,Math.max(0,page));
  txt('listTitle',nights?'7 月夜间错峰候选':val==='day'?'7 月 '+d+' 日调度明细':'调度明细');
  txt('summary',nights?new Set(keep.flatMap(c=>c.nightHours.map(h=>Math.floor(h/24)))).size+' 晚':keep.length+' 段');
  txt('gainHeading',useMeter?'节费金额上限':'每度最大价差');
  $('clearRules').hidden=!Object.keys(cfg.rules).length;
  $('paginate').hidden=max===1;$('back').disabled=page===0;$('forward').disabled=page+1===max;txt('page',(page+1)+' / '+max);
  html('rows',keep.length?'':'<p class="empty">当前范围没有对应的降温段</p>');
  for(const c of keep.slice(page*size,(page+1)*size)){
   const a=c.a,k=c.chosen,rule=cfg.rules[a],row=document.createElement('div');row.className='row item';
   const hover=rule&& !c.steps.includes(rule)?'超出当前范围':!c.steps.length?'按条件保留':step(k);
   const gain=useMeter?fmt(c.saving||0)+' 元':fmt(maxDiff(c),6)+' 元';
   const from=period(a,c.b,val!=='day');
   const dest=k?period(a+k,c.b+k,Math.floor(a/24)!==Math.floor((a+k)/24)):'原时段';
   row.innerHTML='<span data-label="原降温时段">'+from+'</span><span data-label="候选时段" class="'+(k?'blue':'')+'">'+dest+'</span><span data-label="时间变化">'+hover+'</span><span data-label="'+$('gainHeading').textContent+'">'+(k?gain:'—')+'</span><label><span>本段设置</span><select data-start="'+a+'" aria-label="'+date(a)+clock(a)+' 调时设置"></select></label>';
   const select=row.querySelector('select');select.add(new Option('自动选择','auto'));select.add(new Option('保持不动','0'));
   const options=new Set(c.steps);if(rule)options.add(rule);
   for(const n of options){const op=new Option('仅'+step(n),String(n));op.disabled=!c.steps.includes(n);select.add(op)}
   select.value=has(a)?String(rule):'auto';
   select.onchange=()=>{if(select.value==='auto')delete cfg.rules[a];else cfg.rules[a]=+select.value;restoreFocus=a;change()};
   $('rows').append(row);
  }
 }
 function day(d){$('day').value=d;$('scope').value='day';page=0;renderDay();renderRows();animate('timeline')}
 for(let d=1;d<=31;d++)$('day').add(new Option('7 月 '+d+' 日',d));
 $('day').value=20;$('day').onchange=()=>day(+$('day').value);$('prev').onclick=()=>day(+$('day').value-1);$('next').onclick=()=>day(+$('day').value+1);
 $('scope').onchange=()=>{page=0;renderRows()};$('back').onclick=()=>{page--;renderRows()};$('forward').onclick=()=>{page++;renderRows()};
 $('limits').onclick=()=>{$('scope').value='special';page=0;renderRows();$('scope').focus()};
 $('clearRules').onclick=()=>{cfg.rules={};if($('scope').value==='special')$('scope').value='day';change()};
 for(const k of ['span','direction'])for(const b of $(k).children)b.onclick=()=>{cfg[k]=k==='span'?+b.dataset.value:b.dataset.value;change()};
 $('probe').onchange=()=>{
   const next=$('probe').value==='meter';
   if(next!==useMeter){$('bill').value='';$('extra').value=''}
   useMeter=next;if(!useMeter)cfg.probe=$('probe').value;change()
 };
 $('bill').oninput=$('extra').oninput=paintMoney;
 $('reset').onclick=()=>{cfg=fresh();useMeter=false;focusHour=22;day(20);$('bill').value='';$('extra').value='';note('billError');change()};
 $('retry').onclick=change;
 function close(d){
   if(!d.open||d.dataset.closing)return;
   if(reduce.matches||!d.animate){d.close();return}
   d.dataset.closing='1';const end=()=>{delete d.dataset.closing;d.close()};
   d.animate([{opacity:1},{opacity:0,transform:'translateY(5px)'}],{duration:120}).finished.then(end,end)
 }
 for(const d of document.querySelectorAll('dialog')){
  d.oncancel=e=>{e.preventDefault();close(d)};d.onclick=e=>{if(e.target===d||e.target.closest('.close'))close(d)}
 }
 function fillBlock(){
   for(const [i,b]of [...$('hourButtons').children].entries())b.setAttribute('aria-pressed',String(blocked.includes(i)))
 }
 for(let i=0;i<24;i++){
   const b=document.createElement('button');b.textContent=clock(i);b.setAttribute('aria-label',period(i,i+1));
   b.onclick=()=>{blocked=blocked.includes(i)?blocked.filter(x=>x!==i):blocked.concat(i);fillBlock()};$('hourButtons').append(b)
 }
 $('exclude').onclick=()=>{blocked=cfg.blocked.slice();fillBlock();$('blockDialog').showModal()};
 $('unblock').onclick=()=>{blocked=[];fillBlock()};$('applyBlock').onclick=()=>{cfg.blocked=blocked.sort((a,b)=>a-b);close($('blockDialog'));change()};
 $('importMeter').onclick=()=>{
   note('meterError');$('removeMeter').hidden=!meter;
   txt('meterState',meter?'已导入 '+meter.name+'，共 '+fmt(meter.kwh)+' 度。':'文件只在当前浏览器中计算。');
   $('meterDialog').showModal()
 };
 $('removeMeter').onclick=()=>{meter=null;useMeter=false;$('bill').value=$('extra').value='';close($('meterDialog'));change()};
 $('chooseMeter').onclick=()=>$('meterFile').click();
 $('meterDialog').onclose=()=>{reading++;$('chooseMeter').disabled=false};
 $('meterFile').onchange=async()=>{
  const f=$('meterFile').files[0];$('meterFile').value='';if(!f)return;
  const id=++reading;note('meterError');$('chooseMeter').disabled=true;
  try{
    const {hourly,start}=await WindowAudit.read(f);
    if(id!==reading)return;
    if(start!==Date.UTC(2026,6,1)||hourly.length!==744)throw Error('请导入 2026 年 7 月完整的 744 小时或 2,976 个 15 分钟区间。');
    const cost=hourly.reduce((s,x,i)=>s+x*P[i],0),kwh=hourly.reduce((s,x)=>s+x,0);
    meter={hourly,cost,kwh,name:f.name};useMeter=true;$('extra').value='';
    close($('meterDialog'));change();report('已按导入的 '+fmt(kwh)+' 度分时电量重算。')
  }catch(e){if(id===reading)note('meterError',/[\u4e00-\u9fa5]/.test(e.message)?e.message:'无法读取文件，请查看模板。')}
  finally{if(id===reading)$('chooseMeter').disabled=false}
 };
 const key='zy301.shift.v1';
 function valid(s){
   return typeof s?.name==='string'&&[0,1,2].includes(s.span)&&['both','early','late'].includes(s.direction)&&['room','return'].includes(s.probe)&&Array.isArray(s.blocked)&&s.blocked.every(t=>Number.isInteger(t)&&t>=0&&t<24)&&s.rules&&typeof s.rules==='object'&&Object.entries(s.rules).every(([h,v])=>/^\d+$/.test(h)&&+h<744&&[0,1,2,-1,-2].includes(v))
 }
 function saved(){try{return JSON.parse(localStorage.getItem(key)||'[]').filter(valid)}catch{return []}}
 function stash(){
   const all=saved();$('stash').hidden=!all.length;html('cards','');
   all.forEach((o,i)=>{
     const line=document.createElement('div');line.className='lineup stored';
     const name=document.createElement('strong');name.textContent=o.name;
     const meta=document.createElement('span');meta.textContent=(o.span?o.span+' 小时内 · '+directions[o.direction]:'不调整')+' · 每天保留 '+o.blocked.length+' 小时 · 单独指定 '+Object.keys(o.rules).length+' 段';
     if(Number.isFinite(o.bound))meta.textContent+=' · '+(o.probe==='return'?'回风':'库温')+'理论上限 '+fmt(100*o.bound)+'%';
     const actions=document.createElement('div');actions.className='flex';
     const load=document.createElement('button');load.textContent='应用并重算';load.onclick=()=>{
       const {span,direction,probe,blocked,rules}=o;
       cfg={span,direction,probe,blocked:blocked.slice(),rules:{...rules}};change();report('已应用「'+o.name+'」的调度条件，沿用当前页面的电表和账单。');$('report').scrollIntoView({block:'center'})
     };
     const del=document.createElement('button');del.className='link';del.textContent='删除';
     del.onclick=()=>{
       if(del.textContent!=='确认删除'){del.textContent='确认删除';setTimeout(()=>{del.textContent='删除'},4000);return}
       try{localStorage.setItem(key,JSON.stringify(all.filter((_,k)=>i!==k)));stash()}catch{report('浏览器未允许保存变更。')}
     };
     actions.append(load,del);line.append(name,meta,actions);$('cards').append(line)
   })
 }
 $('save').onclick=()=>{
  $('planName').value=(cfg.span?cfg.span+' 小时内 · '+directions[cfg.direction]:'保持原排程')+' · '+(saved().length+1);
  note('saveError');$('saveDialog').showModal();$('planName').select()
 };
 $('confirmSave').onclick=()=>{
   const name=$('planName').value.trim();
   if(!run)return note('saveError','请等待本次计算结束。');
   if(!name)return note('saveError','请填写方案名称。');
   const all=saved();if(all.some(x=>x.name===name))return note('saveError','已存在同名方案，请更换名称。');
   try{localStorage.setItem(key,JSON.stringify([{...cfg,name,bound:!useMeter&&run?run.ratio:null},...all]));stash();close($('saveDialog'));report('已保存「'+name+'」，可在页面下方重新应用。')}
   catch{note('saveError','当前浏览器无法保存，请检查本地存储设置。')}
 };
 $('planName').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('confirmSave').click()};
 $('export').onclick=()=>{
  if(!run)return;
  const {modelOnly,cost,extra,error,ratio,net}=costs();if(error)return;
  const rows=[['301 库 2026 年 7 月候选调度','现场复核用，未执行'],['计算依据',useMeter?'分时电量':cfg.probe==='room'?'库温 · 固定折算热负荷':'回风 · 固定折算热负荷'],
   ['调时范围',cfg.span+' 小时',directions[cfg.direction]],['每天保留的起始小时',cfg.blocked.map(clock).join('、')||'无'],
   ['电费来源',modelOnly?'7 月分摊电量及库温模型测算':useMeter?'导入的分时电表':cost===null?'待补':'录入账单'],[modelOnly?'模型原电费(元)':'原电费(元)',cost===null?'未录入':cost.toFixed(2)],['额外预冷补冷及恢复费用(元)',extra===null?'未扣除':extra.toFixed(2)],['调时理论上限',(100*run.ratio).toFixed(4)+'%'],['本次节费上限',(100*ratio).toFixed(4)+'%'],['对应金额(元)',net===null?'待核算':net.toFixed(2)],['节费目标','10%'],['条件','小时峰值不增加，电量不变，保留每段时长。按现场温湿度和启停限制复核。'],[],
   ['原降温开始','原降温结束','候选开始','候选结束','时段变化','本段设置','原段起点最高库温(℃)','原段终点最高库温(℃)','最大价差(元/度)','毛节费上限(元)']];
  const stamp=h=>'2026-07-'+String(Math.floor(h/24)+1).padStart(2,'0')+' '+clock(h);
  for(const c of run.candidates){
    const {a,b,chosen:k}=c;
    rows.push([stamp(a),stamp(b),stamp(a+k),stamp(b+k),step(k),has(a)?(cfg.rules[a]?'仅'+step(cfg.rules[a]):'保持不动'):'自动选择',warm[a],warm[b],maxDiff(c).toFixed(6),useMeter?c.saving.toFixed(2):''])
  }
  const url=URL.createObjectURL(new Blob(['\ufeff',rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));
  const a=document.createElement('a');a.href=url;a.download='301库7月候选排程-'+cfg.span+'小时.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)
 };
 document.querySelector('a[href="#basis"]').onclick=()=>$('basis').open=true;
 addEventListener('storage',e=>{if(e.key===key)stash()});
 if(location.hash==='#evenings'){
   $('scope').value='evenings';
   $('evenings').scrollIntoView({block:'start'});
 }
 stash();change();
})();
