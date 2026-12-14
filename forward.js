/* Before each first-hour reading, no future temperatures, kWh or actions are available.
   The number of time steps is set by the known tariff calendar, never by a future observation.
   Train at midnight, update the input at each reading, and score later in a separate pass. */
'use strict';
const Forward=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const field=node?require('./assessment.js'):Field;
 const th=node?require('./thermal.js'):Thermal;
 const clf=node?require('./triage.js'):Triage;
 const hours=[7,8,9,10,20,21,22,23];
 const methods=['base','candidate','guard'];
 const horizon=h=>(h<11?12:25)-h;
 const future=(a,i,H)=>i+H<a.length?Math.max(...a.slice(i+1,i+1+H).map(field.warm)):null;
 function margin(arr){
   const rank=Math.min(arr.length,Math.ceil(.90*(arr.length+1)));
   if(!rank)throw Error('缺少已回验的温差');
   return Math.max(0,arr.sort((a,b)=>a-b)[rank-1]);
 }
 function fit(a,step){
   // a ends at 23:00 the day before. No forecast labels cross the training cut.
   const n=a.length;
   const detect=clf.train(a,n,0,step);
   const temp=th.features(a),initial=[];
   for(let i=3;i<n;i++)initial.push({i,x:field.point(a,i)});
   const models={};
   for(let H=2;H<=5;H++){
     const rows=temp.filter(r=>r.i+H<n);
     const response=th.response(rows);
     const residual=field.train(rows.map(r=>({x:r.x,y:future(a,r.i,H)-response(r)})),20,false);
     const simple=field.train(initial.filter(r=>r.i+H<n).map(r=>({x:r.x,y:future(a,r.i,H)})));
     models[H]={simple,residual,response};
   }
   return data=>{
     const i=data.length-1,h=i-n,H=horizon(h);
     if(!hours.includes(h))throw Error('读数未对齐至当日核对整点');
     const {simple,residual,response}=models[H];
     // Only the last 24 observations are needed for the current thermal features.
     const r=th.features(data.slice(-24),i-23)[0];
     return {i,j:i+H-1,H,current:field.warm(data[i]),p:detect(clf.x(clf.at(data,i),i)),
       base:simple(field.point(data,i)),candidate:response(r)+residual(r.x)};
   };
 }
 function predict(data,step=.1){
    if(!Array.isArray(data)||data.length>62*24||!Number.isFinite(step)||step<.001||
       data.some(a=>a.length!==9||!a.every(Number.isFinite)))throw Error('请核对库温和回风整点记录');
    if(data.length<=384)return {rows:[],cut:null};
    const cut=data.slice(0,384).map(field.warm).sort((a,b)=>a-b)[Math.ceil(384*.95)-1];
    const archive=[],rows=[];
    for(let start=192;start+7<data.length;start+=24){
       const before=data.slice(0,start),now=fit(before,step);
       const known=archive.filter(r=>r.i>=start-192&&r.i+r.H<start);
       const offset={};
       if(start>=384){
          if(known.length!==60)throw Error('历史回验时段不全');
          for(const k of methods.slice(0,2))offset[k+'Margin']=margin(known.map(r=>future(before,r.i,r.H)-r[k]));
       }
       for(const h of hours){
          if(start+h>=data.length)break;
          const r=now(data.slice(0,start+h+1));
          archive.push(r);
          if(start>=384)rows.push({...r,...offset});
       }
    }
    return {rows,cut};
 }
 function classify(r,cut,method,price){
    if(!methods.includes(method)||!Number.isFinite(cut)||cut< -100||cut>100)throw Error('请核对温度参考线');
    if(!Array.isArray(price)||price.length!==24||price.some(p=>!Number.isFinite(p)||p<0||p>100))throw Error('请核对四档单价');
    const base=r.base+r.baseMargin,candidate=r.candidate+r.candidateMargin;
    const high=method==='guard'?Math.max(base,candidate):method==='base'?base:candidate;
    const spread=price[r.i%24]-price[r.j%24];
    const warm=Math.max(r.current,high)>=cut-1e-9;
    const action=warm?'review':spread<=1e-9?'flat':r.p>=.5?'meter':'wait';
    return {...r,high,warm,action,spread};
 }
 // The previous output is immutable. This stage attaches only after-the-fact evidence.
 function score(data,plan,step){
   return plan.map(r=>{
      const actual=future(data,r.i,r.H);
      const event=r.i+1<data.length?clf.label(data[r.i],data[r.i+1],step):null;
      return {...r,actual,event};
   });
 }
 function summary(rows,cut){
    const ready=rows.filter(r=>r.actual!=null);
    const cases=ready.filter(r=>r.action==='meter');
    const above=ready.filter(r=>r.actual>cut+1e-9);
    const flagged=ready.filter(r=>r.warm);
    const hit=a=>a.filter(r=>r.event).length;
    return {n:ready.length,events:hit(ready),checks:cases.length,hits:hit(cases),above:above.length,
       caught:above.filter(r=>r.warm).length,alerts:flagged.length,misses:cases.filter(r=>r.actual>cut+1e-9).length,
       pending:rows.length-ready.length};
 }
 return {hours,methods,predict,fit,score,classify,summary};
})();
if(typeof module!=='undefined')module.exports=Forward;
