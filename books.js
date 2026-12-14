(()=>{
'use strict';
const get=id=>document.getElementById(id), panel=get('workbooks'), gate=get('book-access');
const input=get('book-code'),submit=get('book-accept'), message=get('book-status');
const xlsx='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const nameByIndex=['月用电量与库温','入库记录','出库记录'];
const script=new URL(document.currentScript.src);
const source=new URL('books.bin',script);
source.search=script.search;
let items=null, active=null, pending=null;
function note(text,failed=false){
 message.textContent=text;message.classList.toggle('failed',failed);
}
function refreshSource(){
 const bar=get('vSource');
 if(!bar||!active)return;
 const pos={temperature:'0',power:'0',inbound:'1',outbound:'2'}[active];
 bar.hidden=pos===undefined;
 if(bar.hidden)return;
 get('fileName').textContent=items?items[pos].name:nameByIndex[pos]+' Excel';
 get('vDownload').textContent='下载原表';
 get('vDownload').onclick=()=>request(pos);
}
window.attachWorkbook=k=>{active=k;refreshSource()};
if(get('viewer').open)window.attachWorkbook(document.querySelector('[data-view][aria-pressed=true]')?.dataset.view);
function fail(){
 if(gate.open)get('book-error').textContent='无法打开原表，请核对完整链接后重试。';
 else note('原表加载失败，请重新打开完整分享链接。',true);
}
async function unlock(value){
 const token=value.trim().match(/(?:^|#excel=)([A-Za-z0-9_-]{43})$/)?.[1];
 if(!token||!window.crypto?.subtle)throw Error('Invalid access');
 const bytes=Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
 const result=await fetch(source,{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!result.ok)throw Error('No attachment');
 const buf=new Uint8Array(await result.arrayBuffer());
 const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.subarray(0,12),additionalData:new TextEncoder().encode('cold-workbooks:v1')},key,buf.subarray(12)));
 const sep=plain.indexOf(10);
 if(sep<1||sep>2048)throw Error('Invalid attachment');
 const content=plain.subarray(sep+1), rows=JSON.parse(new TextDecoder().decode(plain.subarray(0,sep)));
 if(rows.length!==3)throw Error('Invalid manifest');
 const loaded=rows.map(([name,start,length])=>{
   if(!name.endsWith('.xlsx')||start<0||length<=0||start+length>content.length)throw Error('Invalid attachment');
   return {name,blob:new Blob([content.subarray(start,start+length)],{type:xlsx})};
 });
 loaded.all={name:'冷库原始Excel.zip',blob:new Blob([content],{type:'application/zip'})};
 items=loaded;
 panel.classList.add('available');
 panel.querySelectorAll('[data-book]').forEach(b=>{b.title=items[b.dataset.book].name});
 refreshSource();
 note('原表已就绪，包含客户名称和货位。');
}
function download(key){
 const item=items[key],a=document.createElement('a');
 const href=URL.createObjectURL(item.blob);
 a.href=href;a.download=item.name;a.hidden=true;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(href),60000);
}
let loading=null;
async function request(which){
 if(loading)await loading;
 if(items){download(which);return}
 pending=which;input.value='';get('book-error').textContent='';
 gate.showModal();input.focus();
}
async function accept(){
 if(submit.disabled)return;
 const sourceText=input.value;
 if(!sourceText.trim()){get('book-error').textContent='请先粘贴原表分享链接。';input.focus();return}
 submit.disabled=true;submit.textContent='正在读取原表';get('book-error').textContent='';
 try{
   await unlock(sourceText);
   if(gate.open){gate.close();download(pending)}
 }catch{fail()}finally{input.value='';submit.disabled=false;submit.textContent='打开并下载'}
}
gate.addEventListener('close',()=>{input.value=''});
get('book-dismiss').onclick=()=>gate.close();
submit.onclick=accept;
input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();accept()}};
panel.querySelectorAll('[data-book]').forEach(b=>b.onclick=()=>request(b.dataset.book));
function fromHash(){
 if(!location.hash.startsWith('#excel=')||items||loading)return;
 note('正在读取原表…');
 panel.scrollIntoView({block:'center',behavior:'instant'});
 loading=unlock(location.hash).catch(fail).finally(()=>{loading=null});
}
window.addEventListener('hashchange',fromHash);
fromHash();
})();
