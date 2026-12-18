'use strict';
const el=id=>document.getElementById(id),num=(x,n=2)=>Number(x).toLocaleString('zh-CN',{minimumFractionDigits:n,maximumFractionDigits:n}),cash=x=>num(x)+' 元',hh=i=>String(i%24).padStart(2,'0')+':00';
const price=h=>pack.tariff.find(t=>t[1]<=h%24&&h%24<t[2])[3],reduce=matchMedia('(prefers-reduced-motion: reduce)');
const names=['不限制调后均温','限制最高均温','限制均温上下限'];
const hi=Math.max(...pack.scenes[0].avg),lo=Math.min(...pack.scenes[0].avg),descs=['仅按价差、时段和用电峰值筛选','整点均温不高于 '+num(hi,3)+' ℃',num(lo,3)+' 至 '+num(hi,3)+' ℃'];
const params=new URLSearchParams(location.search);
const dayParam=Number(params.get('day')), requested=Number.isInteger(dayParam)&&dayParam>=1&&dayParam<=31;
let mode=['july4','thermal3'].includes(params.get('v'))?2:0,d=requested?dayParam-1:0,hist,thermal,current;
const scenes=pack.scenes.map(s=>{
 const days=Array.from({length:31},()=>({charge:0,saving:0,moves:[]}));
 s.estimate.trace.original.forEach((q,i)=>days[Math.floor(i/24)].charge+=price(i)*q);
 s.estimate.trace.moves.forEach(([_,i,j,q])=>{
  const diff=price(i)-price(j),cost=diff*q,row=days[Math.floor(i/24)];if(diff<=0)return;
  row.saving+=cost;row.moves.push({i,j,q,diff,cost});
 });
 days.forEach(day=>day.moves.sort((a,b)=>a.i-b.i));return {...s,days};
});
function change(fn){if(!reduce.matches&&document.startViewTransition){document.startViewTransition(fn)}else fn()}
el('modes').innerHTML=scenes.map((s,i)=>'<button class="case" aria-pressed="false"><span>'+names[i]+'<small>'+descs[i]+'</small></span><strong>'+num(s.result.rate)+'%</strong></button>').join('');
[...el('modes').children].forEach((btn,i)=>btn.onclick=()=>{if(mode!==i)change(()=>{mode=i;refresh()})});
function selectDate(i,scroll=false){if(i<0||i>30)return;change(()=>{d=i;refresh();if(scroll)el('evenings').scrollIntoView({block:'start',behavior:reduce.matches?'instant':'smooth'})})}
el('day').innerHTML=Array.from({length:31},(_,i)=>'<option value="'+i+'">7 月 '+(i+1)+' 日</option>').join('');
el('prev').onclick=()=>selectDate(d-1);el('next').onclick=()=>selectDate(d+1);el('day').onchange=e=>selectDate(Number(e.target.value));
Chart.defaults.font.family='"PingFang SC","Microsoft YaHei",Arial,sans-serif';
Chart.defaults.color='#536883';Chart.defaults.font.size=12;
function base(){return {responsive:true,maintainAspectRatio:false,animation:false,interaction:{intersect:false,mode:'index'},plugins:{legend:{display:false}},scales:{x:{grid:{display:false},border:{display:false},ticks:{maxRotation:0,autoSkip:false}},y:{grid:{color:'#e8eff7'},border:{display:false},ticks:{maxTicksLimit:6}}}}}
const bars=base();bars.plugins.tooltip={callbacks:{title:r=>'7 月 '+(r[0].dataIndex+1)+' 日',label:c=>'理论节费 '+cash(c.raw)}};
bars.scales.y.beginAtZero=true;bars.scales.x.ticks.callback=function(v){return v===0||v===30||(v+1)%5===0&&v<29?v+1+'日':''};bars.onClick=(_,parts)=>{if(parts.length)selectDate(parts[0].index,true)};bars.onHover=(ev,parts)=>el('fees').style.cursor=parts.length?'pointer':'auto';
hist=new Chart(el('fees'),{type:'bar',options:bars,data:{labels:Array.from({length:31},(_,i)=>i+1),datasets:[{data:[],borderRadius:4,maxBarThickness:25,hoverBackgroundColor:'#2762c1'}]}});
const cfg=base();cfg.scales.x.ticks.callback=i=>i%4===0||i==23?String(i).padStart(2,'0')+'时':'';cfg.scales.y.ticks.callback=v=>v+'°';cfg.plugins.tooltip={callbacks:{title:r=>hh(r[0].dataIndex),label:c=>c.dataset.label+' '+num(c.raw,3)+' ℃'}};
thermal=new Chart(el('temp'),{type:'line',options:cfg,plugins:[{id:'range',beforeDraw(chart){const {ctx,chartArea:g,scales:{y}}=chart;if(!g)return;ctx.save();ctx.fillStyle='#eaf3ff';ctx.fillRect(g.left,y.getPixelForValue(hi),g.right-g.left,y.getPixelForValue(lo)-y.getPixelForValue(hi));ctx.restore()}}],data:{labels:Array.from({length:24},(_,i)=>hh(i)),datasets:[{label:'原实测',data:[],borderColor:'#526883',borderWidth:2,pointRadius:1.1,pointBackgroundColor:'#526883',order:2},{label:'调后推算',data:[],borderColor:'#1960db',pointBackgroundColor:c=>c.raw>hi+1e-6||c.raw<lo-1e-6?'#c14c11':'#1960db',pointBorderWidth:0,pointRadius:c=>c.raw>hi+1e-6||c.raw<lo-1e-6?4:2.3,borderWidth:2.35,order:1}]}});
function refresh(){
 current=scenes[mode];const {days,avg,temp,result:r}=current,row=days[d],gap=(r.before*.1-r.saving),m=r.rate;
 [...el('modes').children].forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===mode)));
 el('pct').innerHTML=num(m)+'<small>%</small>';el('saved').innerHTML=num(r.saving)+' <small>元</small>';
 el('delta').innerHTML=(gap>0?'距 10% 试点目标还差 <b>'+num(10-m)+' 个百分点</b>，约 '+cash(gap):'高于 10% 试点目标 <b>'+num(m-10)+' 个百分点</b>，余量 '+cash(-gap))+'。<br>'+(r.above+r.below?'有 <b>'+(r.above+r.below)+' 个整点</b>的推算均温超出历史范围。':'744 个整点的推算均温都在 7 月实测范围内。');
 el('bills').innerHTML='<span>原时段 <b>'+cash(r.before)+'</b></span><span>错峰后 <b>'+cash(r.after)+'</b></span><span>调至低价时段 <b>'+num(days.flatMap(i=>i.moves).reduce((s,x)=>s+x.q,0))+' 度</b></span>';
 const groupOf=i=>pack.tariff.find(t=>t[1]<=i%24&&i%24<t[2])[0];
 const groups=new Map();
 for(const x of days.flatMap(day=>day.moves)){
  const key=groupOf(x.i)+' → '+groupOf(x.j);
  const g=groups.get(key)||{key,q:0,cost:0};
  g.q+=x.q; g.cost+=x.cost; groups.set(key,g);
 }
 el('groups').innerHTML=[...groups.values()].sort((a,b)=>b.cost-a.cost).map(g=>'<div><b>'+g.key+'</b><span>'+num(g.q)+' 度</span><b>'+cash(g.cost)+'</b><span>'+num(100*g.cost/r.saving,1)+'%</span></div>').join('');
 el('day').value=String(d);el('prev').disabled=!d;el('next').disabled=d===30;
 el('daymsg').innerHTML='7 月 '+(d+1)+' 日，'+row.moves.length+' 笔调整合计少付 <b>'+cash(row.saving)+'</b>。按原用电日归集，测算电费从 '+cash(row.charge)+' 降至 '+cash(row.charge-row.saving)+'。';
 hist.data.datasets[0].data=days.map(x=>x.saving);hist.data.datasets[0].backgroundColor=days.map((_,i)=>i===d?'#145bdc':'#adcbfa');hist.update('none');
 const aa=avg.slice(d*24,d*24+24),bb=temp.slice(d*24,d*24+24);
 thermal.data.datasets[0].data=aa;thermal.data.datasets[1].data=bb;thermal.options.scales.y.min=Math.floor(2*(Math.min(lo,...bb)-.12))/2;thermal.options.scales.y.max=Math.ceil(2*(Math.max(hi,...bb)+.12))/2;thermal.update('none');
 const render=(v,cl,cell='cell')=>'<div role="row" class="row '+cl+'">'+v.map(x=>'<span role="'+cell+'">'+x+'</span>').join('')+'</div>';
 const best=d===0?row.moves.find(x=>x.i===21):row.moves.reduce((a,b)=>!a||a.cost<b.cost?b:a,null);
 el('rows').innerHTML=render(['原时 → 调后','移动量/度','价差(元/度)','少付/元'],'head','columnheader')+row.moves.map(x=>render([hh(x.i)+' → '+(Math.floor(x.j/24)>d?'次日':Math.floor(x.j/24)<d?'前日':'')+hh(x.j),num(x.q),num(x.diff,4),num(x.cost)],x===best?'pick':'')).join('');
 let status='';
 if(d===0){const x=row.moves.find(m=>m.i===21);
 if(x)status='将 21 点用电中的 '+num(x.q)+' 度移至 23 点，价差收益 '+cash(x.cost)+'。22 点、23 点的推算均温分别为 '+num(bb[22],3)+' ℃、'+num(bb[23],3)+' ℃。22 点的用电量保持不变。';
 } else if(best)status='当日价差收益最大的一笔来自 '+hh(best.i)+'，将 '+num(best.q)+' 度电转到 '+(Math.floor(best.j/24)>d?'次日':Math.floor(best.j/24)<d?'前日':'')+hh(best.j)+'，少付 '+cash(best.cost)+'。';
 const n=bb.filter(x=>x>hi+1e-6||x<lo-1e-6).length;
 if(d===0&&mode>0)status+=' 23 点恰好达到历史均温上界，没有预留预测误差。';
 el('example').textContent=status+(n?' 当天有 '+n+' 个整点的推算均温超出 7 月实测范围。':' 当天整点推算均温都在历史范围内。');
 el('example').className='note'+(n?' warn':'');
}
function download(file,bytes,type){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=file;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
el('csv').onclick=()=>{
 const t=current.estimate.trace,rows=['方案,日期,时刻,实测均温℃,调后推算均温℃,电价元每度,原模型度数,调后模型度数,原时段费用元,调后时段费用元'];
 current.avg.forEach((a,i)=>{const p=price(i);rows.push([names[mode],'07-'+String(Math.floor(i/24)+1).padStart(2,'0'),hh(i),a.toFixed(3),current.temp[i].toFixed(3),p,t.original[i].toFixed(6),t.scheduled[i].toFixed(6),(t.original[i]*p).toFixed(6),(t.scheduled[i]*p).toFixed(6)].join(','))});
 download('301库_'+names[mode]+'_按发生小时.csv','\uFEFF'+rows.join('\r\n'),'text/csv;charset=utf-8')
};

refresh();
