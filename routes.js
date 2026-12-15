'use strict';
(()=>{
 const name=location.pathname.split('/').pop();
 // Previously published analysis anchors still open their original calculations.
 if(['','index.html'].includes(name)&&/^#(forward|shift|heat|noon|watch|valley|replay)$/.test(location.hash)){
   location.replace('analysis.html?v=brief1'+location.hash);
 }
 if(name==='rhythm.html'&&!location.hash&&new URLSearchParams(location.search).get('v')!=='brief1'){
   location.replace('./?v=brief1');
 }
})();
