'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {solve}=require('./solver.js');
const {readSource,scenarios,checkRun}=require('./verify.cjs');

function summarize(label,sol,avg,upper,lower) {
  const {estimate:e}=sol;
  assert(e?.trace,'未获得可复核的逐时结果。');
  const {original:q,scheduled:newq,moves}=e.trace;
  // Recover the physical-scale coefficients from two distinct hourly
  // temperature changes. Prefer the original July reference pair when present.
  const drops=avg.slice(1).map((t,i)=>avg[i]-t);
  const zero=drops.indexOf(0);
  const i=zero>=0?zero:0;
  const j=drops[21]!==drops[i]?21:drops.findIndex(v=>v!==drops[i]);
  assert(j>=0,'缺少两种温差，无法辨识系数。');
  const beta=(q[j]-q[i])/(drops[j]-drops[i]);
  const H=q[i]-beta*drops[i];
  assert(beta>1e-9,'反推的系数不足以计算温度。');
  const temp=[avg[0]];
  for(let k=0;k<743;k++)temp.push(temp[k]+(H-newq[k])/beta);
  const hi=Math.max(...avg),lo=Math.min(...avg);
  const result={
    label,upper,lower,beta,H,before:e.before,after:e.after,saving:e.saving,
    rate:e.saving/e.before*100,earlyOnly:e.earlierPeakRatio*100,peak:Math.max(...q),
    moves:moves.filter(x=>x[1]===21),jul1:temp.slice(21,25),
    min:Math.min(...temp),max:Math.max(...temp),
    above:temp.filter(t=>t>hi+1e-6).length,below:temp.filter(t=>t<lo-1e-6).length,
    aboveDays:new Set(temp.map((t,i)=>t>hi+1e-6?Math.floor(i/24):null).filter(x=>x!==null)).size
  };
  return {result,avg,temp,...sol};
}

async function main([input,output,...extra]) {
  assert(input&&output&&!extra.length,'用法  node replay.cjs <observations.js> <输出目录>');
  const raw=readSource(input);
  const H=await require('../highs.js')({wasmBinary:fs.readFileSync(path.join(__dirname,'../highs.wasm')),
    print:()=>{},printErr:()=>{}});
  const kwargs={temperatures:raw.temperature,tariff:raw.tariff,span:2,direction:'both',probe:'room',
    billingKwh:raw.power.slice(1,4).reduce((a,b)=>a+b,0),explain:true};
  const docs=scenarios(raw.avg).map(({label,upper,lower})=>
    summarize(label,solve(H,{...kwargs,upper,lower}),raw.avg,upper,lower));
  checkRun(raw,docs,false);
  fs.mkdirSync(output,{recursive:true});
  for(const entry of docs){
    const {label,before,after,saving,rate,above,below}=entry.result;
    fs.writeFileSync(path.join(output,label+'.json'),JSON.stringify(entry));
    console.log(label+'  '+before.toFixed(2)+' → '+after.toFixed(2)+' 元  差额 '+saving.toFixed(2)
      +' 元  上限 '+rate.toFixed(2)+'%  高于/低于历史整点均温范围 '+above+'/'+below+' 次');
  }
}
main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
