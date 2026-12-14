/* Chronological two-hour signal forecast and retrospective scoring.
   Reuses the standardised L2 logistic solver of triage.js. */
'use strict';
const Noon=(()=>{
 const sum=a=>a.reduce((s,x)=>s+x,0);
 const mean=a=>sum(a)/a.length;
 const range=a=>Math.max(...a)-Math.min(...a);
 const sigmoid=z=>1/(1+Math.exp(-z));
 function label(a,b,step){
    const down=[0,0];
    for(let j=0;j<8;j++)if(Math.round(1000*(b[j]-a[j]))<=-Math.round(1000*step))down[j>>2]++;
    return +(down[0]>=3&&down[1]>=3);
 }
 function at(data,j){
    const r=data[j].slice(0,4),f=data[j].slice(4,8),p=data[j-1];
    let z=0;
    for(let k=j-5;k<=j;k++)z+=mean(data[k].slice(0,8));
    return [mean(r),mean(f),range(r),range(f),mean(r)-mean(p.slice(0,4)),mean(f)-mean(p.slice(4,8)),(mean(r)+mean(f))/2-z/6];
 }
 function solve(H,b){
    // The regularized Hessian is positive definite.
    for(let i=0;i<b.length;i++){
       const d=H[i][i];
       if(!(d>1e-16))throw Error('历史温度变化不足');
       for(let j=i+1;j<b.length;j++){
          const ratio=H[j][i]/d;
          for(let k=i;k<b.length;k++)H[j][k]-=ratio*H[i][k];
          b[j]-=ratio*b[i];
       }
    }
    for(let i=b.length-1;i>=0;i--){
       for(let k=i+1;k<b.length;k++)b[i]-=H[i][k]*b[k];
       b[i]/=H[i][i];
    }
    return b;
 }
 function fit(a,y){
    const n=a.length,m=a[0].length;
    const count=sum(y);
    if(!count||count===n)return ()=>count/n;
    const u=a[0].map((_,j)=>mean(a.map(r=>r[j])));
    const sd=u.map((z,j)=>Math.sqrt(mean(a.map(r=>(r[j]-z)**2))));
    const standard=r=>[1,...r.map((z,j)=>sd[j]<1e-12?0:(z-u[j])/sd[j])];
    const X=a.map(standard),w=Array(m+1).fill(0);
    const predict=r=>{let z=0;for(let j=0;j<=m;j++)z+=w[j]*r[j];return sigmoid(z)};
    for(let pass=0;pass<30;pass++){
       const H=w.map((_,j)=>w.map((v,k)=>j&&j===k?10:0)),g=w.map((v,k)=>k?10*v:0);
       for(let i=0;i<n;i++){
          const r=X[i],p=predict(r),v=p*(1-p);
          for(let j=0;j<=m;j++){
             g[j]+=(p-y[i])*r[j];
             for(let k=0;k<=m;k++)H[j][k]+=v*r[j]*r[k];
          }
       }
       const step=solve(H,g);
       const size=Math.max(...step.map(Math.abs)),damp=Math.max(1,size/2);
       for(let j=0;j<=m;j++)w[j]-=step[j]/damp;
       if(size<1e-9)break;
    }
    return r=>predict(standard(r));
 }
 function outcome(data,d,step){
   const a=24*d+16,first=label(data[a],data[a+1],step),second=label(data[a+1],data[a+2],step);
   return [Math.max(first,second),first,second];
 }
 function choose(data,d,h=13,step=.1){
   if(!Number.isInteger(d)||d<16||![11,13].includes(h)||data.length<24*d+h+1)throw Error('需要此前16个完整日和当日预判时刻读数');
   if(!Number.isFinite(step)||step<.001)throw Error('请核对温差门槛');
   const days=Array.from({length:d},(_,i)=>i),cols=[0,1,2];
   const train=days.map(i=>at(data,24*i+h));
   const y=days.map(i=>outcome(data,i,step));
   const x=at(data,24*d+h);
   const freq=n=>cols.map(j=>mean(y.slice(0,n).map(r=>r[j])));
   const model=cols.map(j=>fit(train,y.map(r=>r[j]))(x));
   const warm=x[0]>=mean(train.map(r=>r[0]))-1e-10;
   const choices={};
   for(const [name,p] of Object.entries({fixed:freq(16),rolling:freq(d),model})){
     choices[name]={p,flag:+(p[0]>=.5),slot:p[1]>=p[2]?16:17};
   }
   choices.warm={p:null,flag:+warm,slot:warm?16:17};
   choices.all={p:null,flag:1,slot:null};
   choices.none={p:null,flag:0,slot:null};
   return choices;
 }
 function run(data,h=13,step=.1){
   if(!Array.isArray(data)||data.length%24||data.length<17*24)return null;
   if(data.some(r=>r.length<8||!r.slice(0,8).every(Number.isFinite)))throw Error('请核对八支探头的完整记录');
   const rows=[],summary={};
   for(let d=16;d<data.length/24;d++){
     const choices=choose(data.slice(0,24*d+h+1),d,h,step);
     const y=outcome(data,d,step);
     for(const a of Object.values(choices))a.hit=a.slot==null?null:y[a.slot-15];
     rows.push({day:d+1,y,choices});
   }
   for(const k of Object.keys(rows[0].choices)){
     const a={tp:0,fp:0,fn:0,tn:0,n:rows.length,alerts:0};
     for(const r of rows){
       const z=r.choices[k];
       a[z.flag?(r.y[0]?'tp':'fp'):(r.y[0]?'fn':'tn')]++;
       a.alerts+=z.flag;
       if(z.hit!=null){
          a.slot_hits=(a.slot_hits||0)+z.hit;
          a.flagged_slot_hits=(a.flagged_slot_hits||0)+z.flag*z.hit;
       }
       if(z.p){
          a.brier=(a.brier||0)+(z.p[0]-r.y[0])**2/rows.length;
          a.hour_brier=(a.hour_brier||0)+((z.p[1]-r.y[1])**2+(z.p[2]-r.y[2])**2)/(2*rows.length);
       }
     }
     summary[k]=a;
   }
   return {h,step,summary,rows,hour_counts:[0,1,2].map(i=>sum(rows.map(r=>r.y[i])))};
 }
 return {run,choose};
})();
if(typeof module!=='undefined')module.exports=Noon;
