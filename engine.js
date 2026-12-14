/* One-day dispatch. Electrical energy is priced in kWh, temperature is a single warmest-point RC state.
   Calibration is the linear heat-load fit of the original identification experiment, not customer telemetry. */
'use strict';
const Cooling=(()=>{
 const sum=a=>a.reduce((s,v)=>s+v,0);
 const ref=-19.0357, decay=1-.007869346105526007;
 // Least-squares heat input per 15 min: intercept, daily sin, cos, outdoor T, RH, workload, defrost.
 const weights=[.009136605026441431,-.001480713301931064,-.001944646610387707,.0028730007609045405,-.0000014138099517083702,.023611576936669394,.021593739657618072];
 const slots=Array.from({length:96},(_,i)=>i),hours=Array.from({length:24},(_,h)=>h);
 const rates=['谷','平','高峰','尖峰'];
 const baseMins=[50,50,50,45,50,50,55,35,35,30,35,50,50,55,35,35,25,20,15,15,15,20,20,30];
 const fixed=[25,24,24,23,24,25,26,29,30,32,32,32,33,33,32,32,31,30,29,28,30,27,26,25];
 function defaults(obs){
   return {initial:-18.9,lower:-21,upper:-18,kw:180,adjust:30,cooling:0.12,outside:30,humidity:68,incoming:0,outgoing:0,
     begin:8,finish:18,prices:rates.map(t=>obs.tariff.find(o=>o[0]===t)[3]),
     rows:hours.map(h=>({h,minutes:baseMins[h],fixed:fixed[h],lock:h===9||h===20,band:rates.indexOf(obs.tariff.find(r=>r[1]<=h&&h<r[2])[0])}))};
 }
 function validate(c){
   const bound=(v,lo,hi,what,step=0)=>{if(!Number.isFinite(v)||v<lo||v>hi||(step&&Math.abs(Math.round(v/step)*step-v)>1e-7))throw Error(what+'请填写 '+lo+' 至 '+hi+(step?'，以 '+step+' 为步长':''))};
   bound(c.lower,-35,-5,'温度下限');bound(c.upper,-35,-5,'温度上限');
   if(c.upper<=c.lower)throw Error('温度上限须高于下限');
   bound(c.initial,c.lower,c.upper,'起始库温');bound(c.kw,1,3000,'制冷功率');bound(c.adjust,0,60,'每小时可调时长',5);
   bound(c.cooling,.01,1,'降温能力');bound(c.outside,-25,50,'室外日均温');bound(c.humidity,0,100,'相对湿度');
   bound(c.incoming,0,100000,'入库箱数',1);bound(c.outgoing,0,100000,'出库箱数',1);
   bound(c.begin,0,23,'作业开始时间',1);bound(c.finish,1,24,'作业结束时间',1);
   if(c.begin>=c.finish)throw Error('作业结束时间须晚于开始时间');
   if(c.prices.length!==4||c.rows.length!==24)throw Error('需要四档电价和完整的 24 小时数据');
   c.prices.forEach((v,i)=>bound(v,0,20,rates[i]+'电价'));
   c.rows.forEach((r,h)=>{
      if(r.h!==h||typeof r.lock!=='boolean')throw Error('请按 0 至 23 时填写每个小时的运行条件');
      bound(r.band,0,3,h+' 时电价档位',1);bound(r.minutes,0,60,h+' 时原开机分钟',5);bound(r.fixed,0,10000,h+' 时固定用电量');
   })
 }
 const hour=h=>String(h).padStart(2,'0')+':00';
 const clock=i=>String(Math.floor(i/4)).padStart(2,'0')+':'+String(i%4*15).padStart(2,'0');
 function load(c,i){
   const h=i/4,phase=2*Math.PI*h/24;
   const T=c.outside+4.6*Math.sin(phase-2.36);
   const activity=h>=c.begin&&h<c.finish?(c.incoming+.4*c.outgoing)/(900*(c.finish-c.begin)):0;
   const defrost=c.rows[Math.floor(h)].lock&&i%4<2?1:0;
   const input=[1,Math.sin(phase),Math.cos(phase),T,c.humidity,activity,defrost];
   return Math.max(.025,sum(input.map((x,j)=>x*weights[j])));
 }
 function environment(c){
   validate(c);
   const q=slots.map(i=>load(c,i));
   const beta=c.cooling/2*c.kw/180;
   const plan=slots.map(i=>{
     const h=Math.floor(i/4),k=i%4,u=c.rows[h].minutes/5;
     return Math.round(u*(k+1)/4)-Math.round(u*k/4);
   });
   function evaluate(u){
     let T=c.initial;
     const trace=slots.map(i=>{
       const h=Math.floor(i/4),r=c.rows[h],price=c.prices[r.band];
       const minutes=5*u[i],kwh=c.kw*minutes/60+r.fixed/4;
       T=ref+decay*(T-ref)+q[i]-beta*u[i];
       return {i,minutes,kwh,cost:kwh*price,temp:T,violation:T<c.lower-1e-6||T>c.upper+1e-6}
     });
     const times=trace.map(t=>t.temp), agg=(g,k)=>sum(g.map(t=>t[k]));
     const hourRows=hours.map(h=>{
       const g=trace.slice(h*4,h*4+4);
       return {h,minutes:agg(g,'minutes'),kwh:agg(g,'kwh'),cost:agg(g,'cost'),temp:g[3].temp,violation:g.some(t=>t.violation)};
     });
     return {trace,hourRows,minutes:agg(trace,'minutes'),kwh:agg(trace,'kwh'),cost:agg(trace,'cost'),end:T,
       min:Math.min(c.initial,...times),max:Math.max(c.initial,...times),bad:trace.filter(t=>t.violation).length};
   }
   return {q,beta,plan,evaluate,base:evaluate(plan)}
 }
 function solve(H,c){
   const {q,beta,plan,evaluate,base}=environment(c);
   const end=base.bad?c.initial:base.end;
   // Linear heat balance and discrete duty at each quarter-hour. The two schedules use identical heat and power.
   const objective=[],cons=[],bounds=[],integers=[];
   const num=n=>String(+n.toFixed(11));
   for(const i of slots){
     const r=c.rows[i>>2],price=c.prices[r.band];
     objective.push(num(c.kw/12*price)+' u'+i);
     const rhs=q[i]+(1-decay)*ref+(i===0?decay*c.initial:0);
     cons.push(' t'+i+(i?' - '+num(decay)+' t'+(i-1):'')+' + '+num(beta)+' u'+i+' = '+num(rhs));
     bounds.push(' '+c.lower+' <= t'+i+' <= '+num(i===95?Math.min(c.upper,end):c.upper));
     bounds.push(r.lock||!c.adjust?' u'+i+' = '+plan[i]:' 0 <= u'+i+' <= 3');
     integers.push('u'+i);
   }
   for(const h of hours){
     const r=c.rows[h],m=r.minutes/5,k=r.lock?0:c.adjust/5;
     const s=' '+[0,1,2,3].map(j=>'u'+(4*h+j)).join(' + ');
     cons.push(s+' >= '+Math.max(0,m-k),s+' <= '+Math.min(12,m+k));
   }
   const lp=['Minimize',' bill: '+objective.join(' + '),'Subject To',...cons,'Bounds',...bounds,'Generals',' '+integers.join(' '),'End'].join('\n');
   const r=H.solve(lp,{output_flag:false,time_limit:1.6,mip_rel_gap:.0005,random_seed:17});
   const u=slots.map(i=>Math.round(r.Columns?.['u'+i]?.Primal)+0);
   const failed=()=>{throw Error(r.Status==='Infeasible'?'当前约束下没有可行排程。请核对温度范围、机组能力和逐时锁定。':'在限时内未找到可用的排程。请调整可调时长或温度范围后重算。')};
   if(!u.every(v=>Number.isInteger(v)&&v>=0&&v<=3)||r.Status==='Infeasible')failed();
   let next=evaluate(u);
   if(next.bad||next.end>end+1e-6||next.hourRows.some((t,h)=>Math.abs(t.minutes-c.rows[h].minutes)>(c.rows[h].lock?0:c.adjust))||u.some((v,i)=>c.rows[i>>2].lock&&v!==plan[i]))failed();
   if(!base.bad&&next.cost>=base.cost-1e-6) next=base;
   return {base,next,saving:base.cost-next.cost,pct:!base.bad&&base.cost>1e-8?100*(1-next.cost/base.cost):null,optimal:r.Status==='Optimal'};
 }
 return {rates,defaults,validate,environment,solve,clock,hour};
})();
if(typeof module!=='undefined')module.exports=Cooling;
