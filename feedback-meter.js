'use strict';
const SampleMeter=(()=>{
 // Charge only observed source energy, once per hour. No interpolation of missing intervals.
 function measure(intervals,tablet,price){
   const seen=new Set(),landing=[];
   if(tablet.length!==intervals.length)throw Error('请提供清单中的全部时段，每段只填一次。');
   let bill=0,ceiling=0;
   for(const [h,q]of tablet){
     if(!Number.isFinite(q)||q<0||q>1e10)throw Error('请核对实际电量，缺失的记录请勿填零。');
     if(seen.has(h))throw Error('清单含重复时段。');
     const row=intervals.find(e=>e.h===h);
     if(!row)throw Error('有时段与原清单不一致，请核对时间。');
     if(!Number.isFinite(price[h])||!Number.isFinite(price[row.j])||price[h]<price[row.j])throw Error('价表或时段不匹配。');
     bill+=q*price[h];ceiling+=q*(price[h]-price[row.j]);seen.add(h);landing.push([q,price[row.j]]);
   }
   return {bill,ceiling,landing};
 }
 async function read(file){
   if(file.size>5e6)throw Error('请选择 5 MB 以内的文件。');
   let sheets;
   if(/\.xlsx$/i.test(file.name))sheets=Logs.sheets(new Uint8Array(await file.arrayBuffer()));
   else if(/\.csv$/i.test(file.name)){
     const v=Papa.parse(await file.text(),{skipEmptyLines:'greedy'});
     if(v.errors.length)throw Error('请核对 CSV 表头和列数。');
     sheets=[v.data];
   }else throw Error('支持 Excel 工作簿和 UTF-8 CSV。');
   const tables=sheets.filter(rows=>rows.length>1&&rows[0].includes('原时段开始')&&rows[0].includes('实际电量(度)'));
   if(tables.length!==1)throw Error('请使用上方下载的 20 小时清单。');
   const [head,...rows]=tables[0];
   const time=head.indexOf('原时段开始'),val=head.indexOf('实际电量(度)');
   if(head.lastIndexOf('原时段开始')!==time||head.lastIndexOf('实际电量(度)')!==val)throw Error('请核对表头，删除重复列。');
   return rows.map((r,i)=>{
     const h=(Date.parse(Logs.iso(r[time]))-Date.UTC(2026,6,1))/3600000;
     const v=String(r[val]??'').trim();
     if(!v||!/^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v))throw Error('第 '+(i+2)+' 行实际电量缺失或格式有误。');
     return [h,Number(v)];
   });
 }
 return {measure,read};
})();
if(typeof module!=='undefined')module.exports=SampleMeter;
