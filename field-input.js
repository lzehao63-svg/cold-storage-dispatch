'use strict';
const Logs=(()=>{
 const iso=(text)=>{
   const s=String(text).trim(),matches=s.match(/^(\d{4})[年./-](\d{1,2})[月./-](\d{1,2})日?(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
   if(matches){
     const [,y,m,d,h='0',mi='0',sec='0']=matches;
     if(+h>23||+mi>59||+sec>59)throw Error("抄表时刻超出范围");
     const stamp=new Date(Date.UTC(+y,m-1,+d,+h,+mi,+sec));
     if(stamp.getUTCFullYear()!==+y||stamp.getUTCMonth()+1!==+m||stamp.getUTCDate()!==+d)throw Error('日期无效，请使用年-月-日');
     return stamp.toISOString();
   }
   if(/^\d+(\.\d+)?$/.test(s)&&Number(s)>20000&&Number(s)<90000)return new Date(Date.UTC(1899,11,30)+Math.round(Number(s)*86400)*1000).toISOString();
   throw Error('日期无效，请使用年-月-日');
 };
 const numeric=(x,label)=>{
   if(x==null||String(x).trim()===''||!Number.isFinite(Number(x)))throw Error(label+'需要有效数字');
   return Number(x);
 };
 function clean(rows){return rows.filter(r=>r.some(v=>String(v??'').trim())).map(r=>r.map(v=>String(v??'').trim()))}
 function sheets(bytes){
   const decode=new TextDecoder('utf-8',{fatal:true}),parser=new DOMParser();
   let total=0;
   const entries=fflate.unzipSync(bytes,{filter:f=>{
     if(!/^xl\/(?:sharedStrings|workbook|worksheets\/sheet\d+)\.xml$/.test(f.name))return false;
     total+=f.originalSize;if(total>16e6)throw Error('工作簿解压后太大，请仅选择需要的工作表');
     return true;
   }});
   function parse(buf){
     const xml=decode.decode(buf);
     if(xml.includes('<!DOCTYPE'))throw Error('不支持此工作簿的 XML 类型');
     const doc=parser.parseFromString(xml,'application/xml');
     if(doc.querySelector('parsererror'))throw Error('工作簿格式异常');
     return doc;
   }
   if(entries['xl/workbook.xml']&&['1','true'].includes(parse(entries['xl/workbook.xml']).querySelector('workbookPr')?.getAttribute('date1904')))throw Error('请将工作簿改用 1900 日期系统或导入 CSV');
   const texts=entries['xl/sharedStrings.xml']?[...parse(entries['xl/sharedStrings.xml']).getElementsByTagNameNS('*','si')].map(x=>x.textContent):[];
   const result=[];
   for(const [name,value] of Object.entries(entries)){
     if(!name.includes('/worksheets/'))continue;
     const rows=[];
     for(const r of parse(value).getElementsByTagNameNS('*','row')){
       const row=[];
       for(const cell of r.getElementsByTagNameNS('*','c')){
         const address=cell.getAttribute('r')||'';
         let col=0;for(const ch of address.match(/^[A-Z]+/)?.[0]||'')col=col*26+ch.charCodeAt(0)-64;
         if(!col||col>100)continue;
         const type=cell.getAttribute('t');
         const v=cell.getElementsByTagNameNS('*','v')[0]?.textContent??'';
         row[col-1]=type==='s'?texts[Number(v)]:type==='inlineStr'?cell.getElementsByTagNameNS('*','is')[0]?.textContent:v;
       }
       rows.push(Array.from(row,x=>x??''));
     }
     if(rows.length)result.push(clean(rows));
   }
   return result;
 }
 const template=['时段开始','制冷电量(度)'];
 const monthly=['制冷电量(度)','电量电费(元)','谷单价','平单价','高峰单价','尖峰单价'];
 const four=['电价档位','单价(元/度)','制冷电量(度)'];
 const roomHeader=['时间',...[1,2,3,4].map(k=>k+'#库房温度'),...[1,2,3,4].map(k=>k+'#回风温度'),'回风均温'];
 const unit=(x,label)=>{const n=numeric(x,label);if(n<0||n>1e10)throw Error(label+'应为非负数');return n};
 function series(rows,steps,what){
    rows.sort((a,b)=>a[0]-b[0]);
    if(rows.length%steps||rows[0][0]%86400000)throw Error(what+'需从零点开始，按完整日提供');
    const width=86400000/steps;
    if(rows.some(([t],i)=>t!==rows[0][0]+i*width))throw Error(what+'存在缺失、重复或采样间隔不一致，请先核对时间戳');
 }
 const day=d=>new Date(d).toISOString().slice(0,10);
 async function read(files,band){
    if(!files.length||files.length>4)throw Error('单次可选择 1 至 4 份工作簿或 CSV');
    const found=new Set(),log={},temps=[],meters=[],counters=[];let bill=null,byBand=null;
    for(const f of files){
       if(f.size>5e6)throw Error('单个文件不能超过 5 MB');
       let grids;
       if(/\.xlsx$/i.test(f.name))grids=sheets(new Uint8Array(await f.arrayBuffer()));
       else if(/\.csv$/i.test(f.name)){
         const raw=Papa.parse(await f.text(),{skipEmptyLines:'greedy'});
         if(raw.errors.some(e=>e.type==='Quotes'))throw Error('请核对 CSV 引号');
         grids=[clean(raw.data)]
       }else throw Error('支持 Excel 工作簿和 UTF-8 CSV');
       let ok=false;
       for(const table of grids){
          if(table.length<2)continue;
          const hdr=table[0],col=x=>hdr.indexOf(x),ids=roomHeader.slice(1).map(col);
          const type=ids.every(i=>i>=0)?'temp':col('入库时间')>=0&&col('数量')>=0?'incoming':col('出库时间')>=0&&col('出库数量(件装量)')>=0?'outgoing':CounterLog.head.every(x=>col(x)>=0)?'counter':template.every(x=>col(x)>=0)?'meter':four.every(x=>col(x)>=0)?'bands':monthly.slice(0,2).every(x=>col(x)>=0)?'month':'';
          if(!type)continue;
          if(found.has(type))throw Error('同一类数据只需提供一份');
          ok=true;found.add(type);
          if(type==='month'){
             if(table.length!==2)throw Error('月账单一次导入一个月');
             const cols=monthly.slice(2).map(col);
             if(cols.some(x=>x>=0)&&cols.some(x=>x<0))throw Error('请提供完整四档电价，或只保留电量和费用两列');
             const row=table[1];
             bill={q:unit(row[col(monthly[0])],'制冷电量'),c:unit(row[col(monthly[1])],'电量电费'),p:cols[0]===-1?null:cols.map(i=>unit(row[i],'单价'))};
             if(bill.p)Thermal.month(bill.p,bill.q,bill.c);continue
          }
          if(type==='bands'){
             const lines=table.slice(1),list=Field.names.map(n=>lines.filter(v=>v[col(four[0])]===n));
             if(lines.length!==4||list.some(v=>v.length!==1))throw Error('尖峰、高峰、平、谷各需一行');
             byBand={p:list.map(v=>unit(v[0][col(four[1])],'电价')),e:list.map(v=>unit(v[0][col(four[2])],'电量'))};
             Field.assess(byBand.p,byBand.e);continue;
          }
          for(const [idx,r] of table.slice(1).entries()){
             const label='第 '+(idx+2)+' 行';
             if(type==='temp'){
                const x=ids.map(i=>Number(numeric(r[i],label+'温度').toFixed(3)));
                if(x.some(v=>v>100||v< -100))throw Error(label+'温度异常');
                temps.push([Date.parse(iso(r[0])),x]);
             }else if(type==='counter'){
                const [when,value]=CounterLog.head.map(k=>r[col(k)]);
                if(!value&&iso(when).endsWith('T17:00:00.000Z'))continue;
                counters.push([Date.parse(iso(when)),unit(value,label+'累计读数')]);
             }else if(type==='meter'){
                meters.push([Date.parse(iso(r[col(template[0])])),unit(r[col(template[1])],label+'制冷电量')])
             }else{
                const inbound=type==='incoming', d=iso(r[col(inbound?'入库时间':'出库时间')]).slice(0,10);
                const boxes=unit(r[col(inbound?'数量':'出库数量(件装量)')],label+'箱数');
                if(!Number.isInteger(boxes)||col('计量单位')>=0&&r[col('计量单位')]!=='箱')throw Error(label+'须以整箱为单位');
                const row=log[d]??={};row[type]=(row[type]??0)+boxes;
             }
          }
       }
       if(!ok)throw Error('未识别出工作表。请使用原始表头或下载输入模板');
    }
    if([meters.length,byBand,bill,counters.length].filter(Boolean).length>1)throw Error('月账单、分时明细与四档汇总请分开导入');
    const ret={bill};
    if(temps.length){
       series(temps,24,'整点温度');
       const values=temps.map(r=>r[1]);
       ret.days=temps.filter((r,i)=>i%24===0).map(r=>day(r[0]));ret.values=values;
       ret.pred=Field.forecast(values);ret.log=log;
       if(Object.keys(log).some(d=>!ret.days.includes(d)))throw Error('出入库日期超出库温记录范围，请选择同一期间');
    }else if(Object.keys(log).length)throw Error('请把库温表和出入库表同时选中，按相同日期对齐');
    if(counters.length)Object.assign(ret,CounterLog.convert(counters,band));
    if(meters.length){
       meters.sort((a,b)=>a[0]-b[0]);const interval=meters[1]?.[0]-meters[0][0];
       if(![900000,3600000].includes(interval))throw Error('电量需按 15 分钟或 1 小时提供，填写每段用电量');
       series(meters,86400000/interval,'制冷电量');
       const buckets=[0,0,0,0];
       for(const [ts,n]of meters)buckets[band(new Date(ts).getUTCHours())]+=n;
       if(!buckets.some(v=>v>0))throw Error('总电量须大于零');
       ret.volumes=buckets;
       const hourly=Array(meters.length*interval/3600000).fill(0);
       for(const [t,e]of meters)hourly[Math.floor((t-meters[0][0])/3600000)]+=e;
       ret.meterInfo={start:day(meters[0][0]),hours:hourly.length,hourly};
       ret.period=day(meters[0][0])+' 至 '+day(meters.at(-1)[0])+' · '+meters.length+' 段';
    }
    if(byBand){ret.volumes=byBand.e;ret.p=byBand.p;ret.period='四档汇总'}
    return ret;
 }
 return {template,four,monthly,roomHeader,read,iso,sheets};
})();
