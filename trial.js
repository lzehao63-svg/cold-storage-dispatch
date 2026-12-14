/* Retrospective bill comparison. No constructed load curves or missing-hour imputation. */
'use strict';
const Trial=(()=>{
 const names=['谷','平','高峰','尖峰'],columns=['原方式首日','调整首日','运行天数','跟踪天数','计量与工况可比','温湿度合格','设备与作业正常','已计入全部补冷'];
 const day=86400000;
 const sum=a=>a.reduce((u,v)=>u+v,0);
 const vector=()=>[0,0,0,0];
 const add=(a,b)=>a.map((v,i)=>v+b[i]);
 function verify(a,label){
   if(!Array.isArray(a)||a.length!==4||a.some(v=>!Number.isFinite(v)||v<0||v>1e11))throw Error('请填齐'+label+'，数值须为非负数');
 }
 function compare(p,base,test){
   verify(p,'四档单价');verify(base,'原方式用电量');verify(test,'调整后用电量');
   if(p.some(x=>x>100))throw Error('请核对电价单位，按元/度填写');
   const cost=v=>sum(v.map((x,i)=>x*p[i]));
   const b=cost(base),a=cost(test),q0=sum(base),q1=sum(test);
   if(!(b>0&&q1>0))throw Error('原电费和调整后的总电量须大于零，请核对电表');
   const byBand=p.map((x,i)=>x*(base[i]-test[i]));
   const saved=b-a,ratio=saved/b,gap=.1*b-saved;
   const volume=(q0-q1)*b/q0,structure=q1*(b/q0-a/q1);
   const eps=Math.max(1,b,a)*1e-12;
   if(Math.abs(sum(byBand)-saved)>eps||Math.abs(volume+structure-saved)>eps)throw Error('费用分解复核失败');
   return {base,test,p,b,a,q0,q1,byBand,ratio,saved,gap,pass:gap<=eps,volume,structure,
    less:sum(byBand.filter(x=>x>0)),extra:Math.abs(sum(byBand.filter(x=>x<0)))};
 }
 function date(s){
   const g=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(s).trim());
   if(!g)throw Error('日期请填为年-月-日');
   const n=Date.UTC(+g[1],+g[2]-1,+g[3]),d=new Date(n);
   if(d.getUTCFullYear()!==+g[1]||d.getUTCMonth()+1!==+g[2]||d.getUTCDate()!==+g[3])throw Error('填入的日期不存在');
   return n;
 }
 const stamp=n=>new Date(n).toISOString().slice(0,10);
 function daily(info,band){
   if(!info)throw Error('请导入累计读数、15 分钟或逐小时电量');
   const {start,hours,blocks,hourly}=info;
   if(!Number.isInteger(hours)||hours%24||hours<48||hours>24*366)throw Error('电表记录需覆盖 2 至 366 个完整日');
   const t0=date(start),days=new Map(),seen=new Set();
   const chunks=blocks||hourly.map((e,a)=>({a,b:a+1,e}));
   for(const {a,b,e}of chunks){
     if(!Number.isInteger(a)||!Number.isInteger(b)||!(a>=0&&b>a&&b<=hours)||!Number.isFinite(e)||e<0||Math.floor(a/24)!==Math.floor((b-1)/24))throw Error('电量区间或读数无效');
     const dt=stamp(t0+day*Math.floor(a/24)),tariff=band[a%24];
     for(let i=a;i<b;i++){
       if(seen.has(i)||band[i%24]!==tariff)throw Error('区间重复或跨越电价边界');
       seen.add(i);
     }
     if(!days.has(dt))days.set(dt,vector());
     days.get(dt)[tariff]+=e;
   }
   if(seen.size!==hours)throw Error('缺少电表记录，无法核对完整日');
   return days;
 }
 function parsePairs(rows){
   const idx=columns.map(x=>(rows[0]||[]).indexOf(x));
   if(idx.includes(-1)||idx.some(i=>rows[0].filter(s=>s===rows[0][i]).length!==1))throw Error('请使用原始对照表表头');
   const items=[];
   for(const [index,row]of rows.entries()){
     if(!index)continue;
     const [a,b,m,n,...flags]=idx.map(i=>String(row[i]??'').trim());
     if(![a,b,m,n,...flags].some(Boolean))continue;
     const err=why=>{throw Error('对照表第 '+(index+1)+' 行'+why)};
     if(!a||!b||!/^\d+$/.test(m)||!/^\d+$/.test(n)||+m<1||+m + +n>183)err('请填写两组首日、正整数运行天数和非负整数跟踪天数');
     if(flags.some(f=>!['','是','否'].includes(f)))err('状态只填“是”“否”或留空');
     items.push({a:date(a),b:date(b),m:+m,n:+n,flags});
   }
   if(!items.length)throw Error('对照表还没有填写两种运行方式的日期');
   return items;
 }
 function paired(p,days,items){
   if(!items.length)throw Error('请先确定对照日期');
   const used=new Set(),diff=(a,b)=>sum(a.map((x,i)=>(x-b[i])*p[i]));
   let base=vector(),test=vector(),run=0,follow=0;
   const rows=items.map(({a,b,m,n,flags})=>{
     const collect=t=>{
       let work=vector(),after=vector();
       for(let i=0;i<m+n;i++){
         const dt=stamp(t+i*day);
         if(used.has(dt))throw Error(dt+' 在对照或跟踪期内重复使用');
         if(!days.has(dt))throw Error('电表缺少 '+dt+' 的记录，未计算本批结果');
         const values=days.get(dt);verify(values,'电表读数');
         if(sum(values)===0)throw Error(dt+' 全天电量为零，请核对停运情况与抄表范围');
         used.add(dt);
         if(i<m)work=add(work,values);else after=add(after,values);
       }
       return {work,after,total:add(work,after)};
     };
     const old=collect(a),next=collect(b);
     const r=compare(p,old.total,next.total),op=diff(old.work,next.work),tail=diff(old.after,next.after);
     base=add(base,r.base);test=add(test,r.test);run+=op;follow+=tail;
     return {...r,op,tail,m,n,flags,old:stamp(a),next:stamp(b)};
   });
   const result=compare(p,base,test);
   if(Math.abs(result.saved-run-follow)>Math.max(1,result.b,result.a)*1e-10)throw Error('两段电费核对失败');
   const leave=rows.length>1?rows.map(r=>(result.saved-r.saved)/(result.b-r.b)):[];
   const bad=rows.filter(r=>r.flags.includes('否')).length,pending=rows.filter(r=>r.flags.includes('')).length;
   return {...result,rows,run,follow,bad,pending,leave,used:used.size,unused:days.size-used.size,
      perArm:used.size/2,eligible:!bad&&!pending};
 }
 return {names,columns,compare,daily,parsePairs,paired,stamp};
})();
if(typeof module!=='undefined')module.exports=Trial;
