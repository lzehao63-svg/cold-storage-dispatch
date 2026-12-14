const {names,runs,traces}=data,methods=Object.keys(names),$=id=>document.getElementById(id);
const fmt=(v,p=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:p,maximumFractionDigits:p}).replace('-','−');
const precision=d=>Math.abs(d)<0.005&&d!==0?3:2,pct=n=>fmt(n,precision(n-10))+'%';
const results=group=>group.results,rate=(x,base)=>100*(1-x/base);
const sum=a=>a.reduce((x,y)=>x+y,0),avg=a=>sum(a)/a.length;
const row=(cells,cl='')=>'<tr class="'+cl+'">'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
const label=g=>({'0.75':'慢',1:'标准','1.25':'快'})[g.speed]+' '+g.seed;
const traceId=g=>[g.limit,g.speed,g.seed].join('-');
const ref=g=>runs.find(x=>x.limit===15&&x.speed===g.speed&&x.seed===g.seed);
const valid=(g,k)=>!g.results.original.violations&&!g.results[k].violations;
const reduction=(g,k)=>rate(g.results[k].cost,g.results.original.cost);
const pass=(g,k)=>valid(g,k)&&reduction(g,k)>=10;
const color=['#91a7c5','#07947b','#236be7','#cf7b27'];
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const ease=e=>{if(!calm.matches)e.animate([{opacity:.45,transform:'translateY(2px)'},{opacity:1,transform:'translateY(0)'}],{duration:205,easing:'ease-out'})};
const key=(c,s)=>'<span><i style="background:'+c+'"></i>'+s+'</span>';
let bchart,lchart,metric=2;
$('focus').innerHTML=methods.slice(1).map(m=>'<option value="'+m+'">'+names[m]+'</option>').join('');
$('focus').value='linear';$('limit').value='30';
$('day').innerHTML=Array.from({length:14},(_,i)=>'<option value="'+i+'">第 '+(i+1)+' 天</option>').join('');
$('day').value='4';
$('real').innerHTML=Object.entries(data.check).map(([m,r])=>row([{persistence:'沿用当前库温',ridge:'岭回归',lgb:'LightGBM'}[m],fmt(r.mae,3)+' °C',r.under+' 次',fmt(r.maxUnder,3)+' °C'])).join('');
const kpi=(l,v,u)=>'<div><span>'+l+'</span><b>'+v+'<i>'+u+'</i></b></div>';
const opts=(u,small=false)=>({responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:'index',intersect:false},plugins:{legend:{display:false},tooltip:{padding:12,callbacks:{label:x=>' '+x.dataset.label+'   '+fmt(x.raw)+u}}},scales:{x:{grid:{display:false},ticks:{maxRotation:0,color:'#506a89',font:{size:11},autoSkip:true,maxTicksLimit:small?9:24}},y:{grid:{color:'#e8eef6'},border:{display:false},ticks:{maxTicksLimit:6,color:'#526887',callback:v=>fmt(v,Number.isInteger(v)?0:1)+u}}}});
const plot=(label,vals,clr,kind='bar')=>({label,data:vals,backgroundColor:clr,borderColor:clr,pointRadius:0,pointHoverRadius:4,borderRadius:4,maxBarThickness:32,type:kind,borderWidth:kind==='bar'?0:2.2});
const dash=(v,l,n)=>({...plot(l,Array(n).fill(v),color[3],'line'),borderDash:[6,5],borderWidth:1.6,order:-1});
function run(){
 const mode=$('focus').value, limit=+$('limit').value, speed=+$('speed').value;
 const x=runs.filter(g=>g.limit===limit&&(!speed||g.speed===speed)&&(!$('clean').checked||methods.every(m=>!g.results[m].violations)));
 const n=x.length,mean=(m,k='cost')=>avg(x.map(g=>g.results[m][k])),base=mean('original'),blended=m=>rate(mean(m),base),wins=m=>x.filter(g=>pass(g,m)).length;
 const replace=mode==='clock'?'prior_dp':'clock',contrib=blended(mode)-blended(replace);
 $('kpis').innerHTML=kpi('模拟电费降幅',pct(blended(mode)),'')+kpi('每组 14 天节省',fmt(base-mean(mode)),'元')+
 kpi(blended(mode)>=10?'超过 10% 目标':'距 10% 目标还差',fmt(Math.abs(blended(mode)-10),precision(blended(mode)-10)),'个百分点')+
 kpi('降费 ≥ 10% 且温度合格',wins(mode)+' / '+n,'组');
 const previous=$('trial').value.split('-').slice(1).join('-');
 $('trial').innerHTML=x.map(g=>'<option value="'+traceId(g)+'">'+label(g)+'</option>').join('');
 const keep=x.find(g=>[g.speed,g.seed].join('-')===previous);
 if(keep)$('trial').value=traceId(keep);
 const scale=Math.max(12,1+Math.max(...methods.map(m=>blended(m))));
 $('scores').innerHTML=methods.map(m=>{
  const v=blended(m),bad=x.filter(g=>g.results[m].violations).length;
  const bar='<div class="bar"><div class="track"><i style="width:'+Math.max(0,v/scale*100)+'%"></i><em style="left:'+1000/scale+'%"></em></div><b>'+pct(v)+'</b></div>';
  return row([names[m],fmt(mean(m)),m==='original'?'基准':bar,fmt(mean(m,'kwh'),0),'<span class="'+(bad?'bad':'good')+'">'+bad+' / '+n+'</span>',m==='original'?'—':wins(m)+' / '+n],m===mode?'sel':'')
 }).join('');
 const frozen=avg(x.map(g=>ref(g).results.original.cost)),frozenBad=x.filter(g=>ref(g).results.original.violations).length;
 const changed=blended('tree')-blended('linear');
 const shift=(k)=>{const d=rate(mean(mode,k),mean('original',k));return (d>=0?'减少 ':'增加 ')+pct(Math.abs(d))};
 $('insight').innerHTML='与原排程相比，总用电量'+shift('kwh')+'，高峰和尖峰用电量'+shift('highKwh')+'。'+(mode==='linear'?'与时段均值相比，线性预测使降费率'+(contrib>=0?'提高 ':'降低 ')+'<b>'+fmt(Math.abs(contrib))+' 个百分点</b>。':'')+'LightGBM 的降费率比线性预测'+(changed>0?'高 ':'低 ')+'<b>'+fmt(Math.abs(changed),precision(changed))+' 个百分点</b>。'+(limit===30?'固定使用 15 分钟档的原排程，所选方案降费 '+pct(rate(mean(mode),frozen))+'，其中 '+frozenBad+' 组原排程有越界记录。':'原排程有 '+frozenBad+' 组出现库温越界。');
 $('checks').innerHTML=x.map(g=>{const m=g.results[mode],o=g.results.original;return row([label(g),fmt(o.cost),fmt(m.cost),pct(reduction(g,mode)),o.violations,m.violations,valid(g,mode)?(pass(g,mode)?'达标':'低于 10%'):'库温越界'])}).join('');
 const other=mode==='clock'?'prior_dp':'clock';
 $('scope').textContent=n+' 组工况 · 每组 14 天';
 $('key').innerHTML=key(color[0],names[other])+key(color[2],names[mode])+key(color[3],'目标 10%');
 const styles=opts('%');styles.scales.y.beginAtZero=true;styles.scales.y.grace='6%';styles.scales.x.ticks.maxTicksLimit=innerWidth<600?6:18;
 if(bchart)bchart.destroy();
 bchart=new Chart($('bars'),{type:'bar',data:{labels:x.map(g=>speed?String(g.seed):label(g)),datasets:[plot(names[other],x.map(g=>reduction(g,other)),color[0]),plot(names[mode],x.map(g=>reduction(g,mode)),color[2]),dash(10,'目标',n)]},options:styles});
 ease($('scores'));ease($('kpis'));day();
}
function day(){
 const i=+$('day').value,mode=$('focus').value,arr=traces[$('trial').value];
 const get=m=>{
   const raw=atob(arr[m]);
   return Array.from({length:96},(_,slot)=>{
     const at=2*(i*96+slot),word=raw.charCodeAt(at)+256*raw.charCodeAt(at+1),hour=Math.floor(slot/4);
     const duty=5*(word%4),[energy,fee]=data.costs[hour+'-'+(word%4)];
     return [0,duty,energy,fee,Math.floor(word/4)/1000-25];
   });
 };
 const a=get('original'),b=get(mode),f=metric===4,unit=f?'°C':metric===3?'元':metric===1?'分钟':'度',styles=opts(unit,true);
 const t=k=>String(Math.floor(k/4)).padStart(2,'0')+':'+String(k%4*15).padStart(2,'0');
 const series=(m,k,col)=>plot(names[m],k.map(r=>r[metric]),col,'line');
 const sets=[series('original',a,color[0]),series(mode,b,color[2])];
 if(f){sets.push(dash(-18,'上限',96),dash(-21,'下限',96));styles.scales.y.suggestedMin=-21.3;styles.scales.y.suggestedMax=-17.9}
 $('legend').innerHTML=key(color[0],'原排程')+key(color[2],names[mode])+(f?key(color[3],'设定范围'):'');
 if(lchart)lchart.destroy();
 lchart=new Chart($('line'),{type:'line',data:{labels:a.map((_,k)=>t(k+(f?1:0))),datasets:sets},options:styles});
 const pair=runs.find(g=>traceId(g)===$('trial').value).results;const bill=z=>pair[z===a?'original':mode].days[i],money=bill(a)-bill(b);
 $('daily').textContent='当日电费从 '+fmt(bill(a))+' 元变为 '+fmt(bill(b))+' 元，'+(money>=0?'减少 ':'增加 ')+fmt(Math.abs(money))+' 元。模拟最高库温 '+fmt(Math.max(...b.map(r=>r[4])))+' °C。';
 const sourceLink=document.getElementById('raw-day');
 sourceLink.href='requirements.html?v=excel-23a7a6af#temperature-'+(17+i);
 sourceLink.textContent='查看 7 月 '+(17+i)+' 日实测库温与作业记录';
 ease($('line'));
}
for(const id of ['clean','focus','speed','limit'])$(id).onchange=run;
$('day').onchange=day;$('trial').onchange=day;
document.querySelectorAll('#metric button').forEach(b=>b.onclick=()=>{metric=+b.dataset.i;document.querySelectorAll('#metric button').forEach(k=>k.setAttribute('aria-pressed',String(k===b)));day()});
document.querySelectorAll('details summary').forEach(s=>s.onclick=e=>{if(!s.parentElement.open||calm.matches)return;e.preventDefault();const d=s.parentElement;const a=d.querySelector('.detail').animate([{opacity:1},{opacity:0}],{duration:110});a.onfinish=()=>d.open=false});
run();
