'use strict';
importScripts('triage.js?v=pilot1');
self.onmessage=({data:{id,data,step}})=>{
 try{postMessage({id,slots:Triage.run(data,step)})}catch(e){postMessage({id,error:'请检查库温的天数和连续性'})}
};
