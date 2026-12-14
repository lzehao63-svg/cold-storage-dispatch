/* Inverse load shifting problem. All variables are one-hour blocks in kWh.
   No kW values or controller actions are inferred from measured temperatures. */
'use strict';
const Flex=(()=>{
 const horizons=[1,2,3,4,5,6,7,8,9,10,11,12];
 const day=i=>Math.floor(i/24);
 const fields=['原时段开始时间','提前至','原小时可减上限(度)','提前小时可增上限(度)','每少用1度需补入(度)'];
 const bothFields=['原时段开始时间','转至','原小时可减上限(度)','接收小时可增上限(度)','每少用1度需补入(度)','方向'];
 const fieldsFor=c=>c.both?bothFields:fields;
 const direction=a=>a.i>a.j?'提前':'延后';
 const text=(dates,i)=>dates[day(i)]+' '+String(i%24).padStart(2,'0')+':00';
 function links({src,price,wide,both,dates,forward},h){
   if(forward){
     // Only the first hour of the next valley is eligible. No pairs from future temperature deltas.
     return forward.filter(a=>a.j>a.i&&a.j-a.i<=h&&a.j<dates.length*24&&price[a.i%24]>price[a.j%24])
       .map(({i,j})=>({i,j,r:1}));
   }
   const list=[],lo=Math.min(...price);
   if(both){
     const end=24*dates.length;
     for(const i of src){
       // Absolute hour indices keep the same receiving-hour limit across midnight.
       if(i<0||i>=end-1||price[i%24]<=lo)continue;
       for(let gap=1;gap<=h;gap++){
         for(const j of [i-gap,i+gap])if(j>=0&&j<end&&price[j%24]===lo)list.push({i,j,r:1});
       }
     }
     return list;
   }
   for(const i of src)for(let j=i-1;j>=Math.max(i-h,24*day(i));j--)
     if((wide?price[j%24]===lo:j%24<18)&&price[i%24]>price[j%24])list.push({i,j,r:1});
   return list;
 }
 // A single record per source is displayed for inspection only. The LP
 // uses every allowed combination and never sums the inspection list.
 function nearest(c,h){
   const best=new Map();
   for(const a of links(c,h)){
     const prior=best.get(a.i);
     if(!prior){best.set(a.i,a);continue}
     const diff=c.price[a.j%24]-c.price[prior.j%24];
     const gap=Math.abs(a.i-a.j)-Math.abs(prior.i-prior.j);
     if(diff<0||(!diff&&(gap<0||(!gap&&a.j<prior.j))))best.set(a.i,a);
   }
   return [...best.values()];
 }
 function parse(rows,c,h){
   const head=rows[0]||[],cols=fieldsFor(c).map(k=>head.indexOf(k));
   if(cols.some(i=>i===-1))throw Error('请使用现场核定表原表头');
   const allowed=new Map(links(c,h).map(a=>[[a.i,a.j].map(i=>text(c.dates,i)).join('|'),a]));
   const caps={},seen=new Set(),ok=[];
   const date=x=>String(x).trim().replace(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):00(?::00)?$/,(_,y,m,d,k)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')+' '+k.padStart(2,'0')+':00');
   for(const [index,row] of rows.entries()){
     if(!index)continue;
     const [a,b,...v]=cols.slice(0,5).map(j=>String(row[j]??'').trim());
     if(v.every(s=>!s))continue;
     const key=[date(a),date(b)].join('|'),pair=allowed.get(key);
     const err=m=>{throw Error('核定表第 '+(index+1)+' 行'+m)};
     if(!pair||seen.has(key))err('时段重复或不在所选范围，请按当前条件重新下载');
     if(c.both&&String(row[cols[5]]??'').trim()!==direction(pair))err('方向与时段日期不一致');
     if(v.some(x=>!/^\d+(?:\.\d+)?$/.test(x)||Number(x)>1e8)||+v[2]<=0)err('请填齐两项非负上限和正的补冷系数');
     const {i,j}=pair;
     for(const [t,n]of [[i,+v[0]],[j,+v[1]]]){
       if(caps[t]!=null&&caps[t]!==n)err('同一小时的上限不一致');
       caps[t]=n;
     }
     if(c.meter&&caps[i]>c.meter[i]+1e-5)err('可减少量超过该小时电量');
     seen.add(key);ok.push({...pair,r:+v[2]});
   }
   if(!ok.length)throw Error('尚未填写核定数据。仅在现场已确认的时段填入三项数值，其他行留空。');
   return {caps,pairs:ok};
 }
 const sum=a=>a.reduce((u,v)=>u+v,0);
 function solve(H,c,h,approved){
   const {q,cost,price,volumes,meter,band}=c,lo=Math.min(...price),hi=Math.max(...price);
   const known=cost!=null,limit=approved!=null;
   const available=q;
   const target=.1*(cost??lo*q);
   const all=approved?.pairs??links(c,h);
   const rate=a=>price[a.i%24], gain=a=>rate(a)-price[a.j%24]*a.r;
   const weight=a=>gain(a)-(known?0:.1*(rate(a)-lo));
   const eligible=new Set(all.filter(a=>price[a.j%24]===lo).map(a=>a.i)).size;
   const none={h,k:null,eligible,n:all.length};
   if(limit&&!known)throw Error('核定排程需填写同期电费或导入分时电量');
   if(!known&&!(lo>0))throw Error('最低单价为零时需填入对应的电量电费');
   const pairs=all.filter(a=>weight(a)>1e-10);
   if(!pairs.length||available<=0)return limit?{...none,saving:0,moves:[],cost}:none;
   const num=x=>Number(x.toFixed(10)).toString();
   const terms=x=>x.join(' + ');
   const groups=new Map();
   const add=(t,x)=>{if(!groups.has(t))groups.set(t,[]);groups.get(t).push(x)};
   const vars=pairs.map(({i,j,r},k)=>{const x='x'+k;add(i,x);add(j,num(r)+' '+x);return x});
   const obj=terms(pairs.map((a,k)=>num(weight(a))+' '+vars[k]));
   const lines=[limit?'Maximize':'Minimize',limit?' value: '+obj:' peak: k','Subject To'];
   if(!limit)lines.push(' goal: '+obj+' >= '+num(target));
   lines.push(' volume: '+terms(vars)+' <= '+num(available));
   const source=new Set(pairs.map(a=>a.i));
   const aggregate=(tag,coefs,upper)=>{
      const left=terms(coefs.map((x,i)=>x>1e-12?num(x)+' '+vars[i]:null).filter(Boolean));
      if(left)lines.push(' '+tag+': '+left+' <= '+num(Math.max(0,upper)));
   };
   if(known){
     aggregate('premium',pairs.map(a=>rate(a)-lo),cost-lo*q);
     aggregate('discount',pairs.map(a=>hi-rate(a)),hi*q-cost);
   }
   if(volumes)volumes.forEach((n,i)=>aggregate('g'+i,pairs.map(a=>+(band[a.i%24]===i)),n));
   const segments=c.blocks?.filter(b=>[...source].some(i=>i>=b.a&&i<b.b))??[];
   for(const b of segments){
     const left=[];
     for(let i=b.a;i<b.b;i++)if(source.has(i))left.push(...groups.get(i));
     if(left.length)lines.push(' b'+b.a+': '+terms(left)+' <= '+num(b.e));
   }
   for(const [t,x]of groups){
     const row=terms(x);
     if(limit)lines.push(' a'+t+': '+row+' <= '+num(approved.caps[t]));
     else lines.push(' u'+t+': '+row+' - k <= 0');
     if(meter&&source.has(t))lines.push(' e'+t+': '+row+' <= '+num(meter[t]));
   }
   lines.push('End');
   const lp=H.solve(lines.join('\n'),{output_flag:false,time_limit:3,primal_feasibility_tolerance:1e-8});
   if(lp.Status==='Infeasible'&&!limit)return none;
   if(lp.Status!=='Optimal')throw Error('尚未求得最优解，请检查核定表与电价');
   const v=vars.map(x=>lp.Columns[x].Primal),k=limit?null:lp.Columns.k.Primal;
   const use={};const moves=[];
   for(const [l,a]of pairs.entries()){
     const {i,j,r}=a,e=v[l];
     if(!Number.isFinite(e)||e< -1e-7)throw Error('分配量校验失败');
     use[i]=(use[i]??0)+e;use[j]=(use[j]??0)+e*r;
     if(limit&&e>1e-8)moves.push({i,j,take:e,add:e*r,saving:e*gain(a)});
   }
   const tol=.00001;
   for(const [t,n] of Object.entries(use)){
     if(n>(limit?approved.caps[t]:k)+tol||meter&&source.has(+t)&&n>meter[t]+tol)throw Error('小时上限校验失败');
   }
   if(segments.some(b=>sum([...source].filter(i=>i>=b.a&&i<b.b).map(i=>use[i]))>b.e+tol))throw Error('抄表分段电量复核未通过');
   if(sum(v)>available+tol)throw Error('转移电量超过原账单的电量上限');
   const saving=sum(pairs.map((a,l)=>gain(a)*v[l]));
   const premium=sum(pairs.map((a,l)=>(rate(a)-lo)*v[l]));
   if(known&&(lo*q+premium>cost+.0051||hi*q-sum(pairs.map((a,l)=>(hi-rate(a))*v[l]))<cost-.0051))throw Error('均价复核未通过');
   if(volumes&&volumes.some((n,i)=>sum(pairs.map((a,j)=>band[a.i%24]===i?v[j]:0))>n+tol))throw Error('分档容量复核未通过');
   if(!limit){
     if(!Number.isFinite(k)||k<=0||saving+tol<.1*(cost??(lo*q+premium)))throw Error('目标复核未通过');
     return {...none,k};
   }
   if(Math.abs(lp.ObjectiveValue-saving)>tol||saving>cost+tol)throw Error('费用复核未通过');
   return {...none,saving,cost,moves};
 }
 return {solve,parse,horizons,links,nearest,text,fields,fieldsFor,direction};
})();
if(typeof module!=='undefined')module.exports=Flex;
