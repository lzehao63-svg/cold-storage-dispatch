/* One observational check in each group of four hours before a valley.
   No temperature after the selected hour enters selection. No equipment actions. */
'use strict';
const Budget=(()=>{
 const clf=typeof module!=='undefined'&&module.exports?require('./triage.js'):Triage;
 const bands=[7,20],keys=['fixed','historical','half','stop','neighbors_weighted_stop'];
 const mean=a=>a.reduce((x,v)=>x+v,0)/a.length;
 const room=r=>(r[0]+r[1]+r[2]+r[3])/4;
 function fixed(a,h,step){
    // 17th midnight closes the 16th 23:00 interval before the first decision.
    const counts=[0,0,0,0];
    for(let d=0;d<16;d++)for(let k=0;k<4;k++){
       const i=24*d+h+k;
       counts[k]+=clf.label(a[i],a[i+1],step);
    }
    return counts.indexOf(Math.max(...counts));
 }
 function similar(history,current){
    // Integer millidegrees make ties comparable across engines. Include all tied neighbors.
    const distances=history.map(r=>{
       let distance=0;
       for(let t=0;t<8;t++){
          const delta=Math.round(current[t]*1000)-Math.round(r.x[t]*1000);
          distance+=delta*delta;
       }
       return distance;
    });
    const k=Math.ceil(Math.sqrt(distances.length));
    const cutoff=distances.slice().sort((a,b)=>a-b)[k-1];
    let total=0,hits=0;
    for(let t=0;t<distances.length;t++)if(distances[t]<=cutoff){
       total++;hits+=history[t].event;
    }
    return hits/total;
 }
 function thresholds(past,weights){
    // Empirical continuation values assume the remaining score law depends on hour only.
    const b=[0,0,0,0];
    for(let k=2;k>=0;k--)
       b[k]=mean(past.map(row=>Math.max(row[k+1]*weights[k+1],b[k+1])));
    return b;
 }
 function run(values,step,price,ref){
    if(!Array.isArray(values)||values.length%24||values.length>62*24||
       values.some(a=>!Array.isArray(a)||a.length<8||!a.slice(0,8).every(Number.isFinite)))
       throw Error('请提供从零时开始的完整整点温度记录，最多 62 日');
    if(!Number.isFinite(step)||step<.001||!Number.isFinite(ref))
       throw Error('请核对降温幅度和温度参考线');
    if(!Array.isArray(price)||price.length!==24||price.some(t=>!Number.isFinite(t)||t<0))
       throw Error('请核对 24 小时电价');
    if(values.length<17*24)return [];
    const out=[],memory={};
    for(const h of bands)memory[h]={p:[],knn:[],fixed:fixed(values.slice(0,385),h,step)};
    for(let c=8*24;c<values.length;c+=24){
       const past=values.slice(0,c),limit=mean(past.map(room));
       const model=clf.train(past,c,0,step);
       const samples=past.slice(0,c-1).map((r,t)=>({x:r,event:clf.label(r,past[t+1],step)}));
       for(const h of bands){
          const start=c+h,j=start+4;
          if(j+1>=values.length)continue;
          const memo=memory[h],scores=[],nearest=[],picked={};
          const weights=[0,1,2,3].map(t=>Math.max(0,price[h+t]-price[j%24]));
          const ready=c>=384;
          const standard=ready?thresholds(memo.p,[1,1,1,1]):null;
          const economic=ready?thresholds(memo.knn,weights):null;
          for(let k=0;k<4;k++){
             const i=start+k;
             const p=model(clf.x(clf.at(values,i),i));
             const q=similar(samples,values[i]);
             scores.push(p);nearest.push(q);
             if(!ready)continue;
             const pick=(name,test,score=null)=>{
                if(!picked[name]&&(test||k===3))picked[name]={start,method:name,i,j,p:score};
             };
             pick('fixed',k===memo.fixed);
             pick('historical',room(values[i])>=limit-1e-10);
             pick('half',p>=.5,p);
             pick('stop',p>=standard[k]-1e-12,p);
             pick('neighbors_weighted_stop',q*weights[k]>=economic[k]-1e-12,q);
          }
          // Save the pre-decision scores for later days, never future labels of this day.
          memo.p.push(scores);memo.knn.push(nearest);
          if(!ready)continue;
          for(const name of keys){
             const row=picked[name],i=row.i;
             const future=values.slice(i+1,j+2).map(a=>Math.max(...a.slice(0,4)));
             out.push({...row,event:clf.label(values[i],values[i+1],step),above:+(Math.max(...future)>ref+1e-9)});
          }
       }
    }
    return out;
 }
 return {run};
})();
if(typeof module!=='undefined')module.exports=Budget;
