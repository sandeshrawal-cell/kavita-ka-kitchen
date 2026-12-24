import {esc} from './core.js';
const strokes={
 today:'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
 discover:'M4 4h5q3 0 3 3 0-3 3-3h5v15h-5q-3 0-3 2 0-2-3-2H4ZM12 7v14',
 planner:'M4 6h16v15H4zM8 3v5m8-5v5M4 11h16m-12 5 2 2 5-5',
 grocery:'M3 9h18l-2 11H5ZM7 9l3-6m7 6-3-6M9 13v3m6-3v3',
 combos:'M12 21C8 17 2 13 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 5-6 9-10 13Z',
 pantry:'M6 3h12v4H6zM7 7l-2 3v11h14V10l-2-3M5 12h14m-9 4h4',
 family:'M3 20v-2a6 6 0 0 1 12 0v2M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M16 4a4 4 0 0 1 0 7m2 2q4 2 3 7',
 insights:'M4 4v16h17M9 16v-5m5 5V5m5 11V8',
 settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 more:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
 left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7'
};
export const icon=Object.fromEntries(Object.entries(strokes).map(([key,d])=>[key,`<svg aria-hidden="true" class="line-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`]));
let current;
function feature(i){
 const {items,meal,date,servings,plan}=current;
 const d=items[i],saved=i===0&&plan;
 const data=`data-id="${esc(d.id)}" data-meal="${meal}" data-date="${date}"`;
 const link=`href="/recipe/${esc(d.id)}" data-action="recipe" ${data}`;
 return `<div class="plate-orbit"><a ${link} class="plated"><img src="${esc(d.photo.small||d.photo.src)}" srcset="${esc(d.photo.small||d.photo.src)} 600w, ${esc(d.photo.src)} 1200w" sizes="(max-width:600px) 48vw, 310px" fetchpriority="high" alt="${esc(d.name)}"></a></div>
 <div class="supper-copy"><span class="supper-kicker">${saved?'Planned meal':'Fresh pick'} · ${meal}</span>
 <h2><a ${link}>${esc(d.name)}</a></h2>
 <div class="supper-meta"><span>${d.time} min</span> · <span>${servings} servings</span></div>
 <div class="supper-actions"><button data-action="cook-pick" ${data}>${current.resume===d.id?'Resume cooking':'Start cooking'} →</button>
 ${saved?`<button data-action="slot-view" data-id="${esc(saved._id)}">Edit meal</button>`:`<button data-action="single-plan" ${data}>+ Plan</button>`}</div></div>`;
}
export function tableShowcase(data){
 const previous=current?.items[current.index]?.id;
 const index=data.key===current?.key?Math.max(0,data.items.findIndex(d=>d.id===previous)):0;
 current={...data,index};
 return `<div class="serving-stage" role="region" aria-label="Meal ideas">
 <div class="serving-feature" aria-live="polite" aria-atomic="true">${feature(index)}</div>
 ${data.items.length>1?`<div class="tasting">
 <button data-shift="-1" aria-label="Previous dish">${icon.left}</button>
 ${data.items.map((d,i)=>`<button data-plate="${i}" aria-pressed="${i===index}" aria-label="${esc(d.name)}"><img alt="" src="${esc(d.photo.small||d.photo.src)}"></button>`).join('')}
 <button data-shift="1" aria-label="Next dish">${icon.right}</button></div>`:''}</div>`;
}
function select(stage,delta){
 if(!current||!delta)return;
 const size=current.items.length;
 current.index=(current.index+delta+size)%size;
 stage.style.setProperty('--turn',delta>0?'-32deg':'32deg');
 stage.querySelector('.serving-feature').innerHTML=feature(current.index);
 stage.querySelectorAll('[data-plate]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===current.index)));
}
let touch;
document.addEventListener('click',e=>{
 const button=e.target.closest('.tasting button');
 if(button)select(button.closest('.serving-stage'),Number(button.dataset.shift)||Number(button.dataset.plate)-current.index);
});
document.addEventListener('touchstart',e=>{
 const stage=e.target.closest('.serving-stage');
 touch=stage&&e.touches.length===1?{stage,x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
},{passive:true});
document.addEventListener('touchend',e=>{
 if(!touch)return;
 const {stage,x,y}=touch;touch=null;
 const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;
 if(Math.abs(dx)>46&&Math.abs(dx)>Math.abs(dy)*1.5&&stage.isConnected&&stage.querySelector('.tasting')){
  if(e.cancelable)e.preventDefault();
  select(stage,dx<0?1:-1);
 }
},{passive:false});
