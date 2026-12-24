import {publicCache} from './storage.js';
import {slug} from './core.js';
export const dishes=new Map(),recipes=new Map();
const categories=new Map();
let manifestTask;
const pendingRecipes=new Map();
export async function cachedJSON(url){
 try{const r=await fetch(url,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Unavailable');const data=await r.json();publicCache.set(url,data).catch(()=>{});return data;}
 catch{const cached=await publicCache.get(url).catch(()=>null);if(cached)return cached;throw new Error('This content is not saved offline yet. Connect once to load it.');}
}
// The home manifest already contains every published dish in this release.
// Share one in-flight request with searches issued before the home page settles.
export function loadManifest(){
 if(!manifestTask)manifestTask=cachedJSON('/data/manifest.json').then(m=>{
  for(const d of m.featured)dishes.set(d.id,d);
  return m;
 }).catch(e=>{manifestTask=null;throw e;});
 return manifestTask;
}
export async function loadCategory(category){
 if(categories.has(category))return categories.get(category);
 const m=await loadManifest().catch(()=>null);
 if(m&&m.total>0&&m.featured.length===m.total){
  // Jain restrictions depend on this household's choices, not a preset subset.
  const rows=category==='Any'||category==='Jain'?m.featured:m.featured.filter(d=>d.categories.includes(category));
  categories.set(category,rows);return rows;
 }
 // Legacy or partially populated manifests still need the paged endpoint.
 let all=[];
 try{let offset=0;do{const data=await cachedJSON('/api/catalog?'+new URLSearchParams({category,offset,limit:100}));all.push(...data.items);offset=data.next;}while(offset!==null&&all.length<50000);}
 catch{all=await cachedJSON(category==='Any'||category==='Jain'?'/data/all-dishes.json':'/data/categories/'+slug(category)+'.json');}
 all.forEach(d=>dishes.set(d.id,d));categories.set(category,all);return all;
}
export async function loadCategories(names){await Promise.all([...new Set(names)].map(loadCategory));return [...dishes.values()];}
export async function getRecipe(id){
 if(recipes.has(id))return recipes.get(id);
 if(!/^[a-z0-9-]+$/.test(id))throw new Error('Recipe not available.');
 if(!pendingRecipes.has(id)){
  const task=cachedJSON('/data/recipes/'+id+'.json').then(r=>{recipes.set(id,r);return r;}).finally(()=>pendingRecipes.delete(id));
  pendingRecipes.set(id,task);
 }
 return pendingRecipes.get(id);
}

// Only public, same-origin assets from the catalogue are eligible. No plan,
// account data, family recipes or uploaded photographs enter Cache Storage.
const warming=new Map();
async function warm(url){
 if(!warming.has(url)){
  const task=(async()=>{
   if(!globalThis.caches||!globalThis.navigator?.serviceWorker?.controller)return false;
   // Warming is limited to validated public recipes, photos and language assets.
   const response=await fetch(url,{signal:AbortSignal.timeout(15000),priority:'low'});
   if(!response.ok)return false;
   if(!caches.open)return !!(await caches.match(url))?.ok;
   const saved=await caches.open('kkk-saved-recipes-v1');
   await saved.put(url,response.clone());
   return !!(await saved.match(url))?.ok;
  })().catch(()=>false).finally(()=>warming.delete(url));
  warming.set(url,task);
 }
 return warming.get(url);
}
export async function cacheLanguage(language){
 if(!['hi','gu'].includes(language))return true;
 const script=language==='gu'?'gujarati':'devanagari';
 const paths=['ui','recipes'].map(part=>'/data/locales/'+language+'-'+part+'.json');
 for(const weight of [400,500,600,700])paths.push('/fonts/noto-'+script+'-'+weight+'.ttf');
 return (await Promise.all(paths.map(warm))).every(Boolean);
}
export async function cachePlannedRecipes(ids){
 const catalog=await loadManifest();
 const wanted=new Set(ids);
 const rows=catalog.featured.filter(d=>wanted.has(d.id)&&!d.custom&&/^[a-z0-9-]+$/.test(d.id)&&d.recipeStatus==='complete');
 const total=rows.length;
 let saved=0;
 async function worker(){
  while(rows.length){
   const d=rows.pop(),small=d.photo?.small;
   const assets=[warm('/data/recipes/'+d.id+'.json')];
   if(small&&/^\/photos\/[a-z0-9-]+-600\.webp$/.test(small))assets.push(warm(small));
   if((await Promise.all(assets)).every(Boolean))saved++;
  }
 }
 await Promise.all(Array.from({length:Math.min(total,3)},worker));
 return {total,saved,missing:total-saved};
}
