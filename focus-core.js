'use strict';
// All prices in yuan/kWh. No extension past either edge of the metering period.
const WindowAudit=(()=>{
 const sum=xs=>xs.reduce((a,b)=>a+b,0);
 const priceAt=(tariff,i)=>tariff.find(([,a,b])=>a<=i%24&&i%24<b)[3];
 const stamps=(n,tariff)=>Array.from({length:n},(_,i)=>priceAt(tariff,i));
 function margins(p,cases){
   if(!cases)return p.map((v,i)=>v-Math.min(v,p[i-1]??v,p[i+1]??v));
   const gains=p.map(()=>0),used=new Set();
   for(const {a,b,step}of cases)for(let i=a;i<b;i++){
     if(used.has(i)||p[i+step]==null||p[i]<p[i+step])throw Error('原时段存在重复或超出账期');
     used.add(i);gains[i]=p[i]-p[i+step];
   }
   return gains;
 }
 // For a proposed fraction r, maximize S - r*C by ranking the coefficients.
 // The original load alone is bounded. No guessed hourly series is stored.
 function optimistic(p,g,q,m){
   if(!(q>0&&m>0&&m<=q&&m*p.length>=q*(1-1e-12)))throw Error('最大小时用电量须在整月小时均值与总量之间');
   const n=Math.min(p.length,Math.floor(q/m)),tail=Math.max(0,q-m*n);
   const terms=[];
   p.forEach((v,i)=>{
     let t=terms.find(r=>r.p===v&&r.g===g[i]);
     if(!t){t={p:v,g:g[i],n:0};terms.push(t)}
     t.n++;
   });
   let lo=0,hi=1;
   for(let k=0;k<52;k++){
     const r=(lo+hi)/2;
     const lines=terms.map(t=>[t.g-r*t.p,t.n]).sort((a,b)=>b[0]-a[0]);
     let gap=0,left=n;
     for(const [value,count]of lines){
       if(count>left){gap+=value*(left*m+tail);break}
       gap+=value*m*count;left-=count;
     }
     if(gap>=0)lo=r;else hi=r;
   }
   return hi;
 }
 function actual(p,g,hourly){
   if(hourly.length!==p.length||hourly.some(e=>!Number.isFinite(e)||e<0)||sum(hourly)<=0)throw Error('电量与账期不一致或总用电为零');
   const cost=sum(hourly.map((e,i)=>e*p[i])),maxSaving=sum(hourly.map((e,i)=>e*g[i]));
   return {cost,maxSaving,ratio:maxSaving/cost,kwh:sum(hourly),max:Math.max(...hourly)};
 }
 function aggregate(rows,cumulative){
   if(rows.length<2)throw Error('电表记录不足，请从当日零点开始导出');
   rows.sort((a,b)=>a[0]-b[0]);
   const start=rows[0][0],step=rows[1][0]-start,n=rows.length-(cumulative?1:0);
   if(![900000,3600000].includes(step)||start%86400000||n*step%86400000||
      rows.some(([t,e],i)=>t!==start+step*i||!Number.isFinite(e)||e<0||e>1e10))
      throw Error('请核对零点、缺行、重复时间和电量。每 15 分钟或每小时一行，按完整日提供。');
   const hourly=Array(n*step/3600000).fill(0);
   for(let i=0;i<n;i++){
     const e=cumulative?rows[i+1][1]-rows[i][1]:rows[i][1];
     if(e<0)throw Error('累计读数倒退，请核对电表倍率或换表时间');
     hourly[Math.floor(i*step/3600000)]+=e;
   }
   if(sum(hourly)<=0)throw Error('电量合计为零，请核对回路');
   return {start,hourly};
 }
 async function read(file,parse=aggregate){
   if(file.size>5e6)throw Error('请选择 5 MB 以内的文件');
   let grids;
   if(/\.xlsx$/i.test(file.name))grids=Logs.sheets(new Uint8Array(await file.arrayBuffer()));
   else if(/\.csv$/i.test(file.name)){
     const result=Papa.parse(await file.text(),{skipEmptyLines:'greedy'});
     if(result.errors.length)throw Error('请核对 CSV 的表头和列数');
     grids=[result.data];
   }else throw Error('支持 .xlsx 或 UTF-8 CSV');
   let answer;
   for(const table of grids){
     if(table.length<2)continue;
     const head=table[0].map(x=>String(x).trim());
     const matches=[Logs.template,CounterLog.head].filter(pair=>pair.every(x=>head.includes(x)));
     if(!matches.length)continue;
     if(answer||matches.length!==1||matches[0].some(x=>head.filter(s=>s===x).length!==1))throw Error('请保留一张表、一组时间列和电量列');
     const [time,value]=matches[0].map(x=>head.indexOf(x));
     const rows=table.slice(1).map((r,i)=>{
       const v=String(r[value]??'').trim();
       if(!v||!/^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v))throw Error('第 '+(i+2)+' 行电量为空或格式不正确');
       return [Date.parse(Logs.iso(r[time])),Number(v)];
     });
     answer=parse(rows,matches[0]===CounterLog.head);
   }
   if(!answer)throw Error('未找到电表明细，请使用模板中的两列表头');
   return answer;
 }
 return {stamps,margins,optimistic,actual,aggregate,read};
})();
if(typeof module!=='undefined')module.exports=WindowAudit;
