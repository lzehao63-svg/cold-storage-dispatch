'use strict';
(()=>{
  const $=id=>document.getElementById(id), put=(id,value)=>$(id).textContent=value;
  const values=['read11','read12','read13'].map($);
  const msg='请从后台导出 301 库 2026 年 7 月 17 日 11:00、12:00、13:00 同一块制冷风机电表的累计读数，单位为度。请注明表计范围及倍率是否已计入，附上这两小时的启停、化霜和开门记录（如有）。如只有区间电量，请提供 11:00–12:00、12:00–13:00 两段用电量。';
  const base='对比 11–12 点和 12–13 点用电，初步判断用电情况是否支持 10% 节电目标。';
  let data;
  const fmt=(value,n=2)=>value.toLocaleString('zh-CN',{minimumFractionDigits:n,maximumFractionDigits:n});
  const figure=v=>v.toLocaleString('zh-CN',{maximumFractionDigits:6});
  const avg=i=>observations.temperature[i].slice(0,4).reduce((q,x)=>q+Math.round(x*10),0)/40;
  const t=24*16;
  function tell(verdict,body,mode='',numbers=''){
    put('fanVerdict',verdict);put('fanMessage',body);put('fanValues',numbers);
    $('fanResult').dataset.state=mode;$('fanValues').hidden=!numbers;
  }
  function init(){
    data=FanScreen.analyze(observations);
    put('eventCount',data.count);
    put('monthLimit',fmt(data.monthPct)+'%');put('dayLimit',fmt(data.dayPct)+'%');
    const scale=Math.max(15,Math.ceil(Math.max(data.monthPct,data.dayPct)));
    $('limitsJuly').style.setProperty('--goal',(1000/scale)+'%');
    document.querySelectorAll('.meterTrack i').forEach((bar,i)=>bar.style.width=(100*[data.monthPct,data.dayPct][i]/scale)+'%');
    put('limitText','按天计算时，若要达到目标，次小时补回的用电最多可占前一小时减少电量的 '+fmt(data.rhoMax*100)+'%。在这个模型下，11–12 点用电减去 12–13 点用电，差值需在约 '+fmt(data.minDiff,3)+' 至 '+fmt(data.maxDiff,3)+' 度之间。系统还会核对这两段用电量与整月电量是否相符。');
    const trace=Array.from({length:8},(_,i)=>avg(t+10+i));
    put('exampleText','11–12 点库温均值下降 '+figure(trace[1]-trace[2])+' ℃，随后一小时回升 '+figure(trace[3]-trace[2])+' ℃。需对照当天作业和化霜记录。');
    const blue='#185fc6';
    const caption={id:'observedPeaks',afterDatasetsDraw(chart){
      const ctx=chart.ctx,pts=chart.getDatasetMeta(0).data;
      ctx.save();ctx.fillStyle='#124998';ctx.textAlign='center';ctx.font='600 12px system-ui';
      for(const j of [2,5]){
        ctx.fillText(figure(trace[j])+' ℃',pts[j].x,pts[j].y+20);
      }
      ctx.restore();
    }};
    const ctx=$('exampleChart').getContext('2d');
    const fade=ctx.createLinearGradient(0,0,0,180);
    fade.addColorStop(0,'rgba(23,104,231,.18)');fade.addColorStop(1,'rgba(23,104,231,.012)');
    new Chart(ctx,{type:'line',plugins:[caption],data:{
      labels:trace.map((_,i)=>String(i+10)+':00'),
      datasets:[{label:'四支库温均值',data:trace,pointRadius:trace.map((_,i)=>[2,5].includes(i)?4.5:3),pointBackgroundColor:blue,borderColor:blue,borderWidth:2.3,backgroundColor:fade,fill:'start'}]
    },options:{maintainAspectRatio:false,animation:matchMedia('(prefers-reduced-motion: reduce)').matches?false:{duration:300},layout:{padding:{right:6}},
      interaction:{intersect:false,mode:'index'},scales:{x:{grid:{display:false},ticks:{autoSkip:false,maxRotation:0,color:'#546983',callback:function(i){return this.chart.width<400?String(10+i)+'时':this.getLabelForValue(i)}}},
        y:{min:-20.5,max:-18.5,border:{display:false},grid:{color:'#e9eff8'},ticks:{color:'#546983',stepSize:.5,callback:v=>v.toFixed(1)}}},
      plugins:{legend:{display:false},tooltip:{callbacks:{label:v=>'库温均值 '+figure(v.parsed.y)+' ℃'}}}}});
  }
  $('copyRequest').onclick=async()=>{
    const info=$('copyNote');info.hidden=false;
    try{await navigator.clipboard.writeText(msg);info.textContent='取数要求已复制';}
    catch{info.textContent=msg;const range=document.createRange();range.selectNodeContents(info);const sel=getSelection();sel.removeAllRanges();sel.addRange(range)}
  };
  function change(){
    $('clearFan').hidden=!values.some(el=>el.value);
    values.forEach(f=>f.removeAttribute('aria-invalid'));
    tell('',base);
  }
  $('clearFan').onclick=()=>{values.forEach(el=>el.value='');change();values[0].focus()};
  for(const field of values){
    field.addEventListener('input',change);
    field.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('screen').click()}});
  }
  $('screen').onclick=()=>{
    const blank=values.find(f=>!f.value.trim());
    if(blank){
      const hour=blank.id.slice(4);
      tell('还缺 '+hour+' 点的读数','请按时间顺序填齐三次累计读数。','warn');
      blank.setAttribute('aria-invalid','true');blank.focus();return;
    }
    try{
      const x=FanScreen.readings(data,values.map(f=>f.value));
      const numbers='11–12 点 '+figure(x.first)+' 度　12–13 点 '+figure(x.second)+' 度　前段减后段 '+figure(x.diff)+' 度';
      if(!x.compatible) tell('读数与当前模型不符','请核对风机表、时间和倍率。若无误，需检查当天的作业负荷和化霜情况。','warn',numbers);
      else if(!x.feasible) tell('当前模型不支持节电 10%','结合这组读数，逐日模型给出约 '+fmt(x.upperPct,3)+'% 的节电上限。建议先核实作业和启停记录。','warn',numbers);
      else tell('可继续验证 10% 目标','读数符合模型的必要条件。实际能省多少电，还需对比原排程和试点用电。','review',numbers);
    }catch(e){tell('请核对读数',e.message,'warn')}
  };
  $('exportWindows').onclick=()=>{
    const stamp=h=>new Date(Date.UTC(2026,6,1,h)).toISOString().slice(0,16).replace('T',' ');
    const rows=[['降温起点','低点','次小时结束','起点均温(℃)','低点(℃)','末点(℃)','降幅(℃)','回升(℃)','两者较小值(℃)','同期设备操作（待核对）']];
    for(const {hour:h,z} of data.rows)rows.push([stamp(h),stamp(h+1),stamp(h+2),avg(h),avg(h+1),avg(h+2),+((avg(h)-avg(h+1)).toFixed(3)),+((avg(h+2)-avg(h+1)).toFixed(3)),z,'']);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff'+Papa.unparse(rows)],{type:'text/csv;charset=utf-8'}));
    a.download='301库7月降温与回温时段.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  };
  try{init();change()}catch(e){
    put('eventCount','待核实的');$('screen').disabled=true;$('exportWindows').disabled=true;$('limitsJuly').hidden=true;
    tell('无法读取七月数据','请刷新页面后重试。','warn');
  }
})();
