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
// Only the first scenario supplies the worked example. No other model is used to infer its kWh.
const {inputs,temperature:learn,alerts}=require('./learning.json');
for(const name of ['observations.js','agents-log.csv']){
 const digest=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
 assert.equal(inputs[name],digest,'Re-run the archived learning checks for '+name);
}
const intervalCount=avg.length-1;
const exampleDrop=avg[shift.i]-avg[shift.i+1];
const finalKwh=trace.original.at(-1);
const thermalKwh=r.H+r.beta*exampleDrop;
assert.ok(Math.abs(thermalKwh-trace.original[shift.i])<1e-6);
assert.ok(Math.abs(intervalCount*r.H+r.beta*(avg[0]-avg.at(-1))+finalKwh-sum(trace.original))<1e-6);
assert.equal(sum(learn.days.map(d=>d.tested)),learn.count);
assert.ok(learn.daily.mae<learn.fixed.mae && learn.daily.under_gt_03>learn.fixed.under_gt_03);
assert.ok(alerts.agents.hits<alerts.original.hits && alerts.agents.missed>alerts.original.missed);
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
const chart = '<svg class="curve" viewBox="0 0 500 164" preserveAspectRatio="none" role="img" aria-label="按原用电日期累计，7 月 1 日理论少付 '+fmt(totals[0])+' 元，至 31 日合计 '+fmt(r.saving)+' 元。10% 试点目标为 '+fmt(goal)+' 元">' +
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
const version='scope8';
const files=[['requirements.html','需求文档'],['data.html','脱敏原表'],['details.html','逐日明细'],['architecture.html','技术架构']];
const links=files.map(([url,title])=>'<a href="'+url+'?v='+version+'">'+title+arrow+'</a>').join('');
const copy=String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<meta name="description" content="冷冻冷藏业务的节能需求、301 库 7 月错峰测算、AI 温度预测和现场验证计划。">
<title>冷库 AI 节能优化 · ZiYor</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="july.css?v=${version}">
<script defer src="routes.js?v=${version}"></script>
</head>
<body>
<header><div class="wrap mast"><div class="brand"><strong>ZiYor</strong><span>冷库节能</span></div><a href="#handoff" class="navlink">技术资料 ${arrow}</a></div></header>
<main class="wrap">
<section class="opening" aria-labelledby="project">
<h1 id="project">冷库 AI 节能优化</h1>
<div class="brief context">
<section>
<h2>项目背景</h2>
<p>客户经营冷冻、冷藏业务，每个库都有控制面板。师傅根据库温和经验安排制冷，谷电时多开机，峰电时少开或停机。每次操作由师傅手工记录，后台可以导出运行数据。</p>
</section>
<section id="needs">
<h2>原始需求</h2>
<p>客户希望先拿到一套师傅能用的节能方案。结合温湿度要求和日常操作记录，评估 AI 能否帮助师傅改进现有做法、降低用电成本。先看简单调整的效果，再决定是否深入调参。</p>
</section>
</div>
</section>
<section class="pilot" id="pilot" aria-labelledby="progress">
<div class="pilot-title"><h2 id="progress">我们目前做的优化</h2><span>301 库　2026 年 7 月历史测算</span></div>
<div class="brief">
<section>
<h3>客户数据</h3>
<p>客户提供了用电及分摊表、分时电价、${avg.length} 个整点的库温与回风记录，以及 146 条入库、716 条出库明细。月表能确定全月制冷用电量，逐小时用电还需推算。</p>
</section>
<section>
<h3>优化参数</h3>
<p>我们先算同样的电量换到低价时段能省多少钱。算法调整<strong>制冷时段</strong>和<strong>转移电量</strong>，逐段比较维持原安排、提前或推迟 1 至 2 小时的费用。每段时长、全月总电量和温度设定保持不变。</p>
</section>
</div>
<div class="hero">
<div class="numbers">
<h3>不限制调后整点均温时的理论节费上限</h3>
<div class="value"><strong>${fmt(r.rate)}<em>%</em></strong><span>${fmt(r.saving)} 元</span></div>
<p>试点目标是让制冷净电费比师傅现有做法再降至少 <b>10%</b>。将均温限制在 7 月实测范围内，节费上限降至 <b>${fmt(both.result.rate)}%</b>。</p>
<p class="condition">测算已计入低价时段的用电费用。实际能少用多少电、扣除额外预冷和补冷费用后能省多少钱，还需现场验证。</p>
</div>
<figure class="plot">
<figcaption>7 月累计价差收益 <span>元</span></figcaption>
<div class="plotarea" style="--end:${chartEnd.toFixed(4)}%;--goal:${goalY.toFixed(4)}%">
<div class="goal">10% 试点目标　${fmt(goal)}</div>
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
<section class="chapter" id="inference">
<div class="cap"><span>01</span>热平衡模型</div>
<h2>从 ${avg.length} 个整点的库温，推算每小时用电</h2>
<p>每个整点先取 4 支库温探头的平均值，再用相邻两次的均温相减。${avg.length} 个整点能算出 <strong>${intervalCount} 个小时的温差</strong>。7 月 31 日 23 点之后缺少 8 月 1 日零点的读数，最后一小时的电量单独留作未知数。</p>
<p>假设全月热负荷和制冷效率稳定，<strong>小时用电量 ≈ 维持库温一小时的用电量 ＋ 每降 1 ℃ 所需电量 × 本小时温降</strong>。库温回升时，温降取负值。</p>
<figure class="heatmath">
<figcaption>7 月 1 日晚，第一轮测算中的一小时</figcaption>
<div class="readouts">
<div><span>21 点实测均温</span><b>${fmt(avg[shift.i],3)} ℃</b></div>
<div><span>22 点实测均温</span><b>${fmt(avg[shift.i+1],3)} ℃</b></div>
<div><span>一小时温降</span><b>${fmt(exampleDrop,3)} ℃</b></div>
</div>
<div class="equation">
<div><span>维持库温用电</span><b>${fmt(r.H,4)} 度</b></div><i>+</i>
<div><span>每降 1 ℃ 所需电量</span><b>${fmt(r.beta,4)} 度/℃</b></div><i>×</i>
<div><span>本小时温降</span><b>${fmt(exampleDrop,3)} ℃</b></div><i>≈</i>
<div class="answer"><span>推算用电量</span><b>${fmt(thermalKwh)} 度</b></div>
</div>
</figure>
<p>上图的两个用电系数和最后一小时的用电量由求解器一起估算。每小时的用电量都要大于或等于零，全月合计要与月表一致，共 <strong>${fmt(sum(trace.original))} 度</strong>。多组系数都能满足这些条件，求解器把每组系数与错峰方案一起比较，选取节费率最高的组合。因此 ${fmt(thermalKwh)} 度是这组解的估算值，现场电表才能确认实际用电。</p>
</section>
<section class="chapter">
<div class="cap"><span>02</span>混合整数规划</div>
<h2>从一笔 ${fmt(shift.amount)} 元的价差，算到全月 ${fmt(r.rate)}%</h2>
<p>当 4 支库温探头和 4 支回风探头中，各有至少 3 支在一小时内降温 0.1 ℃ 或更多，算法就标出这个小时，合并连续的降温时段。</p>
<p><strong>HiGHS 求解器</strong>同时比较整月的排程。每段可以不动、提前或推迟 1 至 2 小时，并计算其中多少度电可以移到低价时段。调整后的时段不能重叠，小时用电峰值也不能增加。</p>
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
<div class="cap"><span>03</span>限制延后制冷</div>
<h2>限制最高均温后，理论节费上限降至 ${fmt(warm.result.rate)}%</h2>
<p class="source-note"><strong>客户尚未明确允许的温度上下限。</strong> 我们取 7 月四支库温探头在每个整点的平均值，用其中最高的 ${fmt(above,3)} ℃ 和最低的 ${fmt(below,3)} ℃ 分两次试算。</p>
<p>第一次排程中，有 ${r.above} 个整点的推算均温高于 ${fmt(above,3)} ℃。仍看 7 月 1 日晚，若把 21 点的用电全部推后，23 点的均温会升至 <strong>${fmt(open.temp[23],3)} ℃</strong>。</p>
<p>加入最高均温限制后，算法只把 <strong>${fmt(delay.kWh)} 度</strong>推迟到 23 点，其余用电留在 21 点。这笔价差收益降至 ${fmt(delay.amount)} 元，23 点推算均温恰好达到 ${fmt(warm.temp[23],3)} ℃。重新安排全月制冷时间后，价差收益上限为 <strong>${fmt(warm.result.saving)} 元</strong>。</p>
</section>
<section class="chapter limits">
<div class="cap"><span>04</span>限制提前预冷</div>
<h2>再限制最低均温，理论节费上限降至 ${fmt(both.result.rate)}%</h2>
<p>提前制冷也有代价。第二次排程中，仍有 ${warm.result.below} 个整点的推算均温低于 ${fmt(below,3)} ℃。例如 7 月 1 日下午，把 16 点高峰时段的 ${fmt(early.kWh)} 度提前到 15 点平段，16 点均温会降至 <strong>${fmt(warm.temp[16],3)} ℃</strong>。</p>
<p>保留最高均温限制，再要求均温不低于 ${fmt(below,3)} ℃，这笔能提前的电量就降到 <strong>${fmt(limitedEarly.kWh)} 度</strong>。这笔价差收益从 ${fmt(early.amount)} 元降到 ${fmt(limitedEarly.amount)} 元。全月价差收益上限为 <strong>${fmt(both.result.saving)} 元</strong>。</p>
<figure class="comparison">
<figcaption>同样的 7 月用电量，三种库温条件</figcaption>
<div class="entry key"><span>计算条件</span><i></i><span>节费上限</span><span>价差收益</span></div>
${labels}
</figure>
<p class="caption">三次都用同一份月表重新推算逐时用电。节费率按各自的调前电费计算，均未扣除额外预冷、补冷和恢复费用。</p>
</section>
<section class="chapter" id="learning">
<div class="cap"><span>05</span>AI 介入与自进化飞轮</div>
<h2>AI 预测库温、筛选时段，排程算法计算节费</h2>
<p>上面三组节费率由热平衡模型和混合整数规划算出。AI 用同一批温度记录做了两项独立回测，预测未来 3 小时的最高库温，筛选值得核查用电的高价时段。两项预测尚未接入现场控制。</p>
<figure class="learning-cycle">
<figcaption>已跑通的逐日学习流程</figcaption>
<ol>
<li><b>读取记录</b><span>取最暖测点、探头温差、回风和近期温度变化。</span></li>
<li><b>预测库温</b><span>用岭回归预测未来 3 个整点中最暖探头的最高读数。</span></li>
<li><b>对照实测</b><span>等 3 个整点的读数到齐，再计算误差，记录低估次数。</span></li>
<li><b>次日重训</b><span>每天零点只加入已有完整结果的样本，重新拟合模型。</span></li>
</ol>
<div class="return-loop"><span>新模型用于下一天的预测</span></div>
</figure>
<h3>逐日更新让平均误差变小，仍有低估风险</h3>
<p>前 16 天用于训练，后 15 天按时间顺序回放。随着实际读数到齐，训练样本从 7 月 17 日的 ${learn.days[0].training} 组增加到 31 日的 ${learn.days.at(-1).training} 组。两种模型在同样的 ${learn.count} 个时点接受检验。</p>
<table class="forecast"><thead><tr><th scope="col">预测表现</th><th scope="col">固定模型</th><th scope="col">逐日更新</th></tr></thead>
<tbody>
<tr><th scope="row">平均绝对误差</th><td>${fmt(learn.fixed.mae,3)} ℃</td><td>${fmt(learn.daily.mae,3)} ℃</td></tr>
<tr><th scope="row">低估超过 0.3 ℃</th><td>${learn.fixed.under_gt_03} 次</td><td>${learn.daily.under_gt_03} 次</td></tr>
</tbody></table>
<h3>四个智能体提出新方案，实测记录决定是否采用</h3>
<p>本地大模型 Qwen3.5 9B 读取前 16 天的统计摘要。四个智能体依次分析漏报、提出策略、选择模型和制定复评规则。例如，新方案用过去 6 小时的回风温差提前判断高价时段会不会出现同步降温，每 3 天复评一次。程序用后 15 天的记录逐次检验。</p>
<p>在 ${alerts.count} 次判断中，原方案提示 ${alerts.original.prompts} 次、命中 ${alerts.original.hits} 次，新方案提示 ${alerts.agents.prompts} 次、命中 ${alerts.agents.hits} 次。新方案多漏掉 ${alerts.agents.missed-alerts.original.missed} 次，<strong>本轮保留原方案</strong>。要确认这些时段实际用了多少电，仍需对照电表。</p>
<p class="source-note"><strong>排程还要用现场结果来改进。</strong> 现有记录只能检验沿用原操作时的预测。试点要把师傅的原计划、算法建议、实际动作、温度和恢复期电费逐次对应，比较新旧策略。先验证温控和净节费，再决定是否更新排程策略。</p>
</section>
<section class="chapter" id="trial">
<div class="cap"><span>06</span>现场验证</div>
<h2>验证 10% 试点目标，需要三类现场数据</h2>
<p>按第一次测算，留给温控调整和额外费用的空间只有 <strong>${fmt(r.saving-goal)} 元</strong>。若采用历史均温上下限，距 10% 还差约 <strong>${fmt(both.result.before*.1-both.result.saving)} 元</strong>。能否达标取决于实际允许的温度范围、可调整的用电量和最终结算方式。</p>
<dl>
<div><dt>温控要求</dt><dd>请提供 301 库货品允许的温湿度范围、考核测点、允许偏离的时长，以及各探头的高频记录。用现场规则替换历史参考线，检查最暖测点和两个整点之间的温度。</dd></div>
<div><dt>电表和账单</dt><dd>请提供 7 月同一制冷回路的 ${trace.original.length} 个逐时电量或 ${fmt(trace.original.length*4,0)} 个 15 分钟区间电量，以及账单和共用机组分摊规则。若单库按固定均价分摊，等量错峰不会降低单库账单。</dd></div>
<div><dt>实际操作记录</dt><dd>请提供师傅的操作记录、面板允许调整的范围、压缩机和风机实际启停与档位、开门和化霜时间。将动作与电表、库温对齐，核实能推迟多久、补冷多久、恢复多用多少电。</dd></div>
</dl>
<p><strong>下一步验证能少用多少电。</strong> 风机用电量和压缩机分摊电量占 301 库表内制冷用电的 90.41%。先核实两者能否独立控制，再按现场允许的范围调整运行时长和档位。比较调整前后的总用电量，补冷一直计到库温恢复。</p>
<p class="decision"><strong>实测验收</strong>　先按现场规则重算，由师傅确认试点安排，记录原计划和实际执行结果。对比天气和作业量相近的运行日，在同一账期计入预冷、制冷、补冷、跨日恢复与需量费变化。温湿度和设备保护均合规，净电费比师傅原方案低至少 10%，才确认达标。</p>
</section>
</main>
<footer id="handoff" tabindex="-1"><div class="wrap">
<div class="foot"><h2>技术资料</h2><a href="technical-kit.zip?v=${version}" class="download" download="301库算法复算包.zip">${download}下载复算包</a></div>
<p>复算包内有脱敏原表、需求文档、技术架构、算法源码、离线演示、三组排程、预测回测记录和试点模板。</p>
<nav aria-label="技术资料">${links}</nav>
</div></footer>
</body></html>
`;
fs.writeFileSync(path.join(root,'index.html'),copy);
