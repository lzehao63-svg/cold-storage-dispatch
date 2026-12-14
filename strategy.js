'use strict';
const $=id=>document.getElementById(id);
const read=id=>$(id).value, text=(id,s)=>$(id).textContent=s, chosen=id=>$(id).selectedOptions[0].text;
function num(id){const x=$(id).valueAsNumber;return Number.isFinite(x)&&Math.abs(x)<=1e12?x:null}
const fee=x=>x.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const amount=v=>v===null?'':String(v);
function showFees(){
  const a=num('old'),b=num('new'),e=num('extra');
  const ok=a!==null&&a>0&&b!==null&&b>=0;
  text('saving',ok?fee(100*(a-b)/a)+'%':'—');
  text('net',ok&&e!==null?fee(a-b-e)+' 元':'—');
  text('verifier',!ok?'原操作电费须大于零，试点电费可为零。':(e===null?'补齐其他费用增减后计算净额。':'')+
      (10*b<=9*a?'本次电量电费降幅达到 10%。':'本次电量电费降幅不足 10%。')+
      (e!==null&&a-b-e<=0?'计入其他费用后没有净收益。':'')+'整月目标另按完整账期核对。');
}
function review(){
  const bill=read('bill'),mode=read('action'),grid=mode==='target_c';
  $('targets').hidden=!grid;
  const lo=num('low'),hi=num('high'),step=num('step');
  const ok=[lo,hi,step].every(x=>x!==null)&&lo<hi&&step>0&&step<=hi-lo+1e-9;
  const tips={
    '':'先核对面板的日常操作页、师傅的改动记录和现场允许范围。',
    locked:'保留原操作，只做电费核对和温度预报。',
    timing_only:'各档总时长不变。比较预冷开始时间、高价段避让和回到原档的时间。',
    duration:'比较提前供冷、减少高价段运行和恢复供冷的时长。各档设定保持原值。',
    target_c:ok?'只比较已批准、历史用过且在范围内的离散设定值。其余面板参数保持原值。':'请填写获批的最低值、最高值与正步长，范围至少覆盖一个步长。'
  };
  const labels={'':'待现场确认',locked:'原操作锁定',timing_only:'只调时段',duration:'时段与时长',target_c:ok?'核准设定值待复核':'范围待确认'};
  text('level',labels[mode]);
  text('allowed',tips[mode]);
  text('billing',({
    '':'压缩机和蒸发冷用电按比例分摊。先核对移峰收益计入哪张账单。',
    tou:'按同表分时电量计费。比较师傅原操作与试点的整个周期，含补冷。',
    shared:'按共用计量范围一起核算，再确认降费如何分摊到单库。',
    flat:'固定均价下，等量移时的直接价差为零。优先核查总度数能否减少。'
  })[bill]);
  $('spreads').replaceChildren();
  const rates=reviewData.tariff;
  for (const name of ['尖峰','高峰','平']){
    const d=bill==='flat'?0:rates[name]-rates['谷'];
    const el=document.createElement('div');
    const bar=document.createElement('i'),v=document.createElement('em');
    v.style.width=(100*d/(rates['尖峰']-rates['谷']))+'%';bar.append(v);
    const label=document.createElement('span'),value=document.createElement('b');
    label.textContent=name+'转谷';value.textContent=d.toFixed(6)+' 元';
    el.append(label,bar,value);$('spreads').append(el);
  }
}
const models={original:'原高温复核',adaptive_alarm:'四模型调权加异常复核',guarded:'组合加低估约束',ridge_alarm:'岭回归加异常复核',ridge:'每日岭回归',trees:'极端随机树',boost:'梯度提升',svr:'支持向量回归',equal:'四模型等权',adaptive:'四模型每日调权',adaptive_2:'调权复核 · 2/3 分位',adaptive_3:'调权复核 · 3/4 分位'};
function row(root,values){
 const tr=$(root).insertRow();
 const labels=root==='scores'?['','平均误差 ℃','低估>0.3℃','最大低估 ℃']:['','岭回归','随机树','梯度提升','支持向量','第二层原复核占比'];
 values.forEach((value,i)=>{const cell=tr.insertCell();cell.textContent=value;cell.dataset.label=labels[i]});
 return tr;
}
function scores(){
 const more=$('show').getAttribute('aria-pressed')==='true';
 const data=reviewData[read('period')],d=data.original,j=data.adaptive_alarm;
 text('message',d.n+' 个完整窗口中，四模型调权加异常复核的平均误差较小，低估超过 0.3℃ 共 '+j['under_gt_0.3']+' 次。原高温复核为 '+d['under_gt_0.3']+' 次，继续保留。');
 text('show',more?'收起对照':'全部 12 种方案');
 $('scores').replaceChildren();
 for(const key of Object.keys(models).slice(0,more?12:4)){
   const r=data[key];
   const tr=row('scores',[models[key],r.mae.toFixed(4),r['under_gt_0.3']+' 次',r.worst.toFixed(4)]);
   if(key==='original')tr.dataset.base='true';
 }
}
function change(fn){
 if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.startViewTransition(fn);
 else fn()
}
for(const id of ['action','bill'])$(id).onchange=()=>change(review);
for(const id of ['low','high','step'])$(id).oninput=review;
for(const id of ['old','new','extra'])$(id).oninput=showFees;
$('show').onclick=()=>change(()=>{$('show').setAttribute('aria-pressed',String($('show').getAttribute('aria-pressed')!=='true'));scores()});
$('period').onchange=()=>change(scores);
$('clear').onclick=()=>change(()=>{
 for(const el of document.querySelectorAll('.split input,.split select,#period')){if(el.tagName==='INPUT')el.value='';else el.selectedIndex=0}
 $('show').setAttribute('aria-pressed','false');review();showFees();scores();$('experiment').value='7';renderEvent();
});
$('export').onclick=()=>{
 const grid=read('action')==='target_c';
 const rows=[['现场核对项目','当前填写','现场确认依据或限制'],['结算方式',chosen('bill'),'附结算单与共用机组范围'],['电表与服务库区','','填同一电表编号与覆盖范围'],['批准调整',chosen('action'),'附面板日常操作页及原始手记'],
 ['允许操作组合','','档位编号与实际改动前后值'],['允许切换方向','','逐项确认起始档和目标档'],
 ...['最低设定值 ℃','最高设定值 ℃','调节步长 ℃'].map((name,k)=>[name,grid?amount(num(['low','high','step'][k])):(read('action')?'本次锁定':'待确认'),'由现场确认']),
 ['库温与货温上下限','','分货品确认'],['湿度范围','','含测点与单位'],['最短开停时间与切换限制','','按设备和班次核实'],['回路平均功率上限 kW','','按15分钟核对'],['功率变化上限 kW','','每15分钟'],['补冷结束判据与恢复时长','','含末端温度及复归档位'],
 ['锁定项','报警、联锁、压力保护、化霜终止、探头校准、回差、风机频率','沿用现有设置'],
 ['现场确认编号和生效时间','','核对表不构成设备操作许可'],['原操作电量电费 元',amount(num('old')),'含预冷和补冷'],['试点电量电费 元',amount(num('new')),'同回路可比周期'],['其他费用变化 元',amount(num('extra')),'试点减原操作']];
 const csv=rows.map(a=>a.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n');
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));link.download='冷库调参现场核对表.csv';link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1500);
};
for(const [day,...w] of reviewData.weights)row('weights',['7 月 '+day+' 日',...w.map(x=>(100*x).toFixed(1)+'%')]);
review();scores();showFees();
function renderEvent(){
 const r=reviewData.events.find(v=>v.test===Number(read('experiment')));
 if(!r)return;
 const net=r.net_yuan_by_post_hours,maximum=Math.max(...net.map(Math.abs),0.01);
 text('eventDate',r.date+'　按不同截止时点累计，正数为节省，负数为增支。');
 $('aftercost').replaceChildren();
 for(const [idx,y] of net.entries()){
   const div=document.createElement('div'),title=document.createElement('span'),bar=document.createElement('i'),value=document.createElement('b'),filled=document.createElement('em');
   title.textContent=idx?'再计 '+idx+' 小时':'调节结束';
   if(y<0)div.className='debit';
   filled.style.width=(Math.abs(y)/maximum*50)+'%';
   bar.append(filled);
   value.textContent=(y>=0?'+':'−')+fee(Math.abs(y))+' 元';
   div.append(title,bar,value);$('aftercost').append(div);
 }
 const describe=x=>(x>=0?'省下 ':'多花 ')+fee(Math.abs(x))+' 元';
 text('explainCost','计入后两小时，'+describe(net[2]));
 text('later','调节结束时'+describe(net[0])+'。后两小时比基线'+(r.post2_extra_kwh>=0?'多用 ':'少用 ')+fee(Math.abs(r.post2_extra_kwh))+' 度电。');
 text('uncertainty',r.test===7?'这次削峰功率的 95% 区间包含零，基线误差可能改变结论。':'实际恢复时间需结合温度、运行和功率记录判断。');
 $('figure').href='https://docs.nlr.gov/docs/fy16osti/65009.pdf#page='+r.page;
 text('figure','查看原报告图 '+r.figure);
}
for(const r of reviewData.events)$('experiment').add(new Option('第 '+r.test+' 次',r.test));
$('experiment').value='7';$('experiment').onchange=()=>change(renderEvent);renderEvent();
