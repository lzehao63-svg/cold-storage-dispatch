'use strict';
const NetBill=(()=>{
 const sum=a=>a.reduce((x,v)=>x+v,0);
 function compare(base,other,prices){
   if(!prices.length||base.length!==prices.length||other.length!==prices.length||
       [...base,...other,...prices].some(v=>!Number.isFinite(v)||v<0))throw Error('时段需要完整，电量和电价须为非负数。');
   const x=sum(base),y=sum(other),pay=a=>sum(a.map((v,i)=>v*prices[i])),c=pay(base),d=pay(other);
   if(!x||!y||!c||!d)throw Error('两组总费用均须大于零，请检查计量回路。');
   const amount=(x-y)*(c/x+d/y)/2,timing=(c/x-d/y)*(x+y)/2,diff=c-d;
   if(Math.abs(amount+timing-diff)>1e-9*Math.max(c,d))throw Error('费用分解不一致。');
   return {c,d,x,y,amount,timing,diff,ratio:diff/c,gap:.1*c-diff};
 }
 // Combine the most favorable adjacent-hour shift with reductions of original usage.
 // For a fixed residual gap, cancelling the highest destination tariff first
 // is the fractional-knapsack lower bound on necessary energy cuts.
 function gap(cap,total){
   if(!(total>0)||cap.bill>total+.005)throw Error('清单内电费不能超过全部电费。');
   const need=.10*total;
   if(need<=cap.ceiling+1e-8)return {possible:true,cut:0,room:cap.ceiling-need};
   if(need>cap.bill+1e-8)return {possible:false,cut:null,more:need-cap.bill};
   let left=need-cap.ceiling,cut=0;
   for(const [q,price]of [...cap.landing].sort((a,b)=>b[1]-a[1])){
     if(left<1e-9)break;
     if(price<=0)continue;
     const volume=Math.min(q,left/price);cut+=volume;left-=price*volume;
   }
   if(left>1e-6)throw Error('可调电量核算有误。');
   return {possible:true,cut,room:0};
 }
 function describe(cap,total){
   const {possible,cut,more,room}=gap(cap,total);
   if(!possible)return '即使这 20 小时的用电全部取消，仍差 '+more.toFixed(2)+' 元。必须从其他时段寻找节费。';
   if(cut>0)return '只调这 20 小时，即便其余电量都等量延后一小时，也至少要再减少 '+cut.toFixed(2)+' 度用电。';
   return '达到 10% 后，最多还可承担 '+Math.max(0,room).toFixed(2)+' 元预冷和补冷增支。';
 }
 // Two complete periods, with distinct counter endpoints if cumulative.
 function take(rows,cumulative,starts,length=31){
   const hour=3600000;
   const points=new Map(rows);
   if(points.size!==rows.length)throw Error('电表时刻有重复。');
   const unit=rows.length/starts.length-(cumulative?1:0);
   if(![length,length*4].includes(unit))throw Error('请填写两段各 31 小时的完整记录。整月明细可从下方的整月入口导入。');
   const n=unit/length;
   return starts.map(start=>{
     const e=Array(length).fill(0);
     for(let i=0;i<unit;i++){
       const t=start+i*hour/n,a=points.get(t),b=cumulative?points.get(t+hour/n):a;
       if(!Number.isFinite(a)||!Number.isFinite(b)||a>1e10||b>1e10||a<0||b<0)throw Error('核对日期、采样间隔和缺失记录。');
       if(cumulative&&b<a)throw Error('累计读数倒退，请核对电表倍率。');
       e[Math.floor(i/n)]+=cumulative?b-a:a;
     }
     return e;
   });
 }
// Exact min-cost flow. Edges are original hour -> final hour. No power series is inferred.
// The original observed maximum is a voluntary limit, not an estimate of nameplate power.
function cappedCost(q,p,cases){
 const n=q.length,s=n*2,t=s+1,cap=Math.max(...q),eps=1e-10,graph=Array.from({length:t+1},()=>[]);
 if(!n||p.length!==n||[...q,...p].some(v=>!Number.isFinite(v)||v<0)||cap<=0)throw Error('请核对电量和价格');
 function link(i,j,c,w){
   const a={to:j,c,w},b={to:i,c:0,w:-w};a.rev=b;b.rev=a;
   graph[i].push(a);graph[j].push(b);
 }
 for(let i=0;i<n;i++){
   link(s,i,q[i],0);link(i,n+i,q[i],0);link(n+i,t,cap,0);
 }
 function add(i,j){
   if(i<0||i>=n||j<0||j>=n||Math.abs(i-j)!==1)throw Error('跨出计费范围');
   link(i,n+j,q[i],Math.round(1e6*(p[j]-p[i])));
 }
 if(cases){
   for(const {a,b,step}of cases)for(let i=a;i<b;i++)add(i,i+step);
 }else for(let i=1;i<n;i++){add(i-1,i);add(i,i-1)}
 const d=new Float64Array(t+1),inQueue=new Uint8Array(t+1),prev=new Array(t+1);
 let cost=0,flow=0;
 for(;;){
   d.fill(Infinity);d[s]=0;
   const queue=[s];
   for(let k=0;k<queue.length;k++){
     const i=queue[k];inQueue[i]=0;
     for(const e of graph[i]){
       const j=e.to;
       if(e.c<=eps||d[i]+e.w>=d[j])continue;
       d[j]=d[i]+e.w;prev[j]=e;
       if(!inQueue[j]){inQueue[j]=1;queue.push(j)}
     }
   }
   if(!isFinite(d[t]))break;
   let f=Infinity;
   for(let i=t;i!==s;i=prev[i].rev.to)f=Math.min(f,prev[i].c);
   for(let i=t;i!==s;i=prev[i].rev.to){const e=prev[i];e.c-=f;e.rev.c+=f}
   cost+=f*d[t];flow+=f;
 }
 if(Math.abs(flow-q.reduce((a,b)=>a+b,0))>1e-6*Math.max(1,flow)||cost>1e-4)throw Error('电量守恒校验未通过');
 return -cost/1e6;
}
 return {compare,gap,describe,take,cappedCost};
})();
if(typeof module!=='undefined')module.exports=NetBill;
