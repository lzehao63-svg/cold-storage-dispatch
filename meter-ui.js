'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const print=(v,k=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:k,maximumFractionDigits:k});
 const names={fixed:'固定时刻',historical:'历史均温',half:'降温概率',stop:'动态选时',neighbors_weighted_stop:'相似工况与价差'};
 const types={hour:'小时用电量',counter:'累计表读数',quarter:'15 分钟电量'};
 const arm={near:'相似工况',mean:'历史均温'};
 const price=Array.from({length:24},(_,i)=>observations.tariff.find(a=>a[1]<=i&&a[2]>i)[3]);
 const root=()=>({values:observations.temperature,days:Array.from({length:31},(_,i)=>'2026-07-'+String(i+1).padStart(2,'0')),custom:false});
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const msg=(id,t,bad=false)=>{const el=$(id);el.textContent=t;el.classList.toggle('bad',bad);el.hidden=!t};
 const csv=(name,rows)=>{
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+Papa.unparse(rows)],{type:'text/csv;charset=utf-8'}));
   a.download=name+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
 };
 let current=root(),batch,profile,worker,task=0,fileId=0,exportRows=[],entries=new Map(),kind='hour',pairs=[];
 const date=i=>Partial.stamp(current.days,i);
 const short=i=>date(i).slice(5);
 const key=()=>$('model').value;
 const compare=()=>key()==='duel';
 const motion=el=>{if(!reduced.matches)el.animate([{opacity:.4,transform:'translateY(2px)'},{opacity:1,transform:'none'}],{duration:170})};
 const show=(el,html)=>{el.innerHTML=html;motion(el)};
 function checkRows(){
   const list=batch.checks,groups=new Map();
   for(const r of list){if(!groups.has(r.start))groups.set(r.start,{});groups.get(r.start)[r.method]=r}
   let wins=0,loss=0;
   for(const g of groups.values()){
     const v=g.neighbors_weighted_stop.event-g.historical.event;
     if(v>0)wins++;if(v<0)loss++;
   }
   const n=groups.size;
   const count=Partial.slots('hour',[...batch.sets.guard,...Disagreement.selected(list)]).length;
   $('combined').disabled=!count;$('combined').lastChild.textContent='下载合并取数表 · '+count+' 小时';
   const stats=Object.entries(names).map(([k,title])=>{
      const chosen=list.filter(a=>a.method===k),hits=chosen.filter(r=>r.event);
      return {title,n,hits:hits.length,am:hits.filter(r=>r.i%24<11).length,pm:hits.filter(r=>r.i%24>=20).length,above:chosen.filter(r=>r.above).length};
   });
   const best=Math.max(...stats.map(s=>s.hits));
   msg('checkRange',current.days[16]+' 至 '+current.days.at(-1)+'，共 '+n+' 次核表。比较下一小时是否出现库房和回风同步降温。');
   show($('comparisonRows'),'<div><span>选时方法</span><span></span><span>总命中</span><span>午谷前</span><span>夜谷前</span><span>后续偏暖</span></div>'+stats.map(s=>
      '<div class="'+(s.hits===best?'selected':'')+'"><b>'+s.title+'</b><i style="--w:'+s.hits/n*100+'%"></i><b>'+s.hits+' / '+s.n+'</b><span data-k="午前">'+s.am+' 次</span><span data-k="夜间">'+s.pm+' 次</span><span data-k="偏暖">'+s.above+' 次</span></div>').join(''));
   const duel=Disagreement.selected(list),m=duel.length/2;
   msg('compareNote','相似工况与价差法对比历史均温法，'+wins+' 次单独命中，'+loss+' 次只有均温法命中，另 '+(n-loss-wins)+' 次结果相同。'+(m?'两种方法在 '+m+' 组中选了不同的小时，比较高价用电只需核对这 '+(2*m)+' 个小时。':'两种方法的选时一致。')+(current.custom?'':'七月数据参与了方法筛选。'));
   $('duel').disabled=!m;
   $('duel').textContent='两种方法选时不同 · '+m+' 组';
   $('jumpDuel').hidden=!m;
   $('runs').innerHTML='<table><thead><tr><th>谷段起点</th>'+Object.values(names).map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+[...groups.values()].map(g=>'<tr><td>'+short(g.fixed.j)+'</td>'+Object.keys(names).map(k=>'<td>'+date(g[k].i).slice(-5)+(g[k].event?' 命中':'')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
   $('comparison').onclick=()=>csv('谷段前等次数核表对照',[['谷段起点','判据℃','选时方法','核表时点','同步降温','后续偏暖','每度价差','参考线℃'],...list.map(r=>[date(r.j),profile,names[r.method],date(r.i),r.event,r.above,(price[r.i%24]-price[r.j%24]).toFixed(6),batch.cut])]);
 }
 function choose(){
    pairs=compare()?Disagreement.selected(batch.checks):batch.sets[key()];
    $('checkTitle').textContent=compare()?'核对两种方法选中的高价用电':'核对可移峰时段的电费上限';
    $('billTitle').textContent=compare()?'各自选中时段的价差金额':'同一制冷回路月账单';
    $('billFields').hidden=compare();$('capacity').hidden=compare()||!pairs.length;
    $('confirmText').textContent=compare()?'已核对各组来自同一制冷回路':'已核对电表范围和账期一致';
    $('explain').textContent=compare()?'只核对选时不同的 '+pairs.length/2+' 组。每个时段的实测用电量乘谷电价差，分别汇总。记录不涉及设备调整。':
      '按 0.1 ℃ 判据和 '+print(batch.cut)+' ℃ 参考线筛出 '+pairs.length+' 个小时，对应 '+new Set(pairs.map(r=>r.j)).size+' 个谷段。' +
      (pairs.length?'填 '+pairs.length+' 个小时电量或 '+Partial.slots('counter',pairs).length+' 个累计读数即可。':'该批记录未筛出核表时段。');
    fileId++;$('same').checked=false;inputs();
 }
 function inputs(){
    fileId++;msg('fileMsg','');
    for(const b of $('method').children)b.setAttribute('aria-pressed',String(b.dataset.type===kind));
    const times=Partial.slots(kind,pairs);
    show($('entries'),times.map(t=>{
       const r=pairs.find(v=>v.i===Math.floor(t));
       const text=short(t)+(compare()&&r&&kind==='hour'?' · '+arm[r.arm]:'');
       return '<label>'+text+'<input type="text" data-t="'+t+'" inputmode="decimal" placeholder="度" aria-label="'+text+' '+types[kind]+' 度"></label>'
    }).join(''));
    for(const el of $('entries').querySelectorAll('input'))el.value=entries.get(+el.dataset.t)??'';
    $('entries').scrollTop=0;$('pickMeter').disabled=$('blank').disabled=!pairs.length;
    recalc();
 }
 function capacity(){
   if($('capacity').hidden)return;
   const q0=current.custom?null:observations.power.slice(1,4).reduce((a,b)=>a+b,0);
   let q=null;
   if($('same').checked&&$('q').value.trim()){
      try{q=Partial.read($('q').value)}catch{}
      if(!(q>0)){msg('powerInfo','请核对已填写的月电量。');$('source').textContent='待核对';$('capacityRows').replaceChildren();return}
   }
   $('source').textContent=q?'填写的月电量':q0?'原表分摊量':'待补月电量';
   q=q??q0;
   if(q==null){msg('powerInfo','请填写同一制冷回路的月电量并核对账期。');$('capacityRows').replaceChildren();return}
   $('powerInfo').textContent='以 '+print(q)+' 度为整期用电量，仅靠所选 '+pairs.length+' 个小时等量移峰，至少要有一个小时达到以下调节量。实际设备能力待核对。';
   $('capacityRows').innerHTML=[1,2,3].map(k=>{
     const row=Partial.inverse(pairs,price,k,q);
     return '<div><span>每个谷段'+(k===1?'首小时':'前 '+k+' 小时')+'接收</span><b>'+print(row.kw,1)+' kW</b></div>';
   }).join('');
 }
 function recalc(){
   exportRows=[];$('download').disabled=true;
   const stat=(name,x)=>'<div><span>'+name+'</span><b>'+x+'</b></div>';
   const summary=(a='—',b='—')=>$('summary').innerHTML=stat(compare()?'相似工况 · 元':'等量移峰上限 · 元',a)+stat(compare()?'历史均温 · 元':'整月降幅上限',b);
   summary();$('progress').textContent='';
   try{
      capacity();
      if(!pairs.length)return msg('decision','当前没有可核表的时段。');
      const {rows,missing,total}=Partial.normalize(kind,pairs,entries);
      $('progress').textContent='已填 '+(total-missing)+' / '+total;
      if(missing)return msg('decision','还缺 '+missing+' 个读数，未填写的时段保留为空。');
      if(!$('same').checked)return msg('decision','请确认所有读数来自同一制冷回路，且符合本次核表范围。');
      if(compare()){
        const a=Disagreement.compare(pairs,price,rows);
        summary(print(a.near),print(a.mean));
        const fragile=a.n>1&&a.lower<=0&&a.upper>=0;
        msg('decision', (Math.abs(a.diff)<.005?'两者相差不足 0.01 元。':(a.diff>0?'相似工况法':'历史均温法')+'所选时段的价差金额多 '+print(Math.abs(a.diff))+' 元。')+a.n+' 组中相似工况领先 '+a.wins+' 组，均温法领先 '+a.losses+' 组。'+(fragile?'去掉一组后结论可能改变。':'')+'实际节费需另做试点。');
      }else{
        const q=Partial.read($('q').value),c=Partial.read($('cost').value);
        const r=Partial.bill(pairs,price,rows,q,c);
        summary(print(r.saving),r.cap==null?'待填账单':print(100*r.cap)+'%');
        const basis=r.exactBill?'按填写的电量电费，':'按月电量推算最宽松的电费下限，';
        msg('decision',r.cap==null?'填入同回路月电量电费或月电量，可继续核对 10% 目标。':basis+(r.cap<.1-1e-10?'即便全部等量转入谷电，距整月目标仍至少差 '+print(r.shortfall)+' 元。仅靠这批时段不足。':'这批时段的理论上限达到 10%，还需核对可调容量、温控和补冷用电。'),r.cap!==null&&r.cap<.1-1e-10);
      }
      exportRows=[['选择方法','核表时间','对应谷电时刻','区间电量(度)','每度价差','价差金额(元)','核算范围'],...pairs.map(({i,j,arm:a},k)=>[a?arm[a]:$('model').selectedOptions[0].textContent,date(i),date(j),rows[k],(price[i%24]-price[j%24]).toFixed(6),+(rows[k]*(price[i%24]-price[j%24])).toFixed(6),'理论价差，未经现场验证'])];
      exportRows.push(['汇总','','','','','',$('decision').textContent]);
      if(!compare())exportRows.push(['同回路月度输入','月电量(度)',$('q').value,'电量电费(元)',$('cost').value,'',$('summary').innerText.replace(/\s+/g,' ')]);
      $('download').disabled=false;
   }catch(e){summary();msg('decision',e.message,true)}
 }
 $('entries').oninput=e=>{fileId++;entries.set(+e.target.dataset.t,e.target.value);msg('fileMsg','');recalc()};
 for(const k of ['cost','q','same'])$(k).oninput=recalc;
 $('clear').onclick=()=>{Partial.slots(kind,pairs).forEach(i=>entries.delete(i));$('same').checked=false;inputs()};
 $('method').onclick=e=>{
    const t=e.target.closest('[data-type]')?.dataset.type;if(!t||kind===t)return;
    drafts[kind]=entries;kind=t;entries=drafts[t]??new Map();$('same').checked=false;inputs();
 };
 let drafts={};
 const refresh=()=>{
    drafts[kind]=entries;
    kind='hour';entries=drafts[kind]??new Map();choose();
 };
 $('model').onchange=refresh;
 $('jumpDuel').onclick=()=>{
   if(!compare()){$('model').value='duel';refresh()}
   $('check').scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
 };
 $('download').onclick=()=>csv('核表价差测算',exportRows);
 $('combined').onclick=()=>{
   const list=Partial.slots('hour',[...batch.sets.guard,...Disagreement.selected(batch.checks)]);
   csv('制冷回路合并取数表',[Partial.headers.hour,...list.map(i=>[date(i),''])]);
 };
 $('blank').onclick=()=>csv(types[kind]+'核对表',[Partial.headers[kind],...Partial.slots(kind,pairs).map(i=>kind==='quarter'?[date(i),date(i+.25),'','']:[date(i),''])]);
 $('pickMeter').onclick=()=>$('meter').click();
 $('meter').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   const id=++fileId;
   try{
     if(file.size>5e6)throw Error('请选择小于 5 MB 的文件');
     let tables;
     if(/\.xlsx$/i.test(file.name))tables=Logs.sheets(new Uint8Array(await file.arrayBuffer()));
     else if(/\.csv$/i.test(file.name)){
        const raw=Papa.parse(await file.text(),{skipEmptyLines:'greedy'});
        if(raw.errors.length)throw Error('请检查 CSV 表头和分隔符');
        tables=[raw.data];
     }else throw Error('请上传 Excel 或 UTF-8 CSV');
     if(id!==fileId)return;
     const candidates=tables.filter(a=>Object.values(Partial.headers).some(names=>names.every(n=>a[0]?.includes(n))));
     if(candidates.length!==1)throw Error('请保留一张符合模板的电表工作表');
     const all=[...batch.sets.guard,...batch.sets.candidate,...Disagreement.selected(batch.checks)];
     const r=Partial.parse(candidates[0],current.days,all,Logs.iso);
     const match=Partial.normalize(r.type,pairs,r.entries);
     if(match.total===match.missing)throw Error('未匹配当前清单，请先选择对应的核表清单');
     kind=r.type;entries=r.entries;drafts={};$('same').checked=false;inputs();
     msg('fileMsg','已匹配 '+(match.total-match.missing)+' 个读数。'+(match.missing?'未匹配的时刻请补齐。':''));
   }catch(err){if(id===fileId)msg('fileMsg','导入未生效，保留原输入。'+err.message,true)}
 };
 function run(data,step,changed){
    const id=++task;fileId++;worker?.terminate();
    msg('notice','正在按此前记录逐日重算…');
    if(!batch)$('body').hidden=true;
    $('body').inert=true;$('combined').disabled=true;
    const end=()=>{worker?.terminate();worker=null;$('body').inert=false};
    const fail=s=>{if(id!==task)return;end();if(batch)checkRows();$('step').value=String(profile??.1);msg('notice',s,true)};
    worker=new Worker('meter-worker.js?v=meter1');
    worker.onerror=()=>fail('模型载入失败，请刷新重试');
    worker.onmessage=({data:res})=>{
       if(id!==task)return;
       if(res.error)return fail(res.error);
       end();current=data;profile=step;batch=res;msg('notice','');
       $('scopeName').textContent=data.custom?'导入库温 · 七月电价':'七月实测';
       $('body').hidden=false;checkRows();
       if(changed){
          drafts={};entries=new Map();kind='hour';
          $('model').value=id===1&&!$('duel').disabled&&new URLSearchParams(location.search).get('mode')==='duel'?'duel':'guard';$('cost').value='';$('q').value='';$('step').value=String(step);refresh();
       }else if(compare()){
          if($('duel').disabled)$('model').value='guard';
          refresh();
       }
       if(id===1&&['#check','#capacity'].includes(location.hash))$(location.hash.slice(1)).scrollIntoView({block:'start',behavior:'instant'});
    };
    worker.postMessage({id,values:data.values,step,price});
 }
 $('step').onchange=()=>run(current,+$('step').value,false);
 $('pickTemp').onclick=()=>$('temperature').click();
 $('temperature').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   const id=++fileId;
   try{
      const a=await Logs.read([file],h=>Field.names.indexOf(observations.tariff.find(t=>t[1]<=h&&h<t[2])[0]));
      if(id!==fileId)return;
      if(!a.values||a.days.length<17)throw Error('请导入至少 17 个完整日的整点库温表');
      run({...a,custom:true},.1,true);
   }catch(err){if(id===fileId)msg('notice','未更换库温。'+err.message,true)}
 };
 $('reset').onclick=()=>run(root(),.1,true);
 run(current,.1,true);
})();
