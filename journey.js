'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const pages=Array.from(document.querySelectorAll('#dailyList .day'));
  const days=pages.map(({dataset:d})=>({before:+d.before, after:+d.after, total:+d.total}));
  const labels=pages.map(p=>+p.dataset.day);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const charts=[], motion=new Map();
  const money=n=>n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const opt=new URL(location.href).searchParams;
  const initial=Number(opt.get('day'));
  let current=Number.isInteger(initial)&&initial>=1&&initial<=days.length ? initial-1 : 0;
  const play=(node,keyframes,duration)=>{
    motion.get(node)?.cancel();
    if(reduced.matches||!node.animate)return;
    const animation=node.animate(keyframes,{duration,easing:'cubic-bezier(.2,.65,.3,1)'});
    motion.set(node,animation);
    animation.onfinish=()=>motion.delete(node);
  };
  function select(index,init=false){
    index=Math.max(0,Math.min(days.length-1,index));
    if(index===current&&!init)return;
    const frame=$('dailyList'), h=frame.getBoundingClientRect().height;
    const dist=index>=current?6:-6;
    if(!init&&!reduced.matches){
      const old=pages[current].cloneNode(true);
      old.className='day ghost';old.setAttribute('aria-hidden','true');old.inert=true;
      frame.querySelector('.ghost')?.remove();
      frame.append(old);
      const leaving=old.animate([{opacity:.85},{opacity:0,transform:'translateX('+(-dist)+'px)'}],{duration:100,fill:'both'});
      leaving.onfinish=leaving.oncancel=()=>old.remove();
    }
    current=index;
    const day=days[index], title='7 月 '+(index+1)+' 日';
    pages.forEach((p,k)=>p.hidden=k!==index);
    $('chosenDate').textContent=title;
    $('readout').innerHTML='原时段 <b>'+money(day.before)+' 元</b> <span aria-hidden="true">→</span> 错峰后 <b>'+money(day.after)+' 元</b>';
    $('prevDay').disabled=index===0;
    $('nextDay').disabled=index===pages.length-1;
    for (const graph of charts){
      const can=graph.canvas;
      can.setAttribute('aria-valuenow',index+1);
      can.setAttribute('aria-valuetext',title+'，原时段 '+money(day.before)+' 元，调整后 '+money(day.after)+' 元，累计少付 '+money(day.total)+' 元');
      graph.draw();
    }
    if(!init){
      motion.get(frame)?.cancel();
      const end=frame.getBoundingClientRect().height;
      if(h!==end)play(frame,[{height:h+'px'},{height:end+'px'}],210);
      const appearance=[{opacity:.2,transform:'translateX('+dist+'px)'},{opacity:1,transform:'none'}];
      for (const node of [pages[current],$('chosenDate'),$('readout')])play(node,appearance,190);
    }
  }
  $('prevDay').onclick=()=>select(current-1);
  $('nextDay').onclick=()=>select(current+1);
  const overlay={
    id:'activeDay',
    afterDatasetsDraw(graph){
      const {ctx,scales:{x},chartArea:{top,bottom}}=graph, x0=x.getPixelForValue(current);
      ctx.save();
      ctx.strokeStyle='#86a6dc';ctx.lineWidth=1;ctx.setLineDash([3,3]);
      ctx.beginPath();ctx.moveTo(x0,top);ctx.lineTo(x0,bottom);ctx.stroke();
      ctx.setLineDash([]);
      graph.data.datasets.forEach((set,d)=>{
        const point=graph.getDatasetMeta(d).data[current];
        ctx.fillStyle=set.borderColor;ctx.beginPath();ctx.arc(point.x,point.y,4.5,0,2*Math.PI);
        ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke();
      });
      ctx.restore();
    }
  };
  function mount(id,cumulative){
    const can=$(id);
    const series=(metric,color,fill=false)=>({
      data:days.map(d=>d[metric]), borderColor:color, backgroundColor:fill?'#3275e515':'transparent',
      fill, borderWidth:metric==='before'?2:2.5,pointRadius:0,pointHitRadius:9, tension:0
    });
    const sets=cumulative?[series('total','#1658d1',true)]:[series('before','#8096b5'),series('after','#1658d1')];
    const graph=new Chart(can,{type:'line',data:{labels,datasets:sets},plugins:[overlay],options:{
      responsive:true,maintainAspectRatio:false,events:[],animation:false,normalized:true,
      layout:{padding:{top:7,right:12}},
      plugins:{legend:{display:false},tooltip:{enabled:false}},
      font:{family:'system-ui, sans-serif'},
      scales:{
        x:{border:{display:false},grid:{display:false},offset:false,
          ticks:{autoSkip:false,maxRotation:0,padding:6,color:'#5a6b82',callback(i){
            if(i===0||i===30||(i<29&&(i+1)%(this.width<440?10:5)===0))return labels[i]+'日';
            return '';
          }}},
        y:{beginAtZero:cumulative,border:{display:false},grid:{color:'#e8edf5',drawTicks:false},
          ticks:{color:'#5a6b82',maxTicksLimit:5,padding:7,callback:n=>n.toLocaleString('zh-CN')}}
      }
    }});
    charts.push(graph);
    const choose=event=>{
      const rect=can.getBoundingClientRect();
      const pixel=(event.clientX-rect.left)*graph.width/rect.width;
      if(pixel<graph.chartArea.left-8||pixel>graph.chartArea.right+9)return;
      const k=graph.scales.x.getValueForPixel(pixel);
      if(Number.isFinite(k))select(Math.round(k));
    };
    can.addEventListener('click',choose);
    can.addEventListener('pointermove',e=>{if(e.buttons===1&&e.pointerType==='mouse')choose(e)});
    can.addEventListener('keydown',e=>{
      const target={ArrowLeft:current-1,ArrowRight:current+1,ArrowUp:current+1,ArrowDown:current-1,Home:0,End:days.length-1};
      if(!Object.hasOwn(target,e.key))return;
      e.preventDefault();select(target[e.key]);
    });
  }
  if(typeof Chart==='function'){
    mount('dailyPlot',false);mount('totalPlot',true);
  }else{
    document.querySelector('.charts').hidden=true;
    $('chooseHint').textContent='图表加载失败，可用日期按钮逐天查看';
  }
  select(current,true);
})();
