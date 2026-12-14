(() => {
  'use strict';
  const group=document.getElementById('cycle');
  if(!group) return;
  const part=id=>group.querySelector('#cycle-'+id);
  const show=(key,value)=>{part(key).textContent=value};
  const costs=[...group.querySelectorAll('input[type=text]')];
  const checks=[...group.querySelectorAll('input[type=checkbox]')];
  const stages=['预冷','峰段','补冷恢复'];
  const cash=cents=>(cents/100).toFixed(2);
  const yuan=cents=>(cents/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})+' 元';

  function cents(field) {
    const raw=field.value.trim();
    // All comparisons and thresholds use integer cents. Neither blanks nor invalid values become zero.
    const valid=/^[+-]?(?:\d{1,11}(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw)
      && (field===part('extra')||!raw.startsWith('-'));
    field.setAttribute('aria-invalid',String(Boolean(raw)&&!valid));
    if(!raw) return null;
    if(!valid) return NaN;
    const [whole,frac='']=raw.replace(/^[+-]/,'').split('.');
    return (raw.startsWith('-')?-1:1)*(Number(whole)*100+Number(frac.padEnd(2,'0')));
  }

  function evaluate(values) {
    if(values.some(Number.isNaN)) return {error:'三段电费不能为负。金额限 11 位整数和 2 位小数。'};
    if(values.includes(null)) return {error:'填写三段电费与其他费用，核对现场条件后显示结果。'};
    const [p0,p1,h0,h1,r0,r1,extra]=values;
    const old=p0+h0+r0, now=p1+h1+r1;
    if(old<=0) return {error:'原操作三段电量电费合计须大于零。'};
    const pending=checks.filter(el=>!el.checked).length;
    if(pending) return {error:'还有 '+pending+' 项现场条件待确认。'};
    const change=r1-r0, early=p0+h0-p1-h1, gain=old-now;
    const net=gain-extra;
    const rate=100*gain/old;
    const reached=10*gain>=old;
    const pc=rate.toFixed(2);
    const rounded=(pc==='10.00'&&!reached)?'<10.00%':pc+'%';
    // Maximum allowed increase over the reference recovery charge. Round down to whole cents.
    const cap=early-Math.ceil(old/10);
    let limit;
    if(cap< -r0) limit='即使补冷费用降到零，本组也无法达到 10% 降幅。';
    else if(cap<0) limit='要降 10%，补冷须比原操作至少少花 '+yuan(-cap)+'。';
    else if(cap===0) limit='要降 10%，补冷费用不能高于原操作。';
    else limit='要降 10%，补冷最多可比原操作多花 '+yuan(cap)+'。';
    const share=early>0&&change>0&&change<early?100*change/early:null;
    const consumed=share===null?'':share<.1?'不足 0.1%':share>99.9?'超过 99.9%':share.toFixed(1)+'%';
    const impact=change===0?'补冷费用持平。':change<0?'补冷另省 '+yuan(-change)+'。':
      '补冷多花 '+yuan(change)+(early>0&&change>=early?'，已抵消前两段的节省。':consumed?'，抵消了前两段节省额的 '+consumed+'。':'。');
    const first=early===0?'前两段费用持平，':(early>0?'前两段省下 ':'前两段多花 ')+yuan(Math.abs(early))+'，';
    return {old,now,extra,net,reached,rounded,cap,change,early,gain,limit,
       message:first+impact+(reached?'整段降幅达到 10%。':'整段降幅不足 10%。')+(net<=0?'计入其他费用后没有净收益。':'')};
  }

  function render(){
    const values=costs.map(cents);
    const s=evaluate(values);
    part('save').disabled=Boolean(s.error);
    show('rate',s.error?'—':s.rounded);
    show('net',s.error?'—':yuan(s.net));
    show('status',s.error||s.message);
    show('limit',s.limit||'');
    group.querySelector('.cy-out').dataset.result=s.error?'pending':s.net<=0?'alert':'done';
    return {values,s};
  }
  function clear(){
    costs.forEach(f=>{f.value=''});
    checks.forEach(f=>{f.checked=false});
    render();
  }
  function download(){
    const {values,s}=render();
    if(s.error)return;
    const rows=[
      ['阶段','原操作电量电费（元）','试点电量电费（元）','节省（元）'],
      ...stages.map((name,i)=>[name,cash(values[i*2]),cash(values[i*2+1]),cash(values[i*2]-values[i*2+1])]),
      ['整段合计',cash(s.old),cash(s.now),cash(s.gain)],[],
      ['本组指标','结果'],
      ['整段电量电费降幅',s.rounded],
      ['其他费用增减（试点减原操作，元）',cash(s.extra)],
      ['净节省（元）',cash(s.net)],
      ['实际补冷增减（试点减原操作，元）',cash(s.change)],
      ['本组降幅达到 10% 的补冷条件',s.limit],
      ['本组电量电费降幅达到 10%',s.reached?'是':'否'],
      ['结算范围','本组可比班次，整月目标按完整账期另核'],
      ...checks.map(el=>[el.parentElement.textContent.trim(),'已确认'])
    ];
    const csv=rows.map(r=>r.map(c=>'"'+c.replaceAll('"','""')+'"').join(',')).join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    a.download='冷库补冷前后电费对照.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  group.addEventListener('input',render);
  part('save').addEventListener('click',download);
  part('reset').addEventListener('click',clear);
  document.getElementById('clear')?.addEventListener('click',clear);
  render();
})();
