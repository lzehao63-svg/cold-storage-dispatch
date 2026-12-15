'use strict';
const AgentBill=(()=>{
 const panel=$('agentMeter'),msg=panel.textContent;
 function show(hourly){
   if(!hourly){panel.textContent=msg;return}
   const q=hourly.slice(384),prices=WindowAudit.stamps(q.length,observations.tariff);
   const total=q.reduce((s,x,i)=>s+x*prices[i],0);
   if(total<=0){panel.textContent='后 15 天费用为零，请核对计费范围。';return}
   const list=Object.entries(rhythm.agentHours).map(([label,rows])=>{
      const cases=rows.map(([h,j])=>({a:h-384,b:h-383,step:j-h}));
      const gain=NetBill.cappedCost(q,prices,cases);
      return label+' '+(gain/total*100).toFixed(2)+'%';
   });
   panel.textContent='按实测电量计算，后 15 天费用为 '+total.toFixed(2)+' 元。各方案等量调时的上限分别为'+list.join('、')+'。实际降幅还需计入预冷和补冷并核对恢复期。';
 }
 return {show};
})();
