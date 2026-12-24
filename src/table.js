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
 const {items,meal,date,plan,plannedId}=current;
 const d=items[i],saved=plannedId===d.id&&plan;
 const servings=saved?current.plannedServings:current.servings;
 const category=saved?meal:d.categories?.find(c=>!['Jain','No Onion-Garlic','Vrat/Fasting','High Protein Vegetarian','Leftover Recipes'].includes(c))||d.cuisine;
 const data=`data-id="${esc(d.id)}"`+(saved?` data-meal="${esc(meal)}" data-date="${esc(date)}"`:'');
 const link=`href="/recipe/${esc(d.id)}" data-action="recipe" ${data}`;
 return `<div class="plate-orbit"><a ${link} class="plated"><img src="${esc(d.photo.small||d.photo.src)}" srcset="${esc(d.photo.small||d.photo.src)} 600w, ${esc(d.photo.src)} 1200w" sizes="(max-width:600px) 48vw, 310px" fetchpriority="${i===current.index?'high':'low'}" alt="${esc(d.name)}"></a></div>
 <div class="supper-copy"><span class="supper-kicker">${saved?'Planned meal':'Fresh pick'}${category?' · '+esc(category):''}</span>
 <h2${d.name.length>22?' class="long-title"':''}><a ${link}>${esc(d.name)}</a></h2>
 <div class="supper-meta"><span>${d.time} min</span> · <span>${servings} servings</span></div>
 <div class="supper-actions"><button data-action="cook-pick" ${data}>${current.resume===d.id?'Resume cooking':'Start cooking'} →</button>
 ${saved?`<button data-action="slot-view" data-id="${esc(saved._id)}">Edit meal</button>`:`<button data-action="single-plan" ${data}>+ Plan</button>`}</div></div>`;
}
const delay=5000;
const preference='kkk-pause-dish-rotation';
function savedPause(){
 try{return localStorage.getItem(preference)==='1';}catch{return false;}
}
function rotationButton(){
 return `<button type="button" class="rotation-toggle" aria-label="Pause dish rotation">
 <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
  <circle cx="22" cy="22" r="19" class="rotation-track"/>
  <circle cx="22" cy="22" r="19" class="rotation-fill" pathLength="1" transform="rotate(-90 22 22)"/>
  <path class="pause-mark" d="M16 15h4v14h-4zm8 0h4v14h-4z"/>
  <path class="play-mark" d="M17 14v16l13-8z"/>
 </svg></button>`;
}
// Keep one earlier idea and two upcoming ideas close to the selected one.
// Even the full catalogue needs only four slides and four thumbnail buttons.
export function dishWindow(size,index){
 const count=Math.min(4,size);
 const first=Math.max(0,Math.min(index-1,size-count));
 return Array.from({length:count},(_,offset)=>first+offset);
}
function slide(i){
 return `<div class="serving-feature" ${i===current.index?'':'inert'}>${feature(i)}</div>`;
}
function thumbnail(i){
 const d=current.items[i];
 return `<button data-plate="${i}" aria-pressed="${i===current.index}" aria-label="${esc(d.name)}"><img alt="" src="${esc(d.photo.small||d.photo.src)}"></button>`;
}
export function tableShowcase(data){
 if(!data.items.length){current=null;return '';}
 const previous=current?.items[current.index]?.id;
 const index=data.key===current?.key?Math.max(0,data.items.findIndex(d=>d.id===previous)):0;
 current={...data,index};
 const multiple=data.items.length>1;
 const windowIds=dishWindow(data.items.length,index);
 return `<div class="serving-stage" role="region" aria-label="Meal ideas">
 ${multiple?rotationButton():''}
 <div class="serving-stack" aria-live="off">${windowIds.map(slide).join('')}</div>
 ${multiple?`<div class="tasting">
 <button data-shift="-1" aria-label="Previous dish">${icon.left}</button>
 ${windowIds.map(thumbnail).join('')}
 <button data-shift="1" aria-label="Next dish">${icon.right}</button></div>
 <span class="dish-announcement" role="status" aria-atomic="true"></span>`:''}</div>`;
}

// A fresh interval follows every interruption. There is no catch-up when
// returning from a recipe, a background tab, or a different page.
export function rotationClock(advance,clock=globalThis){
 let timer;
 function stop(){
  clock.clearTimeout(timer);
  timer=undefined;
 }
 function restart(){
  stop();
  timer=clock.setTimeout(advance,delay);
 }
 return {restart,stop};
}

let unmount;
export function mountTable(stage){
 unmount?.();unmount=null;
 if(!stage||!current)return;
 const view=current;
 view.onView?.(view.items[view.index]);
 const control=stage.querySelector('.rotation-toggle');
 if(!control)return;
 const stack=stage.querySelector('.serving-stack'),next=stage.querySelector('[data-shift="1"]');
 const slides=new Map(),plates=new Map();
 const elements=stack.querySelectorAll('.serving-feature');
 stage.querySelectorAll('[data-plate]').forEach((button,offset)=>{
  const i=Number(button.dataset.plate);
  slides.set(i,elements[offset]);plates.set(i,button);
 });
 const notice=stage.querySelector('.dish-announcement'),ring=control.querySelector('.rotation-fill');
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const reduced=()=>motion.matches||document.body.classList.contains('reduced-motion');
 const dialog=document.querySelector('#dialog');
 const events=new AbortController();
 const listen=(target,type,fn,options={})=>target.addEventListener(type,fn,{...options,signal:events.signal});
 let paused=savedPause()||reduced(),visible=!window.IntersectionObserver,hover=false,touch=null,progress;
 const clock=rotationClock(()=>{if(canRun())select(1,true);else stop();});
 function canRun(){
  return !events.signal.aborted&&!paused&&visible&&stage.isConnected&&!document.hidden&&!dialog?.open&&!hover&&!touch&&
   !stage.querySelector('.serving-feature :focus-visible, .tasting :focus-visible');
 }
 function stop(){
  clock.stop();
  progress?.cancel();progress=null;
 }
 function restart(){
  stop();
  if(!canRun())return;
  if(!reduced())progress=ring.animate?.([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:delay,fill:'forwards'});
  clock.restart();
 }
 function updateControl(){
  const label=paused?'Play dish rotation':'Pause dish rotation';
  control.toggleAttribute('data-paused',paused);
  control.setAttribute('aria-label',label);
  control.title=label;
  restart();
 }
 function select(delta,automatic=false){
  if(!delta){restart();return;}
  const size=view.items.length,before=view.index;
  view.index=(before+delta+size)%size;
  stage.style.setProperty('--turn',delta>0?'-38deg':'38deg');
  slides.get(before).setAttribute('inert','');
  plates.get(before).setAttribute('aria-pressed','false');
  const indices=dishWindow(size,view.index);
  for(const [i,element] of slides){
   if(indices.includes(i))continue;
   element.remove();plates.get(i).remove();
   slides.delete(i);plates.delete(i);
  }
  // Insert only incoming dishes. Reuse the active image and button so keyboard
  // focus and loaded photos survive the window shifting in either direction.
  let anchor=next;
  for(const i of indices.reverse()){
   if(!slides.has(i)){
    stack.insertAdjacentHTML('beforeend',slide(i));
    anchor.insertAdjacentHTML('beforebegin',thumbnail(i));
    slides.set(i,stack.lastElementChild);plates.set(i,anchor.previousElementSibling);
   }
   anchor=plates.get(i);
  }
  slides.get(view.index).removeAttribute('inert');
  plates.get(view.index).setAttribute('aria-pressed','true');
  const dish=view.items[view.index];
  view.onView?.(dish);
  if(!automatic)notice.textContent=dish.name;
  restart();
 }
 listen(control,'click',()=>{
  paused=!paused;
  try{if(paused)localStorage.setItem(preference,'1');else localStorage.removeItem(preference);}catch{}
  updateControl();
 });
 listen(stage,'click',e=>{
  const button=e.target.closest('.tasting button');
  if(button)select(Number(button.dataset.shift)||Number(button.dataset.plate)-view.index);
 });
 // A stationary pointer above a newly mounted slide must not block the first change.
 listen(stage,'pointermove',e=>{
  if(e.pointerType!=='mouse')return;
  const over=!control.contains(e.target);
  if(hover!==over){hover=over;restart();}
 });
 listen(stage,'pointerleave',()=>{if(hover){hover=false;restart();}});
 listen(stage,'focusin',restart);
 listen(stage,'focusout',()=>queueMicrotask(()=>{if(!events.signal.aborted)restart();}));
 listen(stage,'touchstart',e=>{
  touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
  stop();
 },{passive:true});
 listen(stage,'touchend',e=>{
  const start=touch;touch=null;
  if(start){
   const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;
   if(Math.abs(dx)>46&&Math.abs(dx)>Math.abs(dy)*1.5){
    if(e.cancelable)e.preventDefault();
    select(dx<0?1:-1);return;
   }
  }
  restart();
 },{passive:false});
 listen(stage,'touchcancel',()=>{touch=null;restart();});
 listen(document,'visibilitychange',restart);
 listen(motion,'change',()=>{paused=savedPause()||reduced();updateControl();});
 // Opening a dialog may not deliver pointerleave to the underlying slide.
 const modals=new MutationObserver(()=>{if(dialog.open)hover=false;restart();});
 if(dialog)modals.observe(dialog,{attributes:true,attributeFilter:['open']});
 const viewport=window.IntersectionObserver&&new IntersectionObserver(entries=>{
  const entry=entries[entries.length-1];
  visible=entry.isIntersecting&&entry.intersectionRatio>=0.2;
  restart();
 },{threshold:0.2});
 viewport?.observe(stage);
 updateControl();
 unmount=()=>{events.abort();modals.disconnect();viewport?.disconnect();stop();};
}
