'use strict';
// July, local-only. Optional hourly mean-room temperature bounds are applied
// inside the inverse MILP. No commands are sent to refrigeration equipment.
const JulyShift = (() => {
  const N = 744, scale = 1000;
  const sum = values => values.reduce((a,b) => a+b,0);
  const hours = (a,b) => Array.from({length:b-a}, (_,i) => a+i);
  const ok = (test,message='电量、费用或时段校验未通过，请检查输入后重新计算。') => {
    if (!test) throw Error(message);
  };

  function prepare(options) {
    const {temperatures:T,tariff,span,direction,probe,locked=[],blocked=[],picks={},hourly}=options;
    const validIndices=(list,n) => Array.isArray(list)&&list.every(i=>Number.isInteger(i)&&i>=0&&i<n);
    ok([0,1,2].includes(span)&&['both','early','late'].includes(direction)&&
       ['room','return'].includes(probe)&&validIndices(locked,N)&&validIndices(blocked,24),
       '请检查可调范围、移动方向和保留时段。');
    ok(picks&&typeof picks==='object'&&!Array.isArray(picks)&&
       Object.entries(picks).every(([k,v])=>/^\d+$/.test(k)&&Number(k)<N&&[-2,-1,0,1,2].includes(v)),
       '请检查指定的调时方向。');
    ok(Array.isArray(T)&&T.length===N&&T.every(v=>Array.isArray(v)&&v.length>=8&&
       v.slice(0,8).every(Number.isFinite)),'7 月库温和回风记录不完整。');
    const prices=hours(0,N).map(i=>{
      const bands=tariff.filter(r=>i%24>=r[1]&&i%24<r[2]);
      ok(bands.length===1&&Number.isFinite(bands[0][3])&&bands[0][3]>0,'请检查分时电价和计价时段。');
      return Math.round(1e6*bands[0][3])/1e6;
    });
    const measured=hourly!=null;
    if (measured) ok(Array.isArray(hourly)&&hourly.length===N&&hourly.every(q=>Number.isFinite(q)&&q>=0)&&
       sum(hourly)>0&&Number.isFinite(sum(hourly)),'请导入 7 月完整的 744 个小时的制冷电量。');

    const sensors=T.map(v=>v.slice(0,8).map(x=>Math.round(10*x)));
    const {upper=null,lower=null}=options;
    const limit=upper!=null||lower!=null;
    if(limit){
      ok(!measured&&probe==='room','均温约束只适用于本次四支库温探头的反推路径。');
      ok((upper==null||Number.isFinite(upper))&&(lower==null||Number.isFinite(lower))&&
         (upper==null||lower==null||lower<=upper),'请检查均温上下限。');
    }
    const means=sensors.map(v=>sum(v.slice(0,4))/40);
    // The case study covers only bounds derived from the observed envelope.
    // Tighter limits may make even the unshifted schedule infeasible.
    ok((upper==null||upper>=Math.max(...means))&&(lower==null||lower<=Math.min(...means)),
       '此模块只复算包含原始均温范围的历史对照条件。');
    const idx=probe==='room'?0:4;
    const drop=hours(0,N-1).map(i=>sensors[i].map((t,j)=>t-sensors[i+1][j]));
    const cool=drop.map(row=>[0,4].every(k=>row.slice(k,k+4).filter(v=>v>=1).length>=3));
    const d=drop.map(row=>sum(row.slice(idx,idx+4))/40);
    const minD=Math.min(...d,0), rise=d.map(x=>x-minD);
    const keep=new Set(locked), closed=new Set(blocked);
    const candidates=[], choices=[], groups=[], destinations=Array.from({length:N},()=>[]);
    for (let a=0;a<N-1;) {
      if (!cool[a]) {a++;continue;}
      let b=a+1;
      while (b<N-1&&cool[b]) b++;
      if (a>0&&b<N-1) {
        const set=hours(a,b);
        const offsets=[-2,-1,1,2].filter(v =>
          set.every(i=>{
            const j=i+v;
            return j>=0&&j<N-1&&prices[i]>=prices[j]&&((j>=a&&j<b)||!cool[j]);
          })&&set.some(i=>prices[i]>prices[i+v]));
        if (offsets.length) {
          const steps=offsets.filter(v=>Math.abs(v)<=span&&(direction==='both'||(direction==='early'?v<0:v>0))&&
            set.every(i=>!closed.has(i%24)&&!closed.has((i+v)%24)));
          const record={a,b,steps,chosen:0,saving:measured?0:null};
          candidates.push(record);
          // A selected direction limits the solver to that offset or no shift at all.
          // Preserve steps for the controls even if a lock or a pick excludes the event.
          const use=Object.prototype.hasOwnProperty.call(picks,a)?steps.filter(v=>v===picks[a]):steps;
          if (!keep.has(a)&&use.length) {
            const group=[];
            for (const v of use) {
              const key='s'+choices.length;
              const arcs=set.map(i=>{
                destinations[i+v].push(key);
                return {i,j:i+v,gain:prices[i]-prices[i+v]};
              });
              choices.push({record,v,key,arcs});
              group.push(key);
            }
            groups.push(group);
          }
        }
      }
      a=b;
    }
    const cost=measured?sum(hourly.map((v,i)=>v*prices[i])):null;
    if (measured) ok(cost>0&&Number.isFinite(cost),'电量或电价不在可计算范围内。');
    return {candidates,prices,choices,rise,means,upper,lower,
      exclusive:[...groups,...destinations].filter(g=>g.length>1),
      cost,kwh:measured?sum(hourly):null,hourly};
  }

  // Use CPLEX LP text so the same bundled HiGHS WebAssembly solver can parse both variants.
  const num=x=>String(+x.toFixed(13));
  const terms=parts=>parts.filter(Boolean).join(' + ').replaceAll('+ -','- ');
  const mul=(coef,key)=>Math.abs(coef)<1e-13?'':num(coef)+' '+key;
  const constraints=m=>m.exclusive.map(list=>terms(list)+' <= 1');
  function optimize(H,m,obj,rows) {
    const lines=['Maximize',' gain: '+terms(obj),'Subject To',
      ...rows.map((s,i)=>' c'+i+': '+s),'Binary',...m.choices.map(c=>' '+c.key),'End'];
    const r=H.solve(lines.join('\n'),{output_flag:false,time_limit:12,
      mip_rel_gap:1e-8,mip_abs_gap:1e-9,mip_feasibility_tolerance:1e-8,primal_feasibility_tolerance:1e-8});
    if (r.Status!=='Optimal') throw Error('本次计算未求得最优解，请缩小可调范围后重试。');
    const val=n=>r.Columns[n].Primal;
    ok(m.exclusive.every(keys=>sum(keys.map(val))<=1+1e-6));
    ok(m.choices.every(({key})=>Math.min(Math.abs(val(key)),Math.abs(1-val(key)))<1e-6));
    return {val,objective:r.ObjectiveValue};
  }
  const close=(a,b)=>Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(a),Math.abs(b));
  function verify(m,before,val,objective,read) {
    const out=Array(N).fill(0),inc=Array(N).fill(0),selected=[],moves=[];
    for (const c of m.choices) {
      const active=val(c.key)>.5;
      let gain=0;
      for (const arc of c.arcs) {
        let moved=read(arc);
        ok(Number.isFinite(moved)&&moved>=-1e-6);
        if (!active) {ok(moved<1e-6); continue;}
        moved=Math.max(moved,0);
        if(moved>1e-9)moves.push([c.record.a,arc.i,arc.j,moved]);
        out[arc.i]+=moved; inc[arc.j]+=moved; gain+=moved*arc.gain;
      }
      if (active&&gain>1e-10) selected.push({record:c.record,step:c.v,gain});
    }
    const after=before.map((v,i)=>v-out[i]+inc[i]);
    const bill=q=>sum(q.map((v,i)=>v*m.prices[i]));
    const gain=sum(selected.map(c=>c.gain));
    ok(before.every((x,i)=>x>=-1e-6&&out[i]<=x+1e-6)&&
       Math.max(...after)<=Math.max(...before)+1e-6&&close(sum(before),sum(after))&&
       close(bill(before),scale)&&close(gain,objective)&&close(gain,bill(before)-bill(after)));
    // Both charges use one solution and exactly the same energy denominator.
    // The scale of 1000 is an optimisation unit, never a customer's invoice.
    const quantity=sum(before);
    return {ratio:gain/scale,selected,unitBefore:bill(before)/quantity,unitAfter:bill(after)/quantity,before,after,moves,quantity};
  }

  // At the boundary k, carry is cumulative original energy minus cumulative
  // rescheduled energy through hour k-1. Postponing i to j contributes +x for
  // i < k <= j, advancing contributes -x for j < k <= i. For beta > 0:
  // beta * (lower - T[k]) <= carry[k] <= beta * (upper - T[k]).
  // The units of both x and beta use the same bill normalization.
  function addRoomBounds(m,rows) {
    const {upper,lower,means}=m;
    if(upper==null&&lower==null)return;
    const carry=Array.from({length:N},()=>[]);
    for(const choice of m.choices)for(const {key,i,j} of choice.arcs) {
      for(let k=Math.min(i,j)+1;k<=Math.max(i,j);k++)carry[k].push(mul(i<j?1:-1,key));
    }
    carry.forEach((xs,k)=>{
      if(!xs.length)return;
      if(upper!=null)rows.push(terms([...xs,mul(means[k]-upper,'beta')])+' <= 0');
      if(lower!=null)rows.push(terms([...xs,mul(means[k]-lower,'beta')])+' >= 0');
    });
  }

  // Full-month constant heat input. The 743 complete intervals have E_i=u+beta*(d_i-minD).
  // The missing Aug 1 endpoint leaves the last hour free. Enumerate both possible peak anchors.
  // Normalize the pre-shift bill to scale, then optimize the cost difference, as in whole.py.
  function thermal(H,m,lastPeak) {
    const {rise,choices,prices}=m;
    const top=Math.max(...rise);
    const c0=sum(prices.slice(0,-1)),c1=sum(rise.map((v,i)=>v*prices[i])),c2=prices[N-1];
    const rows=constraints(m), obj=[];
    rows.push(terms([mul(c0,'u'),mul(c1,'beta'),mul(c2,'last')])+' = '+scale);
    const high=terms(['u',mul(top,'beta'),'-1 last']);
    rows.push(high+(lastPeak?' <= 0':' >= 0'));
    // All new target hours have a temperature endpoint, so last never receives an arc.
    const src=Array.from({length:N},()=>[]),dst=Array.from({length:N},()=>[]);
    let serial=0;
    for (const c of choices) for (const arc of c.arcs) {
      const {i,j,gain}=arc;
      const key=arc.key='x'+serial++;
      src[i].push(key);dst[j].push(key);
      if (gain>0) obj.push(mul(gain,key));
      const max=scale*Math.max(1/c0,c1?rise[i]/c1:0);
      rows.push(terms([key,mul(-max,c.key)])+' <= 0');
    }
    for (let i=0;i<rise.length;i++) {
      if (src[i].length) rows.push(terms([...src[i],'-1 u',mul(-rise[i],'beta')])+' <= 0');
      if (dst[i].length) {
        const headroom=lastPeak?['u',mul(rise[i],'beta'),'-1 last']:[mul(rise[i]-top,'beta')];
        rows.push(terms([...dst[i],...src[i].map(x=>'-1 '+x),...headroom])+' <= 0');
      }
    }
    addRoomBounds(m,rows);
    const {val,objective}=optimize(H,m,obj,rows);
    if(m.upper!=null||m.lower!=null){
      ok(c1>0&&val('beta')>1e-12,'温降换算系数退化，无法验证所选均温约束。');
    }
    const before=rise.map(v=>val('u')+(c1?v*val('beta'):0));
    before.push(val('last'));
    return verify(m,before,val,objective,arc=>val(arc.key));
  }
  // With an actual meter, a candidate cannot receive from another selected event or
  // run into a different original cooling interval. For one offset the moves form chains:
  // maximize each terminal move, then work backwards to release its source capacity.
  // Nonnegative price differences make this optimal for that offset. Select disjoint
  // offsets with a binary program. No weather, power or start/stop series is generated.
  function measured(H,m) {
    const before=m.hourly.map(x=>scale*x/m.cost),cap=Math.max(...before);
    const rows=constraints(m), obj=[];
    for (const c of m.choices) {
      const outgoing=new Map();
      const order=c.v>0?c.arcs.slice().reverse():c.arcs;
      for (const arc of order) {
        const {i,j}=arc;
        arc.moved=Math.min(before[i],Math.max(0,cap-before[j]+(outgoing.get(j)||0)));
        outgoing.set(i,arc.moved);
      }
      const gain=sum(c.arcs.map(a=>a.gain*a.moved));
      if (gain>1e-10) obj.push(mul(gain,c.key));
      else rows.push(c.key+' = 0');
    }
    if (!obj.length) return {ratio:0,selected:[]};
    if (!rows.length) rows.push(m.choices[0].key+' <= 1');
    const {val,objective}=optimize(H,m,obj,rows);
    for (const c of m.choices) if (val(c.key)<.5) for (const arc of c.arcs) arc.moved=0;
    return verify(m,before,val,objective,arc=>arc.moved);
  }
  function solve(H,options) {
    const m=prepare(options);
    let answer={ratio:0,selected:[]},estimate=null;
    if (m.choices.length) {
      if (m.hourly!=null) answer=measured(H,m);
      else {
        const first=thermal(H,m,false),last=thermal(H,m,true);
        answer=first.ratio>=last.ratio?first:last;
        if(options.billingKwh!=null){
          const q=options.billingKwh;
          ok(Number.isFinite(q)&&q>0);
          const before=q*answer.unitBefore,after=q*answer.unitAfter;
          const saving=before-after;
          ok(close(saving,before*answer.ratio)&&close(saving,q*(answer.unitBefore-answer.unitAfter)));
          estimate={kwh:q,before,after,saving,peakAtEnd:answer===last,
            earlierPeakSaving:q*(first.unitBefore-first.unitAfter),earlierPeakRatio:first.ratio};
          // Build-time explanation of this very solution, never an input to the meter path.
          if(options.explain){
            const units=x=>q*x/answer.quantity;
            estimate.trace={
              original:answer.before.map(units),scheduled:answer.after.map(units),
              moves:answer.moves.map(([start,i,j,x])=>[start,i,j,units(x)])
            };
          }
        }
      }
    }
    for (const {record,step,gain} of answer.selected) {
      ok(!record.chosen);
      record.chosen=step;
      if (m.cost!=null) record.saving=gain*m.cost/scale;
    }
    ok(answer.ratio>=0&&answer.ratio<=1);
    return {id:options.id,ratio:answer.ratio,cost:m.cost,kwh:m.kwh,estimate,candidates:m.candidates};
  }
  // A whole cooling interval can span both price changes, even across midnight.
  function nightHours({a,b,chosen}) {
    return chosen===2?hours(a,b).filter(i=>i%24===21||i%24===22):[];
  }
  return {solve,nightHours};
})();
if (typeof module!=='undefined') module.exports=JulyShift;
