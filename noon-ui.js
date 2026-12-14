'use strict';
function NoonPanel({$,show,metric,fmt,time,csv,jump}){
 let current=null;
 const hours=r=>[16,17].filter((h,i)=>r.y[i+1]).map(time).join('、')||'无';
 const verdict=r=>r.choices.model.flag?(r.y[0]?'命中':'误报'):(r.y[0]?'漏报':'未触发');
 function update(state,step){
   current={state,step};const h=+$('noonTime').value;
   $('noon').hidden=state.days.length<17;
   if($('noon').hidden)return;
   const out=Noon.run(state.values,h,step),s=out.summary.model,f=out.summary.fixed,rows=out.rows,slot=rows[0].choices.fixed.slot;
   $('noonLead').textContent=state.days[16]+' 至 '+state.days.at(-1)+'，有 '+out.hour_counts[0]+' 天在 16–18 时出现同步降温。判定门槛 '+step+' ℃。';
   show($('noonMetrics'),metric('提醒 · 天',s.alerts)+metric('命中 · 天',s.tp)+metric('误报 · 天',s.fp)+metric('漏报 · 天',s.fn));
   $('noonNote').textContent='每天只选一小时核对，固定查 '+time(slot)+' 命中 '+f.slot_hits+' / '+s.n+' 天，'+time(h)+' 模型选时命中 '+s.slot_hits+' / '+s.n+' 天。'+(s.slot_hits<=f.slot_hits?'模型没有超过固定时段。':'需要用后续月份验证。');
   const fields=r=>[state.days[r.day-1],fmt(r.choices.model.p[0],3),verdict(r),hours(r),time(r.choices.model.slot),time(slot)];
   $('noonTable').innerHTML=rows.map(r=>{const [d,...a]=fields(r);return '<tr><td><button class="linkTime" data-index="'+((r.day-1)*24+h)+'">'+d+'</button></td>'+a.map(v=>'<td>'+v+'</td>').join('')+'</tr>'}).join('');
   $('noonExport').onclick=()=>csv('午谷逐日预判',[['日期','当日评分','提醒核对','同步降温起点','模型选时','固定时段','预判时刻','温差门槛℃'],...rows.map(r=>[...fields(r),time(h),step])]);
 }
 $('noonTable').onclick=e=>{const b=e.target.closest('button[data-index]');if(b)jump(+b.dataset.index)};
 $('noonTime').onchange=()=>{if(current)update(current.state,current.step)};
 return {update}
}
