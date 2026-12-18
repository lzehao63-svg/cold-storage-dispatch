'use strict';
// Build the read-only project page from verified July results.
// Keep the full scheduling viewer on details.html.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const raw = fs.readFileSync(path.join(root, 'replay-data.js'), 'utf8').trim();
const {tariff,scenes} = JSON.parse(raw.slice(raw.indexOf('=')+1).replace(/;$/,''));
const [open,warm,both] = scenes;
assert.deepEqual(scenes.map(s=>s.result.label),['unconstrained','historical-maximum','historical-envelope']);
const {avg, temp, result:r, estimate:{trace}}=both;
const fmt = (n, places=2) => n.toLocaleString('en-US',{minimumFractionDigits:places,maximumFractionDigits:places}).replace(/^-/, '−');
const sum = list => list.reduce((a,b)=>a+b,0);
const price = h => tariff.find(t=>t[1]<=h%24 && h%24<t[2])[3];
const moves = trace.moves.filter(([,i,j])=>price(i)>price(j)).map(([,i,j,kWh])=>({i,j,kWh,amount:kWh*(price(i)-price(j))}));
const shift = moves.find(x=>x.i===21);
const july1 = moves.filter(x=>x.i<24);
const above = Math.max(...avg), below = Math.min(...avg);
const goal = r.before*.1;
const totals = Array.from({length:31},(_,day)=>sum(moves.filter(m=>m.i<(day+1)*24).map(m=>m.amount)));
assert.equal(shift.j,23);
assert.equal(trace.original.length,744);
assert.equal(fmt(sum(trace.original)),'104,586.31');
assert.ok(Math.abs(totals.at(-1)-r.saving)<1e-5);
assert.ok(Math.abs(sum(trace.original)-sum(trace.scheduled))<1e-5);
assert.ok(Math.abs(trace.original[21]-shift.kWh-trace.scheduled[21])<1e-5);
assert.ok(Math.abs(trace.original[22]-trace.scheduled[22])<1e-5);
assert.ok(Math.abs(temp[23]-above)<1e-6);
assert.ok(open.temp[23]>above);
assert.equal(r.above+r.below,0);
const point = (x,y) => x.toFixed(2)+','+y.toFixed(2);
const curve = totals.map((v,i)=>point((i+1)*500/31,164*(1-v/goal))).join(' ');
const tipY = 164*(1-r.saving/goal);
const chart = '<svg class="curve" viewBox="0 0 500 164" preserveAspectRatio="none" role="img" aria-label="按原用电日期累计，7 月 1 日理论少付 '+fmt(totals[0])+' 元，至 31 日合计 '+fmt(r.saving)+' 元，低于 10% 目标">' +
 '<defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#397ffa" stop-opacity=".24"/><stop offset="1" stop-color="#397ffa" stop-opacity=".025"/></linearGradient></defs>'+
 '<path d="M0 41H500M0 82H500M0 123H500M0 164H500" stroke="#e6edf6" vector-effect="non-scaling-stroke"/>'+
 '<path class="area" d="M0 164L'+curve+'L500 164Z" fill="url(#wash)"/>'+
 '<polyline class="ink" fill="none" points="0,164 '+curve+'" pathLength="1" stroke="#145ee6" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></svg>';
const chartEnd=100*tipY/164;
const labels=[0,1,2].map((i)=>{
 const {rate,above:a,below:b}=scenes[i].result;
 const names=['不限制调后均温','限制最高均温','限制最高和最低均温'];
 return '<div class="entry"><div class="e-name">'+names[i]+'</div><div class="rail"><div style="--value:'+(rate/12*100).toFixed(5)+'%"></div></div><strong>'+fmt(rate)+'%</strong><span>'+(a+b)+' 个整点</span></div>';
}).join('\n');
const arrow='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>';
const download='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>';
const version='july4';
const files=[['requirements.html','需求文档'],['data.html','脱敏原表'],['details.html','逐日明细'],['architecture.html','技术架构']];
const links=files.map(([url,title])=>'<a href="'+url+'?v='+version+'">'+title+arrow+'</a>').join('');
const copy=String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<meta name="description" content="301 库 7 月用电与温度记录、小时错峰测算、试点原始需求、算法架构与复算资料。">
<title>301 库制冷电费优化 · ZiYor</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="july.css?v=${version}">
<script defer src="routes.js?v=${version}"></script>
</head>
<body>
<header><div class="wrap mast"><div class="brand"><strong>ZiYor</strong><span>冷库节能</span></div><a href="#handoff" class="navlink">技术资料 ${arrow}</a></div></header>
<main class="wrap">
<section class="opening">
<div class="eyebrow">2026 年 7 月历史测算</div>
<h1>301 库制冷电费优化</h1>
<p class="lead">师傅已在谷段多开、峰段少开。项目目标是沿用现有设备，在满足温湿度要求的前提下，让<strong>制冷净电费再降 10% 以上。</strong></p>
<div class="hero">
<div class="numbers">
<h2>按 7 月历史均温范围测算，理论节费上限</h2>
<div class="value"><strong>${fmt(r.rate)}<em>%</em></strong><span>${fmt(r.saving)} 元</span></div>
<p>距 10% 目标还差 <b>${fmt(10-r.rate)} 个百分点</b>，约 ${fmt(goal-r.saving)} 元。</p>
<p class="condition">已计入转移后的电费，未扣额外预冷、补冷和恢复费用。</p>
</div>
<figure class="plot">
<figcaption>7 月累计价差收益 <span>元</span></figcaption>
<div class="plotarea" style="--end:${chartEnd.toFixed(4)}%">
<div class="goal">10% 目标　${fmt(goal)}</div>
${chart}
<span class="tip">${fmt(r.saving)}</span>
</div>
<div class="axis"><span>月初</span><span>8 日</span><span>16 日</span><span>24 日</span><span>31 日</span></div>
</figure>
</div>
<div class="balance">
<div><span>全月制冷用电量不变</span><strong>${fmt(sum(trace.original))} 度</strong></div>
<div><span>原时段电费 · 推算</span><strong>${fmt(r.before)} 元</strong></div>
<div><span>调整后电费 · 推算</span><strong>${fmt(r.after)} 元</strong></div>
</div>
</section>
<section class="chapter">
<div class="cap"><span>01</span>调度方法</div>
<h2>只把部分用电移到低价时段</h2>
<p>客户提供了用电月表、分时电价和 744 个整点的库温与回风记录。算法从温度变化和月总量推算逐时用电，再决定<strong>提前或推迟多久、转移多少度电</strong>。每段最多移动 2 小时，降温时长不变。146 条入库和 716 条出库记录只用于核对作业量。</p>
<figure class="shift">
<figcaption>7 月 1 日晚的用电调整</figcaption>
<div class="pair">
<div><p><strong>21:00–22:00</strong><span>尖峰</span></p><div class="price">${fmt(price(21),6)} 元/度</div><div class="amount">${fmt(trace.original[21])} ${arrow} <b>${fmt(trace.scheduled[21])} 度</b></div></div>
<div class="transfer"><b>${fmt(shift.kWh)} 度</b><span>推迟 2 小时</span></div>
<div><p><strong>23:00–24:00</strong><span>平段</span></p><div class="price">${fmt(price(23),6)} 元/度</div><div class="amount">${fmt(trace.original[23])} ${arrow} <b>${fmt(trace.scheduled[23])} 度</b></div></div>
</div>
<div class="saving">${fmt(shift.kWh)} 度 × 每度价差 ${fmt(price(21)-price(23),6)} 元 <strong>这笔少付 ${fmt(shift.amount)} 元</strong></div>
</figure>
<p>当晚 21 点保留 ${fmt(trace.scheduled[21])} 度，22 点用电保持不变，23 点再补回转出的部分。当天 ${july1.length} 笔有价差的调整合计少付 <strong>${fmt(totals[0])} 元</strong>。全月 ${moves.length} 笔有价差的调整共把 ${fmt(sum(moves.map(m=>m.kWh)))} 度电转到低价时段，合计少付 <strong>${fmt(r.saving)} 元</strong>。</p>
</section>
<section class="chapter">
<div class="cap"><span>02</span>库温限制</div>
<h2>整笔用电都推迟，库温可能过高</h2>
<p>如果把当晚 21 点的制冷用电全部推迟两小时，23 点的平均库温预计会升至 <strong>${fmt(open.temp[23],3)} ℃</strong>，高于 7 月实测最高均温 ${fmt(above,3)} ℃。只挪 ${fmt(shift.kWh)} 度时，23 点恰好触及这个上界，已经没有余量应对预测偏差。</p>
<figure class="comparison">
<figcaption>三种温度条件下的整月测算</figcaption>
<div class="entry key"><span>计算条件</span><i></i><span>节费上限</span><span>超出历史范围</span></div>
${labels}
</figure>
<p>最初的 <strong>${fmt(open.result.rate)}%</strong> 没有限制调后库温。把整点均温保持在 7 月的 ${fmt(below,3)} 至 ${fmt(above,3)} ℃ 之间，理论上限为 <strong>${fmt(r.rate)}%</strong>。现场还要按货品要求检查最暖测点和两次采样之间的温度。</p>
</section>
<section class="chapter" id="learning">
<div class="cap"><span>03</span>现场试点</div>
<h2>用电表和操作记录验证净节费</h2>
<p>当前系统只回放历史，尚未控制设备。AI 用每天新增的温度记录改进预测。要判断哪一笔制冷真的能推迟，还要知道师傅当时怎么开机、推迟后库温升了多少、恢复时多用了多少电。</p>
<dl>
<div><dt>对齐电费</dt><dd>取得同一回路的分时电量和结算规则。如果单库按固定均价分摊，同样的用电量换时间不会降低单库账单。</dd></div>
<div><dt>核对动作</dt><dd>用面板启停、风机与压缩机档位、开门、化霜和高频温湿度记录，判断几点能开、能开多久。先由师傅确认，条件不满足就保留原计划。</dd></div>
<div><dt>验收结果</dt><dd>在相近作业量和天气下核算从预冷到恢复的完整电费。温控和设备保护均合规、实测净电费再降至少 10%，才算达标。每天用实测结果复查预测，只有温控风险和费用都通过复核，才更新策略。</dd></div>
</dl>
</section>
</main>
<footer id="handoff" tabindex="-1"><div class="wrap">
<div class="foot"><h2>技术资料</h2><a href="technical-kit.zip?v=${version}" class="download" download="301库算法复算包.zip">${download}下载复算包</a></div>
<p>复算包内有脱敏原表、需求文档、技术架构、算法源码、离线演示、三组结果和试点模板。</p>
<nav aria-label="技术资料">${links}</nav>
</div></footer>
</body></html>
`;
fs.writeFileSync(path.join(root,'index.html'),copy);
