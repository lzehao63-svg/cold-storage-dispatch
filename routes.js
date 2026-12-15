'use strict';
(()=>{
 const page=location.pathname.split('/').pop();
 if(page&&page!=='index.html')return;
 function route(){
  const hash=location.hash;
  if(/^#(forward|shift|heat|noon|watch|valley|replay)$/.test(hash))
    location.replace('analysis.html?v=focus1'+hash);
  else if(/^#(fan|plan|compare|limitsJuly|method|parts|read11|read12|read13|exampleChart)$/.test(hash))
    location.replace('tools.html?v=focus1'+hash);
  else if(hash==='#evenings')document.getElementById('evenings')?.setAttribute('open','');
 }
 addEventListener('hashchange',route);
 if(document.readyState==='loading'&&location.hash==='#evenings')addEventListener('DOMContentLoaded',route,{once:true});
 else route();
})();
