'use strict';
const $=id=>document.getElementById(id),val=id=>$(id).value;
const {rows,info}=jointData;
const fmt=(v,d=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
const parts=['a','i','b'],labels=['预冷核查','高价调节','补冷核查'];
const modes={whole:['总表'],split:['压缩机','制冷风机','其余负荷']};
const entries=new Map();
const current=()=>rows[+val('pick')],key=()=>val('pick');
const levels=()=>modes[val('meter')];
function transition(action){
 if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){action();return}
 document.startViewTransition(action);
}
$('total').textContent=fmt(info.q)+' 度';
$('share').textContent=fmt(info.fraction*100)+'%';
$('power').innerHTML=[['制冷风机',info.fan,'表列月用电量'],['压缩机',info.compressor,'风机电量 × 3.126'],['蒸发冷',info.aux,'压缩机分摊量 × 0.14']].map(([name,q,src])=>'<div>'+name+'<strong>'+fmt(q)+' 度</strong>'+src+'</div>').join('');
rows.forEach((r,k)=>$('pick').add(new Option(r.i.start+'　'+r.route,k)));
function rule(){
 const text={
  unknown:'先核实七月电费怎样结算。分摊表能算出目标电量，按分时电价降费还要查同一回路的电表。',
  flat:'同一固定均价和分摊系数下，风机月电量须降到 '+fmt(info.fixedFanTarget)+' 度或以下，净减 '+fmt(info.fixedFanCut)+' 度。只移动用电时段，分摊电费不变。',
  tou:'按整个制冷回路比较。高价时段少付的电费，扣掉预冷、补冷和其余时段增支，才是全月净节省。'
 };
 $('billing').textContent=text[val('basis')];summary();
}
function picked(){
 const r=current();
 $('stages').innerHTML=parts.map((s,k)=>{
   const x=r[s],pair=(name,t)=>'<span>'+name+'<em>'+t.map(v=>fmt(v,1)).join(' → ')+' ℃</em></span>';
   return '<article><b>'+x.start+' · '+x.band+'</b>'+labels[k]+'<strong>'+fmt(x.price,6)+' 元/度</strong>'+pair('最暖库温',x.room)+pair('最暖回风',x.air)+'</article>';
 }).join('');
 $('condition').textContent=r.a.price===r.b.price?
   '两端电价相同。高价时段少用 1 度，两端合计多用 1 度时可省 '+fmt(r.spread,6)+' 元。两端合计新增约 '+fmt(r.floorRatio,4)+' 度时，这笔价差耗尽。':
   '两端电价不同。等量转移每度可省 '+fmt(r.spread,6)+' 至 '+fmt(r.i.price-Math.min(r.a.price,r.b.price),6)+' 元，实际金额取决于两端的用电量。';
 $('focusday').textContent='核对 '+r.i.start+' 前后';
 $('meter').value=entries.get(key())?.mode||'whole';
 draw();
}
function draw(){
 const prev=entries.get(key());
 $('ledger').innerHTML='<div class="amounts"><span>变化量</span>'+['预冷','调节','补冷'].map((v,i)=>'<span>'+v+'<br>'+current()[parts[i]].start.split(' ')[1]+'</span>').join('')+'</div>'+
 levels().map((label,j)=>'<div class="amounts"><span>'+label+'<br>度</span>'+labels.map((stage,k)=>'<input type="text" placeholder="待填" maxlength="16" id="x'+j+k+'" aria-label="'+stage+label+'电量变化度">').join('')+'</div>').join('')+
 '<div class="amounts"><span>费用变化<br>元</span>'+parts.map(s=>'<output id="cost'+s+'">—</output>').join('')+'</div>';
 levels().forEach((_,j)=>parts.forEach((s,k)=>{
   const input=$('x'+j+k);
   if(prev?.mode===val('meter'))input.value=prev.values[j][k];
   input.addEventListener('input',save);
 }));
 summary();
}
function resetMonth(){
 $('valid').checked=false;$('rest').value='';
}
function save(){
 const values=levels().map((_,j)=>parts.map((s,k)=>val('x'+j+k).trim()));
 if(values.flat().every(x=>x===''))entries.delete(key());else entries.set(key(),{mode:val('meter'),values});
 resetMonth();summary();
}
// Integer micro-kWh x micro-yuan per kWh. Do not count the main meter twice.

function parseValue(x){
 if(x==='')return null;
 if(!/^[+-]?(?:\d{1,9}(?:\.\d{0,6})?|\.\d{1,6})$/.test(x))throw Error('填写数字，最多保留 6 位小数。');
 return BigInt(Math.round(Number(x)*1e6));
}
const money=x=>fmt(Number(x)/1e12);
function compute(id){
 const row=entries.get(id);if(!row)return [null,null,null];
 return parts.map((s,k)=>{
  const vals=row.values.map(a=>parseValue(a[k]));
  if(vals.some(v=>v===null))return null;
  return vals.reduce((a,b)=>a+b,0n)*BigInt(Math.round(rows[+id][s].price*1e6));
 });
}
function summary(){
 const balance=$('balance'),month=$('month');
 $('byPart').hidden=true;$('byPart').replaceChildren();
 const message=(e,v,bad=false)=>{e.textContent=v;e.classList.toggle('issue',bad)};
 for(const s of parts)$('cost'+s).textContent='—';
 try{
  const values=compute(key());
  values.forEach((x,i)=>{$('cost'+parts[i]).textContent=x===null?'—':money(x)});
  if(values.includes(null))message(balance,'本组待核。三个小时的实测电量变化填齐后显示净额。');
  else{
   const net=-values.reduce((a,b)=>a+b,0n);
   if(val('meter')==='split'){
    const sums=entries.get(key()).values.map((v,j)=>({label:levels()[j],delta:v.reduce((a,x,k)=>a+parseValue(x)*BigInt(Math.round(current()[parts[k]].price*1e6)),0n)}));
    if(sums.reduce((s,x)=>s+x.delta,0n)!==-net)throw Error('分项账与总账不一致');
    sums.sort((u,v)=>Number((v.delta<0n?-v.delta:v.delta)-(u.delta<0n?-u.delta:u.delta)));
    for(const {label,delta} of sums){
     const el=document.createElement('div'),b=document.createElement('b');
     el.textContent=label;b.textContent=delta===0n?'持平':(delta<0n?'省 ':'增 ')+money(delta<0n?-delta:delta)+' 元';el.append(b);$('byPart').append(el);
    }
    $('byPart').hidden=false;
   }
   message(balance,net===0n?'本组三个小时电费持平。':'本组三个小时'+(net>0n?'净省 ':'多付 ')+money(net>0n?net:-net)+' 元。',net<0n);
  }
 }catch(e){message(balance,e.message,true)}
 try{
  if(val('basis')!=='tou')return message(month,'分时费用核对适用于同一制冷回路按分时电价结算的情况。');
  if(!entries.size)return message(month,'尚未录入任何完整时段。');
  let total=0n,minimum=0n;
  for(const id of entries.keys()){
   const row=compute(id);
   if(row.includes(null))return message(month,rows[+id].i.start+' 这组未填齐，请补齐或清空本组。',true);
   for(const v of row){total+=v;if(v<0n)minimum-=v}
  }
  const orig=parseValue(val('base').trim()),others=parseValue(val('rest').trim());
  if(orig===null||others===null||!$('valid').checked)return message(month,'已填 '+entries.size+' 组。全月结论还需原电费、其余时段费用变化和现场核对。');
  const base=orig*1000000n,rest=others*1000000n,net=-total-rest;
  if(base<=0n||base<minimum+(rest<0n?-rest:0n))return message(month,'原电费须为正，且不能低于各段省下的费用合计。请核对范围和正负号。',true);
  const ratio=Number(net)/Number(base)*100;
  message(month,'共 '+entries.size+' 组，计入其余时段后，全月'+(net>=0n?'净省 ':'多付 ')+money(net>=0n?net:-net)+' 元，'+(net>=0n?'降幅 ':'涨幅 ')+fmt(Math.abs(ratio),Math.abs(Math.abs(ratio)-10)<.005?5:2)+'%。按录入值'+(10n*net>=base?'达到':'未达到')+' 10% 目标。',10n*net<base);
 }catch(e){message(month,e.message,true)}
}
$('basis').onchange=()=>{ $('valid').checked=false;transition(rule)};
$('pick').onchange=()=>transition(picked);
$('meter').onchange=()=>{if(entries.has(key())){entries.delete(key());resetMonth()}transition(draw)};
$('clear').onclick=()=>{entries.delete(key());resetMonth();transition(draw)};
for(const k of ['rest','base'])$(k).oninput=()=>{$('valid').checked=false;summary()};
$('valid').onchange=summary;
picked();rule();
