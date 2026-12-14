'use strict';
(()=>{
 const $=k=>document.getElementById(k),n=(x,d=2)=>(Math.abs(x)<0.5*10**(-d)?0:x).toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
 const signed=x=>(x>0?'+':'')+n(x),pct=x=>Math.abs(x-.1)<1e-12?'10.00%':Math.abs(x-.1)<.00005?(x<.1?'略低于 10%':'略高于 10%'):n(100*x)+'%';
 const stat=(name,x)=>'<div><span>'+name+'</span><b>'+x+'</b></div>';
 const vec=key=>Trial.names.map((_,i)=>$(key+i).valueAsNumber);
 const band=Array.from({length:24},(_,i)=>Trial.names.indexOf(observations.tariff.find(x=>x[1]<=i&&x[2]>i)[0]));
 const defaults=Trial.names.map(k=>observations.tariff.find(x=>x[0]===k)[3]);
 const stamp=t=>Trial.stamp(t);
 const tag=(key,i,label)=>'<input type="number" min="0" inputmode="decimal" step="any" id="'+key+i+'" aria-label="'+Trial.names[i]+label+'" placeholder="待填">';
 const money=x=>x>0&&x<.005?'不足 0.01 元':n(x)+' 元';
 let fileMode=false,days=null,pairs=null,result=null;
 const rev=[0,0];
 const download=(title,data)=>{
   const url=URL.createObjectURL(new Blob(['\ufeff'+Papa.unparse(data)],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download=title+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),12000)
 };
 $('prices').innerHTML='<span>时段</span><span>单价 · 元/度</span><span>原方式 · 度</span><span>调整后 · 度</span>'+
   [3,2,1,0].map(i=>'<b>'+Trial.names[i]+'</b>'+tag('p',i,'单价')+tag('b',i,'原方式用电量')+tag('a',i,'调整后用电量')).join('');
 const say=(k,txt,warn=false)=>{$(k).textContent=txt;$(k).classList.toggle('bad',warn)};
 function mode(f){
    fileMode=f;$('fileMode').setAttribute('aria-pressed',f);$('sumMode').setAttribute('aria-pressed',!f);$('prices').classList.toggle('short',f);
    $('manualNote').hidden=f;$('trialFiles').hidden=!f;calc();
 }
 function blank(text,err=false){
    result=null;$('status').classList.remove('ok');$('report').disabled=true;$('breakdown').hidden=true;$('compared').hidden=true;
    $('topline').innerHTML=stat('原电费 · 元','—')+stat('调整后 · 元','—')+stat('降费率','—');
    say('status',err?'请核对':'待补实测');say('outcome',text,err);
 }
 function calc(){
   const p=vec('p');
   const ok=p.every(x=>Number.isFinite(x)&&x>0&&x<=100)&&p.every((x,i)=>!i||x>=p[i-1]);
   $('ratios').innerHTML=ok?[1,2,3].map(i=>'<div><span>'+Trial.names[i]+'转谷</span><b>'+n(p[i]/p[0],4)+'</b> 度</div>').join(''):'';
   $('events').replaceChildren();
   if(!ok)return blank('请填写正的四档单价，按谷、平、高峰、尖峰的顺序由低到高。',true);
   const event=(num,a,b,from,to,rate)=>{
     const cost=a*p[0]-b*p[rate];
     return '<div><b>第 '+num+' 次</b><span>'+from+' 多用 '+a+' 度</span><span>'+to+' 少用 '+b+' 度</span><strong class="'+(cost>0?'up':'down')+'">'+(cost>0?'多付 ':cost<0?'少付 ':'持平 ')+money(Math.abs(cost))+'</strong></div>'
   };
   $('events').innerHTML=event(6,68,84,'11:45–12:45','12:45–13:45',0)+event(7,71,25,'13:00–14:00','14:00–15:00',1);
   let r;
   try{
     if(fileMode){
       if(!days||!pairs)return blank(!days?'导入同一制冷回路的完整电表记录，再按对照日期汇总。':'电表已读取，请导入事先确定的对照日期。');
       r=Trial.paired(p,days,pairs);
     }else{
       const b=vec('b'),a=vec('a'),missing=b.concat(a).filter(Number.isNaN).length;
       if(missing)return blank(missing===8?'填入两组实际电量后，查看净节费、总耗电变化和 10% 目标差额。':'还有 '+missing+' 项用电量待填。');
       r=Trial.compare(p,b,a);
     }
   }catch(e){return blank(e.message,true)}
   result=r;$('report').disabled=false;
   $('topline').innerHTML=stat('原电费 · 元',n(r.b))+stat('调整后 · 元',n(r.a))+stat('降费率',pct(r.ratio));
   let note='各档少付 '+money(r.less)+'，多付 '+money(r.extra)+'。'+(r.saved>=0?'净节省 '+money(r.saved)+'。':'电费增加 '+money(-r.saved)+'。');
   note+=r.pass?'已达到 10% 账面目标。':'距离 10% 还差 '+money(r.gap)+'。';
   let state='账面核算';
   if(fileMode){
     if(r.bad){state='存在未通过项';note+=r.bad+' 组现场条件未通过，全部记录已保留。'}
     else if(r.pending){state='现场待确认';note+=r.pending+' 组现场条件尚未确认。'}
     else {state=r.pass?'本批达到目标':'本批未达目标';note+='本批 '+r.rows.length+' 组现场条件已确认。'}
   }
   say('status',state);$('status').classList.toggle('ok',!!r.eligible&&r.pass);
   say('outcome',note,!!r.bad||r.saved<0);
   $('breakdown').hidden=false;
   const max=Math.max(.01,...r.byBand.map(Math.abs));
   $('breakRows').innerHTML='<div class="line"><b>各时段电费差</b><span>正值为节省 · 元</span></div>'+[3,2,1,0].map(i=>{
     const x=r.byBand[i];return '<div class="bar"><span>'+Trial.names[i]+'</span><i class="'+(x<0?'more':'less')+'" style="--bar:'+Math.abs(x)*50/max+'%"></i><b>'+signed(x)+'</b></div>'
   }).join('');
   say('effect','总用电量变化 '+signed(r.q1-r.q0)+' 度。度数变化贡献 '+signed(r.volume)+' 元，用电时段变化贡献 '+signed(r.structure)+' 元。');
   $('compared').hidden=!fileMode;
   if(!fileMode)return;
   say('carry','运行期节费 '+signed(r.run)+' 元，跟踪期节费 '+signed(r.follow)+' 元。两种方式各计入 '+r.perArm+' 天，另有 '+r.unused+' 天未纳入。');
   $('rows').innerHTML=r.rows.map((x,i)=>'<div class="pair"><b>第 '+(i+1)+' 对</b><span>原方式 '+x.old+' 起</span><span>调整后 '+x.next+' 起</span><span>运行 '+x.m+' 天 · 跟踪 '+x.n+' 天</span><b>'+signed(x.saved)+' 元</b><span>'+pct(x.ratio)+'</span><span>'+(x.flags.includes('否')?'未通过':x.flags.includes('')?'待确认':'已核对')+'</span></div>').join('');
   say('sensitivity',r.leave.length?'逐次去掉一对记录，降费率范围为 '+pct(Math.min(...r.leave))+' 至 '+pct(Math.max(...r.leave))+'。'+(Math.min(...r.leave)<.1&&Math.max(...r.leave)>=.1?'能否达到目标随对照组的选择而变化。':''):'目前只有一对记录，尚不能比较不同批次的稳定性。');
 }
 $('sumMode').onclick=()=>mode(false);$('fileMode').onclick=()=>mode(true);$('prices').oninput=calc;
 $('clear').onclick=()=>{
   rev[0]++;rev[1]++;days=null;pairs=null;
   defaults.forEach((v,i)=>{$('p'+i).value=v;$('a'+i).value='';$('b'+i).value=''});
   say('meterInfo','支持分时用电明细或按电价交界抄录的累计度数。');say('pairInfo','按对照表逐组计入运行日和跟踪日。');
   $('status').classList.remove('ok');mode(false);
 };
 $('meterBlank').onclick=()=>download('制冷电表累计读数模板',CounterLog.blank(Array.from({length:31},(_,i)=>stamp(Date.UTC(2026,6,i+1)))));
 $('pairBlank').onclick=()=>download('试点日期对照表',[Trial.columns]);
 $('chooseMeter').onclick=()=>$('meterFile').click();$('chooseDay').onclick=()=>$('pairFile').click();
 for(const [i,k]of ['meterFile','pairFile'].entries())$(k).onchange=async e=>{
   const f=e.target.files[0];e.target.value='';if(!f)return;
   const id=++rev[i],key=i?'pairInfo':'meterInfo';
   if(i)pairs=null;else days=null;
   calc();say(key,'读取中…');
   try{
     if(f.size>5e6)throw Error('文件不得超过 5 MB');
     if(i){
        const text=await f.text();if(rev[i]!==id)return;
        const parsed=Papa.parse(text,{delimiter:',',skipEmptyLines:'greedy'});
        if(parsed.errors.length)throw Error('请核对 UTF-8 CSV 格式');
        pairs=Trial.parsePairs(parsed.data.map(r=>r.map(t=>t.trim())));
        say(key,'已读入 '+pairs.length+' 对记录。');
     }else{
        const m=await Logs.read([f],h=>band[h]);if(rev[i]!==id)return;
        days=Trial.daily(m.meterInfo,band);
        say(key,m.period+'，共 '+days.size+' 天。');
     }
   }catch(e){if(id!==rev[i])return;say(key,/[\u4e00-\u9fa5]/.test(e.message)?e.message:'请核对文件格式后重新导入。',true)}
   calc();
 };
 $('report').onclick=()=>{
   if(!result)return;
   const r=result;
   const list=[['项目','数值'],['核算口径',fileMode?'对照期含跟踪期':'分档合计'],['状态',$('status').textContent],['原电费(元)',r.b],['调整后(元)',r.a],['净节费(元)',r.saved],['降费率(%)',100*r.ratio],['目标差额(元) 正值为未达',r.gap],['度数变化贡献(元)',r.volume],['时段变化贡献(元)',r.structure],[],['时段','电价(元/度)','原电量(度)','调整后电量(度)','节费(元)'],...Trial.names.map((k,i)=>[k,r.p[i],r.base[i],r.test[i],r.byBand[i]])];
   if(r.rows)list.push([],['未纳入天数',r.unused],['跟踪期节费(元)',r.follow],[],[...Trial.columns,'原电费','调整后电费','运行节费','跟踪期节费','净节费','降费率(%)','剔除本组后降费率(%)'],...r.rows.map((x,i)=>[x.old,x.next,x.m,x.n,...x.flags,x.b,x.a,x.op,x.tail,x.saved,100*x.ratio,r.leave.length?100*r.leave[i]:'']) );
   download('制冷试点电费核算',list.map(row=>row.map(x=>typeof x==='number'?+x.toFixed(8):x)));
 };
 $('clear').click();
})();
