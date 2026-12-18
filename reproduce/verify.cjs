'use strict';
// This reader never executes the input script. The checker imports neither
// solver.js nor HiGHS. It recomputes prices and temperatures from the ledger.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const hours=744;
const eps=1e-6;
const sum=v=>v.reduce((a,b)=>a+b,0);
function eq(a,b,where) {
  assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=eps,where+'  '+a+' ≠ '+b);
}
function vector(a,b,where) {
  assert.equal(a.length,b.length,where+' 长度');
  for(let i=0;i<a.length;i++)eq(a[i],b[i],where+'['+i+']');
}
function readSource(input) {
  const match=/^\s*const\s+observations\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(fs.readFileSync(input,'utf8'));
  assert(match,'需要 const observations = {...} 格式的 observations.js。');
  const data=JSON.parse(match[1]);
  const {temperature:rows,power,tariff}=data;
  assert(Array.isArray(rows)&&rows.length===hours,'需要 744 行温度记录。');
  assert(rows.every(r=>Array.isArray(r)&&r.length>=8&&r.slice(0,8).every(Number.isFinite)),'每行至少八个有效探头值。');
  assert(Array.isArray(power)&&power.length>=4&&power.slice(1,4).every(q=>Number.isFinite(q)&&q>=0)
    &&sum(power.slice(1,4))>0,'请核对制冷电量。');
  const prices=[];
  for(let h=0;h<24;h++){
    const slots=tariff.filter(r=>r[1]<=h&&h<r[2]);
    assert(slots.length===1&&Number.isFinite(slots[0][3])&&slots[0][3]>0,'时段缺口、重叠或电价错误。');
    prices.push(Math.round(slots[0][3]*1e6)/1e6);
  }
  const probes=rows.map(r=>r.slice(0,8).map(t=>Math.round(t*10)));
  const avg=probes.map(r=>sum(r.slice(0,4))/40);
  const cool=probes.slice(1).map((r,h)=>[0,4].every(j=>r.slice(j,j+4).filter((t,k)=>probes[h][j+k]>t).length>=3));
  return {...data,prices,avg,cool};
}
function scenarios(avg) {
  const hi=Math.max(...avg),lo=Math.min(...avg);
  return [
    {label:'unconstrained',upper:null,lower:null},
    {label:'historical-maximum',upper:hi,lower:null},
    {label:'historical-envelope',upper:hi,lower:lo}
  ];
}
function checkOne(raw,d,limits) {
  const {avg,prices,power,cool}=raw;
  const {result:r,estimate:e,temp,candidates}=d;
  const {original:q,scheduled:s,moves}=e.trace;
  const {label,upper,lower}=limits;
  for(const key of Object.keys(limits))assert.equal(r[key],limits[key],label+' '+key);
  vector(d.avg,avg,'原始整点均温');
  for(const xs of [q,s,temp])assert.equal(xs.length,hours);
  assert(Number.isFinite(r.beta)&&r.beta>1e-9&&r.H>=-eps);
  const cost=xs=>sum(xs.map((v,i)=>v*prices[i%24]));
  const kwh=sum(power.slice(1,4));
  eq(sum(q),kwh,'原电量');eq(sum(s),kwh,'调后电量');eq(e.kwh,kwh,'分摊合计');
  eq(cost(q),e.before,'原账单');eq(cost(s),e.after,'调后账单');
  eq(e.before-e.after,e.saving,'电费差');eq(e.saving/e.before,d.ratio,'节费率');
  for(const key of ['before','after','saving'])eq(r[key],e[key],key);
  eq(r.rate,100*d.ratio,'百分比');eq(r.earlyOnly,100*e.earlierPeakRatio,'限制末小时峰值');
  eq(r.peak,Math.max(...q),'原峰值');
  assert(Math.min(...q,...s)>=-eps&&Math.max(...s)<=r.peak+eps,'电量非负且峰值不增加');
  const outgoing=Array(hours).fill(0),incoming=Array(hours).fill(0);
  const occupied=new Set(),planned=new Map(),used=new Set();
  for(const c of candidates.filter(c=>c.chosen)){
    const {a,b,chosen}=c;
    assert(c.steps.includes(chosen)&&[-2,-1,1,2].includes(chosen));
    assert(a>0&&a<b&&b<hours-1&&!cool[a-1]&&!cool[b]&&!planned.has(a));
    planned.set(a,c);
    for(let i=a;i<b;i++){
      const j=i+chosen;
      assert(cool[i]&&j>=0&&j<hours-1&&(j>=a&&j<b||!cool[j]),'调度窗口冲突');
      assert(prices[i%24]>=prices[j%24]&&!occupied.has(j),'调入时段重复或电价抬升');
      occupied.add(j);
    }
  }
  let saved=0;
  for(const [a,i,j,x]of moves){
    const c=planned.get(a);
    assert(c&&i>=a&&i<c.b&&j-i===c.chosen&&x>0,'逐笔记录与排程不符');
    outgoing[i]+=x;incoming[j]+=x;used.add(a);saved+=x*(prices[i%24]-prices[j%24]);
  }
  assert.equal(used.size,planned.size);
  eq(saved,e.saving,'逐笔价差合计');
  let carry=0;
  for(let h=0;h<hours;h++){
    assert(outgoing[h]<=q[h]+eps,'转移量超过原小时用电');
    eq(q[h]-outgoing[h]+incoming[h],s[h],'调后电量 '+h);
    if(h<hours-1)eq(q[h],r.H+r.beta*(avg[h]-avg[h+1]),'温降反推 '+h);
    eq(temp[h],avg[h]+carry/r.beta,'累计电量反推温度 '+h);
    if(upper!=null)assert(temp[h]<=upper+eps,'超过历史上限');
    if(lower!=null)assert(temp[h]>=lower-eps,'低于历史下限');
    carry+=outgoing[h]-incoming[h];
  }
  eq(carry,0,'跨时段电量结清');
  const hi=Math.max(...avg),lo=Math.min(...avg);
  eq(r.max,Math.max(...temp),'整点最高均温');eq(r.min,Math.min(...temp),'整点最低均温');
  const above=temp.map((v,i)=>v>hi+eps?i:-1).filter(i=>i>=0);
  assert.equal(r.above,above.length);
  assert.equal(r.below,temp.filter(v=>v<lo-eps).length);
  assert.equal(r.aboveDays,new Set(above.map(i=>Math.floor(i/24))).size);
  vector(r.jul1,temp.slice(21,25),'7 月 1 日晚均温');
  assert.deepEqual(r.moves,moves.filter(m=>m[1]===21));
}
function checkRun(raw,docs,regression) {
  const definitions=scenarios(raw.avg);
  assert.equal(docs.length,definitions.length);
  docs.forEach((doc,i)=>checkOne(raw,doc,definitions[i]));
  assert(docs[0].ratio+eps>=docs[1].ratio&&docs[1].ratio+eps>=docs[2].ratio,'收紧约束后上限异常上升');
  if(!regression)return;
  // Frozen expected values used only in the explicit July regression test.
  eq(Math.min(...raw.avg),-20.525,'历史均温最低值');
  eq(Math.max(...raw.avg),-18.175,'历史均温最高值');
  eq(sum(raw.power.slice(1,4)),104586.306972,'月表合计');
  const refs=[
    [10.89160947,7362.50027628,215.45454154,-17.325,-17.300,78,86],
    [8.72449742,5897.61345552,124.63424451,-18.200,-18.175,0,85],
    [7.15970151,4839.88561740,124.68996634,-18.200,-18.175,0,0]
  ];
  docs.forEach(({result:r,candidates},i)=>{
    assert.equal(candidates.length,113);
    assert.equal(candidates.filter(c=>c.chosen).length,112);
    assert.equal(r.moves.length,1);
    assert.deepEqual(r.moves[0].slice(0,3),[21,21,23]);
    vector([r.rate,r.saving,r.moves[0][3],r.jul1[1],r.jul1[2],r.above,r.below],refs[i],r.label);
  });
}
if(require.main===module){
  try{
    const [input,output,...extra]=process.argv.slice(2);
    assert(input&&output&&(!extra.length||extra.length===1&&extra[0]==='--july'),
      '用法  node verify.cjs <observations.js> <结果目录> [--july]');
    const raw=readSource(input);
    const docs=scenarios(raw.avg).map(({label})=>JSON.parse(fs.readFileSync(path.join(output,label+'.json'),'utf8')));
    checkRun(raw,docs,extra.length===1);
    console.log('通过逐笔电费、排程、电量守恒、峰值和整点温度校验'+(extra.length?'，7 月三组基准匹配。':'。'));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={readSource,scenarios,checkRun};
