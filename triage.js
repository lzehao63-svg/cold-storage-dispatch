/* One observation slot per day, causal on measured hourly data.
 * Input: chronological complete days beginning at 00:00, 4 room then 4 return-air readings.
 * No control actions or kWh are computed. alpha=10 matches the offline sklearn objective.
 */
'use strict';
const Triage=(()=>{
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
 function x(state,t){
    const h=t%24*Math.PI/12;
    return [...state,Math.sin(h),Math.cos(h)];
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
 function train(data,start,lag,step){
    const X=[],Y=[];
    for(let k=5+lag;k+1<start;k++){
       X.push(x(at(data,k-lag),k));
       Y.push(label(data[k],data[k+1],step));
    }
    return fit(X,Y);
 }
 const hours=[18,19,20,21];
 function forDay(data,d,step=.1){
    const start=d*24;
    if(d<16||data.length<start+23)throw Error('需要前 16 天记录与当日 22 时读数');
    const history=data.slice(0,start),models={};
    const score=(o,k)=>{
       const lag=k-o;
       if(!models[lag])models[lag]=train(history,start,lag,step);
       return models[lag](x(at(data,start+o),k));
    };
    const freq=n=>hours.map(h=>{
       let s=0;for(let a=0;a<n;a++)s+=label(history[24*a+h],history[24*a+h+1],step);
       return s/n;
    });
    const scores={fixed:freq(16),history:freq(d)};
    for(const h of [14,17,18])scores['once'+h]=hours.map(k=>score(h,k));
    const chosen={};
    for(const [k,p] of Object.entries(scores))chosen[k]=18+p.indexOf(Math.max(...p));
    const threshold=mean(history.map(a=>mean(a.slice(0,4))));
    chosen.simple=hours.find(h=>mean(data[start+h].slice(0,4))>=threshold-1e-10||h===21);
    for(const lead of [1,0]){
       const key='roll'+lead;
       chosen[key]=hours.find(k=>score(k-lead,k)>=.5||k===21);
       // This separate audit includes cancelled slots. It never changes the chosen slot.
       scores[key]=hours.map(k=>score(k-lead,k));
    }
    const y=hours.map(k=>label(data[start+k],data[start+k+1],step)),hit={};
    for(const [k,t]of Object.entries(chosen))hit[k]=y[t-18];
    return {day:d+1,y,chosen,scores,hit};
 }
 function run(data,step=.1){
    if(!Array.isArray(data)||data.length%24||data.length<17*24)return [];
    if(!Number.isFinite(step)||step<.001)throw Error('请核对探头变化门槛');
    if(data.some(a=>a.length<8||!a.slice(0,8).every(Number.isFinite)))throw Error('请提供完整的八支温度探头读数');
    const rows=[];
    for(let d=16;d<data.length/24;d++)rows.push(forDay(data,d,step));
    return rows;
 }
 return {run,forDay,train,at,x,label};
})();
if(typeof module!=='undefined')module.exports=Triage;
