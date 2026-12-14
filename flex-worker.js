'use strict';
importScripts('highs.js','flex.js?v=pilot1');
const engine=Module({locateFile:name=>new URL(name,self.location.href).href,print:()=>{},printErr:()=>{}});
self.onmessage=async({data:{id,c,approved,h}})=>{
 try{
   const H=await engine;
   const result=approved?Flex.solve(H,c,h,approved):Flex.horizons.map(t=>Flex.solve(H,c,t));
   postMessage({id,result});
 }catch(e){
   const msg=String(e.message||'');
   postMessage({id,error:/[\u4e00-\u9fa5]/.test(msg)?msg:'求解器加载失败，请刷新页面重试'});
 }
};
