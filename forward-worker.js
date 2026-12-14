'use strict';
importScripts('assessment.js?v=roll1','triage.js?v=roll1','thermal.js?v=roll1','forward.js?v=roll1');
self.onmessage=({data:{values,step,id}})=>{
  try{postMessage({id,forecast:Forward.predict(values,step)})}
  catch(e){postMessage({id,error:e.message})}
};
