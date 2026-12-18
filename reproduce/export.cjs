'use strict';
const fs=require('node:fs'),P=require('node:path'),assert=require('node:assert/strict');
const [obs,out]=process.argv.slice(2),pack=JSON.parse(fs.readFileSync(obs,'utf8').split('=',2)[1].split(';')[0]);
const stamp=i=>'2026-07-'+String(Math.floor(i/24)+1).padStart(2,0)+' '+String(i%24).padStart(2,'0')+':00',rate=i=>pack.tariff.find(t=>t[1]<=i%24&&i%24<t[2])[3],f=n=>n.toFixed(9);
const hours=['条件,时刻,原实测均温℃,调后推算均温℃,高于历史上界,低于历史下界,单价元每度,原推算电量kWh,调后推算电量kWh,原推算费用元,调后推算费用元,费用差额元'];
const moves=['条件,降温段起点,转出小时,转入小时,偏移小时,原价元每度,目标价元每度,转移量kWh,费用差额元'];
const daily=['条件,原用电日,有价差笔数,低价转移量kWh,调前费用元,按来源日归集调后费用元,价差收益元,调后均温超出历史范围的整点数'];
const summary=['条件,均温下限℃,均温上限℃,整月用电kWh,调前费用元,调后费用元,价差收益元,节费上限百分数,距10%缺口元_负值为余量,超出历史上界整点数,超出历史下界整点数'];
for(const [file,label]of [['unconstrained','仅错峰'],['historical-maximum','限制最高均温'],['historical-envelope','限制均温上下限']]){
 const {result:r,avg,temp,estimate:e}=JSON.parse(fs.readFileSync(P.join(out,file+'.json'),'utf8')),t=e.trace,lo=Math.min(...avg),hi=Math.max(...avg);
 const days=Array.from({length:31},()=>({n:0,q:0,b:0,g:0,over:0}));
 for(let i=0;i<744;i++){
  const b=rate(i)*t.original[i],a=rate(i)*t.scheduled[i],over=+(temp[i]>hi+1e-6),under=+(temp[i]<lo-1e-6),day=days[Math.floor(i/24)];
  day.b+=b;day.over+=over+under;
  hours.push([label,stamp(i),avg[i].toFixed(3),temp[i].toFixed(6),over,under,rate(i),f(t.original[i]),f(t.scheduled[i]),f(b),f(a),f(b-a)].join(','))
 }
 for(const [s,i,j,q] of t.moves){
  const g=(rate(i)-rate(j))*q,day=days[Math.floor(i/24)];
  if(g>0){day.n++;day.g+=g;day.q+=q}
  moves.push([label,stamp(s),stamp(i),stamp(j),j-i,rate(i),rate(j),f(q),f(g)].join(','))
 }
 days.forEach((x,i)=>daily.push([label,stamp(i*24).slice(0,10),x.n,f(x.q),f(x.b),f(x.b-x.g),f(x.g),x.over].join(',')));
 assert(Math.abs(days.reduce((tot,x)=>tot+x.g,0)-r.saving)<1e-5);
 assert.equal(days.reduce((tot,x)=>tot+x.over,0),r.above+r.below);
 summary.push([label,r.lower,r.upper,f(e.kwh),f(r.before),f(r.after),f(r.saving),f(r.rate),f(r.before*.1-r.saving),r.above,r.below].join(','));
}
for(const [file,rows] of [['三组结果汇总',summary],['逐时温度与电费',hours],['每日节费',daily],['逐笔调整',moves]])fs.writeFileSync(P.join(out,file+'.csv'),'\ufeff'+rows.join('\r\n')+'\r\n');
