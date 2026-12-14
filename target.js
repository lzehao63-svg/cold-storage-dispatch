'use strict';
const $=id=>document.getElementById(id), num=(v,n=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:n,maximumFractionDigits:n});
const inputs=['cap','k','rate','bill','site'];
let task,worker,seq=0;
const val=id=>$(id).value;
function parameters(){return {h:+val('h'),cut:+val('cut'),warm:val('warm')==='up',early:val('direction')==='early'}}
function scenarios(){
  const {h,cut,early,warm}=parameters();
  return [true,false].map(v=>tenData.rows.find(s=>s.h===h&&s.cut===cut&&s.early===early&&s.warm===warm&&s.valley===v));
}
const names=['只移到谷电','移到任一更低价时段'];
function update(){
  const [a,b]=scenarios();
  $('compare').innerHTML=[a,b].map((r,i)=>`<div class="method"><h3>${names[i]}</h3>
    <div class="bar"><span style="width:${100*r.n/b.n}%"></span></div>
    <div>可查时段 <b>${r.n} 小时</b></div><div>其中尖峰 <b>${r.top} 小时</b></div>
    <div>总容量至少约 <b>${num(r.P)} kW</b></div>
    <div>每小时移动能力至少约 <b>${num(r.K)} 度</b></div></div>`).join('');
  $('short').hidden=!(b.h===4&&b.cut===100&&!b.early&&!b.warm);
  if($('short').hidden)$('short').open=false;
  $('lead').textContent=b.h===4&&b.cut===100&&!b.early&&!b.warm?
    '新增的 23 个小时中，22 个在 18–20 时，另 1 个为月末高峰。若只靠这 22 小时移至平电，平均每小时至少需移走 389.76 度。':
    '允许更低价时段后，多出 '+(b.n-a.n)+' 个可查小时，其中尖峰 '+(b.top-a.top)+' 个。';
  schedule();
}
function notify(text,error=false){
  $('result').textContent=text;$('result').classList.toggle('bad',error);
}
function schedule(){
  const id=++seq,site=val('scope')==='site';
  clearTimeout(task);$('siteField').hidden=!site;
  const opt=parameters();
  for(const name of inputs){
    const x=$(name);
    if(name==='site'&&!site){opt.site=null;continue}
    if(!x.validity.valid||x.valueAsNumber>1e9||(['bill','site'].includes(name)&&x.value==='0'))return notify('请核对金额和容量。谷电电量占比范围为 0 至 100。',true);
    opt[name]=x.value===''?null:+x.value;
  }
  if(site&&opt.site===null)return notify('填入总账单后，按全额的 10% 核对本库承担的节费任务。');
  if((opt.site!==null&&opt.site<=0)||(opt.bill!==null&&opt.bill<=0))return notify('电费需大于零。',true);
  if(inputs.every(k=>opt[k]===null))return notify('当前缺少原分时电量和运行功率，尚不能判断现场能否达到 10%。');
  if(opt.cap!==null&&opt.cap*744+1e-6<tenData.q)return notify('该容量即使每小时满载也达不到七月表列电量，请核对回路范围。',true);
  if(opt.bill!==null&&(opt.bill>tenData.maxBill+.005||opt.bill<tenData.q*tenData.bands[0]-.005))return notify('制冷费用超出七月电价和电量范围。总账单请另选目标范围。',true);
  notify('正在核对两种排法…');
  task=setTimeout(()=>{
    if(!worker){
      worker=new Worker('target-worker.js?v=ten1');
      worker.onerror=()=>{worker.terminate();worker=null;notify('求解器未能加载，请刷新页面重试。',true)};
      worker.onmessage=({data})=>{
        if(data.id!==seq)return;
        if(data.error)return notify(data.error,true);
        const rows=scenarios(),pair=data.pair;
        if(pair.some((r,i)=>r.n!==rows[i].n))return notify('时段数量与记录不符，请刷新。',true);
        const base=pair[0].amount;
        const evalOne=(r,i)=>{
          const margin=r.percent-10;
          if(Math.abs(margin)<.000001)return names[i]+'恰好触及 10% 理论边界，仍需实测。';
          if(margin>0)return names[i]+'仍有数学空间，实际节费待核。';
          return names[i]+'最多约降 '+num(r.percent,margin>-.01?6:2)+'%，达不到 10%。';
        };
        const info=val('scope')==='site'?'若只移动风机用电，'+(base/10>tenData.fanOnly?'达不到目标。':'还要核实可移电量。'):'';
        notify((base!==null?'目标节省 '+num(base/10)+' 元。':'')+pair.map(evalOne).join('')+info,pair[1].percent<9.999999);
      };
    }
    worker.postMessage({id,opt});
  },180);
}
for(const id of ['h','direction','cut','warm'])$(id).addEventListener('change',update);
for(const id of [...inputs,'scope'])$(id).addEventListener('input',schedule);
$('reset').onclick=()=>{
  for(const id of inputs)$(id).value='';
  $('h').value='4';$('warm').value='all';$('cut').value='100';$('direction').value='both';$('scope').value='cold';update();
};
$('first').textContent='优先核对 7 月 '+tenData.first.join('、')+' 日。';
$('dates').innerHTML=tenData.extra.map(g=>'<p><b>'+g.source+' 时</b>　7 月 '+g.days.join('、')+' 日。可核对同日 '+g.dest.map(t=>t+' 时').join('、')+' 开始的平电小时。</p>').join('')+'<p>每度电价差 0.500644 元。核对当日手记中的面板操作、是否化霜和随后补冷记录。</p>';
$('days').innerHTML='<div class="day"><b>试验日</b><b>调节期</b><b>再加 2h</b><b>全天</b></div>'+tenData.days.map(d=>
  '<div class="day"><span>'+d.date.slice(2).replaceAll('-','/')+'</span>'+['event_pct','plus2_pct','day_pct'].map(k=>'<span>'+num(d[k])+'%</span>').join('')+'</div>').join('')+
  '<p>原报告共 9 次试验，5 号图表读数不一致，9 号仅预冷，两次单列。负值表示费用增加。</p>';
update();
