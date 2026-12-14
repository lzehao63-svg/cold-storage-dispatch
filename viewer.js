(()=>{
'use strict';
const D=observations, original=window.originals, el=id=>document.getElementById(id);
const dialog=el('viewer'), body=el('vBody'), date=el('vDate');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const fmt=(n,d=0)=>n.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
const hh=n=>String(n).padStart(2,'0')+':00', sum=rows=>rows.reduce((s,r)=>s+r[1],0);
const tag=n=>n>0?'7 月 '+n+' 日':'全月';
let mode='',day=21,filter=0,air=false,chart=null,page=0,opener=null,closing=false;
const escape=t=>String(t).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const row=(arr,type='td')=>'<tr>'+arr.map(x=>'<'+type+'>'+escape(x)+'</'+type+'>').join('')+'</tr>';
const colors=['#1462d8','#079285','#d98018','#8858c8','#3b4b62'];
const indices=Array.from({length:31},(_,i)=>i+1);
function plot(kind,labels,sets,unit,precision=0,clickDay=false){
 const data=sets.map(([label,values,shade],i)=>({label,data:values,backgroundColor:shade||colors[i],borderColor:colors[i],pointRadius:2,pointHoverRadius:4,borderRadius:4,maxBarThickness:27,borderWidth:kind==='line'?2.2:0,tension:0}));
 chart=new Chart(el('vChart'),{type:kind,data:{labels,datasets:data},
 options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:'index',intersect:false},
 onClick:(_,points)=>{if(clickDay&&points.length){filter=points[0].index+1;page=0;render()}},
 plugins:{legend:{display:sets.length>1,position:'bottom',labels:{usePointStyle:true,pointStyle:'circle',boxWidth:6,boxHeight:6,padding:14,color:'#345270',font:{size:12}}},
 tooltip:{callbacks:{label:item=>item.dataset.label+'  '+fmt(item.raw,precision)+' '+unit}}},
 scales:{x:{grid:{display:false},ticks:{maxTicksLimit:innerWidth<600?6:12,maxRotation:0}},y:{beginAtZero:kind==='bar',border:{display:false},grid:{color:'#e6edf6'},ticks:{maxTicksLimit:5,callback:v=>fmt(v,unit==='箱'||unit===' 度'?0:1)+unit}}}}});
}
function table(columns,rows){
 el('vColumns').innerHTML=row(columns,'th');el('vRows').innerHTML=rows.map(r=>row(r)).join('');
 el('vTable').parentElement.scrollLeft=0;
}
function title(name,label,note){
 el('vCaption').textContent=name;el('vData').textContent=label;el('vNote').textContent=note;
}
function options(month,value){
 date.innerHTML=(month?'<option value="0">全月</option>':'')+indices.map(d=>'<option value="'+d+'">'+tag(d)+'</option>').join('');
 date.value=String(value);
}
function temp(){
 options(false,day);
 const a=D.temperature.slice((day-1)*24,day*24),ix=air?[4,5,6,7,8]:[0,1,2,3];
 const name=idx=>idx===8?'回风均温':(idx%4+1)+' 号';
 const extremum=a.flatMap(r=>ix.slice(0,4).map(i=>r[i]));
 const tt=air?'回风':'库房';
 title(tag(day)+' '+tt+'温度','最低 '+fmt(Math.min(...extremum),1)+' °C　最高 '+fmt(Math.max(...extremum),1)+' °C','全月共 744 个整点。原表每小时记录 4 路库温、4 路回风及回风均温，单位为 °C。');
 plot('line',a.map((r,i)=>hh(i)),ix.map(j=>[name(j),a.map(r=>r[j])]),'°C',air?3:1);
 table(['时刻',...ix.map(name)],a.map((r,i)=>[hh(i),...ix.map(j=>fmt(r[j],j===8?3:1))]));
 for(const k of ['inbound','outbound']){
    const values=D[k].filter(r=>r[0]===day);
    const b=document.createElement('button');
    b.textContent=(k==='inbound'?'当日入库':'当日出库')+'  '+(values.length?fmt(sum(values))+' 箱':'无记录');
    b.onclick=()=>openTab(k,day);el('vLinks').append(b);
 }
}
function power(){
 const [light,fan,comp,evap,total]=D.power;
 title('7 月总用电量',fmt(total,2)+' 度','压缩机用电量按制冷风机电量的 3.126 倍分摊，蒸发冷按压缩机电量的 14% 分摊。原表按月统计，缺少分时制冷电量。');
 const names=['照明','制冷风机','压缩机','蒸发冷'];
 plot('bar',names,[['电量',[light,fan,comp,evap],['#a7b8cf','#1b6ce1','#5d9af0','#8cb8f5']]],' 度',2);
 const items=D.power.map((n,i)=>[names[i]||'合计',fmt(n,2),fmt(100*n/total,2)+'%',['表列','表列','比例分摊','比例分摊','合计'][i]]);
 table(['项目','电量（度）','占比','口径'],items);
}
function price(){
 const palette={'谷':'#198978','平':'#77a7dc','高峰':'#e3a039','尖峰':'#c45831'};
 const hour=Array.from({length:24},(_,i)=>D.tariff.find(t=>t[1]<=i&&t[2]>i));
 title('7 月分时电价','谷段 10 小时　尖峰 4 小时','按客户提供的 7 月电价表整理。各时段按起始时刻计价，结束时刻进入下一档。');
 plot('bar',hour.map((t,i)=>hh(i)),[['电价',hour.map(t=>t[3]),hour.map(t=>palette[t[0]])]],' 元/度',6);
 table(['用电时段','档位','元 / 度'],D.tariff.map(([k,start,end,p])=>[hh(start)+'–'+hh(end),k,fmt(p,6)]));
}
function stock(){
 const isIn=mode==='inbound',label=isIn?'入库':'出库';
 options(true,filter);
 const a=D[mode],v=a.map(([d,q],i)=>[d,q,i]).filter(r=>!filter||r[0]===filter);
 const totals=indices.map(d=>a.filter(r=>r[0]===d)).map(r=>r.length?sum(r):null);
 title((filter?tag(filter):'7 月')+label+'明细',v.length?fmt(v.length)+' 条　'+fmt(sum(v))+' 箱':'当天无'+label+'记录','按'+label+'日期汇总明细箱数。空白日期表示原表无记录。');
 plot('bar',indices.map(d=>d+'日'),[[label,totals,indices.map(d=>filter&&d!==filter?'#c8dbf5':isIn?'#1e6bdc':'#12867d')]],'箱',0,true);
 const n=20,start=page*n;
 const cols=['原表行号',label+'日期',label+'数量'];
 if(original)cols.push('货位','提交时间');
 table(cols,v.slice(start,start+n).map(([d,q,i])=>[i+2,tag(d),fmt(q)+' 箱',...(original?original[mode][i]:[])]));
 if(!v.length)el('vRows').innerHTML='<tr><td colspan="'+cols.length+'">原表在当天没有明细</td></tr>';
 el('vPager').hidden=v.length<=n;
 el('vRange').textContent=(start+1)+'–'+Math.min(start+n,v.length)+' / '+v.length+' 条';
 el('vPrev').disabled=page===0;el('vNext').disabled=start+n>=v.length;
 if(filter){
  const b=document.createElement('button');b.textContent='查看当天实测库温';
  b.onclick=()=>openTab('temperature',filter);el('vLinks').append(b);
 }
}
function render(){
 const selected=mode==='temperature'?day:(['inbound','outbound'].includes(mode)?filter:0);
 const hash='#'+mode+(selected?'-'+selected:'');
 if(location.hash!==hash){try{history.replaceState(history.state,'',hash)}catch{}}
 if(chart){chart.destroy();chart=null}
 body.scrollTop=0;el('vLinks').replaceChildren();el('vPager').hidden=true;
 const t=mode==='temperature',s=['inbound','outbound'].includes(mode);
 date.hidden=!t&&!s;el('vKind').hidden=!t;el('vPlot').classList.toggle('clickable',s);
 dialog.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
 dialog.querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===(air?'air':'room'))));
 el('vTable').className=t?'temp-table':s?'stock-table':mode;
 if(t)temp();else if(mode==='power')power();else if(mode==='tariff')price();else stock();
 if(!original && window.attachWorkbook)window.attachWorkbook(mode);
 if(original){
    el('viewHeading').textContent=original.title;
    el('vChip').textContent=original.room+' 库';el('vSource').hidden=false;
    const [name,src]=original.files[t?'power':mode];
    el('fileName').textContent=name;
    el('vDownload').onclick=()=>{
      const contents=Uint8Array.from(atob(src),c=>c.charCodeAt(0));
      const url=URL.createObjectURL(new Blob([contents],{type:'application/octet-stream'}));
      const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000)
    }
 }
 if(!motion.matches)body.animate([{opacity:.6,transform:'translateY(2px)'},{opacity:1,transform:'none'}],{duration:185,easing:'ease-out'});
}
function openTab(k,selected=0){
 mode=k;page=0;air=false;filter=selected;
 if(k==='temperature')day=selected||21;
 if(!dialog.open){opener=document.activeElement;dialog.showModal();document.documentElement.classList.add('dialog-on')}
 render();
}
function close(){
 if(!dialog.open||closing)return;
 closing=true;
 function complete(){
    dialog.close();closing=false;document.documentElement.classList.remove('dialog-on');
    if(chart){chart.destroy();chart=null}
    if(opener&&opener.focus)opener.focus({preventScroll:true});
 }
 if(motion.matches){complete();return}
 dialog.animate([{opacity:1},{opacity:0,transform:'translateY(4px)'}],{duration:110}).finished.then(complete,complete)
}
function sync(){
 const m=location.hash.slice(1).match(/^(temperature|power|tariff|inbound|outbound)(?:-(\d{1,2}))?$/);
 if(!m){close();return}
 const d=Number(m[2])||0;
 openTab(m[1],d<=31?d:0)
}
function dismiss(){
 if(history.state?.openedFromBrief||history.state?.openedFromComparison)history.back();
 else{
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  close();
 }
}
document.querySelectorAll('.src-head a,.src-list a').forEach(a=>a.addEventListener('click',e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 e.preventDefault();opener=a;
 try{history.pushState({openedFromBrief:true},'',a.hash);sync()}catch{openTab(a.hash.slice(1))}
}));
dialog.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>openTab(b.dataset.view));
dialog.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{air=b.dataset.k==='air';render()});
date.onchange=()=>{page=0;if(mode==='temperature')day=+date.value;else filter=+date.value;render()};
function paginate(move){
 const pos=body.scrollTop;page+=move;render();body.scrollTop=pos;
 const tableTop=el('vTable').getBoundingClientRect().top,top=body.getBoundingClientRect().top;
 if(tableTop<top||tableTop>top+body.clientHeight-100)body.scrollTop+=tableTop-top-8
}
el('vPrev').onclick=()=>paginate(-1);el('vNext').onclick=()=>paginate(1);
el('done').onclick=dismiss;
dialog.oncancel=e=>{e.preventDefault();dismiss()};
dialog.addEventListener('click',e=>{if(e.target===dialog)dismiss()});
window.addEventListener('hashchange',sync);
sync();
})();
