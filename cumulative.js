'use strict';
const CounterLog=(()=>{
 const head=['抄表时间','累计制冷电量(度)'];
 const cut=[0,7,11,14,16,18,22,23];
 const unit=3600000;
 function blank(dates){
   const rows=[head];
   for(const date of dates)for(const h of [...cut,17].sort((a,b)=>a-b))rows.push([date+' '+String(h).padStart(2,'0')+':00','']);
   rows.push([new Date(Date.parse(dates.at(-1)+'T00:00:00Z')+24*unit).toISOString().slice(0,10)+' 00:00','']);
   return rows;
 }
 function convert(points,band){
   const sorted=points.slice().sort((a,b)=>a[0]-b[0]),first=sorted[0]?.[0],end=sorted.at(-1)?.[0];
   if(!Number.isFinite(first)||first%(24*unit)||end%(24*unit)||end<=first||end-first>366*24*unit)throw Error('累计读数从首日零点至末日次日零点，最多 366 天');
   const blocks=[],volumes=[0,0,0,0];
   for(let t=1;t<sorted.length;t++){
     const [t0,e0]=sorted[t-1],[t1,e1]=sorted[t];
     const a=(t0-first)/unit,b=(t1-first)/unit;
     if(!Number.isInteger(a)||!Number.isInteger(b)||b<=a)throw Error('抄表时间需要整点，不能重复');
     if(![e0,e1].every(n=>Number.isFinite(n)&&n>=0)||e1<e0)throw Error('累计读数须非负且不能倒退，请核对换表和倍率');
     if(b-a>24||Array.from({length:b-a},(_,k)=>band((a+k)%24)).some(k=>k!==band(a%24)))throw Error('缺少分时电价交界处的读数，请核对 '+new Date(t0).toISOString().slice(0,16).replace('T',' ')+' 之后的记录');
     const e=+(e1-e0).toFixed(8);
     volumes[band(a%24)]+=e;
     blocks.push({a,b,e});
   }
   if(!volumes.some(x=>x>0))throw Error('累计读数没有增加，请核对电表');
   const day=t=>new Date(t).toISOString().slice(0,10);
   return {volumes:volumes.map(e=>+e.toFixed(8)),meterInfo:{start:day(first),hours:(end-first)/unit,blocks},period:day(first)+' 至 '+day(end-unit)+' · '+blocks.length+' 段抄表差额'};
 }
 return {head,blank,convert};
})();
if(typeof module!=='undefined')module.exports=CounterLog;
