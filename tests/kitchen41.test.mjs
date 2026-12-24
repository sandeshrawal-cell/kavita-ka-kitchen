import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseSearch,recommend,planWeek,scaleRecipe,ingredientAllergens} from '../src/core.js';
import {configureLanguage,toEnglishSearch,translate} from '../src/i18n.js';
import {shoppingList,neededAfterPurchase} from '../src/intelligence.js';
import {methodBatch,cookingStep,scaleYield} from '../src/method-scale.js';
import {saveGuestGrocery,readGuestGrocery} from '../src/guest-plans.js';

const read=file=>JSON.parse(fs.readFileSync(new URL('../public/data/'+file+'.json',import.meta.url)));
const all=read('manifest').featured,party={mode:'home',adults:2};
const by=id=>all.find(d=>d.id===id);
const matches=(text,opts={})=>recommend(all,{party,category:'Any',...parseSearch(toEnglishSearch(text),all,text),...opts},{},Infinity);

test('every displayed name resolves before filters, including Gujarati vowel signs',()=>{
 try{
  for(const lang of ['en','hi','gu']){
   configureLanguage(lang,lang==='en'?{}:{...read('locales/'+lang+'-ui'),...read('locales/'+lang+'-recipes')});
   for(const d of all){
    const label=translate(d.name),f=parseSearch(label,all,label);
    assert.ok(f.targetIds?.includes(d.id),label);
    assert.equal(recommend([d],{category:'Any',party,...f},{},1)[0]?.exact,true,label);
   }
  }
 }finally{configureLanguage('en');}
 for(const q of ['चिली पनीर ड्राई','ચિલી પનીર ડ્રાય'])assert.equal(matches(q)[0].name,'Chilli Paneer Dry');
 assert.equal(matches('Mini Tiffin')[0].name,'Mini Tiffin');
 assert.ok(matches('Mini Tiffin',{cuisine:'Punjabi'}).every(d=>d.cuisine==='Punjabi'));
});

test('dietary lists and allergy language constrain even fallback ideas',()=>{
 for(const [q,prohibited] of [['soy free',['soy']],['I have a peanut allergy',['peanut']],['without peanuts and tree nuts',['peanut','tree nuts']],['gluten free dinner',['gluten']],['zzzzz without peanuts and tree nuts',['peanut','tree nuts']]]){
  const rows=matches(q);assert.ok(rows.length>0,q);
  assert.ok(rows.every(d=>![...d.allergens,...ingredientAllergens(d.ingredients)].some(a=>prohibited.includes(a))),q);
 }
 for(const q of ['no onion-garlic dinner','બટાકા ડુંગળી લસણ વગર','बिना प्याज लहसुन','no potato onion garlic']){
  const rows=matches(q);assert.ok(rows.length>0,q);
  assert.ok(rows.every(d=>!d.ingredients.some(x=>/onion|garlic/i.test(x))),q);
 }
 assert.equal(matches('allergic to').length,0);
 assert.ok(!matches('gluten free dinner').some(x=>x.id==='pasta-arrabbiata'));
});

test('pantry keys do not treat steaming, boiled or pineapple as stock',()=>{
 for(const [name,ingredient] of [['tea','steamed cabbage'],['oil','boiled potato'],['apple','pineapple']]){
  const d={...by('aloo-gobi'),ingredients:[ingredient]};
  const query=()=>recommend([d],{party,category:'Any',pantry:true},{pantry:[{name}]});
  assert.equal(query().length,0);d.ingredients=[name,'salt'];
  assert.deepEqual(query()[0].pantryMissing,['salt']);
 }
});

test('active time, added waits and adjusted yields agree with the cooking step',()=>{
 for(const id of ['dry-fruit-shake','mini-pizza','margherita-pizza']){
  const d=by(id);assert.equal(d.time,d.activeMinutes+d.prepMinutes);
  assert.ok(!d.categories.includes('Quick Meals'));assert.ok(d.time>30);
 }
 const r=read('recipes/aloo-tikki-burger'),s=scaleRecipe(r,party),b=methodBatch(r,s);
 const bun=r.ingredients.find(i=>i.name.includes('buns')).name;
 assert.match(scaleYield(bun,bun,r,s),/2 pieces/);
 assert.match(cookingStep(r.steps[1],r.steps[1],r,s,b),/2 equal portions/);
 assert.match(cookingStep(r.steps[2],r.steps[2],r,s,b),/17.5 ml.*4–5 minutes/);
 for(const lang of ['hi','gu'])assert.match(cookingStep(r.steps[1],read('locales/'+lang+'-recipes')[r.steps[1]],r,s,b),/^2 /);
});

test('Thursday evening leaves ten slots and repeating children’s meals retain portions',()=>{
 const kids={mode:'home',adults:0,kids:2},from='2026-12-24',start='2026-12-21',key=from+':Dinner';
 const rule={weekday:4,meal:'Dinner',name:'Dinner',dishIds:['aloo-gobi'],party:kids};
 const future=(state={},allowRepeats=false)=>planWeek(all,start,party,{}, {recurrences:[rule],...state},{},start,{from,firstMeal:2,allowRepeats});
 const result=future();assert.equal(Object.keys(result.plan).length,10);
 assert.deepEqual(result.plan[key].party,kids);
 const used={history:[{date:'2026-12-23T12:00:00',dishIds:rule.dishIds}]};
 assert.equal(future(used).conflicts[0]?.repeatable,true);
 assert.deepEqual(future(used,true).plan[key].party,kids);
 assert.equal(future({exclusions:['potato']},true).plan[key],undefined);
});

test('stock is spent once in expiry order and purchases survive increases',()=>{
 const meal=(date,qty)=>({date,ingredients:[{name:'paneer',group:'Dairy',unit:'g',qty}]});
 const stock=[{name:'paneer',quantity:'100 g'},{name:'paneer',quantity:'200 g',expiry:'2026-12-25'}];
 const [item]=shoppingList([meal('2026-12-28',920),meal('2026-12-24',150)],stock,'2026-12-24');
 assert.equal(item.qty,820);
 let value;const storage={setItem:(k,v)=>value=v,getItem:()=>value};
 saveGuestGrocery(storage,item.key,500);
 assert.equal(neededAfterPurchase(item,readGuestGrocery(storage)[item.key]).qty,320);
 assert.equal(neededAfterPurchase(item,820).qty,0);
 assert.equal(neededAfterPurchase(item,0).qty,820);
});
