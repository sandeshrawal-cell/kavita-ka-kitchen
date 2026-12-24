import fs from 'node:fs/promises';
import vm from 'node:vm';
import {recipes} from '../catalog/recipes.mjs';
import {extra} from '../catalog/extra.mjs';
import {correctCategories} from '../catalog/categories.mjs';
import {recipeLibrary,hasUnspecifiedComponents} from '../catalog/recipe-library.mjs';
import {validateEntry,duplicates} from './validate-catalog.mjs';
import {reviewRecipes} from '../catalog/recipe-review.mjs';
import {ingredientAllergens,slug,norm,CATEGORIES,COMMON_SIDES,ROOTS,vegetarianText,recipeDietaryFacts} from '../src/core.js';
const root=new URL('../',import.meta.url);
const source=await fs.readFile(new URL('data.js',root),'utf8');
const box={window:{}};
vm.runInNewContext(source.replace('window.KKK_DATA={','window.BASES={Breakfast:breakfastBases,Lunch:lunchBases,Dinner:dinnerBases,Desserts:dessertBases,Shakes:shakeBases,Coffee:coffeeBases,Snacks:snackBases};window.KKK_DATA={'),box);
const photos=JSON.parse(await fs.readFile(new URL('catalog/photos.json',root),'utf8').catch(()=>'{}'));
const db=new Map(),aliases={};
function add(name,cuisine,category,ingredients,method,opts={}){
 if(!vegetarianText(name+' '+ingredients.join(' ')))return;
 const id=slug(name),previous=db.get(id);
 const d=previous||{id,canonicalId:id,name,cuisine,categories:[],ingredients,method,time:opts.baseTime||30,effort:opts.effort||'medium',kids:opts.kids!==false,nutrition:opts.nutrition||['balanced'],vegetarian:true,eggless:true,ingredientsComplete:false,jainVerified:false,recipeStatus:'outline',seasons:[opts.season||'all'],bulkScore:['dal','rice','onepot','curry','stew','blend'].includes(method)?9:6,individualPrep:['griddle','flatbread','fry','bake','grill','assemble'].includes(method),fried:method==='fry',equipment:method==='bake'?['Oven']:method==='grill'?['Tandoor']:[],side:COMMON_SIDES.has(norm(name)),leftoverUses:[],allergens:[]};
 d.categories=[...new Set([...d.categories,category])];db.set(id,d);return d;
}
for(const [category,items] of Object.entries(box.window.BASES))for(const b of items)add(b.name,b.cuisine,category,b.ingredients,b.method,b);
for(const row of extra.trim().split('\n')){const [n,c,cat,ing,m]=row.split('|');add(n,c,cat,ing.split(','),m);}
const price={rice:.065,'basmati rice':.12,'toor dal':.15,'moong dal':.13,'kidney beans':.16,tomato:.04,cucumber:.05,spinach:.06,paneer:.4,curd:.08,milk:.065,cream:.25,oil:.15,ghee:.6,sugar:.045,jaggery:.07,coffee:1.1,'black tea':.5,'whole wheat flour':.045,'gram flour':.09,semolina:.055,water:0,'soda water':.025,peanuts:.18,almond:.85,cashew:.9,banana:.06,mango:.12,oats:.15,dates:.3,'sweet corn':.1,peas:.12,carrot:.06,beans:.08,makhana:1,tahini:.7,'cooked chickpeas':.08,'olive oil':.9};
const spice=/cumin|turmeric|chilli|pepper|cardamom|cinnamon|mustard|salt/;
function group(n){if(/milk|curd|paneer|cream|butter|cheese/.test(n))return 'Dairy';if(/dal|lentil|chickpeas|kidney beans|moth beans/.test(n))return 'Pulses';if(/rice|flour|semolina|oats|millet|poha|bulgur/.test(n))return 'Grains';if(/almond|cashew|peanuts|dates|pistachio|makhana/.test(n))return 'Dry Fruits';if(spice.test(n)||/curry leaves|coriander|basil|mint/.test(n))return 'Spices';if(/banana|mango|apple|lemon|watermelon|strawberry|orange/.test(n))return 'Fruits';if(/bread|pav|wrap|tortilla/.test(n))return 'Bakery';if(/oil|ghee|sugar|jaggery|coffee|tea|tahini|soda/.test(n))return 'Packaged';if(/tomato|cucumber|spinach|corn|peas|carrot|beans|capsicum|gourd|brinjal|potato|onion/.test(n))return 'Vegetables';return 'Other';}
const recipeMap=new Map();
for(const [name,cuisine,method,time,raw,steps,tip] of recipes){
 const ing=raw.split('|').map(x=>{const [name,q,unit]=x.split(':');return {name,qty:Number(q),unit,group:group(name),scale:spice.test(name)?'seasoning':'linear',pricePerUnit:price[name]??(spice.test(name)?name==='salt'?.025:.65:undefined)};});
 const cat=method==='coffee'?'Coffee':method==='tea'?'Tea':method==='dessert'?'Desserts':method==='blend'?'Cold Drinks':method==='assemble'?'Salads':method==='griddle'?'Breakfast':'Dinner';
 const d=add(name,cuisine,cat,ing.map(x=>x.name),method,{baseTime:time});d.ingredients=ing.map(x=>x.name);d.ingredientsComplete=true;d.jainVerified=!ROOTS.test(d.ingredients.join(' '))&&!d.ingredients.includes('peanuts');d.recipeStatus='complete';d.time=time;d.equipment=[];
 if(['blend'].includes(method))d.equipment=['Blender'];
 d.estimatedCost=ing.reduce((n,i)=>n+i.qty*(i.pricePerUnit||0),0)/4;
 recipeMap.set(d.id,{id:d.id,name,baseServings:4,batchSize:['flatbread','griddle','assemble'].includes(method)?20:50,ingredients:ing,steps,tips:[tip],substitutions:method==='curry'?['For a cream finish, plain whisked curd may work: cool the pan and add gradually. Recheck dietary filters before substituting.']:['Any substitution changes the recipe: recheck allergies, Jain rules and quantities.'],status:'complete',prepTime:time,passiveTime:/soak/i.test(steps.join(' '))?'See soaking/resting time in the steps':null,notes:'Ingredient costs are estimates. Check local prices before shopping.'});
}
// Collapse known synonyms and explicit side-only variants while keeping redirects for saved IDs.
for(const [oldId,newId] of Object.entries({'kheer':'rice-kheer','eggless-malpua':'malpua','panna-cotta':'agar-panna-cotta','chocolate-mousse':'vegan-chocolate-mousse','fruit-custard':'fruit-custard-with-cornstarch','sev-tameta':'sev-tamatar','chana-dal-lauki':'doodhi-chana-dal','hara-bhara-kebab-meal':'hara-bhara-kebab','tandoori-paneer-with-roti':'paneer-tikka'})){
 if(db.has(oldId)&&db.has(newId)){const old=db.get(oldId),target=db.get(newId);target.categories=[...new Set([...target.categories,...old.categories])];db.delete(oldId);recipeMap.delete(oldId);aliases[oldId]=newId;}
}
for(const [id,r] of Object.entries(recipeLibrary)){
 const d=db.get(id);if(!d)throw new Error('Recipe has no canonical dish: '+id);
 if(recipeMap.has(id))continue;
 const merged=new Map();
 for(const item of r.ingredients.split('|')){
  const [name,q,unit]=item.split(':'),qty=Number(q),key=name+'|'+unit;
  if(!name||!Number.isFinite(qty)||qty<=0||!['g','ml'].includes(unit))throw new Error('Invalid ingredient in '+id+': '+item);
  const previous=merged.get(key);if(previous)previous.qty+=qty;
  else merged.set(key,{name,qty,unit,group:group(name),scale:spice.test(name)?'seasoning':'linear',pricePerUnit:price[name]??(spice.test(name)?name==='salt'?.025:.65:undefined)});
 }
 const ing=[...merged.values()];d.ingredients=ing.map(i=>i.name);d.ingredientsComplete=!hasUnspecifiedComponents(d.ingredients);
 d.jainVerified=d.ingredientsComplete&&!ROOTS.test(d.ingredients.join(' '));d.recipeStatus='complete';d.time=r.time;
 d.advancePrep=/overnight|ferment|\d+\s*hours?/i.test(r.steps.join(' '));
 d.estimatedCost=ing.every(i=>Number.isFinite(i.pricePerUnit))?ing.reduce((sum,i)=>sum+i.qty*i.pricePerUnit,0)/4:undefined;
 recipeMap.set(id,{id,name:d.name,baseServings:4,batchSize:['flatbread','griddle','fry','assemble'].includes(d.method)?20:50,ingredients:ing,steps:r.steps,tips:[r.tip],substitutions:[],status:'complete',prepTime:r.time,passiveTime:d.advancePrep?'Allow additional soaking, resting, chilling or fermentation as specified in the steps.':null,notes:'Quantities are for four adult portions. Cooking times are estimates; use the doneness checks in each step. Ingredient costs use sample rates and exclude unpriced items.'});
}
for(const d of db.values()){
 const fullRecipe=recipeMap.get(d.id);
 // Honey-containing recipes cannot retain the old broad Jain label. The app
 // evaluates each household's saved choices separately, including allowing honey.
 if(d.ingredients.some(name=>/\bhoney\b/i.test(name))){d.jainVerified=false;d.categories=d.categories.filter(c=>c!=='Jain');}
 d.dietaryFacts=recipeDietaryFacts(fullRecipe);
 if(fullRecipe){d.advancePrep=/overnight|ferment|\d+\s*hours?/i.test(fullRecipe.steps.join(' '));if(d.advancePrep)fullRecipe.passiveTime='Allow additional soaking, resting, chilling or fermentation as specified in the steps.';}
 if(photos[d.id]?.status==='reviewed'){d.photo=photos[d.id];if(recipeMap.has(d.id))recipeMap.get(d.id).photo=d.photo;}
 if(d.method==='assemble'&&!/wrap|sandwich|sushi|taco|roll/.test(norm(d.name))){d.individualPrep=false;d.bulkScore=9;}
 if(d.categories.some(x=>['Lunch','Dinner','Sabzi/Curries','Dal/Legumes','Rice','One-Pot Meals'].includes(x)))d.categories.push('Lunch','Dinner');
 if(d.method==='curry'||d.method==='kadhi')d.categories.push('Sabzi/Curries');if(d.method==='dal')d.categories.push('Dal/Legumes');if(d.method==='rice')d.categories.push('Rice');if(d.method==='onepot')d.categories.push('One-Pot Meals');if(d.method==='flatbread')d.categories.push('Breads');
 if(d.categories.includes('Coffee')||d.categories.includes('Tea'))d.categories.push('Hot Drinks');
 if(d.categories.includes('Shakes')||d.categories.includes('Smoothies')||d.categories.includes('Juices')||d.categories.includes('Mocktails'))d.categories.push('Cold Drinks');
 if(d.categories.includes('Cakes & Bakes')||d.categories.includes('Indian Sweets'))d.categories.push('Desserts');
 if(d.categories.includes('Chaats'))d.categories.push('Snacks','Street Food');
 if(d.categories.includes('Snacks'))d.categories.push('Party Food');
 if(d.categories.includes('Breakfast')&&d.kids)d.categories.push('Lunchbox');
 d.kids=d.kids&&!/coffee|espresso|latte|cappuccino|chai|tea|chilli|spicy|schezwan|kung pao/.test(norm(d.name));
 if(d.kids&&['Breakfast','Lunchbox','Shakes','Smoothies','Quick Meals'].some(c=>d.categories.includes(c)))d.categories.push('Kids Meals');if(d.time<=30)d.categories.push('Quick Meals');if(d.nutrition.includes('light'))d.categories.push('Light Meals');if(d.nutrition.includes('protein-rich'))d.categories.push('High Protein Vegetarian');
 if(d.jainVerified)d.categories.push('Jain');if(d.ingredientsComplete&&!/onion|garlic/.test(d.ingredients.join(' ')))d.categories.push('No Onion-Garlic');
 if(/wrap|burrito/i.test(d.name))d.categories.push('Wraps');if(/sandwich|toast|bruschetta/i.test(d.name))d.categories.push('Sandwiches');
 if(d.categories.includes('Indian Sweets'))d.categories.push('Festival Food');
 if(d.categories.includes('Leftover Recipes'))d.leftoverUses=d.ingredients.filter(x=>/leftover|cooked|bread/.test(x));
 if(['rice','onepot'].includes(d.method))d.leftoverUses.push('cooked rice');
 correctCategories(d,fullRecipe);
 d.allergens=ingredientAllergens(d.ingredients);
 if(!recipeMap.has(d.id)){
  const legacy=box.window.KKK_DATA.dishes.find(x=>x.baseName===d.name);
  const rough=d.ingredients.map(name=>({name,qty:spice.test(name)?2:/milk|water/.test(name)?300:160,unit:/milk|water|oil/.test(name)?'ml':'g',group:group(name),scale:spice.test(name)?'seasoning':'linear'}));
  const outline=legacy?box.window.KKK_DATA.recipeFor(legacy,4,0).steps:['Prepare the ingredients for this dish. A complete dish-specific method is still being developed.'];
  recipeMap.set(d.id,{id:d.id,name:d.name,baseServings:4,ingredients:rough,steps:outline,tips:['This imported preparation outline is incomplete. Confirm ingredients, quantities and method with a complete recipe before cooking or shopping.'],substitutions:[],status:'outline',notes:'Quantities are provisional planning placeholders, not a validated recipe. Ingredient prices are unavailable.'});
 }
}
for(const legacy of box.window.KKK_DATA.dishes){const id=slug(legacy.baseName),d=db.get(aliases[id]||id);if(d)aliases[legacy.id]=d.id;}
// Only explicitly approved batches enter any public catalogue output.
const approvedDir=new URL('catalog/approved/',root);
for(const file of (await fs.readdir(approvedDir)).filter(f=>f.endsWith('.json')).sort()){
 const batch=JSON.parse(await fs.readFile(new URL(file,approvedDir),'utf8'));
 if(batch.publicationApproved!==true||batch.reviewStatus!=='published')throw Error('Unapproved batch in approved directory: '+file);
 for(const entry of batch.entries){
  if(entry.reviewStatus!=='published'||entry.translationReviewStatus!=='approved')throw Error('Unapproved entry: '+entry.dish.id);
  const errors=validateEntry(entry.dish,entry.recipe).errors;
  errors.push(...duplicates([...db.values()].map(dish=>({dish})).concat(entry)));
  if(errors.length)throw Error(errors.join('\n'));
  const d={...entry.dish,aliases:entry.aliases||[],dietaryFacts:recipeDietaryFacts(entry.recipe)};
  correctCategories(d,entry.recipe);
  d.allergens=[...new Set([...(d.allergens||[]),...ingredientAllergens(d.ingredients)])];
  if(photos[d.id]?.status==='reviewed'){d.photo=photos[d.id];entry.recipe.photo=d.photo;}
  db.set(d.id,d);recipeMap.set(d.id,entry.recipe);
  for(const alias of entry.aliases||[]){const key=slug(alias);if((aliases[key]&&aliases[key]!==d.id)||(db.has(key)&&key!==d.id))throw Error('Alias collision: '+alias);aliases[key]=d.id;}
 }
 for(const lang of ['hi','gu']){
  const file=new URL(`public/data/locales/${lang}-recipes.json`,root),translations=JSON.parse(await fs.readFile(file,'utf8'));
  for(const entry of batch.entries){
   const r=entry.recipe,required=[r.name,...r.ingredients.map(i=>i.name),...r.steps,...r.tips,...r.substitutions,r.notes,...(r.passiveTime?[r.passiveTime]:[])];
   for(const text of required){if(!entry.translations[lang]?.[text])throw Error('Missing '+lang+' translation: '+r.id);translations[text]=entry.translations[lang][text];}
  }
  await fs.writeFile(file,JSON.stringify(translations));
 }
}
const searchTranslations=await Promise.all(['hi','gu'].map(async lang=>JSON.parse(await fs.readFile(new URL(`public/data/locales/${lang}-recipes.json`,root),'utf8'))));
reviewRecipes(db,recipeMap,searchTranslations);
// Separate working time from known extra waits. Unquantified and overnight
// preparations retain the full method note and stay out of timed searches.
const waits={'mini-pizza':90,'margherita-pizza':90,'dry-fruit-shake':30,'anjeer-shake':30,'dates-shake':15,'rose-shake':15,'mango-smoothie':10,'pani-puri':30};
for(const d of db.values()){
 const r=recipeMap.get(d.id);if(!r)continue;
 const passive=r.passiveTime?.match(/^(\d+) (minutes|hours)\b(?!.*\band\b)/);
 const extra=waits[d.id]||(d.advancePrep&&passive&&!/overlap|while/i.test(r.passiveTime)?Number(passive[1])*(passive[2]==='hours'?60:1):0);
 if(extra){
  d.activeMinutes=d.time;d.prepMinutes=extra;d.time+=extra;d.advancePrep=true;
  d.categories=d.categories.filter(c=>c!=='Quick Meals');
 }
 r.steps=r.steps.map(step=>{
  if(!step.includes('or 12 for thepla'))return step;
  const count=d.id==='methi-thepla'?12:8;
  const revised=step.replace('8 portions, or 12 for thepla',count+' portions');
  searchTranslations[0][revised]=`आटे को ${count} हिस्सों में बाँटें। सूखने और फटने से बचाने के लिए बाकी आटे को नम कपड़े से ढकें।`;
  searchTranslations[1][revised]=`લોટના ${count} ભાગ કરો. બાકીનો લોટ સૂકાઈને ફાટી ન જાય તે માટે ભીના કપડાથી ઢાંકી રાખો.`;
  return revised;
 });
}
for(const [i,lang] of ['hi','gu'].entries())await fs.writeFile(new URL(`public/data/locales/${lang}-recipes.json`,root),JSON.stringify(searchTranslations[i]));
for(const d of db.values()){
 d.searchNames=[...new Set(searchTranslations.flatMap(dict=>[dict[d.name],...(d.aliases||[]).map(alias=>dict[alias])]).filter(Boolean))];
 d.searchIngredients=[...new Set(searchTranslations.flatMap(dict=>d.ingredients.map(name=>dict[name]).filter(Boolean)))];
}
const all=[...db.values()].sort((a,b)=>a.name.localeCompare(b.name));
await fs.mkdir(new URL('catalog/generated',root),{recursive:true});
await fs.mkdir(new URL('public/data/recipes',root),{recursive:true});
await fs.mkdir(new URL('public/data/categories',root),{recursive:true});
await fs.writeFile(new URL('catalog/generated/dishes.json',root),JSON.stringify(all));
await fs.writeFile(new URL('public/data/all-dishes.json',root),JSON.stringify(all));
await fs.writeFile(new URL('public/data/aliases.json',root),JSON.stringify(aliases));
// Old recipe URLs must serve the completed canonical method, never stale outlines.
const existingRecipeFiles=new Set(await fs.readdir(new URL('public/data/recipes',root)));
for(const [alias,target] of Object.entries(aliases))if(alias!==target&&existingRecipeFiles.has(alias+'.json')&&recipeMap.has(target)){
 await fs.writeFile(new URL(`public/data/recipes/${alias}.json`,root),JSON.stringify(recipeMap.get(target)));
 recipeMap.delete(alias);
}
for(const [id,r] of recipeMap)await fs.writeFile(new URL(`public/data/recipes/${id}.json`,root),JSON.stringify(r));
const counts={};for(const cat of CATEGORIES){const rows=all.filter(d=>d.categories.includes(cat));counts[cat]=rows.length;await fs.writeFile(new URL(`public/data/categories/${slug(cat)}.json`,root),JSON.stringify(rows));}
await fs.writeFile(new URL('public/data/manifest.json',root),JSON.stringify({version:'4.1.0',photos:all.filter(d=>d.photo).length,total:all.length,completeRecipes:all.filter(d=>d.recipeStatus==='complete').length,categories:counts,cuisines:[...new Set(all.map(d=>d.cuisine))].sort(),featured:all.filter(d=>d.recipeStatus==='complete').sort((a,b)=>Number(!!b.photo)-Number(!!a.photo))}));
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const sql=['-- Generated master catalogue. Existing private records are untouched.','begin;'];
for(const d of all)sql.push(`insert into public.kkk_dishes(id,canonical_id,name,cuisine,categories,vegetarian,eggless,metadata,published) values(${quote(d.id)},${quote(d.canonicalId)},${quote(d.name)},${quote(d.cuisine)},array[${d.categories.map(quote).join(',')}],true,true,${quote(JSON.stringify(d))}::jsonb,true) on conflict(id) do update set name=excluded.name,cuisine=excluded.cuisine,categories=excluded.categories,metadata=excluded.metadata,published=true;`);
for(const [id,r] of recipeMap)sql.push(`insert into public.kkk_recipes(dish_id,recipe,published) values(${quote(id)},${quote(JSON.stringify(r))}::jsonb,true) on conflict(dish_id) do update set recipe=excluded.recipe,published=true;`);
sql.push('commit;');await fs.writeFile(new URL('supabase/seed-catalog.sql',root),sql.join('\n'));
console.log(JSON.stringify({total:all.length,completeRecipes:all.filter(d=>d.recipeStatus==='complete').length,categories:counts},null,2));
