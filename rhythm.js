'use strict';
const $=id=>document.getElementById(id),T=observations.temperature.map(a=>a.slice(0,8).map(v=>Math.round(10*v)));
const warm=T.map(row=>Math.max(...row.slice(0,4))/10),sign=T.slice(1).map((row,i)=>[0,4].every(a=>row.slice(a,a+4).filter((v,k)=>v<T[i][a+k]).length>=3));
const time=h=>String(h%24).padStart(2,'0'),sum=a=>a.reduce((v,x)=>v+x,0),colors=['#155fd5','#087963'];
const stamp=t=>'7 月 '+(Math.floor(t/24)+1)+' 日 '+time(t%24)+' 时';
function dateInput(k,d){
 for(let i=1;i<=31;i++)$(k).add(new Option('7 月 '+i+' 日',i));
 $(k).value=d;
}
dateInput('one',17);dateInput('two',27);
const segs=(a,h)=>{
 let r=[];
 for(let i=0;i<a.length;i++){
   if(!a[i])continue;
   let j=i+1;while(a[j])j++;
   r.push((i+h>=24?'次日':'')+time(i+h)+'–'+(h+j===24?'24':time(h+j)));i=j-1;
 }
 return r.join('、')||'未见同步降温';
};
function series(day,h){
 const i=(day-1)*24+h,end=Math.min(day*24,T.length-1);
 const boxes=key=>sum(observations[key].filter(row=>row[0]===day).map(r=>r[1]));
 return {day,values:warm.slice(i,end+1),flags:sign.slice(i,end),arrival:boxes('inbound'),out:boxes('outbound')};
}
function chart(el,a,b,origin,n){
 const width=Math.max(242,el.clientWidth),hh=238,l=42,r=15,top=18,base=155;
 const temp=[...a.values,...b.values],lo=Math.floor(Math.min(...temp)*2)/2-.1,hi=Math.ceil(Math.max(...temp)*2)/2+.1;
 const x=i=>l+(width-l-r)*i/n,y=v=>base-(base-top)*(v-lo)/(hi-lo);
 let svg='<svg viewBox="0 0 '+width+' '+hh+'" role="img" aria-label="两天整点最高库温对照，底部色带表示同步降温">';
 for(let t=Math.ceil(lo*2)/2;t<=hi;t+=.5){
   svg+='<line x1="'+l+'" x2="'+(width-r)+'" y1="'+y(t)+'" y2="'+y(t)+'" stroke="#e2e9f4"/><text x="'+(l-6)+'" y="'+(y(t)+4)+'" text-anchor="end">'+t.toFixed(1)+'</text>';
 }
 const skip=n===24?(width<550?4:2):width<460?2:1;
 for(let i=0;i<=n;i+=skip)svg+='<text x="'+x(i)+'" y="231" text-anchor="middle">'+(origin+i===24?'24':time(origin+i))+'</text>';
 [a,b].forEach((d,k)=>{
   const c=colors[k],yy=172+k*22;
   svg+='<text x="'+(l-7)+'" y="'+(yy+10)+'" text-anchor="end">'+d.day+'日</text><rect x="'+x(0)+'" y="'+yy+'" width="'+(x(d.flags.length)-x(0))+'" height="12" rx="2" fill="#eef3f9"/>';
   d.flags.forEach((f,i)=>{if(f)svg+='<rect x="'+(x(i)+.5)+'" y="'+yy+'" width="'+(x(i+1)-x(i)-1)+'" height="12" fill="'+c+'" rx="2"/>'});
   svg+='<polyline points="'+d.values.map((v,i)=>x(i)+','+y(v)).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="2.2" stroke-linejoin="round"/>';
   d.values.forEach((v,i)=>{svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.3" fill="'+c+'" stroke="white"><title>'+d.day+'日 '+time(origin+i)+' 时 '+v.toFixed(1)+' ℃</title></circle>'});
 });
 el.innerHTML=svg+'</svg>';
}
function refresh(){
 const h=+$('range').value,data=[series(+$('one').value,h),series(+$('two').value,h)];
 chart($('plot'),...data,h,24-h);
 document.querySelectorAll('.key').forEach((el,i)=>el.textContent=data[i].day+' 日 · 最高库温 ℃');
 $('daylist').innerHTML=data.map(d=>'<div><b>7 月 '+d.day+' 日</b><span>入库 '+d.arrival+' 箱　出库 '+d.out+' 箱</span><strong>同步降温 '+sum(d.flags)+' 个小时区间</strong><span>'+segs(d.flags,h)+'</span></div>').join('');
 $('why').textContent=data.some(d=>d.day===31)?'31 日缺少次日零点读数，最后一个可核对区间到 23 时。':
   data[0].day===data[1].day?'两侧是同一天的实测记录。':data[0].day===17&&data[1].day===27?
   '后半月有 10 天无入库单、有出库单且有次日零点读数。这两天在 45 对中出库量最接近。全天尖峰同步降温各 1 个小时区间。':'降温区间按当时读数识别。实际机组耗电还要核对电表。';
}
const score=rhythm.score.fixed;
$('scores').innerHTML='<span>判断内容</span><span>按钟点答对</span><span>按温度答对</span>'+['start','continue'].map((k,i)=>{
 const x=score[k];return '<b>'+(i?'继续降温':'开始降温')+'</b><span>'+x.clock.correct+' / '+x.clock.n+'</span><strong>'+x.relative.correct+' / '+x.relative.n+'</strong>'}).join('');
$('alerts').innerHTML=['start','continue'].map((k,i)=>'<p>'+(i?'延续':'开始')+'实际发生 '+score[k].clock.actual+' 次。'+['clock','relative'].map((m,j)=>{const x=score[k][m];return (j?'温度':'钟点')+'法命中 '+x.hit+' 次，误报 '+(x.flag-x.hit)+' 次。'}).join('')+'</p>').join('');
const examples=rhythm.examples.slice().sort((a,b)=>b.pass4-a.pass4||b.pass2-a.pass2||a.t-b.t);
examples.forEach((x,k)=>$('pair').add(new Option(stamp(x.t)+' · 对照 '+Math.floor(x.i/24+1)+' 日',k)));
function detail(){
 const e=examples[+$('pair').value],h=e.t%24;
 const lines=[['时刻',...e.sourceTemp.map((v,i)=>time(h+i)+'时')], ...['source','alt'].map((s,i)=>[Math.floor((i?e.i:e.t)/24+1)+' 日',...e[s+'Temp'].map(v=>v.toFixed(1))])];
 $('example').innerHTML='<div class="values">'+lines.flat().map((v,i)=>'<span class="'+(i>=12&&e.altTemp[i-13]>e.sourceTemp[i-13]?'warmer':'')+'">'+v+'</span>').join('')+'</div><p>整点最高库温 · ℃</p>'+
  '<p>'+[e.t,e.i].map((t,k)=>Math.floor(t/24+1)+' 日同步降温 '+segs(k?e.altDrop:e.sourceDrop,h)+' 时，入库 '+e.boxes[k][0]+' 箱，出库 '+e.boxes[k][1]+' 箱。').join('')+'</p>';
 const high=Math.max(e.price[0],e.price[1]),low=Math.min(e.price[0],e.price[1]);
 $('priceNote').textContent=e.kind==='high'?
  '两天的降温分别落在 '+high.toFixed(6)+' 和 '+low.toFixed(6)+' 元/度的时段。等量移到低价一侧，这部分单价降低 '+(100*(1-low/high)).toFixed(2)+'%，整月实际降幅未知。':
  '回验日前两小时都在降温，对照日只有低价一小时降温。还要核对手记与分时电表，才能判断实际少开了多久。';
 const diff=e.altTemp.map((v,i)=>v-e.sourceTemp[i]),d=diff.indexOf(Math.max(...diff));
 $('diagnosis').textContent=(e.pass4?'两段的最高温和结束温度都未更高。':e.pass2?'再查后两小时，对照日温度更高。':'前两小时的最高温或结束温度更高。')+'逐点比较，对照日 '+time(h+d)+' 时高出 '+diff[d].toFixed(1)+' ℃。';
}
function swap(f){
 if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.startViewTransition(f);else f();
}
for(const k of ['one','two','range'])$(k).onchange=()=>swap(refresh);
$('again').onclick=()=>{$('one').value=17;$('two').value=27;$('range').value=16;swap(refresh)};
$('pair').onchange=()=>swap(detail);
new ResizeObserver(refresh).observe($('plot'));
refresh();detail();
