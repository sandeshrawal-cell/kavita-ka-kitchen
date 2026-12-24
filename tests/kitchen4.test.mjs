import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {eligible,parseSearch,planWeek,recommend,coordinatedMenu,scaleRecipe,quantity,MEALS,suggestedMealForPlan} from '../src/core.js';
import {substitutes,shoppingList} from '../src/intelligence.js';
import {saveCooking,readCooking} from '../src/cooking-session.js';
import {methodBatch,stepAdjustments} from '../src/method-scale.js';
import {toEnglishSearch} from '../src/i18n.js';
test('Hindi and Gujarati food rules work even with English controls',()=>{
 for(const [text,food,exclusion] of [['મગફળી વગર બટાકા','potato','peanut'],['तिल के बिना पनीर','paneer','sesame'],['आलू सोया के बिना','potato','soy'],['ઘઉં વગર પનીર','paneer','wheat']]){
  const f=parseSearch(toEnglishSearch(text));
  assert.equal(f.query,food);assert.deepEqual(f.exclusions,[exclusion]);
 }
});
const read=path=>JSON.parse(fs.readFileSync(new URL('../public/data/'+path+'.json',import.meta.url)));
const dishes=read('all-dishes'),byId=id=>dishes.find(d=>d.id===id),party={mode:'home',adults:4},start='2026-12-28';
test('the calendar honours a dinner search for dishes that also suit lunch',()=>{
 const selected=[byId('corn-palak')],f=parseSearch('dinner for 2 kids');
 assert.ok(selected[0].categories.includes('Lunch')&&selected[0].categories.includes('Dinner'));
 assert.equal(suggestedMealForPlan(null,f.category,selected),'Dinner');
 assert.equal(suggestedMealForPlan('Lunch',f.category,selected),'Lunch');
 assert.equal(suggestedMealForPlan(null,'Any',selected),'Lunch');
});
test('no tagged allergen passes singular, plural, common synonym, or manual copy',()=>{
 for(const [word,tag] of [['peanut','peanut'],['peanuts','peanut'],['groundnut','peanut'],['milk','milk'],['dairy','milk'],['soy','soy'],['soya','soy'],['sesame','sesame'],['til','sesame'],['gluten','gluten'],['tree nuts','tree nuts']]){
  const tagged=dishes.filter(d=>d.allergens.includes(tag));assert.ok(tagged.length);
  for(const d of tagged)assert.equal(eligible(d,{party},{allowRepeat:true,exclusions:[word]}),false,word+' '+d.name);
 }
 assert.deepEqual(substitutes('paneer',byId('achari-paneer'),{party},{exclusions:['soy']}),[]);
});
test('a deliberate repeat can bypass only rotation',()=>{
 const d=byId('achari-paneer'),s={history:[{dishIds:[d.id],date:start}]},at=Date.parse('2027-01-04');
 assert.equal(eligible(d,{party},s,at),false);
 assert.equal(eligible(d,{party},{...s,allowRepeat:true},at),true);
 assert.equal(eligible(d,{party},{...s,allowRepeat:true,hidden:[d.id]},at),false);
 assert.equal(eligible(d,{party},{...s,allowRepeat:true,exclusions:['dairy']},at),false);
});
test('varied weeks, pinned meals, correct slots and courses after a snack search',()=>{
 const f=parseSearch('nasta'),one=planWeek(dishes,start,party,f,{}).plan;
 const rows=Object.values(one);
 assert.equal(rows.length,21);
 assert.equal(new Set(rows.map(p=>p.name)).size,21);
 for(const row of rows)assert.ok(byId(row.dishIds[0]).categories.includes(row.meal));
 const key=Object.keys(one)[0],shuffled=planWeek(dishes,start,party,f,{},{[key]:one[key]},'changed').plan;
 assert.deepEqual(one[key],shuffled[key]);assert.notDeepEqual(one,shuffled);
 const next=Object.values(planWeek(dishes,'2027-01-04',party,{},{}).plan);
 assert.notDeepEqual(rows.map(p=>p.name),next.map(p=>p.name));
 for(const d of coordinatedMenu(dishes,party,f,{}).dishes)assert.ok(d.categories.includes(d.course));
});
test('a saved recurring menu stays whole and a paused one is ignored',()=>{
 const rule={weekday:1,meal:'Lunch',dishIds:['dal-tadka','plain-rice'],name:'Monday meal'};
 const select=enabled=>planWeek(dishes,start,party,{},{recurrences:[{...rule,enabled}]}).plan[start+':Lunch'];
 assert.deepEqual(select(true).dishIds,rule.dishIds);assert.notEqual(select(false).name,rule.name);
});
test('quick meals, pantry, ingredient preparation and real potatoes',()=>{
 const quick=dishes.filter(d=>d.categories.includes('Quick Meals'));
 assert.ok(quick.length);assert.ok(quick.every(d=>d.time<=30&&!d.advancePrep&&MEALS.some(m=>d.categories.includes(m))));
 const query=pantry=>recommend(dishes,{category:'Any',query:'potato',pantry:!!pantry},{pantry},Infinity);
 assert.equal(query([{name:'potato',quantity:'0 g'}]).length,0);
 assert.equal(query([{name:'potato',quantity:'1 kg',expiry:'2024-12-24'}]).length,0);
 assert.ok(query().some(d=>d.id==='aloo-matar'));assert.ok(!query().some(d=>d.id==='agedashi-tofu'));
 const items=shoppingList([{ingredients:['onion, sliced','onion'].map(name=>({name,qty:100,unit:'g',group:'Vegetables'}))}],[{name:'onion',quantity:'150 g'}]);
 assert.equal(items.length,1);assert.equal(items[0].qty,50);
});
test('child-only request and per-shot measurements',()=>{
 const p=parseSearch('dinner for 2 kids');assert.equal(p.adults,0);assert.equal(p.kids,2);
 assert.equal(quantity({qty:0.025,unit:'g'}),'0.025 g');
 const r=read('recipes/cafe-latte'),s=scaleRecipe(r,{...party,adults:2});
 assert.deepEqual(stepAdjustments(r.steps[1],r,s,methodBatch(r,s)),[]);
});
test('session restoration is isolated by owner and expires',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 const progress={step:2,id:'masala-khichdi',party},timers=[{name:'rice',id:'timer',end:20000,done:false}];
 saveCooking(storage,'one',progress,timers,10000);
 assert.deepEqual(readCooking(storage,'one',12000),{progress,timers});
 assert.equal(readCooking(storage,'two',12000).progress,null);
 assert.equal(readCooking(storage,'one',90000000).progress,null);
});
test('mixed script corrections and different coffee methods',()=>{
 assert.notDeepEqual(read('recipes/black-filter-coffee').steps,read('recipes/pour-over-coffee').steps);
 for(const [lang,wrong] of [['hi',/[઀-૿]/],['gu',/[ऀ-ॿ]/]])assert.equal(Object.values(read('locales/'+lang+'-recipes')).filter(x=>wrong.test(x)).length,0);
});
