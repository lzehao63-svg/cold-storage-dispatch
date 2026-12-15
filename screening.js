'use strict';
// Hourly temperature troughs and analytical meter-contrast bounds. No assignment
// of energy to missing hours. Both bills and operating states stay unidentified.
const FanScreen = (() => {
  const need = (ok, message) => { if (!ok) throw new Error(message); };
  const sum = a => a.reduce((x,y)=>x+y,0);
  const EPS = 1e-9;
  const day = 16, ref = day*24+11;
  // Temperatures stored as multiples of 1/40 °C to keep tied probes exact.
  // The group maximum of y + w*d changes only at pairwise line intersections.
  // Retain intersections on the upper envelope, with the right-hand slope.
  function envelope(groups) {
    const cuts = new Map([[0,[0,1]]]);
    for (const g of groups) {
      for (const [u,v] of g) for (const [x,y] of g) {
        const a=u-x,b=y-v;
        if (a<=0 || b<=0 || cuts.has(a/b)) continue;
        if (g.every(([z,s])=>z*b+s*a<=u*b+v*a)) cuts.set(a/b,[a,b]);
      }
    }
    return Array.from(cuts.entries()).sort((x,y)=>x[0]-y[0]).map(([w,[a,b]])=>{
      let A=0, B=0;
      for (const g of groups) {
        let m=-Infinity, top, slope;
        for (const [x,y] of g) {
          const value=b*x+a*y;
          if (value>m || (value===m && slope<y)) {
            m=value; top=x; slope=y;
          }
          A-=x; B-=y;
        }
        A+=g.length*top; B+=g.length*slope;
      }
      return {w,A:A/40,B:B/40};
    });
  }
  function analyze(observations) {
    const T=observations?.temperature, fan=observations?.power?.[1];
    need(Array.isArray(T)&&T.length===744,'需提供七月 744 条整点温度。');
    need(Number.isFinite(fan)&&fan>0,'七月风机月用电量须为正数。');
    const probes=Array.from(T,row=>{
      need(Array.isArray(row)&&row.length>=8,'缺少库房或回风测点。');
      return Array.from(row.slice(0,8),v=>{
        need(Number.isFinite(v)&&Math.abs(v*10-Math.round(v*10))<1e-6,'八支测点须提供有效的十分位温度。');
        return Math.round(v*10);
      });
    });
    const room=probes.map(r=>sum(r.slice(0,4)));
    const lines=room.slice(1).map((v,i)=>[v,v-room[i]]);
    const sync=i=>[0,4].every(k=>probes[i].slice(k,k+4)
      .filter((v,j)=>v-probes[i+1][k+j]>=1).length>=3);
    const groups=[],rows=[];
    for(let i=0;i<lines.length;i+=24){
      groups.push(lines.slice(i,i+24));
      const candidates=[];
      for(let t=i;t<i+24 && t+2<room.length;t++){
        const z=Math.min(room[t]-room[t+1],room[t+2]-room[t+1]);
        if(z>0&&sync(t)) candidates.push({hour:t,z:z/40});
      }
      rows.push(...candidates.sort((a,b)=>b.z-a.z||a.hour-b.hour).slice(0,5));
    }
    rows.sort((a,b)=>a.hour-b.hour);
    const V=sum(rows.map(v=>Math.round(v.z*40)))/40;
    const monthly=envelope([lines]),daily=envelope(groups);
    const monthR=monthly[0].A,dayR=daily[0].A;
    need(monthR>0&&dayR>0&&monthly[0].B>=0&&daily[0].B>0&&V>0,'温度记录不满足当前七月模型的边界条件。');
    // K=b(1−rho), L=b*rho. The least total energy allowed by the 31
    // nonnegative daily groups is max(A*K+B*L) over the envelope facets.
    const kMin=fan*.1/V;
    const [x,y]=lines[ref], [u,v]=lines[ref+1];
    const p=(u-x)/40,q=(v-y)/40;
    need(p>0&&q>0,'7 月 17 日中午缺少对应的先降温、后回升记录。');
    const possible=kMin*dayR<=fan+EPS;
    const lMax=possible?Math.max(0,Math.min(...daily.map(f=>(fan-f.A*kMin)/f.B))):null;
    const rhoMax=possible?lMax/(kMin+lMax):null;
    // Largest linear contrast is at a ray breakpoint or the lower K boundary.
    // K=0 is a limiting ray only, so looseMax is a supremum.
    const vertices=daily.map(({w,A,B})=>{
      const k=fan/(A+B*w);return {k,diff:(p+q*w)*k};
    });
    const looseMax=Math.max(q*fan/daily[daily.length-1].B,...vertices.map(t=>t.diff));
    const minDiff=possible?p*kMin:null;
    const maxDiff=possible?Math.max(p*kMin+q*lMax,...vertices.filter(t=>t.k>=kMin).map(t=>t.diff)):null;
    // Meter intervals fix July 17's intercept. The other days stay free.
    const other=envelope(groups.filter((_,d)=>d!==day)),g=groups[day];
    const eq=g.map(([t,d])=>[(t-x)/40,(d-y)/40]);
    const a=sum(eq.map(r=>r[0])),b=sum(eq.map(r=>r[1]));
    const aggregate=other.map(f=>[f.A-a,f.B-b]);
    return {count:rows.length,sum:V,monthPct:100*V/monthR,dayPct:100*V/dayR,
      minDiff,maxDiff,looseMax,rows,fan,kMin,rhoMax,monthR,dayR,
      _limits:{p,q,eq,aggregate}};
  }
  function readings(analysis,values){
    need(analysis?._limits&&Array.isArray(values)&&values.length===3,'请填写 11、12、13 时三次累计读数。');
    // Use integer differences on the original decimal strings. Never coerce
    // blanks, booleans, exponential notation or negative readings to zero.
    const digits=Array.from(values,x=>{
      const text=typeof x==='string'?x.trim():Number.isFinite(x)&&x>=0&&x<1e15&&(x===0||x>=1e-12)?x.toFixed(12):'';
      need(/^(?:\d{1,15}(?:\.\d{1,12})?|\.\d{1,12})$/.test(text),'累计读数须为非负十进制数，最多 12 位小数。');
      const [left,right='']=text.split('.');
      return BigInt((left||'0')+right.padEnd(12,'0'));
    });
    const ab=digits[1]-digits[0],bc=digits[2]-digits[1];
    need(ab>=0n&&bc>=0n,'累计读数不能倒退，请检查时间、倍率或电表是否清零。');
    const first=Number(ab)/1e12,second=Number(bc)/1e12,diff=Number(ab-bc)/1e12;
    const {fan,kMin,minDiff,maxDiff,sum:V,_limits:{p,q,eq,aggregate}}=analysis;
    const within=minDiff!==null&&diff>=minDiff-EPS&&diff<=maxDiff+EPS;
    // With p*K+q*L=diff, each nonnegativity or month constraint reduces
    // to one interval bound on K. Test the two measured energies together.
    let lo=0,hi=diff/p,ok=diff>0 && first+second<=fan+EPS;
    function restrict([A,B],limit){
      const coef=A-B*p/q,rhs=limit-B*diff/q;
      if(Math.abs(coef)<1e-12){if(rhs< -EPS)ok=false;}
      else if(coef>0)hi=Math.min(hi,rhs/coef);
      else lo=Math.max(lo,rhs/coef);
    }
    for(const row of eq)restrict(row,first);
    for(const row of aggregate)restrict(row,fan-eq.length*first);
    const compatible=ok&&hi>0&&hi>=lo-EPS;
    const feasible=within&&compatible&&hi>=kMin-EPS;
    return {first,second,diff,within,compatible,feasible,
      upperPct:compatible?100*hi*V/fan:null};
  }
  return Object.freeze({analyze,readings});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FanScreen;
