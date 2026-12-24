export const VERSION = '4.1.0';
export const MODES = {home:'Home Kitchen',office:'Corporate / Office',factory:'Factory / Canteen',event:'Wedding / Event'};
export const MEALS = ['Breakfast','Lunch','Dinner'];
export function suggestedMealForPlan(target,category,selected){
  if(MEALS.includes(target))return target;
  if(MEALS.includes(category))return category;
  return (selected.length===1&&MEALS.find(meal=>selected[0]?.categories?.includes(meal)))||'Dinner';
}
export const CATEGORIES = ['Breakfast','Lunch','Dinner','Snacks','Street Food','Sabzi/Curries','Dal/Legumes','Rice','Breads','One-Pot Meals','Soups','Salads','Chaats','Sandwiches','Wraps','Desserts','Indian Sweets','Cakes & Bakes','Shakes','Smoothies','Juices','Mocktails','Coffee','Tea','Hot Drinks','Cold Drinks','Kids Meals','Lunchbox','Quick Meals','High Protein Vegetarian','Light Meals','Jain','No Onion-Garlic','Vrat/Fasting','Guest Menus','Party Food','Festival Food','Leftover Recipes'];
export const norm = x => String(x ?? '').normalize('NFKC').trim().toLowerCase();
export const slug = x => norm(x).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const dayKey = (d = new Date()) => new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
export const addDays = (day,n) => {const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return dayKey(d);};
export const monday = (d=new Date()) => addDays(dayKey(d),-((d.getDay()+6)%7));
export const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const currency = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
export const unique = a => [...new Set(a)];
export const uid = () => crypto.randomUUID();
const ALIASES = {aloo:'potato',batata:'potato',bateta:'potato',pyaz:'onion',pyaaz:'onion',kanda:'onion',lasun:'garlic',lahsun:'garlic',adrak:'ginger',gajar:'carrot',dahi:'curd',yogurt:'curd',yoghurt:'curd',palak:'spinach',matar:'peas',gobhi:'cauliflower',besan:'gram flour',maida:'flour',tofu:'tofu',doodh:'milk',dudhi:'bottle gourd',lauki:'bottle gourd',aubergine:'brinjal',eggplant:'brinjal',chana:'chickpeas',rajma:'kidney beans',kaju:'cashew'};
export const ingredientKey = n => Object.hasOwn(ALIASES,norm(n))?ALIASES[norm(n)]: norm(n).replace(/tomatoes/g,'tomato').replace(/potatoes/g,'potato');
// Preserve the plant name so nut and soy exclusions still apply.
export const dairyEvidenceText = text => String(text)
  .replace(/\b(coconut|oat|rice|soy|soya|almond|cashew|peanut) milk\b/gi,'$1 drink')
  .replace(/\bcoconut cream\b/gi,'coconut paste')
  .replace(/\b(peanut|almond|cashew|cocoa) butter\b/gi,'$1 paste')
  .replace(/\bbutter beans?\b/gi,'lima beans');

// Use the same evidence for catalogue tags and private recipes. Inspect each
// ingredient separately so e.g. "almond", "milk" never becomes almond milk.
const foodWords = text => norm(text).replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const milkFoods = /\b(milk|dairy|whey|casein|curd|paneer|cream|butter|ghee|cheese|yogurt|yoghurt|buttermilk|ricotta|mozzarella|cheddar|halloumi|burrata|feta|parmesan|queso|khoya|mawa|malai|dahi|doodh)\b/;
const peanutFoods = /\b(peanuts?|ground ?nuts?|shengdana|moongphali|mungfali|singdana)\b/;
const treeNutFoods = /\b(almonds?|badam|cashews?|kaju|pistachios?|pista|walnuts?|akhrot|hazelnuts?|pecans?|macadamias?|brazil nuts?|pine nuts?|tree nuts?|candlenuts?)\b/;
const soyFoods = /\b(soy|soya|soybeans?|tofu|miso|edamame|tempeh|tamari)\b/;
const sesameFoods = /\b(sesame|tahini|til|gingelly)\b/;
function glutenEvidence(name){
 // Keep ambiguous generic flours and noodles excluded. Avoid treating
 // specific grain or pulse flours as wheat just because they say "flour".
 const text=name.replace(/\b(?:gram|rice|buckwheat|sorghum|millet|bajra|corn|jowar|maize|chickpea|arrowroot|urad dal|pea|soy|ragi|amaranth|chestnut|almond|coconut|tapioca|potato) flour\b/g,'')
   .replace(/\b(?:glass|rice) noodles?\b|\bpav bhaji masala\b|\brice rava\b/g,'');
 return /\b(gluten|wheat|atta|maida|semolina|sooji|suji|rava|rye|barley|bulgur|spelt|seitan|flour|pasta|noodles?|pav|pao|flatbreads?|breads?|breadcrumbs?|buns?|ciabatta|spaghetti|penne|fusilli|rigatoni|farfalle|orzo|macaroni|lasagn[ae]|baguettes?|biscuits?|cookies?|crackers?|wafers?|vermicelli|couscous|naan|puff pastry|phyllo|filo|soy sauce|soya sauce)\b/.test(text);
}
export function ingredientAllergens(ingredients){
 const names=ingredients.map(i=>foodWords(typeof i==='string'?i:i.name));
 return [
   names.some(n=>milkFoods.test(dairyEvidenceText(n)))&&'milk',
   names.some(glutenEvidence)&&'gluten',
   names.some(n=>peanutFoods.test(n))&&'peanut',
   names.some(n=>treeNutFoods.test(n))&&'tree nuts',
   names.some(n=>sesameFoods.test(n))&&'sesame',
   names.some(n=>soyFoods.test(n))&&'soy'
 ].filter(Boolean);
}

const exclusionGroups = new Map([
 ['dairy','milk'],['milk','milk'],['milk products','milk'],['dairy products','milk'],
 ['peanut','peanut'],['peanuts','peanut'],['groundnut','peanut'],['groundnuts','peanut'],['ground nuts','peanut'],['ground nut','peanut'],['moongphali','peanut'],['singdana','peanut'],
 ['nut','nuts'],['nuts','nuts'],['tree nut','tree nuts'],['tree nuts','tree nuts'],
 ['soy','soy'],['soya','soy'],['soybean','soy'],['soybeans','soy'],['soy beans','soy'],
 ['sesame','sesame'],['sesame seeds','sesame'],['til','sesame'],['gluten','gluten'],['wheat','gluten']
]);
function exclusionConflict(d,ingredients,exclusions){
 if(!exclusions.length)return false;
 if(!d.ingredientsComplete||!ingredients.length)return true;
 let tags,names;
 for(const raw of exclusions){
   const term=ingredientKey(foodWords(raw).replace(/^no\s+/,''));
   if(!term)continue;
   if(/\b(fried|frying)\b/.test(term)){if(d.fried||d.method==='fry')return true;continue;}
   const group=exclusionGroups.get(term);
   if(group){
     if(!tags)tags=new Set([...ingredientAllergens(ingredients),...(d.allergens||[]).map(a=>exclusionGroups.get(foodWords(a))||foodWords(a))]);
     if(tags.has(group)||(group==='nuts'&&(tags.has('tree nuts')||tags.has('peanut'))))return true;
   }else{
     // Also cover plurals in free text, e.g. "onions" vs "onion, minced".
     if(!names)names=ingredients.map(foodWords);
     const variants=[term];
     if(term.endsWith('ies'))variants.push(term.slice(0,-3)+'y');
     else if(term.length>3&&term.endsWith('s')&&!term.endsWith('ss'))variants.push(term.slice(0,-1));
     if(names.some(name=>variants.some(n=>name===n||name.includes(n)||n.includes(name))))return true;
   }
 }
 return false;
}
export const UNSAFE = /\b(eggs?|anda|omelette|omelet|chicken|mutton|beef|pork|fish|prawns?|shrimp|meat|bacon|ham|gelatin|gelatine|lard|anchovy|anchovies|oyster sauce|fish sauce|animal rennet)\b/i;
export const ROOTS = /\b(potato|onion|garlic|ginger|carrot|beetroot|radish|turnip|yam|sweet potato|mushroom|tapioca|peanuts?|groundnuts?|aloo|batata|bateta|pyaz|pyaaz|lasun|lahsun|adrak|gajar|mooli)\b/i;
export function vegetarianText(text){return !UNSAFE.test(norm(text).replace(/\beggless\b|\bno eggs?\b|\begg.free\b|\bplant.based chicken\b|\beggplant\b/g,''));}
export const COMMON_SIDES = new Set(['roti','plain rice','jeera rice','curd','chaas','papad','salad','pickle']);
export function headcount(p){
  const num=(v,name,max=100000)=>{const n=Number(v??0);if(!Number.isFinite(n)||n<0||n>max||!Number.isInteger(n))throw new Error(`${name} must be a whole number from 0 to ${max}.`);return n;};
  if(!MODES[p.mode||'home'])throw new Error('Choose a kitchen mode.');
  const adults=num(p.adults,'Adults'),kids=num(p.kids,'Kids'),guests=num(p.guests,'Guests');
  const total=adults+kids+guests;
  const buffer=Number(p.buffer||0);if(!Number.isFinite(buffer)||buffer<0||buffer>50)throw new Error('Buffer must be between 0% and 50%.');
  if(!total||total>100000)throw new Error('Enter between 1 and 100,000 people.');
  const jainMeals=num(p.jainMeals,'Jain meals');if(jainMeals>total)throw new Error('Jain meals are included in total attendance and cannot exceed it.');
  return {adults,kids,guests,total,jainMeals,buffer,servings:Math.ceil(total*(1+buffer/100)-1e-9),equivalent:(adults+guests+kids*0.6)*(1+buffer/100)};
}
export function lockedUntil(d,history=[],at=Date.now()){
  if(d.side||COMMON_SIDES.has(norm(d.name)))return null;
  const dates=history.filter(h=>{const cooked=new Date(h.date).getTime();return (cooked<=at||(h.planned&&cooked-at<8*86400000))&&((h.dishIds||[h.dishId]).includes(d.id)||(h.canonicalIds||[]).includes(d.canonicalId)||norm(h.baseName||h.name)===norm(d.baseName||d.name));}).map(h=>new Date(h.date).getTime()+8*86400000).filter(n=>Number.isFinite(n)&&n>at);
  return dates.length?new Date(Math.max(...dates)).toISOString():null;
}
export function scaleSuitability(d,servings,mode='home'){
  if(mode==='home'&&servings<=20)return 10;
  const base=d.bulkScore??(['dal','rice','onepot','stew','curry','blend'].includes(d.method)?9:6);
  const penalty=(servings>=1000?3:servings>=300?2:servings>=50?1:0)*(d.individualPrep?2:0.25);
  return Math.max(0,Math.min(10,Math.round(base-penalty)));
}
export function recipeDietaryFacts(recipe){
 if(!recipe||recipe.status!=='complete'||!recipe.steps?.length)return {};
 const text=recipe.steps.join(' '),ingredients=recipe.ingredients.map(i=>typeof i==='string'?i:i.name).join(' ');
 // Fermentation instructions, unlike soaking or resting alone, require review.
 return {yeast:/\byeast\b/i.test(ingredients),overnightFermentation:! /ferment/i.test(text)?false:/overnight/i.test(text)?true:null};
}
export const JAIN_CHOICES = [['onionGarlic','Onion and garlic'],['roots','Roots and tubers'],['brinjal','Brinjal / aubergine'],['freshGinger','Fresh ginger'],['driedGinger','Dried ginger'],['peanuts','Peanuts'],['tapioca','Sabudana / tapioca'],['honey','Honey'],['mushrooms','Mushrooms'],['yeast','Yeast'],['overnightFermentation','Overnight fermentation']];
export function confirmedJainRules(r){return r?.confirmed===true&&JAIN_CHOICES.every(([key])=>typeof r[key]==='boolean');}
export function matchesJainRules(d,r){
 if(!confirmedJainRules(r)||!d.ingredientsComplete)return false;
 const names=d.ingredients.map(x=>ingredientKey(typeof x==='string'?x:x.name));
 const checks={onionGarlic:/\b(onions?|garlic|shallots?|leeks?|scallions?|chives?|pyaz|pyaaz|kanda|lasun|lahsun)\b/i,roots:/\b(potato(?:es)?|carrots?|beetroots?|radish|turnips?|yams?|cassava|arrowroot|arbi|taro|suran|aloo|batata|bateta|gajar|mooli|fresh turmeric)\b/i,brinjal:/\b(brinjal|aubergine|eggplant|baingan|ringan|vangi)\b/i,peanuts:/\b(peanuts?|groundnuts?|shengdana)\b/i,tapioca:/\b(sabudana|tapioca|sago)\b/i,honey:/\bhoney\b/i,mushrooms:/\bmushrooms?\b/i,yeast:/\byeast\b/i};
 for(const [key,re] of Object.entries(checks))if(r[key]&&names.some(n=>re.test(n)))return false;
 for(const n of names)if(/\b(ginger|adrak|sonth|saunth)\b/i.test(n)){const dried=/dried|dry|powder|sonth|saunth/i.test(n);if(r[dried?'driedGinger':'freshGinger'])return false;}
 if(r.yeast&&d.dietaryFacts?.yeast===true)return false;
 if(r.overnightFermentation&&d.dietaryFacts?.overnightFermentation!==false)return false;
 return true;
}
export function eligible(d,f={},s={},at=Date.now()){
  if(d.vegetarian!==true||d.eggless!==true||!vegetarianText([d.name,...d.ingredients].join(' ')))return false;
  if(f.party?.kids>0&&!Number(f.party.adults||0)&&!Number(f.party.guests||0)&&(/\b(?:coffee|espresso|caffeine|black tea|green tea|matcha|tea leaves)\b/i.test([d.name,...d.ingredients].join(' '))||d.method==='coffee'))return false;
  if((s.hidden||[]).includes(d.id)||(s.hidden||[]).includes(d.canonicalId))return false;
  if(s.allowRepeat!==true&&lockedUntil(d,s.history,at))return false;
  if((f.jain||f.category==='Jain'||f.party?.jainMeals>0) && !matchesJainRules(d,f.jainRules))return false;
  if((s.exclusions?.length||f.exclusions?.length)&&exclusionConflict(d,d.ingredients.map(ingredientKey),unique([...(s.exclusions||[]),...(f.exclusions||[])])))return false;
  const serving=f.party?headcount(f.party).servings:2;
  if(f.party?.mode!=='home'&&scaleSuitability(d,serving,f.party?.mode)<4)return false;
  if(f.equipment?.length&&d.equipment?.some(e=>!f.equipment.includes(e)))return false;
  return true;
}
export function preferenceScore(d,s={}){
  const p=s.preferences?.[d.id]||{},r=s.ratings?.[d.id];
  return (p.cooked||0)*5+((s.favorites||[]).includes(d.id)?3:0)+(r?.count?r.sum/r.count:Number(r)||0)+Object.values(s.votes?.[d.id]||{}).reduce((a,v)=>a+Number(v)*2,0)-(p.skipped||0)*2-((s.hidden||[]).includes(d.id)?100:0);
}
// Quantities are optional in the pantry, but explicit empty stock and items past
// their date must never drive suggestions, even when ranking a future meal.
export function usableStock(items=[],today=dayKey()){
 return items.filter(item=>{
   if(typeof item==='string')return !!item.trim();
   if(!item?.name?.trim()||item.expiry&&item.expiry<today)return false;
   const amount=String(item.quantity??'').trim().match(/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)/);
   return !amount||Number(amount[0])>0;
 });
}
// Only remove preparation instructions for recognizable raw items. Products
// such as tomato paste, onion powder and potato starch remain separate.
export function groceryIngredient(name){
 const raw=ingredientKey(name).replace(/^plain (?:curd|yogh?urt)$/,'curd').replace(/\s+\(\d+ pieces?\)$/,''),base=raw.split(',')[0].trim()
  .replace(/^(?:(?:fresh|ripe|medium|peeled|finely|thinly|chopped|sliced|diced|grated|minced|cubed)\s+)+/,'')
  .replace(/\b(onion|carrot|pepper|cucumber|lemon|lime|capsicum|mushroom|beetroot|zucchini|radish|eggplant|brinjal)s$/,'$1')
  .replace(/\bchill?ies$/,'chilli').replace(/^garlic cloves?$/,'garlic').replace(/^spinach leaves$/,'spinach');
 if(/^(?:(?:red|white|green|yellow|spring|cherry|baby) )?(?:onion|tomato|potato|garlic|ginger|spinach|carrot|cucumber|lemon|lime|capsicum|chilli|mushroom|beetroot|zucchini|radish|eggplant|brinjal|paneer|cauliflower|cabbage|broccoli|coriander leaves)$/.test(base))return ingredientKey(base);
 return raw;
}
const stockCache=new WeakMap();
function stockKeys(arr){
 if(!arr?.length)return [];
 let keys=stockCache.get(arr);
 if(!keys){
  keys=arr.map(x=>groceryIngredient(typeof x==='string'?x:x.name)
   .replace(/^(boiled|cooked|steamed|raw)\s+(potato|rice|peas|beans|chickpeas)$/,'$2')
   .replace(/^(?:black|green|loose|assam) tea(?: leaves)?$|^tea (?:leaves|bags?)$/,'tea')
   .replace(/^(?:olive|vegetable|cooking|sunflower|neutral|groundnut) oil$/,'oil'));
  stockCache.set(arr,keys);
 }
 return keys;
}
const overlap=(a,b)=>{if(!a?.length||!b?.length)return 0;const bKeys=stockKeys(b);return stockKeys(a).filter(n=>bKeys.includes(n)).length;};
const dishIndex=new WeakMap();
export function namedDish(value,items){
 if(!items?.length||!norm(value))return null;
 let index=dishIndex.get(items);
 if(!index){
  index=new Map();
  for(const d of items)for(const n of [d.name,...d.searchNames||[],...(Array.isArray(d.aliases)?d.aliases:[]),...DISH_ALIASES[d.id]||[]]){
   const k=norm(n);if(!index.has(k))index.set(k,[]);
   if(!index.get(k).includes(d.id))index.get(k).push(d.id);
  }
  dishIndex.set(items,index);
 }
 return index.get(norm(value))||null;
}
// Extract exclusions before interpreting pantry stock, cuisine or ingredient requests.
const avoidTerms='spinach|brinjal|coriander|peas|carrots?|capsicum|cauliflower|cheese|butter|rice|coconut|sugar|salt|chillies|chilli|corn|pepper|tree nuts?|ground nuts?|milk products|dairy products|soy beans?|sesame seeds?|fried foods?|onions?|garlic|potatoes|potato|ginger|peanuts?|groundnuts?|wheat|gluten|soybeans?|soya?|milk|dairy|curd|ghee|paneer|sesame|nuts?|almonds?|cashews?|eggs?|tomatoes|tomato|tofu|lactose|mushrooms?|fish|shellfish|mustard|celery|walnuts?|pistachios?';
const restrictionWord='(?:'+avoidTerms+')\\b';
const compound=restrictionWord+'(?:\\s*(?:,|/|&|\\+|-|\\band\\b|\\bor\\b)\\s*'+restrictionWord+')*';
function readRestrictions(q,f){
 const add=(raw)=>{
  const parts=raw.match(new RegExp('\\b'+restrictionWord,'g'))||[raw];
  for(const part of parts){
   const item=ingredientKey(part.replace(/^lactose$/,'milk').replace(/^(onion|almond|cashew|walnut|pistachio|mushroom)s$/,'$1'));
   if(!item||/^(and|or|for|the|a|with|but|i|dinner|breakfast|lunch|please|any|all|more|under|within|food|allergy)$/.test(item))f.needsClarification=true;
   else if(!f.exclusions.includes(item))f.exclusions.push(item);
  }
  return ' ';
 };
 q=q.replace(/[–—‑]/g,'-')
  .replace(/\b(onion|garlic)\s+(garlic|onion)\b/g,'$1 and $2')
  .replace(new RegExp('\\bno\\s+('+compound+'(?:\\s+'+compound+')+)','g'),(_,x)=>add(x))
  .replace(/\b(?:i|we) (?:have|am|are)\s+(?:an? )?(?=[^,.]*(?:allerg|intoleran))/g,' ')
  .replace(new RegExp('\\b('+compound+')[ -]+(?:free|allerg(?:y|ies)|intoleran(?:ce|t))\\b','g'),(_,x)=>add(x))
  .replace(new RegExp("\\b(?:allergic to|allergy to|intolerant to|free from|avoid|without|exclude|no|don't want|do not want)\\s+("+compound+"|[a-z]+(?:\\s*(?:,|and)\\s*[a-z]+)*)",'g'),(whole,x,at,str)=>{if(/^\s*(?:,|and\b|or\b|[&+\/])(?!\s*(?:no|without)\b)/.test(str.slice(at+whole.length)))f.needsClarification=true;return add(x);});
 if(/\b(?:allerg\w*|intoleran\w*|free|without|without_after|exclude|avoid|no)\b|એલર્જી|एलर्जी/.test(q))f.needsClarification=true;
 return q.trim();
}
// Whole-token matching prevents e.g. "tea" matching "steamed".
const DISH_ALIASES = {'paneer-butter-masala':['paneer makhani','butter paneer'],'dal-makhani':['maa ki dal'],'chole':['chana masala','chickpea curry'],'vegetable-biryani':['veg biryani'],'besan-chilla':['besan cheela','gram flour pancake'],'poha':['pohe','flattened rice'],'gulab-jamun':['gulab jamoon']};
const searchTokens = value => norm(value).replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean);
function oneEdit(a,b){
 if(a===b)return true;if(a.length<4||b.length<4||a[0]!==b[0]||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,edits=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return false;
 if(a.length===b.length){if(a[i]===b[j+1]&&a[i+1]===b[j]){i+=2;j+=2;}else{i++;j++;}}
 else if(a.length>b.length)i++;else j++;
 }return edits+(i<a.length||j<b.length?1:0)<=1;
}
export function textMatchScore(d,query){
 const words=searchTokens(query);if(!words.length)return 1;
 const potatoQuery=words.length===1&&ingredientKey(words[0])==='potato';
 if(potatoQuery&&!(d.ingredients||[]).some(name=>/\bpotatoes?\b|\bpotato\b/i.test(name)&&!/\bsweet[\s-]+potato|\bpotato[\s-]+(?:starch|flour|flakes|gnocchi|powder|noodles?)\b/i.test(name)))return 0;
 const names=[d.name,d.baseName,...(Array.isArray(d.aliases)?d.aliases:[]),...(d.searchNames||[]),...(DISH_ALIASES[d.id]||[])].filter(Boolean).map(searchTokens);
 const ingredients=searchTokens([...(d.ingredients||[]).map(ingredientKey),...(d.searchIngredients||[])].join(' '));
 const targets=[...names.flat(),...ingredients];
 const normalized=searchTokens(words.map(ingredientKey).join(' '));
 if(!normalized.every(w=>targets.some(t=>ingredientKey(t)===w||oneEdit(w,t))))return 0;
 const phrase=words.join(' ');
 if(names.some(n=>n.join(' ')===phrase))return 500;
 if(potatoQuery&&names.some(n=>n.some(t=>ingredientKey(t)==='potato')))return 400;
 if(names.some(n=>words.every(w=>n.includes(w))))return 400;
 if(names.some(n=>words.every(w=>n.some(t=>oneEdit(w,t)))))return 300;
 return normalized.every(w=>targets.some(t=>ingredientKey(t)===w))?200:100;
}
export function searchSummary(results,visible){
 const total=results.length,shown=Math.min(Math.max(0,visible),total),remaining=total-shown;
 const matched=results.filter(d=>d.exact!==false).length;
 return {total,shown,remaining,next:Math.min(12,remaining),matched,suggestions:total-matched};
}
export function recommend(dishes,f={},s={},limit=70,at=Date.now()){
  if(f.needsClarification)return [];
  const category=f.category||'Dinner',seen=new Set(),rows=[];
  const today=dayKey(new Date(at)),pantry=usableStock(s.pantry,today),leftovers=usableStock(s.leftovers,today);
  for(const d of dishes){
    if(category!=='Any'&&category!=='Jain'&&!d.categories.includes(category))continue;
    if(category==='Any'&&f.categoryGroup?.length&&!f.categoryGroup.some(c=>d.categories.includes(c)))continue;
    if(!eligible(d,f,s,at))continue;
    if(f.newOnly&&(s.history||[]).some(h=>(h.dishIds||[h.dishId]).includes(d.id)))continue;
    const textScore=f.targetIds?.includes(d.id)?1000:textMatchScore(d,f.query);
    const pantryMatches=overlap(pantry,d.ingredients),leftoverMatches=overlap(leftovers,d.leftoverUses);
    const fits=(!f.cuisine||f.cuisine==='Any'||d.cuisine===f.cuisine)&&(!f.time||((!d.advancePrep||d.prepMinutes)&&d.time<=f.time))&&(!f.effort||d.effort===f.effort)&&(!f.kids||d.kids)&&(!f.pantry||pantryMatches>0)&&(!f.leftovers||leftoverMatches>0);
    if(!fits)continue;
    const exact=textScore>0;
    let score=preferenceScore(d,s)+overlap(f.available,d.ingredients)*6+pantryMatches*4+leftoverMatches*12+(d.kids&&f.party?.kids>0?5:0);
    if(f.party&&f.party.mode!=='home')score+=scaleSuitability(d,headcount(f.party).servings,f.party.mode)*4-(d.individualPrep?10:0);
    if(f.budget&&d.estimatedCost)score+=d.estimatedCost<=f.budget?8:-8;
    if(f.weather==='hot'&&d.nutrition.includes('light'))score+=5;
    if(f.weather==='rainy'&&['onepot','stew','dal'].includes(d.method))score+=5;
    if(d.seasons?.includes(f.season))score+=4;
    for(const person of s.family||[]){score+=overlap(person.likes,d.ingredients)*2-overlap(person.dislikes,d.ingredients)*4;if(person.cuisines?.includes(d.cuisine))score+=3;}
    const row={...d,exact,score,textScore};
    if(f.pantry||f.leftovers){
     const available=new Set(stockKeys(f.pantry?pantry:leftovers)),keys=stockKeys(d.ingredients);
     row.pantryMatched=d.ingredients.filter((x,i)=>available.has(keys[i]));
     row.pantryMissing=d.ingredients.filter((x,i)=>!available.has(keys[i]));
    }
    rows.push(row);
  }
  rows.sort((a,b)=>Number(b.exact)-Number(a.exact)||b.textScore-a.textScore||b.score-a.score||a.name.localeCompare(b.name));
  const matching=rows.some(d=>d.exact)?rows.filter(d=>d.exact):rows;
  return matching.filter(d=>{const key=d.canonicalId||norm(d.baseName||d.name);if(seen.has(key))return false;seen.add(key);return true;}).slice(0,limit);
}
export function parseSearch(text,items,raw=text){
  const targets=namedDish(raw,items)||namedDish(text,items);
  if(targets)return {query:norm(raw),exclusions:[],jain:false,targetIds:targets};
  const numbers={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50};
  let q=norm(text).replace(/\b[a-z]+\b/g,w=>Object.hasOwn(numbers,w)?String(numbers[w]):w),f={exclusions:[]};
  q=readRestrictions(q,f);
  const time=q.match(/(?:under|within|in|up to)\s*(\d+)\s*(?:minutes?|min)\b/);if(time)f.time=Number(time[1]);
  const adults=q.match(/(\d+)\s*adults?\b/),kids=q.match(/(\d+)\s*(?:kids?|child(?:ren)?)\b/);
  const people=q.match(/\bfor\s*(\d+)\b(?!\s*(?:adults?|kids?|child(?:ren)?|minutes?|min)\b)\s*(?:people|persons?|guests?)?/);
  if(adults||kids||people){
    f.kids=Number(kids?.[1]||0);
    f.adults=Number(adults?.[1]??people?.[1]??0);
  }
  const budget=q.match(/(?:₹|rs\.?\s*)(\d+)/);if(budget)f.budget=Number(budget[1]);
  f.jain=/\bjain\b/.test(q);
  const available=q.match(/(?:i have|we have|using)\s+([a-z ,]+?)(?:\s+(?:are available|under|within|but|and we)|[.;]|$)/);
  if(available)f.available=available[1].split(/,|\band\b/).map(ingredientKey).filter(x=>x&&!/^\d|minutes|adults|kids/.test(x));
  for(const c of ['Punjabi','Gujarati','Rajasthani','Italian','Mexican','Thai','South Indian','North Indian'])if(q.includes(norm(c)))f.cuisine=c;
  for(const c of MEALS)if(q.includes(norm(c)))f.category=c;
  const categoryWords=[[/\b(?:sabzi|sabji|shaak)\b/,'Sabzi/Curries'],[/\b(?:farsan)\b/,'Snacks'],[/\b(?:tiffin)\b/,'Lunchbox'],[/\b(?:kathol)\b/,'Dal/Legumes'],[/\b(?:bhaat)\b/,'Rice']];
  if(!f.category){
   if(/\b(?:nasta|nashta)\b/.test(q)){f.category='Any';f.categoryGroup=['Breakfast','Snacks'];}
   else for(const [pattern,category] of categoryWords)if(pattern.test(q)){f.category=category;break;}
  }
  if(/\blight\b/.test(q)&&!f.category)f.category='Light Meals';
  // Remove only understood request clauses; keep the actual dish/ingredient query.
  let remaining=q;
  for(const match of [time,adults,kids,people,budget,available])if(match)remaining=remaining.replace(match[0],' ');
  for(const label of [f.cuisine,f.category])if(label)remaining=remaining.replace(norm(label),' ');
  remaining=remaining.replace(/\b(?:sabzi|sabji|shaak|farsan|tiffin|kathol|bhaat|nasta|nashta)\b/g,' ');
  f.query=remaining.replace(/\b(jain|for|please|show|find|me|ideas|dishes|recipes|something|light|and|we|want|i|need|have|are|available)\b/g,' ').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
  return f;
}
export function scaleRecipe(recipe,party){
  const h=headcount(party),ratio=h.equivalent/(recipe.baseServings||4);
  // Ingredient mass scales linearly. Seasoning reduction is explicit and capped; water varies only for covered-batch recipes.
  const ingredients=recipe.ingredients.map(i=>{let factor=ratio;if(h.servings>=50&&i.scale==='seasoning')factor*=0.85;if(h.servings>=50&&i.scale==='evaporation')factor*=0.9;return {...i,qty:+(i.qty*factor).toFixed(i.qty*factor<0.1?4:2)};});
  const cost=ingredients.reduce((sum,i)=>sum+(i.pricePerUnit||0)*i.qty,0),missingPrices=ingredients.filter(i=>!Number.isFinite(i.pricePerUnit)).map(i=>i.name);
  return {...recipe,ingredients,...h,cost,costPerPerson:cost/h.total,bufferCost:cost-cost/(1+h.buffer/100),missingPrices,batches:Math.ceil(h.servings/(recipe.batchSize||50)),planningNote:h.servings>=50?'Batch guidance: validate vessel capacity, yields and seasoning with a pilot batch. Estimates exclude labour, energy and service.':''};
}
export function grocery(recipes){
  const map=new Map();
  for(const r of recipes)for(const raw of r.ingredients){
    const x={...raw};if(!Number.isFinite(x.qty))continue;
    if(x.unit==='kg'){x.qty*=1000;x.unit='g';}if(x.unit==='l'){x.qty*=1000;x.unit='ml';}
    x.name=groceryIngredient(x.name);const key=x.name+'|'+x.unit;const prev=map.get(key)||{...x,key,qty:0};prev.qty+=x.qty;map.set(key,prev);
  }
  return [...map.values()].sort((a,b)=>a.group.localeCompare(b.group)||a.name.localeCompare(b.name));
}
export function quantity(i){return i.qty>=1000&&['g','ml'].includes(i.unit)?`${+(i.qty/1000).toFixed(2)} ${i.unit==='g'?'kg':'l'}`:`${+i.qty.toFixed(i.qty<0.1?4:2)} ${i.unit}`;}
// Variation is stable within a preview. Explicit choices always beat the rotation.
function variety(seed){
 let n=2166136261;
 for(const c of seed)n=Math.imul(n^c.charCodeAt(0),16777619);
 n=Math.imul(n^n>>>16,0x45d9f3b);return ((n^n>>>16)>>>0)/4294967296;
}
export function planWeek(dishes,start,party,filters,state,existing={},seed=start,options={}){
 headcount(party);
 const plan={...existing},history=[...(state.history||[])],byId=new Map(dishes.map(d=>[d.id,d])),used=[];
 const base={...filters,categoryGroup:null,query:'',pantry:false,leftovers:false,newOnly:false,party};
 let unfilled=0;const conflicts=[];
 function remember(key,entry){
   history.push({...entry,planned:true,date:key.slice(0,10)+'T12:00:00'});
   if(key.slice(0,10)>=start&&key.slice(0,10)<=addDays(start,6))used.push(...entry.dishIds.map(id=>byId.get(id)).filter(Boolean));
 }
 for(const [key,entry] of Object.entries(existing))if(entry?.dishIds)remember(key,entry);
 for(let day=0;day<(options.days??7);day++)for(const meal of MEALS){
   const date=addDays(start,day),key=date+':'+meal;
   if(plan[key]||date<(options.from||start)||(date===options.from&&MEALS.indexOf(meal)<(options.firstMeal||0)))continue;
  const at=new Date(date+'T23:59:59').getTime();
  const rule=state.recurrences?.find(r=>r.enabled!==false&&r.weekday===new Date(date+'T12:00:00').getDay()&&r.meal===meal&&(!r.startDate||date>=r.startDate)&&(!r.endDate||date<=r.endDate));
  let picks=rule?.dishIds?.map(id=>byId.get(id));
   const ruleParty=rule?.party||party;
   if(rule&&picks?.length){
    const ok=allowRepeat=>picks.every(d=>d&&eligible(d,{...base,party:ruleParty},{...state,history,allowRepeat},at));
    if(!ok(false)){
     const repeatable=ok(true);
     if(!repeatable||!options.allowRepeats){conflicts.push({date,meal,name:rule.name,repeatable});unfilled++;continue;}
    }
   }
   if(!picks?.length){
   const options=recommend(dishes,{...base,category:meal},{...state,history},Infinity,at);
   let best=-Infinity,choice;
   for(const d of options){
    if(d.side||COMMON_SIDES.has(norm(d.name)))continue;
    const primary=groceryIngredient(d.ingredients[0]);
    const penalty=used.slice(-6).reduce((n,x)=>n+(groceryIngredient(x.ingredients[0])===primary?5:0)+(x.cuisine===d.cuisine?1:0),0);
    const rank=d.score-penalty+variety(seed+key+d.id)*6;
    if(rank>best){best=rank;choice=d;}
   }
   if(!choice){unfilled++;continue;}picks=[choice];
  }
  const repeat=rule&&picks.every((d,i)=>rule.dishIds[i]===d.id)&&rule.dishIds.length===picks.length;
  plan[key]={date,meal,name:(repeat&&rule.name)||picks.map(d=>d.name).join(' + '),dishIds:picks.map(d=>d.id),canonicalIds:picks.map(d=>d.canonicalId||d.id),party:{...(repeat?ruleParty:party)},allowRepeat:!!(repeat&&options.allowRepeats)};
  remember(key,plan[key]);
 }
 return {plan,unfilled,conflicts};
}
export function productionPlan(dishes,party){const h=headcount(party);return {headcount:h,staff:{prep:Math.ceil(h.servings/100),cooking:Math.ceil(h.servings/150),serving:Math.ceil(h.servings/(party.service==='Sit-down'?25:75)),support:Math.ceil(h.servings/150)},timeline:[{when:'One day before',task:'Confirm attendance, dietary counts, procurement and vessel capacity.'},{when:'6 hours before',task:`Stage ingredients for ${dishes.filter(d=>d.method==='dal'||d.method==='curry').map(d=>d.name).join(', ')||'batch-cooked dishes'}. Follow each recipe’s soak and preparation times.`},{when:'2 hours before',task:'Cook in validated batches; separate Jain production and utensils.'},{when:'30 minutes before',task:'Finish fresh components and load service stations in batches.'}],note:'Staffing and timing are rough planning guidance; a kitchen supervisor must validate the production plan.'};}
export function coordinatedMenu(dishes,party,filters,state){
  const courses=party.mode==='event'?['Mocktails','Soups','Snacks','Chaats','Sabzi/Curries','Dal/Legumes','Breads','Rice','Salads','Desserts']:['Sabzi/Curries','Dal/Legumes','Breads','Rice','Salads'];
  const selected=[],missing=[];let paneer=0,fried=0;
  for(const course of courses){const candidates=recommend(dishes,{...filters,category:course,party},state,70);const pick=candidates.find(d=>!selected.some(x=>x.canonicalId===d.canonicalId)&&!(paneer&&d.ingredients.includes('paneer'))&&!(fried&&d.fried));if(!pick){missing.push(course);continue;}selected.push({...pick,course});if(pick.ingredients.includes('paneer'))paneer++;if(pick.fried)fried++;}
  return {dishes:selected,missing};
}
