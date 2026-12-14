'use strict';
importScripts('assessment.js?v=roll1','triage.js?v=roll1','thermal.js?v=roll1','forward.js?v=roll1','budget.js?v=meter1');
self.onmessage=({data:{values,price,step,id}})=>{
 try{
   const f=Forward.predict(values,.1);
   const intervals=method=>f.rows.filter(r=>r.j+1<values.length&&Forward.classify(r,f.cut,method,price).action==='meter').map(({i,j})=>({i,j}));
   postMessage({id,cut:f.cut,sets:{guard:intervals('guard'),candidate:intervals('candidate')},checks:Budget.run(values,step,price,f.cut)});
 }catch(e){postMessage({id,error:e.message})}
};
