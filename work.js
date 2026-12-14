'use strict';
importScripts('highs.js','engine.js?v=day01');
let runtime=null;
self.onmessage=async ({data:{id,config}})=>{
 try{
   if(!runtime)runtime=Module({locateFile:name=>new URL(name,self.location.href).href,print:()=>{},printErr:()=>{}});
   const solver=await runtime;
   const result=Cooling.solve(solver,config);
   postMessage({id,result});
 }catch(e){
   const text=String(e.message||'');
   if(!/[\u4e00-\u9fff]/.test(text))runtime=null;
   postMessage({id,error:/[\u4e00-\u9fff]/.test(text)?text:'求解器加载或运行失败，请检查网络后重新试算。'});
 }
};
