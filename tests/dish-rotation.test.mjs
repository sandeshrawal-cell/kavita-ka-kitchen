import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {eligible} from '../src/core.js';
import {homeDishOrder} from '../src/inspiration.js';
import {dishWindow,rotationClock,tableShowcase} from '../src/table.js';

const items=['Idli','Dosa','Poha','Upma'].map(name=>({
 id:name.toLowerCase(),name,time:15,photo:{src:'/photos/'+name+'.webp'}
}));
const data={items,key:'four',meal:'Breakfast',servings:2,date:'2026-12-24'};

test('the rotating stage keeps one dish active with a matching recipe, cook action and thumbnail',()=>{
 const before=structuredClone(data);
 const html=tableShowcase(data);
 assert.equal(html.match(/class="serving-feature" inert/g)?.length,3);
 assert.equal(html.match(/aria-pressed="true"/g)?.length,1);
 assert.match(html,/data-plate="0" aria-pressed="true" aria-label="Idli"/);
 assert.match(html,/aria-live="off"/);
 assert.match(html,/aria-label="Pause dish rotation"/);
 for(const {id} of items){
  assert.ok(html.includes('href="/recipe/'+id+'"'));
  assert.ok(html.includes('data-action="cook-pick" data-id="'+id+'"'));
 }
 assert.deepEqual(data,before);
});

test('every eligible catalogue recipe gets a turn with only four mounted at once',()=>{
 const {featured}=JSON.parse(readFileSync(new URL('../public/data/manifest.json',import.meta.url),'utf8'));
 const filters={party:{mode:'home',adults:2}};
 const eligibleDishes=featured.filter(d=>eligible(d,filters,{}));
 const order=homeDishOrder(eligibleDishes,{random:()=>0.37});
 assert.ok(order.length>1000);
 assert.equal(order.length,eligibleDishes.length);
 assert.equal(new Set(order.map(d=>d.canonicalId||d.id)).size,order.length);
 assert.ok(order.some(d=>d.side));
 assert.ok(order.some(d=>d.categories.includes('Desserts')));
 const html=tableShowcase({...data,items:order,key:'catalogue'});
 assert.equal(html.match(/class="serving-feature"/g).length,4);
 assert.equal(html.match(/data-plate=/g).length,4);
 assert.doesNotMatch(html,/data-plate="4"/);
 for(let i=0;i<order.length;i++){
  const positions=dishWindow(order.length,i);
  assert.equal(new Set(positions).size,4);
  assert.ok(positions.every(j=>order[j]));
  assert.ok(positions.includes(i));
  if(i+1<order.length)assert.ok(positions.includes(i+1));
 }
 assert.deepEqual(dishWindow(order.length,4),[3,4,5,6]);
 assert.deepEqual(dishWindow(2,1),[0,1]);
 assert.deepEqual(dishWindow(0,0),[]);
 const hidden=order.slice(0,5).map(d=>d.id);
 const allowed=featured.filter(d=>eligible(d,filters,{hidden}));
 const filtered=homeDishOrder(allowed,{plannedId:hidden[0]});
 assert.equal(filtered.length,order.length-hidden.length);
 assert.ok(filtered.every(d=>!hidden.includes(d.id)));
});

test('fresh picks precede cards and recent dishes, with no duplicate aliases or unreviewed photos',()=>{
 const pool=Array.from({length:15},(_,i)=>({
  id:'d'+i,recipeStatus:'complete',photo:{src:'dish.webp',status:'reviewed'},categories:[i%2?'Lunch':'Snacks']
 }));
 const candidates=[...pool,{...pool[0],canonicalId:'d0',id:'alias'},
  {...pool[0],id:'untested',photo:{src:'untested.jpg'}},{...pool[0],id:'draft',recipeStatus:'draft'}];
 const order=homeDishOrder(candidates,{recent:['d2','d1'],cards:[pool[3]],plannedId:'d4',random:()=>0.5});
 assert.equal(order.length,15);
 assert.equal(order[0].id,'d4');
 assert.equal(order.filter(d=>d.id==='d0'||d.id==='alias').length,1);
 assert.deepEqual(order.slice(-3).map(d=>d.id),['d3','d2','d1']);
 assert.deepEqual(homeDishOrder([]),[]);
});

test('only the saved dish receives planned servings and a meal slot',()=>{
 const dishes=items.map(d=>({...d,categories:['Desserts']}));
 const html=tableShowcase({...data,items:dishes,key:'saved',plannedId:'dosa',plannedServings:6,plan:{_id:'slot'}});
 assert.equal(html.match(/Fresh pick · Desserts/g).length,3);
 assert.equal(html.match(/Planned meal · Breakfast/g).length,1);
 assert.equal(html.match(/6 servings/g).length,1);
 assert.equal(html.match(/2 servings/g).length,3);
 assert.match(html,/data-id="dosa" data-meal="Breakfast"/);
 assert.doesNotMatch(html,/data-id="idli" data-meal/);
 assert.equal(tableShowcase({...data,items:[]}), '');
});

test('a single eligible dish has no autoplay or navigation controls',()=>{
 const html=tableShowcase({...data,key:'one',items:items.slice(0,1)});
 assert.doesNotMatch(html,/rotation-toggle|data-shift|data-plate|inert/);
 assert.match(html,/href="\/recipe\/idli"/);
});

test('manual interaction resets the five-second interval and unmount cancels pending work',()=>{
 let now=0,count=0,id=0;
 const pending=new Map();
 const clock={
  setTimeout(fn,ms){pending.set(++id,{fn,due:now+ms});return id;},
  clearTimeout(key){pending.delete(key);}
 };
 const tick=ms=>{
  now+=ms;
  for(const [key,event] of pending)if(event.due<=now){pending.delete(key);event.fn();}
 };
 const timer=rotationClock(()=>{count++;timer.restart();},clock);
 timer.restart();tick(4999);assert.equal(count,0);
 timer.restart();timer.restart();assert.equal(pending.size,1);
 tick(4999);assert.equal(count,0);
 tick(1);assert.equal(count,1);
 timer.stop();tick(60000);assert.equal(count,1);assert.equal(pending.size,0);
 timer.restart();tick(5000);assert.equal(count,2);
 timer.stop();
});
