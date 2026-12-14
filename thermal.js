/* Measured, open-loop review. Operating states and kWh are never imputed from temperature. */
'use strict';
const Thermal=(()=>{
 const sum=a=>a.reduce((t,v)=>t+v,0),mean=a=>sum(a)/a.length;
 function median(data){
   const a=data.slice().sort((x,y)=>x-y),j=a.length>>1;
   return a.length%2?a[j]:(a[j-1]+a[j])/2;
 }
 // kWh can be moved at most once. The bounds cover the greedy optimum over all feasible price mixes.
 // For each positive price difference s, m*s + sum(Ei * (si - s)+) must cover target.
 // Extreme-price and adjacent-price mixtures attain the two endpoints of the interval respectively.
 function month(p,q,c){
   if(p.length!==4||p.some(x=>!Number.isFinite(x)||x<0||x>100))throw Error('请核对四档单价');
   if(!Number.isFinite(q)||q<=0||!Number.isFinite(c)||c<=0)throw Error('请填入同一账期的制冷电量和对应电量电费，数值须大于零');
   if(q>1e10||c>1e12)throw Error('请核对单位，电量用度，电费用元');
   const L=Math.min(...p),H=Math.max(...p),avg=c/q;
   if(c<L*q-.005||c>H*q+.005)throw Error('账单均价不在四档单价范围内，请核对计量范围、账期和费用项目');
   const space=Math.max(0,c-q*L),target=c*.1,cap=100*space/c;
   const result={q,cost:c,avg,space,cap,target,range:null};
   if(space+1e-9<target||H===L)return result;
   const low=target/(H-L);
   const high=Math.max(...p.filter(x=>x>L).map(x=>(target-Math.max(0,c-q*x))/(x-L)));
   result.range=[low,Math.max(low,Math.min(q,high))];return result;
 }
 const warm=a=>Math.max(...a.slice(0,4)),round=n=>Math.round(n*1000)/1000;
 function signal(a,b,step=.1){
    const diffs=b.slice(0,8).map((x,k)=>round(x-a[k]));
    const count=(v,dir)=>v.filter(x=>dir*x>=step).length;
    const together=dir=>count(diffs.slice(0,4),dir)>=3&&count(diffs.slice(4),dir)>=3;
    return {dir:together(-1)?-1:together(1)?1:0,delta:+median(diffs).toFixed(4),down:count(diffs,-1),up:count(diffs,1),diffs};
 }
 function scan(data,step=.1){
    const trace=data.slice(1).map((row,i)=>({i,...signal(data[i],row,step)}));
    const peak=trace.filter(r=>r.i%24>=18&&r.i%24<22);
    const cooling=peak.filter(r=>r.dir===-1).sort((a,b)=>a.delta-b.delta||a.i-b.i);
    const active=new Set(cooling.map(r=>Math.floor(r.i/24))).size;
    const days=Array.from({length:data.length/24},(_,d)=>{
       const day=data.slice(d*24,24*(d+1)).map(warm);
       const watch=(at,from,to)=>{
          const high=Math.max(...day.slice(from,to+1)),rise=round(high-day[at]);
          return {at,base:day[at],high,rise,when:day.indexOf(high,from)}
       };
       return {d,morning:watch(7,8,10),afternoon:watch(14,16,22),midday:round(day[14]-day[11])};
    });
    return {trace,peak,cooling,active,days};
 }
 // Constrained least squares with non-negative first-order response, a+b <= 1.
 // Check all three edges and the unrestricted minimum inside the triangle.
 function response(rows){
    const u=mean(rows.map(r=>r.m)),v=mean(rows.map(r=>r.f)),w=mean(rows.map(r=>r.next));
    let aa=0,bb=0,ab=0,ay=0,by=0;
    for(const r of rows){const a=r.m-u,b=r.f-v,y=r.next-w;aa+=a*a;bb+=b*b;ab+=a*b;ay+=a*y;by+=b*y}
    const clip=(num,den)=>den<1e-10?0:Math.max(0,Math.min(1,num/den));
    const edge=clip(ay-by-ab+bb,aa-2*ab+bb);
    const points=[[clip(ay,aa),0],[0,clip(by,bb)],[edge,1-edge]];
    const det=aa*bb-ab*ab;
    if(det>1e-10){
       const a=(ay*bb-by*ab)/det,b=(by*aa-ay*ab)/det;
       if(a>=0&&b>=0&&a+b<=1)points.push([a,b]);
    }
    const cost=([a,b])=>aa*a*a+bb*b*b+2*ab*a*b-2*ay*a-2*by*b;
    const [a,b]=points.sort((x,y)=>cost(x)-cost(y))[0];
    return r=>w+a*(r.m-u)+b*(r.f-v);
 }
 function features(data,offset=0){
    const m=data.map(x=>mean(x.slice(0,4))),f=data.map(x=>mean(x.slice(4,8)));
    const mx=data.map(warm),fr=data.map(x=>Math.max(...x.slice(4,8)));
    const s=[0,...data.slice(1).map((r,j)=>signal(data[j],r).dir)];
    const rows=[];
    for(let i=23;i<data.length;i++){
       const day6=m.slice(i-5,i+1),day24=m.slice(i-23,i+1);
       const w=mx.slice(i-5,i+1),wmean=mean(w),phase=2*Math.PI*((i+offset)%24)/24;
       const x=[mx[i]-m[i],fr[i]-f[i],fr[i]-mx[i],mx[i]-Math.min(...data[i].slice(0,4)),
          fr[i]-Math.min(...data[i].slice(4,8)),mean(day6),mean(day24),Math.max(...w.slice(-3)),
          Math.sqrt(mean(w.map(v=>(v-wmean)**2))),m[i]-m[i-1],f[i]-f[i-1],m[i]-m[i-3],f[i]-f[i-3],
          Math.sin(phase),Math.cos(phase),s[i],s[i-1]];
       rows.push({x,i,m:m[i],f:f[i],next:m[i+1],y:i+3<data.length?Math.max(...mx.slice(i+1,i+4)):null});
    }
    return rows;
 }
 function hybrid(data,pred,trainResidual){
    const rows=features(data),mx=data.map(warm);
    const out=[];
    for(let d=8;d<data.length/24;d++){
       const cut=d*24,fit=rows.filter(r=>r.i+3<cut),base=response(fit);
       const adjust=trainResidual(fit.map(r=>({x:r.x,y:r.y-base(r)})),20,false);
       for(const r of rows.slice(cut-23,cut+1))out.push({i:r.i,raw:base(r)+adjust(r.x),actual:r.y});
    }
    const residuals=out.filter(r=>r.i+3<384&&r.actual!==null).map(r=>r.actual-r.raw).sort((a,b)=>a-b);
    const margin=residuals[Math.ceil(.75*(residuals.length-1))];
    out.forEach((r,j)=>{
       const previous=pred[j];if(!previous||previous.i!==r.i)throw Error('预测时间未对齐');
       r.value=r.raw;r.check=null;
       if(r.i>=384){
          r.value=r.raw+margin;
          if(previous.flags.length)r.value=Math.max(r.value,...mx.slice(r.i-2,r.i+1));
          r.check=Math.max(previous.p,r.value)
       }
    });
    return out;
 }
 return {scan,signal,median,month,hybrid,response,features};
})();
if(typeof module!=='undefined')module.exports=Thermal;
