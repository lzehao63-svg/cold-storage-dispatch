/* All amounts are kWh at the same metering boundary. No hourly profile is generated. */
'use strict';
const Field=(()=>{
 const sum=a=>a.reduce((s,t)=>s+t,0),avg=a=>sum(a)/a.length;
 const names=['谷','平','高峰','尖峰'];
 function assess(p,e){
   if(p.length!==4||p.some(v=>!Number.isFinite(v)||v<0||v>100))throw Error('请填写四档非负电价，单位为元 / 度');
   const lo=Math.min(...p),hi=Math.max(...p),cap=hi>0?1-lo/hi:0;
   const limit=lo/.9;
   const result={lo,hi,cap,limit,spread:hi-lo,minFraction:hi>lo?lo/(9*(hi-lo)):null};
   if(!e||e.some(x=>x===null))return result;
   if(e.length!==4||e.some(v=>!Number.isFinite(v)||v<0||v>1e10))throw Error('分档用电量须为非负数，单位为度');
   const q=sum(e),cost=sum(p.map((v,i)=>v*e[i]));
   if(!q||!cost)throw Error('合计电量和电费须大于零');
   const target=.1*cost,space=Math.max(0,cost-lo*q),moves=[];
   // Continuous relaxation: take the greatest available spread first. Exchange argument gives a sharp lower bound.
   let remaining=target,needed=0;
   for(const i of [0,1,2,3].sort((a,b)=>p[b]-p[a])){
      const gap=p[i]-lo;
      if(gap<=0||remaining<=1e-8||e[i]===0)continue;
      const volume=Math.min(e[i],remaining/gap);
      moves.push({i,volume,amount:volume*gap});remaining-=volume*gap;needed+=volume;
   }
   return {...result,q,cost,target,space,rate:100*space/cost,avg:cost/q,moves,needed:space+1e-8>=target?needed:null};
 }
 const warm=r=>Math.max(...r.slice(0,4)),air=r=>Math.max(...r.slice(4,8)),gap=r=>air(r)-Math.min(...r.slice(4,8));
 function point(arr,i){
   const a=arr[i],x=warm(a),phase=2*Math.PI*(i%24)/24;
   return [x,x-warm(arr[i-1]),x-warm(arr[i-3]),x-Math.min(...a.slice(0,4)),a[8],a[8]-arr[i-1][8],Math.sin(phase),Math.cos(phase)]
 }
 function linear(mat){
   const n=mat.length;
   for(let i=0;i<n;i++){
     for(let j=i+1;j<n;j++)if(Math.abs(mat[j][i])>Math.abs(mat[i][i]))[mat[i],mat[j]]=[mat[j],mat[i]];
     const d=mat[i][i];if(Math.abs(d)<1e-11)throw Error('回归矩阵不可解，请检查输入');
     mat[i]=mat[i].map(v=>v/d);
     for(let j=0;j<n;j++)if(j!==i){
        const m=mat[j][i];
        mat[j]=mat[j].map((v,k)=>v-m*mat[i][k])
     }
   }
   return mat.map(r=>r[n])
 }
 // Predict the *change* to the observed warmest reading. Each label uses only past hours at refit.
 function train(rows,penalty=10,changeFit=true){
   const means=rows[0].x.map((_,k)=>avg(rows.map(r=>r.x[k])));
   const scales=means.map((m,k)=>Math.sqrt(avg(rows.map(r=>(r.x[k]-m)**2)))||1);
   const normalize=x=>x.map((a,j)=>(a-means[j])/scales[j]);
   const z=rows.map(r=>normalize(r.x)),change=rows.map(r=>r.y-(changeFit?r.x[0]:0)),bias=avg(change);
   const lhs=means.map((_,j)=>[...means.map((_,k)=>sum(z.map(r=>r[j]*r[k]))+(k===j?penalty:0)),sum(z.map((r,i)=>r[j]*(change[i]-bias)))]);
   const w=linear(lhs);
   return x=>(changeFit?x[0]:0)+bias+sum(normalize(x).map((a,j)=>a*w[j]));
 }
 function forecast(a){
    if(a.length%24||a.length<24*9||a.length>24*62||a.some(x=>x.length!==9||x.some(v=>!Number.isFinite(v))))throw Error('回测需要连续 9 至 62 个完整日的整点温度');
    const hist=[],out=[];
    for(let i=3;i<a.length;i++)hist.push({i,x:point(a,i),y:i+3<a.length?Math.max(...a.slice(i+1,i+4).map(warm)):null});
    const frozen=train(hist.filter(r=>r.i+3<192));
    for(let d=8;d<a.length/24;d++){
      const noon=d*24;
      const predict=train(hist.filter(r=>r.i+3<noon));
      const signals=[warm,air,gap];
      const thresholds=signals.map(f=>a.slice(noon-168,noon).map(f).sort((x,y)=>x-y)[Math.ceil(.95*167)]);
      for(const r of hist.slice(noon-3,noon+21)){
         const i=r.i;
         out.push({i,p:predict(r.x),old:frozen(r.x),actual:r.y,flags:signals.map((f,j)=>f(a[i])>thresholds[j]+1e-6?j:-1).filter(j=>j>=0)});
      }
    }
    // Correction is learned only from forecast errors with labels resolved by the end of day 16.
    const errors=out.filter(v=>v.i+3<384&&v.actual!==null).map(v=>v.actual-v.p).sort((a,b)=>a-b);
    for(const row of out){
        row.raw=row.p;
        if(row.i>=384){
           const corrected=row.p+errors[Math.ceil(.75*(errors.length-1))];
           row.p=row.flags.length?Math.max(corrected,...a.slice(row.i-2,row.i+1).map(warm)):corrected;
        }
    }
    return out;
 }
 return {assess,forecast,train,point,names,warm,air,gap};
})();
if(typeof module!=='undefined')module.exports=Field;
