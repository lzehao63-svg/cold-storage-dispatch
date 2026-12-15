'use strict';
const ReviewCosts=(()=>{
 const {records,days,scores}=rhythm.feedback;
 const p=WindowAudit.stamps(744,observations.tariff);
 const money=n=>n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const rate=n=>(100*n).toFixed(1)+'%';
 const labels=['相对库温','当前库温','上一小时变化'];
 const entry=(n,items)=>'<div class="'+n+'">'+items.map(item=>'<span>'+item+'</span>').join('')+'</div>';
 $('scoreBoard').innerHTML=entry('learnGrid labels',['方法','提醒','命中','误报','漏报'])+
   [['fixed','固定单模型'],['daily','单模型每天重训'],['frozenMix','固定三模型'],['mix','三模型每日调权']].map(([key,name])=>{
     const d=scores.all[key];
     return entry('learnGrid '+key,[name,d.alert,d.hit,d.false,d.miss]);
   }).join('');
 for(const d of days)$('learnDay').add(new Option('7 月 '+d.day+' 日',d.day));
 $('learnDay').value=31;
 function renderDay(){
   const day=Number($('learnDay').value),d=days.find(k=>k.day===day);
   const items=records.filter(z=>Math.floor(z.t/24)===day-1);
   const flagged=items.filter(z=>z.mix>=.5),hits=flagged.filter(z=>z.y).length;
   $('learnToday').textContent='此前已回验 '+sum(d.seen)+' 次。当天判断 '+items.length+' 次，提示 '+flagged.length+' 次，命中 '+hits+' 次，误报 '+(flagged.length-hits)+' 次，漏报 '+(sum(items.map(z=>z.y))-hits)+' 次。';
   $('weightToday').innerHTML=entry('weights labels',['模型权重','贵时段在前','贵时段在后'])+
       labels.map((label,i)=>entry('weights',[label,...d.weights.map(w=>rate(w[i]))])).join('');
   $('learnHours').innerHTML=entry('look labels',['判断','较贵时段','降温概率','实测'])+items.map(z=>
     entry('look '+(z.mix>=.5?'called':''),[time(z.t)+' 时',time(z.h)+'–'+(z.h%24===23?'24':time(z.h+1))+' 时',rate(z.mix),z.y?'降温':'未同步'])).join('');
 }
 renderDay();$('learnDay').onchange=()=>swap(renderDay);
 const first=$('newSlot'),second=$('oldSlot');
 const a=21*24+21,b=23*24+23;
 function compare(){
   const r=$('diffCost');
   if([first,second].some(el=>!el.validity.valid||el.valueAsNumber>1e10)){r.textContent='请核对两段非负的区间用电量。';return}
   if(!first.value||!second.value){r.textContent='';return}
   const diff=(first.valueAsNumber-3*second.valueAsNumber)*(p[a]-p[a+1]);
   r.textContent=Math.abs(diff)<1e-8?'两份清单的节费上限相同。':(diff>0?'每日调权':'固定三模型')+'的节费上限高出'+(Math.abs(diff)<.005?'不足 0.01':(' '+money(Math.abs(diff))))+' 元。';
 }
 first.oninput=second.oninput=compare;
 const only=records.filter(row=>row.mix>=.5);
 const period=$('periodBill'),output=$('partialOut');
 let receipt=null,seq=0;
 function reread(){
   if(!receipt)return;
   const {bill,ceiling}=receipt,total=period.valueAsNumber;
   if(!period.validity.valid||period.value&&(!(total>0)||total<bill-.005||total>1e10)){
      output.textContent='同期费用应为正数，且不能低于清单内时段原电费 '+money(bill)+' 元。';return;
   }
   output.textContent='20 小时原电费 '+money(bill)+' 元，等量延后一小时最多省 '+money(ceiling)+' 元。'+
     (period.value?'占后 15 天电费 '+money(100*ceiling/total)+'%。'+(ceiling+1e-7<.1*total?'与目标还差 '+money(.1*total-ceiling)+' 元。':'理论上限达到 10%，实际降幅待试点验证。'):
     '后 15 天电费若高于 '+money(10*ceiling)+' 元，仅调这 20 小时达不到 10%。');
   if(period.value)output.textContent+=' '+NetBill.describe(receipt,total);
 }
 function clearReceipt(){seq++;receipt=null;period.value='';output.textContent='';$('pickHours').value=''}
 $('resetHours').onclick=clearReceipt;
 period.oninput=reread;
 $('loadHours').onclick=()=>$('pickHours').click();
 $('pickHours').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   const id=++seq;receipt=null;output.textContent='正在本机读取清单…';
   try{
     const rows=await SampleMeter.read(file);if(id!==seq)return;
     receipt=SampleMeter.measure(only,rows,p);reread();
   }catch(err){if(id===seq)output.textContent=/[\u4e00-\u9fff]/.test(err.message)?err.message:'未能读取，请核对表格格式。'}
 };
 function update(hourly){
   NetPanel.month(hourly);AgentBill.show(hourly);
   if(hourly){clearReceipt();$('sampleMeter').open=false}
   $('sampleMeter').hidden=!!hourly;
   first.value=hourly?+hourly[a].toFixed(8):'';second.value=hourly?+hourly[b].toFixed(8):'';
   first.readOnly=second.readOnly=!!hourly;
   compare();
   const box=$('learnCost');
   if(!hourly){
     box.innerHTML='可在下方单独核对 20 个小时，也可<a href="#checkPower">导入整月电表明细</a>自动提取最大小时用量。';
     return;
   }
   const scope=hourly.slice(384),cost=sum(scope.map((q,i)=>q*p[i+384]));
   if(!(cost>0)){box.textContent='后 15 天电费为零，无法计算降幅。';return}
   const upper=key=>{
     const intervals=records.filter(row=>row[key]>=.5);
     return SampleMeter.measure(intervals,intervals.map(r=>[r.h,hourly[r.h]]),p).ceiling;
   };
   const ceiling=upper('mix'),frozen=upper('frozenMix'),gap=.1*cost-ceiling;
   box.textContent='7 月 17–31 日制冷电量电费 '+money(cost)+' 元。固定组合最多省 '+money(frozen)+' 元，每日调权最多省 '+money(ceiling)+' 元，占同期电费 '+money(100*ceiling/cost)+'%。'+(gap>1e-7?'后者与 10% 目标还差 '+money(gap)+' 元。':'后者的理论上限达到 10%，实际净降幅待验证。')+'上限放宽了温度、接收功率和补冷限制。 '+NetBill.describe(SampleMeter.measure(only,only.map(row=>[row.h,hourly[row.h]]),p),cost);
 }
 return {update};
})();
