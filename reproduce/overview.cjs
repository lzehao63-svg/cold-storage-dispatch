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
const {avg, result:r, estimate:{trace}}=open;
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
// A delayed load explains the warm limit. An earlier load explains the cold limit.
function adjustment(scene,from,to){
 const matches=scene.estimate.trace.moves.filter(([,i,j])=>i===from&&j===to);
 assert.equal(matches.length,1);
 const kWh=matches[0][3];
 return {kWh,amount:kWh*(price(from)-price(to))};
}
const delay=adjustment(warm,21,23);
const early=adjustment(warm,16,15);
const limitedEarly=adjustment(both,16,15);
assert.ok(shift.kWh>delay.kWh && open.temp[23]>above);
assert.ok(Math.abs(warm.temp[23]-above)<1e-6);
assert.ok(early.kWh>limitedEarly.kWh && warm.temp[16]<below);
assert.ok(Math.abs(both.temp[16]-below)<1e-6);
assert.equal(both.result.above+both.result.below,0);
assert.ok(r.saving>goal && warm.result.rate<10 && both.result.rate<warm.result.rate);
const chartMax=Math.max(goal,r.saving)*1.18;
const goalY=100*(1-goal/chartMax);
const point = (x,y) => x.toFixed(2)+','+y.toFixed(2);
const curve = totals.map((v,i)=>point((i+1)*500/31,164*(1-v/chartMax))).join(' ');
const tipY = 164*(1-r.saving/chartMax);
const chart = '<svg class="curve" viewBox="0 0 500 164" preserveAspectRatio="none" role="img" aria-label="按原用电日期累计，7 月 1 日理论少付 '+fmt(totals[0])+' 元，至 31 日合计 '+fmt(r.saving)+' 元。10% 目标为 '+fmt(goal)+' 元">' +
 '<defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#397ffa" stop-opacity=".24"/><stop offset="1" stop-color="#397ffa" stop-opacity=".025"/></linearGradient></defs>'+
 '<path d="M0 41H500M0 82H500M0 123H500M0 164H500" stroke="#e6edf6" vector-effect="non-scaling-stroke"/>'+
 '<path class="area" d="M0 164L'+curve+'L500 164Z" fill="url(#wash)"/>'+
 '<polyline class="ink" fill="none" points="0,164 '+curve+'" pathLength="1" stroke="#145ee6" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></svg>';
const chartEnd=100*tipY/164;
const labels=scenes.map(({result:{rate,saving}},i)=>{
 const names=['只做错峰','加上最高均温限制','再加最低均温限制'];
 return '<div class="entry"><div class="e-name">'+names[i]+'</div><div class="rail"><div style="--value:'+(rate/12*100).toFixed(5)+'%"></div></div><strong>'+fmt(rate)+'%</strong><span>'+fmt(saving)+' 元</span></div>';
}).join('\n');
const arrow='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>';
const download='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>';
const version='brief6';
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
<div class="brief">
<section>
<h2>项目背景</h2>
<p>301 库的师傅看库温和电价，在控制面板上手动开停制冷设备。谷电时多开、峰电时少开，具体能提前或推迟多久，主要靠经验判断。</p>
</section>
<section>
<h2>原始需求</h2>
<p>沿用现有设备和控制面板，优化每天几点开机、开多久。目标是在满足货品温湿度和设备保护要求、不影响出入库的前提下，让制冷净电费比师傅现有方案<strong>再降至少 10%</strong>。</p>
</section>
<section>
<h2>客户数据</h2>
<p>客户提供了 7 月用电及分摊表、分时电价、${avg.length} 个整点的库温与回风记录，以及 146 条入库和 716 条出库明细。全月制冷用电含分摊共 ${fmt(sum(trace.original))} 度，缺少逐小时电表读数。</p>
</section>
<section>
<h2>我们改动什么参数进行的优化</h2>
<p>本轮测算只调整<strong>制冷时段</strong>和<strong>转移电量</strong>。算法逐段判断是否提前或推迟 1 至 2 小时，再算出能把多少度电移到低价时段。每段制冷时长、全月总电量和温度设定值保持不变。</p>
</section>
</div>
<div class="hero">
<div class="numbers">
<h2>不限制调后库温时的理论节费上限</h2>
<div class="value"><strong>${fmt(r.rate)}<em>%</em></strong><span>${fmt(r.saving)} 元</span></div>
<p>比 10% 的节费目标多出 <b>${fmt(r.saving-goal)} 元</b>。</p>
<p class="condition">已计入低价时段的用电费用。调后库温和额外补冷费用仍需验证，实际净节费尚未确认。</p>
</div>
<figure class="plot">
<figcaption>7 月累计价差收益 <span>元</span></figcaption>
<div class="plotarea" style="--end:${chartEnd.toFixed(4)}%;--goal:${goalY.toFixed(4)}%">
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
<div class="cap"><span>01</span>错峰价差</div>
<h2>从一笔 ${fmt(shift.amount)} 元的价差，算到全月 ${fmt(r.rate)}%</h2>
<p>算法从库温和回风同时下降的记录里找出降温时段。假设热负荷和制冷效率固定，用温差和月总电量反推逐时用电，再比较各时段的电价。调整后的时段不能重叠，小时用电峰值也不能增加。</p>
<figure class="shift">
<figcaption>7 月 1 日晚，把尖峰用电推迟到平段</figcaption>
<div class="pair">
<div><p><strong>21:00–22:00</strong><span>尖峰</span></p><div class="price">${fmt(price(21),6)} 元/度</div><div class="amount">${fmt(trace.original[21])} ${arrow} <b>${fmt(trace.scheduled[21])} 度</b></div></div>
<div class="transfer"><b>${fmt(shift.kWh)} 度</b><span>推迟 2 小时</span></div>
<div><p><strong>23:00–24:00</strong><span>平段</span></p><div class="price">${fmt(price(23),6)} 元/度</div><div class="amount">${fmt(trace.original[23])} ${arrow} <b>${fmt(trace.scheduled[23])} 度</b></div></div>
</div>
<div class="saving">${fmt(shift.kWh,4)} 度 × 每度价差 ${fmt(price(21)-price(23),6)} 元 <strong>这笔少付 ${fmt(shift.amount)} 元</strong></div>
</figure>
<p>这笔用电在 21 点每度要付 ${fmt(price(21),2)} 元，22 点仍要付 ${fmt(price(22),2)} 元，到 23 点降至 ${fmt(price(23),2)} 元。模型把 21 点的 ${fmt(shift.kWh)} 度全部推迟到 23 点，22 点的用电保持原样。</p>
<p>当天 ${july1.length} 笔调整共少付 <strong>${fmt(totals[0])} 元</strong>。全月 ${moves.length} 笔有价差的调整把 ${fmt(sum(moves.map(m=>m.kWh)))} 度电移到低价时段。用价差收益除以原测算电费，得到 <strong>${fmt(r.saving)} ÷ ${fmt(r.before)} ≈ ${fmt(r.rate)}%</strong>。</p>
</section>
<section class="chapter limits">
<div class="cap"><span>02</span>限制延后制冷</div>
<h2>限制最高均温后，理论节费上限降至 ${fmt(warm.result.rate)}%</h2>
<p class="source-note"><strong>客户尚未明确允许的温度上下限。</strong> 我们取 7 月四支库温探头在每个整点的平均值，用其中最高的 ${fmt(above,3)} ℃ 和最低的 ${fmt(below,3)} ℃ 分两次试算。</p>
<p>第一次排程中，有 ${r.above} 个整点的推算均温高于 ${fmt(above,3)} ℃。仍看 7 月 1 日晚，若把 21 点的用电全部推后，23 点的均温会升至 <strong>${fmt(open.temp[23],3)} ℃</strong>。</p>
<p>加入最高均温限制后，算法只把 <strong>${fmt(delay.kWh)} 度</strong>推迟到 23 点，其余用电留在 21 点。这笔价差收益降至 ${fmt(delay.amount)} 元，23 点推算均温恰好达到 ${fmt(warm.temp[23],3)} ℃。重新安排全月制冷时间后，价差收益上限为 <strong>${fmt(warm.result.saving)} 元</strong>。</p>
</section>
<section class="chapter limits">
<div class="cap"><span>03</span>限制提前预冷</div>
<h2>再限制最低均温，理论节费上限降至 ${fmt(both.result.rate)}%</h2>
<p>提前制冷也有代价。第二次排程中，仍有 ${warm.result.below} 个整点的推算均温低于 ${fmt(below,3)} ℃。例如 7 月 1 日下午，把 16 点高峰时段的 ${fmt(early.kWh)} 度提前到 15 点平段，16 点均温会降至 <strong>${fmt(warm.temp[16],3)} ℃</strong>。</p>
<p>保留最高均温限制，再要求均温不低于 ${fmt(below,3)} ℃，这笔能提前的电量就降到 <strong>${fmt(limitedEarly.kWh)} 度</strong>。这笔价差收益从 ${fmt(early.amount)} 元降到 ${fmt(limitedEarly.amount)} 元。全月价差收益上限为 <strong>${fmt(both.result.saving)} 元</strong>。</p>
<figure class="comparison">
<figcaption>同样的 7 月用电量，三种库温条件</figcaption>
<div class="entry key"><span>计算条件</span><i></i><span>节费上限</span><span>价差收益</span></div>
${labels}
</figure>
<p class="caption">三次都用同一份月表重新推算逐时用电。节费率按各自的调前电费计算，均未扣除额外预冷、补冷和恢复费用。AI 逐日更新库温预测，节费上限由排程算法单独计算。</p>
</section>
<section class="chapter" id="learning">
<div class="cap"><span>04</span>现场验证</div>
<h2>判断净电费能否再降 10%，需要三类现场数据</h2>
<p>按第一次测算，留给温控调整和额外费用的空间只有 <strong>${fmt(r.saving-goal)} 元</strong>。若采用历史均温上下限，距 10% 还差约 <strong>${fmt(both.result.before*.1-both.result.saving)} 元</strong>。能否达标取决于实际允许的温度范围、可调整的用电量和最终结算方式。</p>
<dl>
<div><dt>温控要求</dt><dd>请提供 301 库货品允许的温湿度范围、考核测点、允许偏离的时长，以及各探头的高频记录。用现场规则替换历史参考线，检查最暖测点和两个整点之间的温度。</dd></div>
<div><dt>电表和账单</dt><dd>请提供 7 月同一制冷回路的 ${trace.original.length} 个逐时电量或 ${fmt(trace.original.length*4,0)} 个 15 分钟区间电量，以及账单和共用机组分摊规则。若单库按固定均价分摊，等量错峰不会降低单库账单。</dd></div>
<div><dt>实际操作记录</dt><dd>请提供师傅的操作记录、面板允许调整的范围、压缩机和风机实际启停与档位、开门和化霜时间。将动作与电表、库温对齐，核实能推迟多久、补冷多久、恢复多用多少电。</dd></div>
</dl>
<p class="decision"><strong>实测验收</strong>　先按客户规则重算，由师傅确认试点安排，记录原计划和实际执行结果。对比天气和作业量相近的运行日，在同一账期计入预冷、制冷、补冷、跨日恢复与需量费变化。温湿度和设备保护均合规，净电费比师傅原方案低至少 10%，才确认达标。</p>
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
