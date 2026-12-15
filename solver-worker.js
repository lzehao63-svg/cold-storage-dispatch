'use strict';
importScripts('highs.js','solver.js?v=yuan1');
let ready;
self.onmessage=async({data})=>{
  try {
    ready??=Module({locateFile:name=>new URL(name,self.location.href).href,print:()=>{},printErr:()=>{}});
    const H=await ready;
    const result=JulyShift.solve(H,data);
    for(const c of result.candidates)c.nightHours=JulyShift.nightHours(c);
    self.postMessage(result);
  } catch (e) {
    ready=undefined;
    const error=/[\u4e00-\u9fff]/.test(e.message)?e.message:'求解器加载或计算失败，请刷新后重试。';
    self.postMessage({id:data.id,error});
  }
};
