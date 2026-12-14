'use strict';
const ColdInputs=(()=>{
 const header=['日期','小时','原开机分钟','固定用电量(度)','电价档位','元/度','化霜锁定'];
 const params={initial:'起始库温',lower:'温度下限',upper:'温度上限',kw:'制冷功率kW',adjust:'每小时可调分钟',cooling:'每10分钟额外降温',outside:'室外均温',humidity:'相对湿度',incoming:'入库箱数',outgoing:'出库箱数',begin:'作业开始时',finish:'作业结束时'};
 const full=[...header,...Object.values(params)];
 function toRows(c){
   return [full,...c.rows.map(r=>[c.date,r.h,r.minutes,r.fixed,Cooling.rates[r.band],c.prices[r.band],+r.lock,...Object.keys(params).map(k=>c[k])])];
 }
 const iso=(text)=>{
   const s=String(text).trim(),matches=s.match(/^(\d{4})[年./-](\d{1,2})[月./-](\d{1,2})日?(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
   if(matches){
     const [,y,m,d,h='0',mi='0',sec='0']=matches;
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
 function fromRows(grid,base){
   const hdr=grid[0], lines=grid.slice(1);
   const legacy=hdr.join('|')==='日期|小时|制冷电量_kWh|等效运行分钟|化霜锁定';
   if(hdr.join('|')!==full.join('|')&&!legacy&&hdr.join('|')!==header.join('|'))throw Error('列名不匹配，请用“导出输入”获取可编辑模板。');
   if(lines.length!==24)throw Error('需要同一天的 24 行逐时输入');
   const cfg=structuredClone(base);const bands=new Map();
   cfg.date=iso(lines[0][0]).slice(0,10);
   cfg.rows=lines.map((r,i)=>{
     const msg='第 '+(i+2)+' 行';
     if(iso(r[0]).slice(0,10)!==cfg.date)throw Error('一次只计算一天，请检查日期');
     const h=numeric(r[1],msg+'小时');
     if(!Number.isInteger(h)||h<0||h>23)throw Error(msg+'小时应为 0 至 23');
     const lock=numeric(r[legacy?4:6],msg+'化霜锁定');
     if(lock!==0&&lock!==1)throw Error(msg+'化霜锁定只能填 0 或 1');
     if(legacy){
       const minutes=numeric(r[3],msg+'原运行时间'),fixed=numeric(r[2],msg+'制冷电量')-minutes*cfg.kw/60;
       if(fixed<-.001)throw Error(msg+'总电量低于开机电量，请核对制冷功率');
       return {h,minutes,fixed:Math.max(0,+fixed.toFixed(4)),band:base.rows[h].band,lock:!!lock};
     }
     const band=Cooling.rates.indexOf(String(r[4]).trim()),price=numeric(r[5],msg+'电价');
     if(band<0)throw Error(msg+'电价档位请填写谷、平、高峰或尖峰');
     if(bands.has(band)&&bands.get(band)!==price)throw Error(msg+'同一档位的电价不一致');
     bands.set(band,price);cfg.prices[band]=price;
     if(hdr.length===full.length)Object.keys(params).forEach((k,ix)=>{
       const n=numeric(r[7+ix],msg+params[k]);if(i&&n!==cfg[k])throw Error(params[k]+'应全天一致');cfg[k]=n;
     });
     return {h,minutes:numeric(r[2],msg+'原开机分钟'),fixed:numeric(r[3],msg+'固定电量'),band,lock:!!lock};
   }).sort((a,b)=>a.h-b.h);
   Cooling.validate(cfg);
   return cfg;
 }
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
 async function read(files,base){
   if(files.length>4||!files.length)throw Error('请选择 1 至 4 个文件');
   const seen=new Set(),records={},labels=[];
   let custom=null;
   for(const f of files){
     if(f.size>5e6)throw Error('单个文件请控制在 5 MB 内');
     let grids;
     if(/\.csv$/i.test(f.name)){
        const parsed=Papa.parse(await f.text(),{skipEmptyLines:'greedy'});
        if(parsed.errors.some(e=>e.type==='Quotes'))throw Error('CSV 引号不匹配');
        grids=[clean(parsed.data)];
     }else if(/\.xlsx$/i.test(f.name)){
        try{grids=sheets(new Uint8Array(await f.arrayBuffer()))}catch(e){throw Error(/[\u4e00-\u9fff]/.test(e.message)?e.message:'无法读取 Excel，请选择未加密的 .xlsx 文件');}
     }else throw Error('支持 .xlsx 与 UTF-8 CSV 文件');
     let recognized=0;
     for(const table of grids){
       if(table.length<2)continue;
       const hdr=table[0],rows=table.slice(1),col=s=>hdr.indexOf(s),ids=[1,2,3,4].map(k=>col(k+'#库房温度'));
       let key=ids.every(k=>k>=0)?'temp':col('入库时间')>=0&&col('数量')>=0?'incoming':col('出库时间')>=0&&col('出库数量(件装量)')>=0?'outgoing':hdr[0]==='日期'&&hdr[1]==='小时'?'custom':null;
       if(!key)continue;
       if(seen.has(key))throw Error('同一类型的表格请只选择一份');
       recognized++;seen.add(key);
       if(key==='custom'){custom=fromRows(table,base);continue}
       labels.push({temp:'零点库温',incoming:'入库',outgoing:'出库'}[key]);
       for(const [ix,r] of rows.entries()){
         const time=iso(r[key==='temp'?0:col(key==='incoming'?'入库时间':'出库时间')]);
         if(key==='temp'&&time.slice(11,19)!=='00:00:00')continue;
         const day=time.slice(0,10),item=records[day]??={};
         const prefix='第 '+(ix+2)+' 行';
         if(key==='temp'){
           if(item.initial!=null)throw Error(day+' 存在重复零点记录');
           item.initial=+Math.max(...ids.map(j=>numeric(r[j],prefix+'库温'))).toFixed(3);
         }else{
           const value=numeric(r[col(key==='incoming'?'数量':'出库数量(件装量)')],prefix+'箱数');
           if(col('计量单位')>=0&&r[col('计量单位')]!=='箱')throw Error(prefix+'需要把数量换算成箱');
           if(value<0||!Number.isInteger(value))throw Error(prefix+'箱数应为非负整数');
           item[key]=(item[key]??0)+value;
         }
       }
     }
     if(!recognized)throw Error('未找到库温、入库、出库或逐时模板，请检查工作表表头');
   }
   if(custom&&seen.size>1)throw Error('逐时模板请单独导入');
   if(custom)return {custom};
   if(!Object.keys(records).length)throw Error('没有识别到可用日期');
   if(seen.has('temp')&&!Object.values(records).some(x=>x.initial!=null))throw Error('温度表中缺少零点库温');
   return {records,labels};
 }
 return {read,toRows,fromRows};
})();
