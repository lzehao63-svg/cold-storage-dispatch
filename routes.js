'use strict';
(()=>{
 const name=location.pathname.split('/').pop();
 // Previously published analysis anchors still open their original calculations.
 if(['','index.html'].includes(name)&&/^#(forward|shift|heat|noon|watch|valley|replay)$/.test(location.hash)){
   location.replace('analysis.html?v=brief1'+location.hash);
 }
 if(name==='rhythm.html'&&!location.hash&&!['brief1','shift1','kwh1','handoff1','dual1'].includes(new URLSearchParams(location.search).get('v'))){
   location.replace('./?v=dual1');
 }
})();
