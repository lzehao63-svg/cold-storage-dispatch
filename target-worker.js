'use strict';
importScripts('highs.js','observations.js');
const solver=Module({locateFile:name=>new URL(name,self.location.href).href,print:()=>{},printErr:()=>{}});
const sum=a=>a.reduce((x,y)=>x+y,0),Q=sum(observations.power.slice(1,4)),T=observations.temperature;
const p=T.map((_,i)=>observations.tariff.find(x=>i%24>=x[1]&&i%24<x[2])[3]),L=Math.min(...p);
function solve(H,opt,valley) {
  const {h,early,cut,cap,rate,k,bill,site}=opt;
  const out=p.map(()=>[]),inc=p.map(()=>[]),arcs=[];
  function eligible(i) {
    return !cut || i<T.length-1 && [0,4].every(a=>T[i].slice(a,a+4).filter((v,b)=>
      Math.round(v*1000)-Math.round(T[i+1][a+b]*1000)>=cut).length>=3);
  }
  function receiver(i){
    return !opt.warm || i<T.length-1 && [0,4].every(a=>T[i].slice(a,a+4).filter((v,b)=>
      Math.round(T[i+1][a+b]*1000)-Math.round(v*1000)>=100).length>=3);
  }
  for(let i=0;i<p.length;i++)if(p[i]>L&&eligible(i)){
    for(let j=Math.max(0,i-h);j<(early?i:Math.min(i+h+1,p.length));j++)if(p[j]<p[i]&&receiver(j)&&(!valley||p[j]===L)){
      const key='u'+arcs.length;arcs.push({i,j,key});out[i].push(key);inc[j].push(key);
    }
  }
  // Diagonal = unchanged energy. Off-diagonal = one move of original energy.
  // For ratio objectives scale energy by z = Q / original cost (Charnes-Cooper).
  const term=a=>a.join(' + '), num=x=>String(+x.toFixed(10));
  const src=out.map((v,i)=>['b'+i,...v]), dst=inc.map((v,i)=>['b'+i,...v]);
  const cost=term(src.flatMap((names,i)=>names.map(n=>num(p[i])+' '+n)));
  const gain=term(arcs.map(({i,j,key})=>num(p[i]-p[j])+' '+key));
  const lines=['Maximize',' gain: '+(gain||'0 b0'),'Subject To',
    ' energy: '+term(src.flat())+' - '+num(Q)+' z = 0'];
  if(site!==null)lines.push(' scale: z = 1',' scope: '+cost+' <= '+num(site));
  else lines.push(' base: '+cost+' = '+num(Q));
  if(bill!==null)lines.push(' amount: '+cost+' - '+num(bill)+' z = 0');
  if(rate!==null)lines.push(' valley: '+term(src.flatMap((v,i)=>p[i]===L?v:[]))+' - '+num(rate*Q/100)+' z = 0');
  for(let i=0;i<p.length;i++) {
    const limit=(tag,a,q)=>{if(q!==null&&a.length)lines.push(' '+tag+i+': '+term(a)+' - '+num(q)+' z <= 0')};
    limit('orig',src[i],cap);limit('newcap',dst[i],cap);limit('minus',out[i],k);limit('plus',inc[i],k);
  }
  lines.push('End');
  const r=H.solve(lines.join('\n'),{output_flag:false,primal_feasibility_tolerance:1e-8,time_limit:5});
  if(r.Status==='Infeasible')throw Error('输入条件与七月表列电量不相容，请核对账期、容量和费用范围。');
  if(r.Status!=='Optimal')throw Error('本次计算未完成，请核对输入。');
  // Verify conservation, the bill, all shared limits and the objective before displaying.
  const z=r.Columns.z.Primal;
  const val=n=>r.Columns[n].Primal/z;
  const energy=a=>a.map(v=>sum(v.map(val)));
  const before=energy(src),after=energy(dst),total=a=>sum(a.map((x,i)=>x*p[i]));
  const B=total(before),saved=B-total(after),ok=(a,b)=>Math.abs(a-b)<1e-4;
  if(!(z>0&&Number.isFinite(z))||!ok(sum(before),Q)||!ok(sum(after),Q)||!ok(saved,r.ObjectiveValue/z)||
     (site!==null?B>site+1e-4||!ok(z,1):!ok(B*z,Q))||
     (bill!==null&&!ok(B,bill))||(rate!==null&&!ok(sum(before.filter((x,i)=>p[i]===L)),rate*Q/100))||
     (cap!==null&&Math.max(...before,...after)>cap+1e-5)||(k!==null&&Math.max(...energy(inc),...energy(out))>k+1e-5)||
     Math.min(...src.flat().map(val))< -1e-5)throw Error('计算结果未通过电量和费用复核，请检查输入。');
  return {percent:Math.max(0,100*saved/(site??B)),amount:site??bill,n:out.filter(x=>x.length).length};
}
self.onmessage=async({data:{id,opt}})=>{
  try {
    const H=await solver;
    const pair=[solve(H,opt,true),solve(H,opt,false)];
    if(pair[1].percent+1e-6<pair[0].percent)throw Error('两项策略对照不一致。');
    self.postMessage({id,pair});
  }catch(e){self.postMessage({id,error:/[\u4e00-\u9fff]/.test(e.message)?e.message:'计算服务未能加载，请刷新重试。'})}
};
