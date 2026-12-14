/* Exact tariff premium on observed source hours. Never allocate monthly energy across hours.
   All indices below are hours relative to a civil midnight, priced at interval start. */
'use strict';
const Partial=(()=>{
 const sum=a=>a.reduce((v,w)=>v+w,0);
 const read=x=>{
    const text=String(x??'').trim();
    if(!text)return null;
    if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)||!Number.isFinite(+text)||+text>1e12)throw Error('电表读数须为非负数，请核对单位与小数点');
    return +text;
 };
 const baseDay=dates=>Date.parse(dates[0]+'T00:00:00Z');
 const stamp=(dates,i)=>new Date(baseDay(dates)+i*3600000).toISOString().slice(0,16).replace('T',' ');
 const headers={hour:['时段开始','制冷电量(度)'],counter:['抄表时间','累计制冷电量(度)'],quarter:['区间起点','区间终点','回路编号','区间电量度']};
 const slots=(type,pairs)=>[...new Set(pairs.flatMap(({i})=>type==='counter'?[i,i+1]:type==='quarter'?[i,i+.25,i+.5,i+.75]:[i]))].sort((a,b)=>a-b);
 function validate(pairs,price){
    if(!pairs.length||price.length!==24||price.some(x=>!Number.isFinite(x)||x<0||x>100))throw Error('请检查电价或筛选时段');
    const lo=Math.min(...price);
    if(new Set(pairs.map(r=>r.i)).size!==pairs.length||pairs.some(({i,j})=>
      !Number.isInteger(i)||i<0||!Number.isInteger(j)||j<=i||j-i>4||price[j%24]!==lo||price[i%24]<=lo))
       throw Error('时段重复、跨越过远或没有谷电价差');
    return lo;
 }
 function inverse(pairs,price,span,q){
   const lo=validate(pairs,price);
   if(!Number.isFinite(q)||q<=0||!Number.isInteger(span)||span<1||span>3||lo<=0)throw Error('请核对月电量和谷电时段');
   const groups=new Map(),dest=new Set();
   for(const {i,j} of pairs){
     if(!groups.has(j))groups.set(j,[]);
     groups.get(j).push({i,gap:price[i%24]-lo});
   }
   // Each source may use a prefix of the next valley. Since source hours are distinct,
   // any k sources fit k receiving slots: in chronological order the nth has at least n slots.
   let coefficient=0,n=0;
   for(const [j,a] of groups){
     const picked=a.sort((x,y)=>y.gap-x.gap).slice(0,span).sort((x,y)=>x.i-y.i);
     picked.forEach(({i,gap},k)=>{
       if(j+k-i>4||price[(j+k)%24]!==lo||dest.has(j+k))throw Error('目标谷段长度或容量重叠，请核对时间范围');
       dest.add(j+k);n++;coefficient+=gap;
     });
   }
   const need=lo*q/9,kw=need/coefficient;
   if(kw*n>q+1e-6)throw Error('此条件下价差不足，请改用全月分时电量核对');
   return {need,kw,minKWh:need/Math.max(...pairs.map(r=>price[r.i%24]-lo)),atCap:n*kw,valleys:groups.size};
 }
 function normalize(type,pairs,entries){
    if(!Object.hasOwn(headers,type))throw Error('未知电表格式');
    const needed=slots(type,pairs),known=new Map();
    let last=null;
    for(const h of needed){
       const v=read(entries.get(h));
       if(v===null)continue;
       if(type==='counter'&&last!==null&&v<last)throw Error('累计读数出现倒退，请核对电表、换表和倍率');
       known.set(h,v);last=v;
    }
    const rows=pairs.map(({i})=>{
      const keys=slots(type,[{i}]);
      if(!keys.every(k=>known.has(k)))return null;
      return type==='counter'?+(known.get(i+1)-known.get(i)).toFixed(9):sum(keys.map(k=>known.get(k)));
    });
    return {rows,missing:needed.length-known.size,total:needed.length};
 }
 function bill(pairs,price,energy,q=null,c=null){
    const lo=validate(pairs,price);
    if(energy.length!==pairs.length||energy.some(v=>!Number.isFinite(v)||v<0))throw Error('缺少完整时段电量');
    if([q,c].some(x=>x!==null&&(!Number.isFinite(x)||x<=0)))throw Error('月电量和月电量电费填正数，暂缺时留空');
    const part=sum(energy),actual=sum(energy.map((v,k)=>v*price[pairs[k].i%24]));
    const saving=sum(energy.map((v,k)=>v*(price[pairs[k].i%24]-lo)));
    const minBill=q==null?actual:actual+lo*Math.max(0,q-part);
    if(q!=null&&q+1e-7<part)throw Error('这几个小时的用电量已超过整月电量，请核对电表及单位');
    if(c!=null&&(c+.005<minBill||q!=null&&c-.005>actual+Math.max(...price)*(q-part)))throw Error('账单和已填电量不符，请核对回路、账期及费用范围');
    const denominator=c??(q!=null?minBill:null);
    const cap=denominator>0?saving/denominator:null;
    return {part,saving,cap,shortfall:cap===null?null:Math.max(0,denominator*.1-saving),minBill,exactBill:c!=null};
 }
 function parse(table,dates,pairs,iso){
    if(!Array.isArray(table)||table.length<2)throw Error('没有读到表格内容');
    const hdr=table[0].map(x=>String(x).trim());
    const type=Object.keys(headers).find(t=>headers[t].every(x=>hdr.includes(x)));
    if(!type)throw Error('请使用时段电量、累计读数或现场 15 分钟记录表头');
    if(headers[type].some(x=>hdr.indexOf(x)!==hdr.lastIndexOf(x)))throw Error('表头重复');
    const times=slots(type,pairs),ids=headers[type].map(x=>hdr.indexOf(x)),entries=new Map(),meters=new Set(),seen=new Set();
    const from=baseDay(dates);
    for(const [n,row] of table.slice(1).entries()){
      const data=ids.map(i=>String(row[i]??'').trim());
      if(data.every(v=>!v))continue;
      const t=(Date.parse(iso(data[0]))-from)/3600000;
      if(!Number.isFinite(t)||!Number.isInteger(t*(type==='quarter'?4:1)))throw Error('第 '+(n+2)+' 行时间没有对齐');
      if(seen.has(t))throw Error('同一时刻出现多次，请勿重复填报');
      seen.add(t);
      if(type==='quarter'){
         if((Date.parse(iso(data[1]))-from)/3600000!==t+.25)throw Error('起止时间应正好相差 15 分钟');
         if(data[3]&&!data[2])throw Error('已填电量的区间须有回路编号');
         if(data[2])meters.add(data[2]);
         if(meters.size>1)throw Error('检测到不同回路的记录，请分开导入');
      }
      if(times.includes(t)){
         const value=read(data.at(-1));
         if(value!==null)entries.set(t,value);
      }
    }
    if(!entries.size)throw Error('没有匹配本清单的电量，请核对时间或补齐电表读数');
    const mapped=normalize(type,pairs,entries);
    return {type,entries,...mapped};
 }
 return {stamp,headers,slots,normalize,parse,bill,inverse,read};
})();
if(typeof module!=='undefined')module.exports=Partial;
// An audit of alternative choices. Identical choices cancel exactly before metering.
const Disagreement=(()=>{
 const selected=rows=>{
    const simple=new Map(rows.filter(r=>r.method==='historical').map(r=>[r.start,r]));
    const out=[];
    for(const knn of rows.filter(r=>r.method==='neighbors_weighted_stop')){
       const rule=simple.get(knn.start);
       if(!rule||knn.j!==rule.j)throw Error('两种方法的核表范围不一致');
       if(knn.i===rule.i)continue;
       out.push({i:knn.i,j:knn.j,arm:'near'},{i:rule.i,j:rule.j,arm:'mean'});
    }
    return out.sort((a,b)=>a.i-b.i);
 };
 const compare=(pairs,price,energy)=>{
    const sums={near:0,mean:0},groups=new Map();
    if(!pairs.length||pairs.length!==energy.length||new Set(pairs.map(v=>v.i)).size!==pairs.length)throw Error('请核对分歧时段');
    for(const [k,r] of pairs.entries()){
       if(!Object.hasOwn(sums,r.arm)||!Number.isFinite(energy[k])||energy[k]<0)throw Error('分歧时段电量未填齐');
       const v=energy[k]*(price[r.i%24]-price[r.j%24]);
       if(!Number.isFinite(v)||v<0)throw Error('时段价差无效');
       if(!groups.has(r.j))groups.set(r.j,{});
       const g=groups.get(r.j);
       if(Object.hasOwn(g,r.arm))throw Error('同一组有重复记录');
       sums[r.arm]+=v;g[r.arm]=v;
    }
    const delta=[...groups.values()].map(g=>g.near-g.mean);
    if(!delta.every(Number.isFinite))throw Error('同一谷段缺少另一种方法的记录');
    const diff=sums.near-sums.mean;
    return {...sums,diff,wins:delta.filter(x=>x>1e-7).length,losses:delta.filter(x=>x< -1e-7).length,
       lower:diff-Math.max(...delta),upper:diff-Math.min(...delta),n:delta.length};
 };
 return {selected,compare};
})();
if(typeof module!=='undefined')module.exports.Disagreement=Disagreement;
