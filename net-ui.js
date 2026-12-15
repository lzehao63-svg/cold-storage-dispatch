'use strict';
const NetPanel=(()=>{
 const {customer,research}=rhythm.net,win=[24,25,31],labels=['全天','至次日 1 时','至次日 7 时'];
 const prices=WindowAudit.stamps(31,observations.tariff),starts=customer.days.map(d=>Date.UTC(2026,6,d));
 const table=(head,rows)=>'<table><thead><tr>'+head.map(a=>'<th scope="col">'+a+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([t,...row])=>'<tr><th scope="row">'+t+'</th>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const number=v=>v.toFixed(2),signed=v=>(v>0?'+':'')+number(v),sel=$('netFile'),output=$('netOutcome');
 const limit=rhythm.net.capacity,q0=observations.power.slice(1,4).reduce((a,b)=>a+b,0);
 $('gateStats').innerHTML=['46','91','all'].map((k,i)=>'<div>'+['优先 46 段','全部 91 段','全月任意小时'][i]+'<strong>'+number(q0/limit[k].hours)+' 度</strong></div>').join('');
 $('extCap').textContent=[9,8].map((k,i)=>{const v=limit[k];return (i?'预冷加调节日':'仅预冷日')+'的降费上限在限制调后每小时用量后，从 '+number(v.free/v.cost*100)+'% 降至 '+number(v.capped/v.cost*100)+'%。'}).join('');
 const record=x=>'<b>'+x.count+' 小时</b><span>结束 '+x.final.toFixed(1)+' ℃</span>';
 $('netRows').innerHTML=table(['同步降温','7 月 10 日起','7 月 17 日起'],customer.windows.map(([x,y],i)=>[labels[i],record(x),record(y)]));
 $('extRows').innerHTML=table(['计费时段','仅预冷<br>元','再调节<br>元','费用降幅'],[1,3,4,5].map(i=>{
   const r=research[i];return [i===5?'全天':r[0].replaceAll(':00','')+' 时',number(r[3]),number(r[4]),number(r[6])+'%']
 }));
 let seq=0,fromMonth=false;
 function reset(){
   seq++;sel.value='';output.textContent='两天的实测电量待导入。七月表中只有月度汇总，当前无法核定节费率。';
 }
 function report([x,y]){
   const result=win.map(k=>NetBill.compare(y.slice(0,k),x.slice(0,k),prices.slice(0,k))),r=result[2];
   const target=Math.abs(r.gap)<1e-7?'恰好为 10%':r.gap>0?'距 10% 还差 '+number(r.gap)+' 元':'超过 10% 门槛 '+number(-r.gap)+' 元';
   output.innerHTML='<strong>'+(fromMonth?'整月电表':'两日电表')+' · 以 17 日为参照，正值表示 10 日费用更低</strong>'+
     table(['范围','10 日起<br>元','17 日起<br>元','相对差额'],result.map((v,i)=>[labels[i],number(v.d),number(v.c),signed(100*v.ratio)+'%']))+
     '<p>跟踪至次日 7 时，费用差为 '+signed(r.diff)+' 元，'+target+'。其中用电总量差贡献 '+signed(r.amount)+' 元，分时用电比例差贡献 '+signed(r.timing)+' 元。</p>'+
     '<p>两天沿用原操作，结束库温相差 0.6 ℃。这组差额仅供选择试点时段。</p>';
 }
 function month(hourly){
   if(!hourly&&!fromMonth)return;
   reset();fromMonth=!!hourly;
   for(const id of ['netImport','netReset'])$(id).disabled=fromMonth;
   if(fromMonth)try{report(customer.days.map(d=>hourly.slice(24*(d-1),24*(d-1)+31)))}
   catch(e){output.textContent=e.message}
 }
 $('netReset').onclick=reset;
 $('netImport').onclick=()=>sel.click();
 sel.onchange=async()=>{
   const file=sel.files[0];sel.value='';if(!file||fromMonth)return;
   const id=++seq;output.textContent='正在本机核对时段…';
   try{
     const pair=await WindowAudit.read(file,(rows,c)=>NetBill.take(rows,c,starts));
     if(id===seq)report(pair);
   }catch(e){if(id===seq)output.textContent=/[\u4e00-\u9fff]/.test(e.message)?e.message:'请核对文件格式和内容。'}
 };
 reset();
 return {month};
})();
