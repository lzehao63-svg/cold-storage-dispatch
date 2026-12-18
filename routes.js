'use strict';
(()=>{
 const page=location.pathname.split('/').pop();
 if(page==='requirements.html'&&/^#(temperature(-\d+)?|power|inbound|outbound|tariff|workbooks|excel=.*)$/.test(location.hash)){
  location.replace('data.html?v=brief6'+location.hash);
  return;
 }
 if(page&&page!=='index.html')return;
 function route(){
  const hash=location.hash;
  const params=new URLSearchParams(location.search);
  if(!params.has('v'))params.set('v','brief6');
  function go(target,anchor=hash){
   location.replace(target+'?'+params.toString()+anchor);
  }
  if(/^#(forward|shift|heat|noon|watch|valley|replay)$/.test(hash))
    go('analysis.html');
  else if(/^#(fan|plan|compare|limitsJuly|method|parts|read11|read12|read13|exampleChart)$/.test(hash))
    go('tools.html');
  else if(hash==='#data')go('data.html','#workbooks');
  else if(hash==='#fees'||hash==='#month')go('details.html','#month');
  else if(/^#(changes|detail|evenings)$/.test(hash)||params.has('day'))go('details.html','#evenings');
 }
 addEventListener('hashchange',route);
 route();
})();
