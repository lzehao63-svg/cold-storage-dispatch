'use strict';
const ForwardPanel=({$,fmt,metric,show,msg,time,csv,band,jump,switchMethod})=>{
 const titles={base:'基础模型',candidate:'热响应模型',guard:'双模型复核'};
 const names={meter:'核对电表',review:'先看库温',flat:'无价差',wait:'继续观察'};
 const stamp=i=>Flex.text(config.state.days,i);
 const at=i=>time(i)+(i%24===23?'–24:00':'–'+time(i+1));
 const number=n=>Number(n.toFixed(6));

 const table=(headers,rows)=>'<table><thead><tr>'+headers.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table>';
 let pending,config,forecast,engine,seq=0,request=0,hour=7,plan,selected,candidates,context,result=[];
 const cut=()=>$('fCut').valueAsNumber;
 const method=()=>$('fMode').value;
 function invalidate(){
    request++;result=[];context=null;
    $('fMoves').disabled=true;$('fResult').hidden=true;$('fResult').replaceChildren();msg('fPlan','');
 }
 function readout(){
    const date=+$('fDay').value,rows=selected.filter(r=>Math.floor(r.i/24)===date);
    const r=rows.find(a=>a.i%24===hour);
    show($('fHours'),rows.map(v=>{
       const h=v.i%24;
       return '<button data-kind="'+v.action+'" data-h="'+h+'" aria-pressed="'+(hour===h)+'"><span>'+time(h)+'</span><b>'+names[v.action]+'</b></button>'
    }).join(''));
    $('fAction').textContent=time(hour)+'　'+names[r.action];
    $('fNext').disabled=r===selected.at(-1);
    const end=r.j%24===0?'次日 01:00':'12:00';
    show($('fCurrent'),metric('当前最高库温 · ℃',fmt(r.current))+metric('至 '+end+' 预估高值 · ℃',fmt(r.high,3))+metric('下一小时降温概率',fmt(100*r.p,1)+'%')+metric('与谷电价差 · 元/度',fmt(r.spread,6)));
    const ref=r.j%24===0?'次日 00:00':'11:00';
    $('fReason').textContent=r.warm?(r.current>=cut()?'当前库温':'预估高值')+'达到参考线，先核对库温、回风与作业记录。这一小时暂不列入移峰核定表。':
      r.action==='meter'?'记录 '+at(hour)+' 的制冷电量、启停与化霜情况，再核对 '+ref+' 起一小时的补冷记录。维持原操作。':
      r.action==='flat'?'当前电价没有高于谷电价，维持原操作。':'下一小时同步降温概率低于 50%，维持原操作，等待下一次读数。';
    $('fRef').textContent='参考线 '+fmt(cut())+' ℃ · '+(cut()===forecast.cut?'前 16 日第 95 百分位':'手动设置')+'，仅用于回测';
    $('fOutcome').hidden=true;$('fSee').textContent='查看后续实测';$('fSee').setAttribute('aria-expanded','false');
    $('fOutcome').textContent=(r.event==null?'下一小时记录待补':at(hour)+(r.event?' 出现同步降温':' 未出现同步降温'))+'。'+(r.actual==null?'缺少次日完整读数，该时段不计入对照。':'截至'+end+'，实测最高 '+fmt(r.actual)+' ℃，'+(r.actual>cut()?'高于':r.actual===cut()?'等于':'低于')+'参考线。');
 }
 function change(i){$('fDay').value=Math.floor(i/24);hour=i%24;readout()}
 $('fNext').onclick=()=>{const idx=selected.findIndex(r=>r.i===24*(+$('fDay').value)+hour);if(selected[idx+1])change(selected[idx+1].i)};
 $('fHours').onclick=e=>{const btn=e.target.closest('[data-h]');if(btn){hour=+btn.dataset.h;readout();$('fHours').querySelector('[aria-pressed=true]').focus({preventScroll:true})}};
 $('fSee').onclick=()=>{
    const b=$('fOutcome');b.hidden=!b.hidden;$('fSee').setAttribute('aria-expanded',String(!b.hidden));
    $('fSee').textContent=b.hidden?'查看后续实测':'收起实测';
 };
 $('fJump').onclick=()=>jump(24*(+$('fDay').value)+hour);
 $('fDay').onchange=readout;
 $('fList').onclick=e=>{const b=e.target.closest('[data-i]');if(b){change(+b.dataset.i);$('forward').scrollIntoView({block:'start'})}};
 $('fMode').onchange=()=>switchMethod(method());
 $('fCompare').onclick=e=>{const b=e.target.closest('[data-model]');if(b)switchMethod(b.dataset.model)};
 $('fCut').oninput=()=>render();
 function render(){
   invalidate();
   if(!forecast)return;
   const {state,step,monthly,meterInfo,bill}=config;
   const prices=config.rates(),price=Array.from({length:24},(_,i)=>prices[band(i)]);
   try{
     const data=state.values,ref=cut();
     const scores=Forward.methods.map(k=>{
       // Classification only consumes forecasts and the tariff. Scoring reads future temperatures separately.
       const classified=forecast.rows.map(r=>Forward.classify(r,ref,k,price));
       const rows=Forward.score(data,classified,step);
       if(k===method()){plan=classified;selected=rows}
       return {k,...Forward.summary(rows,ref)};
     });
     const g=scores.find(x=>x.k===method());
     $('fContent').hidden=false;msg('fStatus','');
     readout();
     $('fSummary').textContent='已回验 '+g.n+' 段 · 同步降温 '+g.events+' 段 · 后续偏暖 '+g.above+' 段';
     const headers=['预测方式','列入核表','核表中同步降温','核表后偏暖','先看库温'];
     const plain=selected.filter(r=>r.actual!=null&&r.p>=.5&&r.spread>1e-9);
     const extra='<tr><td>仅看降温概率</td>'+[plain.length,plain.filter(r=>r.event).length,plain.filter(r=>r.actual>ref).length].map((x,j)=>'<td data-k="'+headers[j+1]+'">'+x+' 段</td>').join('')+'<td data-k="先看库温">—</td></tr>';
     show($('fCompare'),table(headers,extra+scores.map(v=>'<tr class="'+(v.k===method()?'sel':'')+'"><td><button data-model="'+v.k+'" aria-pressed="'+(v.k===method())+'">'+titles[v.k]+'</button></td>'+[v.checks,v.hits,v.misses,v.alerts].map((x,j)=>'<td data-k="'+headers[j+1]+'">'+x+' 段</td>').join('')+'</tr>').join('')));
     candidates=plan.filter(r=>r.action==='meter'&&r.j+1<data.length);
     const unique=[...new Set(candidates.map(r=>r.j))].map(j=>selected.find(r=>r.j===j&&r.action==='meter'));
     msg('fDetail','同一谷段只取首次核表，'+unique.length+' 次中有 '+unique.filter(r=>r.event).length+' 次同步降温。另有 '+g.pending+' 段缺少完整后续读数。同步降温按 '+step+' ℃ 判断，实际降费待电表验证。');
     const same=meterInfo&&meterInfo.start===state.days[0]&&meterInfo.hours===data.length;
     const meter=same&&!monthly?meterInfo.hourly:null;
     const valid=selected.filter(r=>r.action==='meter'&&r.actual!=null);
     const mark=valid.map(r=>'<tr><td><button data-i="'+r.i+'">'+stamp(r.i)+'</button></td><td>'+stamp(r.j)+'</td><td>'+fmt(r.p*100,1)+'%</td><td>'+fmt(r.high,3)+'</td><td>'+fmt(r.actual)+'</td><td>'+(r.event?'是':'否')+'</td><td>'+(meter?fmt(meter[r.i]):'待补')+'</td></tr>').join('');
     show($('fList'),table(['核表起点','谷电起点','降温概率','预估高值 · ℃','实测最高 · ℃','同步降温','原时段电量 · 度'],mark||'<tr><td colspan="7">当前条件下没有可核定的时段</td></tr>'));
     $('fBlank').disabled=$('fLoad').disabled=!valid.length;
     const mismatch=!monthly&&meterInfo&&!same;
     if(meter&&bill?.cost){
       const ceiling=candidates.reduce((s,r)=>s+r.spread*meter[r.i],0);
       msg('fEnergy','按原时段电量全部等量移至谷电计算，本批时段理论上限为 '+fmt(ceiling)+' 元，占整期电量电费 '+fmt(ceiling/bill.cost*100)+'%。实际可调量需现场核定。');
     }else msg('fEnergy',mismatch?'电表与库温日期未对齐，请重新导入同期记录。':'在页首导入与库温同一期间的 15 分钟或小时电量，可查看这些时段的电费上限。',!!mismatch);
     if(!mismatch&&bill?.cost&&prices.every((v,j)=>!j||v>=prices[j-1])){
       context={dates:state.days,src:candidates.map(r=>r.i),forward:candidates.map(({i,j})=>({i,j})),both:true,price,band:price.map((_,i)=>band(i)),q:bill.q,cost:bill.cost,volumes:monthly?null:config.readings(),meter,blocks:monthly?null:meterInfo?.blocks};
     }
   }catch(e){$('fContent').hidden=true;msg('fStatus',e.message,true)}
 }
 $('fExport').onclick=()=>csv('谷电前逐时回测',[
    ['决策时刻','计划核对的谷电起点','方法','当前最高℃','参考线℃','同步降温判据℃','下一小时同步降温概率','基础预测℃','基础修正℃','热响应预测℃','热响应修正℃','预估高值℃','价差元每度','当时建议','事后同步降温','事后最高℃','计入统计'],
    ...selected.map(r=>[stamp(r.i),r.j>=config.state.values.length?'次日 00:00':stamp(r.j),titles[method()],r.current,cut(),config.step,number(r.p),number(r.base),number(r.baseMargin),number(r.candidate),number(r.candidateMargin),number(r.high),number(r.spread),names[r.action],r.event??'',r.actual??'',r.actual!=null?'是':'否'])
 ]);
 $('fBlank').onclick=()=>csv('谷电前时段核定',[Flex.fieldsFor({both:true}),...candidates.map(r=>[stamp(r.i),stamp(r.j),'','','','延后'])]);
 $('fLoad').onclick=()=>$('fFile').click();
 $('fFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    const id=++request;
    result=[];$('fMoves').disabled=true;$('fResult').hidden=true;
    try{
      if(!context)throw Error('请先核对单价并在页首填写同期账单，或导入同一期间的分时电量');
      if(file.size>5000000)throw Error('核定表请控制在 5 MB 以内');
      const raw=Papa.parse(await file.text(),{skipEmptyLines:'greedy'});if(id!==request)return;
      if(raw.errors.length)throw Error('核定表格式有误，请使用下载的 CSV 表头');
      const approved=Flex.parse(raw.data,context,4);
      if(!engine){
        engine=new Worker('flex-worker.js?v=roll1');
        engine.onerror=()=>{msg('fPlan','求解器加载失败，请重试',true);engine.terminate();engine=null};
        engine.onmessage=({data:{id,error,result:answer}})=>{
           if(id!==request)return;
           if(error)return msg('fPlan',error,true);
           result=answer.moves;$('fMoves').disabled=!result.length;
           msg('fPlan','在核定条件下预计少付 '+fmt(answer.saving)+' 元，占整期原电量电费 '+fmt(100*answer.saving/answer.cost)+'%。实际降费按试点账单核算。');
           $('fResult').hidden=!result.length;
           show($('fResult'),table(['原时段','谷电时段','少用 · 度','补入 · 度','差额 · 元'],result.map(r=>'<tr><td>'+stamp(r.i)+'</td><td>'+stamp(r.j)+'</td><td>'+fmt(r.take)+'</td><td>'+fmt(r.add)+'</td><td>'+fmt(r.saving)+'</td></tr>').join('')));
        };
      }
      msg('fPlan','正在核算已确认时段…');engine.postMessage({id,approved,c:context,h:4});
    }catch(error){if(id===request)msg('fPlan',error.message,true)}
 };
 $('fMoves').onclick=()=>csv('谷电前核定排程',[['模型','参考线℃','原时段','转至','减少度数','补入度数','预计差额元'],...result.map(r=>[titles[method()],cut(),stamp(r.i),stamp(r.j),r.take,r.add,r.saving])]);
 function update(next,key){
    const changed=next.state!==config?.state,needsRun=changed||next.step!==config?.step;
    config=next;$('fMode').value=key;
    if(!needsRun)return render();
    invalidate();forecast=null;pending?.terminate();const id=++seq;
    const {state,step}=next;
    $('fContent').hidden=true;
    $('fSummary').textContent='';
    $('fTag').textContent=state.custom?'导入记录':'七月整点回放';
    const short=state.days.length<17;
    for(const n of ['fDay','fMode','fCut'])$(n).disabled=short;
    if(changed){
      hour=7;$('fCut').value='';
      $('fDay').replaceChildren(...state.days.slice(16).map((v,j)=>new Option(v,j+16)));
      if(!state.custom){
         const params=new URLSearchParams(location.search),d=Number(params.get('day')),h=Number(params.get('hour'));
         if(Number.isInteger(d)&&d>=17&&d<=state.days.length)$('fDay').value=d-1;
         if(Forward.hours.includes(h))hour=h;
      }
    }
    if(short)return msg('fStatus','事前筛选需至少 17 个完整日的温度记录。');
    msg('fStatus','正在用此前记录逐日回测…');
    pending=new Worker('forward-worker.js?v=roll1');
    pending.onerror=()=>{if(id===seq)msg('fStatus','整点模型未能载入，请刷新重试',true)};
    pending.onmessage=({data})=>{
      if(data.id!==seq)return;
      pending.terminate();pending=null;
      if(data.error)return msg('fStatus',data.error,true);
      forecast=data.forecast;
      if(changed||!$('fCut').value)$('fCut').value=forecast.cut;
      render();
    };
    pending.postMessage({id,step,values:state.values});
 }
 return {update,method:k=>{$('fMode').value=k;render()}};
};
