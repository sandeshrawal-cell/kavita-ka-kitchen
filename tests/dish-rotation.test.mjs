import assert from 'node:assert/strict';
import test from 'node:test';
import {rotationClock,tableShowcase} from '../src/table.js';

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
