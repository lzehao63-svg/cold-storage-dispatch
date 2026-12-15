'use strict';
(()=>{
 const el=id=>document.getElementById(id),p=WindowAudit.stamps(744,observations.tariff);
 const num=(q,digits=2)=>q.toLocaleString('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:digits});
 const html=(id,v)=>{el(id).innerHTML=v};
 const text=(id,v)=>{el(id).textContent=v};
 const money=n=>num(n)+' <small>元</small>';
 const hour=t=>String(t%24).padStart(2,'0');
 const label=(s,t)=>hour(s)+':00–'+(t%24===0?'24':(Math.floor(s/24)!==Math.floor(t/24)?'次日':'')+hour(t))+':00';
 const date=t=>'7 月 '+(Math.floor(t/24)+1)+' 日';
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function changed(e){
  if(!reduce.matches&&e.animate)e.animate([{opacity:.4,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
 }
 const choices=el('choice');
 const sorted=opportunities.slice().sort((x,y)=>x.a-y.a);
 const chartCell=t=>'<span>'+hour(t)+' 时 <b>'+num(p[t],6)+'</b></span>';
 for(const {a,b}of sorted)choices.add(new Option(date(a)+'  '+label(a,b),String(a)));
 choices.value='406';
 function compare(){
  const {a,b,step}=sorted.find(x=>x.a===Number(choices.value)),title=step>0?'推后':'提前';
  let s='<div class="rateLabels"><span>实际降温时段</span><span>'+title+' 1 小时</span><span>每度价差</span></div>';
  for(let i=a;i<b;i++){
    const j=i+step;
    s+='<div class="rates">'+chartCell(i)+chartCell(j)+'<span>'+(p[i]===p[j]?'相同':num(p[i]-p[j],6)+' 元')+'</span></div>';
  }
  const temp=t=>Math.max(...observations.temperature[t].slice(0,4)).toFixed(1);
  s+='<div class="caption"><span>电价单位为元/度'+(Math.floor(a/24)!==Math.floor((b-1+Math.max(0,step))/24)?'，凌晨为次日':'')+'</span><a href="requirements.html?v=brief1#temperature-'+(Math.floor(a/24)+1)+'">实测最高库温 '+temp(a)+' → '+temp(b)+' ℃</a></div>';
  html('comparison',s);changed(el('comparison'));
 }
 choices.onchange=compare;compare();
 let seq=0,origin='',billState=null;
 const initial=el('snapshot').innerHTML;
 el('snapshot').addEventListener('click',event=>{
  if(!event.target.closest('#next'))return;
  el('provide').scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'});
  el('import').focus({preventScroll:true});
  if(!reduce.matches)el('provide').animate([{boxShadow:'0 0 0 3px #276dd44a'},{boxShadow:'0 0 0 3px transparent'}],{duration:780})
 });
 const resetButton=el('reset'),meter=el('meterFile');
 function notice(id,s=''){text(id,s);el(id).hidden=!s}
 function info(source){
   origin=source;el('sourceInfo').hidden=!source;text('sourceText',source);
   changed(el('snapshot'));
   if(el('snapshot').getBoundingClientRect().top<0)document.querySelector('.summary').scrollIntoView({behavior:reduce.matches?'instant':'smooth',block:'start'});
 }
 function result({cost,upper,after,usage,source}){
   let goal=cost/10;
   text('energyLabel',usage?'7 月电表用电量':'7 月原电费');
   html('energy',usage?num(usage)+' <small>度</small>':money(cost));
   text('targetLabel','降费 10% 需省');html('target',money(goal));
   const measured=after!=null;
   text('savedLabel',measured&&after>cost?'实际增加金额':measured?'实际节省金额':'错峰节费上限');
   text('gapLabel','距 10% 还差');
   let desc='';
   if(upper!=null){
     const gap=goal-upper,pass=gap<=1e-7;
     html('saved',money(upper));text('gapLabel',pass?'目标可行性':'距 10% 至少还差');
     html('gap',pass?'待试点确认':money(gap));
     desc='7 月制冷电费 '+num(cost)+' 元。仅在 91 段内等量移动，每度最多移一小时，调后小时用量不超过原峰值，最多可省 '+num(100*upper/cost)+'%。'+
       (pass?'上限覆盖目标，实际降幅需试点确认。':'仅靠这些时段错峰达不到 10%。')+' 尚未计入额外预冷、补冷和温控限制。';
   }else if(measured){
     // Amounts in cents. Decide against the unrounded 10% threshold.
     const orig=Math.round(cost*100),trial=Math.round(after*100),gap10=10*trial-9*orig;
     const diff=orig-trial,ratio=100*diff/orig;
     html('target',money(Math.ceil(orig/10)/100));html('saved',money(Math.abs(diff)/100));
     text('gapLabel',gap10<0?'超出 10% 目标':gap10===0?'目标完成情况':'距 10% 还差');
     html('gap',gap10===0?'达到目标':money(gap10>0?Math.ceil(gap10/10)/100:Math.floor(-gap10/10)/100));
     const delta=Math.abs(10-ratio);
     desc='试点后同口径电费 '+num(after)+' 元，'+(diff===0?'费用持平':(diff<0?'费用增加 ':'费用下降 ')+num(Math.abs(ratio))+'%')+'。'+
       (gap10===0?'恰好达到 10% 目标。':(gap10>0?'距目标还差 ':'超过目标 ')+(delta<.005?'不足 0.01':num(delta))+' 个百分点。');
   }else{
     html('target',money(Math.ceil(Math.round(cost*100)/10)/100));text('savedLabel','实际节省金额');text('saved','待试点');text('gap','待试点');
     desc='要达到 10%，同口径月电费需降至 '+num(Math.floor(9*Math.round(cost*100)/10)/100)+' 元及以下。导入分时用电可测算错峰节费上限，补充试点后电费可计算实际差额。';
   }
   text('message',desc);el('next').hidden=true;info(source);
 }
 function busy(state){
   for(const id of ['import','bills'])el(id).disabled=state;
   notice('progress',state?'正在本机核对 7 月电量和时间…':'');
 }
 resetButton.onclick=()=>{
   seq++;busy(false);billState=null;notice('error');meter.value='';
   el('snapshot').innerHTML=initial;info('');el('next').focus({preventScroll:true})
 };
 el('import').onclick=()=>meter.click();
 meter.onchange=async()=>{
    const file=meter.files[0];meter.value='';if(!file)return;
    const id=++seq;notice('error');busy(true);
    try{
       const {start,hourly}=await WindowAudit.read(file);
       if(id!==seq)return;
       if(start!==Date.UTC(2026,6,1)||hourly.length!==744)throw Error('请导入 2026 年 7 月完整的分时电量。每小时 744 条，或每 15 分钟 2,976 条。');
       const cost=hourly.reduce((x,q,i)=>x+q*p[i],0),usage=hourly.reduce((x,q)=>x+q,0);
       const upper=NetBill.cappedCost(hourly,p,opportunities);
       if(!Number.isFinite(upper)||upper<-.00001||upper>cost+.00001)throw Error('无法核实电费，请核对时段和计量单位。');
       billState=null;
       result({cost,usage,upper:Math.max(0,upper),source:'已导入 '+file.name+'，按七月分时电价计算'});
    }catch(e){
       if(id===seq)notice('error',(/[\u4e00-\u9fff]/.test(e.message)?e.message:'文件未能读取，请使用模板导入 Excel 或 CSV。')+(origin?' 已保留上次结果。':''))
    }finally{if(id===seq)busy(false)}
 };
 function open(id){
    const panel=el(id);panel.showModal();
    if(!reduce.matches)panel.animate([{opacity:0,transform:'translateY(6px) scale(.99)'},{opacity:1,transform:'none'}],{duration:175});
 }
 function close(d){
    if(!d.open||d.dataset.leaving)return;
    const done=()=>{delete d.dataset.leaving;d.close()};
    if(reduce.matches)return done();
    d.dataset.leaving='true';
    d.animate([{opacity:1},{opacity:0,transform:'translateY(4px)'}],{duration:130}).finished.then(done,done);
 }
 for(const dlg of document.querySelectorAll('dialog')){
    dlg.oncancel=e=>{e.preventDefault();close(dlg)};
    dlg.onclick=e=>{if(dlg===e.target||e.target.closest('.dismiss'))close(dlg)};
 }
 el('instructions').onclick=()=>open('guide');
 const before=el('before'),after=el('after'),confirm=el('confirm');
 function syncCheck(){el('confirmWrap').hidden=!after.value.trim();confirm.checked=false;notice('billError')}
 after.oninput=before.oninput=syncCheck;
 el('bills').onclick=()=>{
   before.value=billState?.before||'';after.value=billState?.after||'';syncCheck();
   open('billing');before.focus();
 };
 const amount=val=>/^\d{1,10}(\.\d{1,2})?$/.test(val)&&Number(val)>0;
 el('billForm').onsubmit=e=>{
   e.preventDefault();
   const b=before.value.trim(),t=after.value.trim();
   if(!amount(b)||t&&!amount(t)){
      notice('billError','请按元填写正数，最多两位小数。没有试点账单时请留空。');
      (!amount(b)?before:after).focus();return
   }
   if(t&&!confirm.checked){notice('billError','请先核实两笔费用的计费范围和试点条件。');confirm.focus();return}
   billState={before:b,after:t};notice('billError');notice('error');close(el('billing'));
   result({cost:+b,after:t?+t:null,source:t?'按录入的两期可比账单计算':'按录入的 7 月电费计算'});
 };
})();
