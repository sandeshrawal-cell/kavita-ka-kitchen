import {createHeroPreview,welcomeHero} from './welcome-hero.js';
import {authErrorMessage,newPasswordHint,validateNewPassword} from './auth-client.js';
import {readHousehold,writeHousehold} from './household.js';
import {householdQuantity} from './household-units.js';
import {readGuestPlans,saveGuestPlan,removeGuestPlan,readGuestGrocery,saveGuestGrocery} from './guest-plans.js';
import {partyForMode} from './mode-party.js';
import {methodBatch,scaleYield,cookingStep,stepAdjustments} from './method-scale.js';
import {buildMenuProposal} from './proposal.js';
import {initializeLanguages,languageControl,toEnglishSearch,translate,getLocale} from './i18n.js';
import {VERSION,MODES,MEALS,suggestedMealForPlan,CATEGORIES,norm,slug,dayKey,addDays,monday,esc,currency,uid,headcount,eligible,recommend,searchSummary,parseSearch,namedDish,scaleRecipe,scaleSuitability,grocery,quantity,planWeek,productionPlan,coordinatedMenu,lockedUntil,vegetarianText,ROOTS,preferenceScore,JAIN_CHOICES,confirmedJainRules,matchesJainRules,recipeDietaryFacts} from './core.js';
import {KitchenStore,supabaseRemote} from './storage.js';
import {saveCooking,readCooking} from './cooking-session.js';
import {cachedJSON,loadManifest,cachePlannedRecipes,cacheLanguage,loadCategory,loadCategories,dishes,getRecipe} from './catalog.js';
import {dishPhoto,photoCredit} from './photos.js';
import {chooseInspiration,homeDishOrder} from './inspiration.js';
import {shoppingList,neededAfterPurchase,skillStep} from './intelligence.js';
import {installFeatures} from './features.js';
let features;

const $=s=>document.querySelector(s);
const defaults={mode:'home',adults:2,kids:0,guests:0,jainMeals:0,buffer:0,budget:100,eventType:'Wedding',service:'Buffet',meal:'Dinner'};
let household=readHousehold(localStorage,null,defaults);
let party=household.party,filters={category:'Any',cuisine:'Any',time:0,effort:'',jain:household.jain,query:''};
let currentView='today',client,user,store,config,authEpoch=0,authMode='login',manifest,aliases={},week=monday(),results=[],visible=12,basket=[],syncState={},installPrompt,activeRecipe,recipeParty,step=0,timers=[],saveCallback,planTarget,searchVersion=0;
let searchCompleted=false;
let recipeReturnURL=null;
let proposalContext=null;
const explicitFilters=new Set();
let inspirationSignature='',inspirationIds=[],previewSignature='',previewId='';
import {icon,tableShowcase,mountTable} from './table.js';
let plateKey,plateChoices=[],plateHistory=[];
const plateHistoryKey='kkk-home-carousel-history-v1';
function rememberPlate(dish){
 const id=dish.canonicalId||dish.id;
 if(plateHistory.at(-1)===id)return;
 plateHistory=[...plateHistory.filter(key=>key!==id),id].slice(-200);
 try{localStorage.setItem(plateHistoryKey,JSON.stringify(plateHistory));}catch{}
}
const navs={today:'Home',discover:'Recipes',planner:'Meal plan',grocery:'Shopping list',combos:'My menus',pantry:'Pantry',family:'Family',insights:'Insights',settings:'Settings',more:'More'};
const emoji=d=>d?.method==='coffee'?'☕':d?.method==='tea'?'🍵':d?.method==='blend'?'🥭':d?.method==='dessert'?'🍨':d?.method==='dal'?'🥣':d?.method==='flatbread'?'🫓':d?.method==='rice'?'🍚':d?.method==='assemble'?'🥗':'🍲';
const opts=(arr,value)=>arr.map(x=>`<option value="${esc(typeof x==='object'?x[0]:x)}" ${String(typeof x==='object'?x[0]:x)===String(value)?'selected':''}>${esc(typeof x==='object'?x[1]:x)}</option>`).join('');
const empty=(title,text,action='discover',label='Explore dishes')=>`<div class="empty"><span>✧</span><h3>${esc(title)}</h3><p>${esc(text)}</p><button class="primary" data-action="${action}">${esc(label)}</button></div>`;
const canonical=id=>aliases[id]||id;
const guestMenuKey='kkk-guest-menus-v1';
function guestMenus(){try{const rows=JSON.parse(localStorage.getItem(guestMenuKey)||'[]');return Array.isArray(rows)?rows.filter(c=>c&&typeof c._id==='string'&&Array.isArray(c.dishIds)):[];}catch{return [];}}
function saveGuestMenu(id,menu){const rows=guestMenus().filter(c=>c._id!==id);if(rows.length>=50)throw Error('This device has 50 saved menus. Remove an old menu before adding another.');rows.push({_id:id,...menu});localStorage.setItem(guestMenuKey,JSON.stringify(rows));}
function removeGuestMenu(id){localStorage.setItem(guestMenuKey,JSON.stringify(guestMenus().filter(c=>c._id!==id)));}
function state(){
 const get=k=>store?.get(k)||[];
 const map=k=>Object.fromEntries(get(k).map(x=>[canonical(x.dishId||x._id.split(':').slice(1).join(':')),x.value??x]));
 return {favorites:get('favorite').map(x=>canonical(x.dishId)),hidden:get('hidden').map(x=>canonical(x.dishId)),history:get('history').map(h=>({...h,dishId:canonical(h.dishId),dishIds:(h.dishIds||[h.dishId]).map(canonical)})),pantry:get('pantry'),leftovers:get('leftover'),exclusions:store?.value('config:exclusions',household.exclusions)||household.exclusions,family:get('family'),ratings:map('rating'),votes:map('vote'),preferences:map('preference'),plans:user?get('plan'):readGuestPlans(localStorage),combos:user?get('combo'):guestMenus(),custom:get('recipe'),recurrences:get('recurrence')};
}
async function saveHousehold(){
 household={...household,party:{...party},jain:!!filters.jain};
 const saved={...household,party:{...party}};writeHousehold(localStorage,user?.id,saved);
 const ownerStore=store,ownerId=user?.id;if(ownerId&&ownerStore){await ownerStore.put('config','config:household',{confirmed:saved.confirmed,jain:saved.jain,jainRules:saved.jainRules,metric:saved.metric});if(user?.id!==ownerId||store!==ownerStore)return;await ownerStore.put('config','config:party',saved.party);}
}
const displayQuantity=i=>householdQuantity(i,household.metric||party.mode!=='home');
function renderMore(){return heading('YOUR KITCHEN','More',party.mode==='home'?'Everything for your household.':'More ways to manage your kitchen.')+`<div class="settings-grid">${['combos','pantry',...(party.mode==='home'?['family']:[]),'insights','settings'].map(key=>`<button class="panel" data-nav="${key}">${icon[key]} ${navs[key]}</button>`).join('')}</div>`;}
let jainAfter;
function showJainRules(after){
 jainAfter=after;
 modal('Your Jain food choices',`<p>Jain practices differ between households. Choose what your kitchen allows or excludes. Nothing is assumed.</p><form id="jainRulesForm">${JAIN_CHOICES.map(([key,label])=>`<label>${label}<select name="${key}" required>${opts([['','Choose for your kitchen'],['exclude','Exclude'],['allow','Allow']],typeof household.jainRules?.[key]==='boolean'?(household.jainRules[key]?'exclude':'allow'):'')}</select></label>`).join('')}<p>These choices are remembered. You can change them in Settings.</p><button class="primary wide">Save my Jain choices</button></form>`);
}
function needsJainRules(){return (filters.jain||filters.category==='Jain'||party.jainMeals>0)&&!confirmedJainRules(household.jainRules);}
function modeInputs(mode,p=party,detailed=false){
 const number=(name,label,value)=>`<label>${label}<input name="${name}" type="number" min="0" max="100000" required value="${esc(value??0)}"></label>`;
 let people=mode==='home'?number('adults','Adults',p.adults)+number('kids','Children',p.kids)+number('guests','Additional guests',p.guests):
  mode==='office'?number('team','Team members',p.adults)+number('visitors','Visitors',p.guests):
  mode==='factory'?number('shift1','Shift 1 diners',p.shifts?.[0]??p.adults)+number('shift2','Shift 2 diners',p.shifts?.[1]??0)+number('shift3','Shift 3 diners',p.shifts?.[2]??0):
  number('attendees','Guests expected',p.adults);
 if(detailed){people+=number('budget','Ingredient budget ₹ / person',p.budget);if(mode!=='home')people+=number('jainMeals','Jain meals (included above)',p.jainMeals)+`<label>Attendance buffer %<input name="buffer" type="number" min="0" max="50" value="${esc(p.buffer||0)}"></label>`;}
 return `<div class="form-grid">${people}</div>${detailed&&mode==='event'?`<details><summary>Event & service details</summary><label>Event type<select name="eventType">${opts(['Wedding','Reception','Birthday','Corporate event','Festival','Custom'],p.eventType)}</select></label><label>Meal<select name="meal">${opts(['Breakfast','Lunch','High Tea','Dinner','All-day menu'],p.meal)}</select></label><label>Service<select name="service">${opts(['Buffet','Sit-down','Live counters','Mixed'],p.service)}</select></label></details>`:''}`;
}
function showWelcomeKitchen(){
 modal('Welcome to your kitchen',`<div class="welcome-intro"><p>A little setup. Many easier mealtimes.</p><form id="welcomeKitchenForm"><fieldset class="kitchen-choices"><legend>What kind of kitchen are you planning for?</legend>${[['home','Home Kitchen','Everyday meals for your household.'],['office','Office Kitchen','Meals for your team at work.'],['factory','Factory Canteen','Plan dependable meals at scale.'],['event','Events / Catering','Bring a special gathering together.']].map(([value,label,copy])=>`<label class="kitchen-choice"><input type="radio" name="mode" value="${value}" ${party.mode===value?'checked':''} required><span><b>${label}</b><small>${copy}</small></span></label>`).join('')}</fieldset><div id="welcomePeopleFields">${modeInputs(party.mode,party)}</div><label class="check-row"><input type="checkbox" name="jain" ${filters.jain?'checked':''}> Use my Jain food choices</label><p class="quiet-note">Your choice is saved. Change it anytime in Settings.</p><button class="primary wide">Continue →</button></form></div>`);
}
function showWelcomeTour(){
 modal('A good meal starts with a little help',`<div class="welcome-intro"><p>Here’s how Kavita ka Kitchen makes everyday cooking easier.</p><div class="tour-grid"><section><span>01</span><h3>Find your next favourite</h3><p>Search by dish or ingredient. Your kitchen size and diet rules come along.</p></section><section><span>02</span><h3>Make a little plan</h3><p>Arrange meals in My week. Recipes adjust to your table.</p></section><section><span>03</span><h3>Shop with a clear list</h3><p>Turn your meal plan into a shopping list.</p></section></div><p class="quiet-note">Explore recipes without an account. Guest meal plans stay on this device. Sign in later to sync them across devices.</p><div class="button-row"><button class="primary" data-action="welcome-finish">Start exploring →</button>${user||!config?.emailSignupReady?'':'<button class="secondary" data-action="welcome-signup">Create my account</button>'}</div></div>`);
}
async function finishWelcome(signup=false){
 household.introDone=true;await saveHousehold();if(user&&store)await put('config','config:welcome',{complete:true});close();nav('today');if(signup){authMode='signup';showAuth();}
}
function maybeWelcome(){if(household.introDone||$('#dialog').open||location.pathname!=='/'||user&&!store)return;showWelcomeKitchen();}
function currentFilters(){return {...filters,jainRules:household.jainRules,party,budget:party.budget,equipment:store?.value('config:equipment',[])||[],weather:store?.value('config:weather',{kind:'pleasant'})?.kind};}
let searchParty=null,menuParty=null,draft=null,activeDay=dayKey(),savingWeek=false;
const allergens=['peanut','tree nuts','milk','soy','sesame','gluten'];
function resetKitchenDrafts(){
 jainAfter=null;searchParty=null;menuParty=null;draft=null;planTarget=null;activeDay=dayKey();week=monday();
 planDialog.ids=[];planDialog.portions=null;fillGrocery.items=[];
}
const portions=()=>currentView==='discover'&&searchParty?searchParty:party;
function planningRules(){
 const {party:people,equipment,jain,jainRules,weather,budget,exclusions}=currentFilters();
 return {party:people,equipment,jain,jainRules,weather,budget,exclusions,
  ...Object.fromEntries([...explicitFilters].filter(key=>['time','effort','cuisine'].includes(key)).map(key=>[key,filters[key]]))};
}
function resetDiscovery(){
 explicitFilters.clear();searchParty=null;searchCompleted=false;results=[];
 filters={category:'Any',cuisine:'Any',time:0,effort:'',jain:filters.jain,query:''};
}
function applySearchHeadcount(request){
 searchParty=null;
 if(request.adults===undefined&&request.kids===undefined)return;
 const count=(request.adults||0)+(request.kids||0);
 searchParty={...party,adults:count,kids:0,guests:0};
 if(party.mode==='home'){searchParty.adults=request.adults||0;searchParty.kids=request.kids||0;}
 if(party.mode==='factory')searchParty.shifts=[count,0,0];
 headcount(searchParty);
}
function foodConflict(id,s=state()){
 const d=dishes.get(canonical(id))||customDishes().find(d=>d.id===id);
 if(!d)return !!manifest;
 const f=currentFilters();
 return !eligible(d,{party:f.party,exclusions:f.exclusions,jain:f.jain,jainRules:f.jainRules},{exclusions:s.exclusions,allowRepeat:true});
}
function conflictNote(){return '<p class="notice" role="alert">Check your food rules before using this dish.</p>';}
function kitchenHome(s,featured,hour,choices){
 const current=hour<10?'Breakfast':hour<15?'Lunch':'Dinner',date=dayKey();
 const today=s.plans.filter(p=>p.date===date),selected=today.find(p=>p.meal===current);
 const conflict=selected?.dishIds.some(i=>foodConflict(i,s));
 const plannedIds=conflict?[]:selected?.dishIds.map(canonical)||[];
 const savedId=plannedIds.find(id=>choices.some(d=>d.id===id));
 const key=[authEpoch,date,current,savedId,featured.map(d=>d.id).join(','),choices.map(d=>d.id).join(',')].join('|');
 if(key!==plateKey){
  try{
   const recent=JSON.parse(localStorage.getItem(plateHistoryKey)||'[]');
   if(Array.isArray(recent))plateHistory=recent.filter(id=>typeof id==='string').slice(-200);
  }catch{}
  plateKey=key;
  plateChoices=homeDishOrder(choices,{plannedId:savedId,recent:plateHistory,cards:featured.slice(0,4)});
 }
 return `<section class="daily-head">
  <div class="section-title"><h1>What’s cooking today?</h1><button class="portion-chip" data-action="headcount">${headcount(party).servings} servings</button></div>
  <form id="heroSearch" class="search-box"><input id="welcomeQuery" name="query" aria-label="Search dishes" placeholder="Search a dish or ingredient" maxlength="200"><button class="primary">Search</button></form>
  <div class="daily-tools">${['Breakfast','Lunch','Dinner','Quick Meals'].map(m=>`<button data-action="quick" data-value="${m}">${m}</button>`).join('')}</div>
 </section>
  <div class="meal-focus dinner-table">
  ${plateChoices.length?tableShowcase({items:plateChoices,key,meal:current,date,servings:headcount(party).servings,
    plannedServings:headcount(selected?.party||party).servings,plannedId:savedId,plan:selected,resume:progress?.id,onView:rememberPlate}):
  `<section class="today-list">${manifest?'<p>No dishes fit this search and your selected filters.</p>':'<p>Loading inspiration…</p>'}<button class="primary" data-nav="discover">Find a recipe</button></section>`}
  <section class="today-list"><div class="section-title"><h2>On the table today</h2><button class="text-btn" data-nav="planner">See my week →</button></div>
  ${conflict?conflictNote():''}
  ${MEALS.map(m=>{const p=today.find(p=>p.meal===m);return `<button class="day-line" data-action="today-meal" data-value="${m}"><span>${m}</span><b>${p?esc(p.name):'Add meal'}</b><span>${p?'→':'＋'}</span></button>`}).join('')}
  ${selected?.dishIds.slice(1).map(id=>`<button class="swap-side" data-action="swap-side" data-id="${esc(canonical(id))}" data-slot="${esc(selected._id)}"><span>${esc(dishName(id))}</span> <b>Swap ↔</b></button>`).join('')||''}
  <div class="button-row"><button class="primary" data-action="plan-week">Plan my week</button><button class="secondary" data-nav="grocery">Shopping list</button></div></section></div>
 <section class="section"><div class="section-title"><h2>A little inspiration</h2><button class="text-btn" data-nav="discover">Explore all dishes →</button></div>
 <div class="inspiration-grid">${featured.slice(0,4).map(card).join('')}</div></section>`;
}
let progress=null,cacheDelay;
function persistCooking(){
 saveCooking(localStorage,user?.id,progress,timers);
}
function restoreCooking(){
 const saved=readCooking(localStorage,user?.id);
 timers=saved.timers;progress=saved.progress;
}
async function cacheWeek(){
 const ids=state().plans.filter(p=>(p.date>=week&&p.date<=addDays(week,6))||(p.date>=dayKey()&&p.date<=addDays(dayKey(),6))).flatMap(p=>p.dishIds.map(canonical));
 return cachePlannedRecipes(ids);
}
function warmWeek(){clearTimeout(cacheDelay);cacheDelay=setTimeout(()=>cacheWeek().catch(()=>{}),900);}
function refreshView(){
 if(document.activeElement?.closest('#main input,#main textarea,#main select'))return;
 render();
}
const dateLabel=date=>new Date(date+'T12:00:00').toLocaleDateString(getLocale(),{weekday:'short',day:'numeric',month:'short'});
function calculateWeek(args){
 if(!window.Worker)return planWeek(...args);
 return new Promise((resolve,reject)=>{
  let worker;
  try{
   worker=new Worker(new URL('./week-worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{worker.terminate();if(data.error)reject(Error(data.error));else resolve(data.value);};
   worker.onerror=()=>{worker.terminate();resolve(null);};
   worker.postMessage(args);
  }catch{worker?.terminate();resolve(null);}
 }).then(value=>value||planWeek(...args));
}
let previewTicket=0;
async function previewWeek(shuffle=false,scope=shuffle?draft?.scope:week===monday()?'remaining':'week',allowRepeats=shuffle&&!!draft?.allowRepeats){
 const owner=authEpoch,ticket=++previewTicket,requestedWeek=week,today=dayKey(),hour=new Date().getHours();
 const start=scope==='seven'?today:week,from=scope==='remaining'?today:start;
 const firstMeal=scope==='week'?0:hour<10?0:hour<15?1:2;
 const s=state(),existing=Object.fromEntries(s.plans.map(p=>[p.date+':'+p.meal,p]));
 const pins=shuffle&&draft?draft.pins:new Set();
 for(const k of pins)if(draft.rows[k])existing[k]=draft.rows[k];
 modal('Review your week','<p role="status" id="buildingWeek">Finding your next good meal…</p>');
 draft=null;
 const candidates=[...dishes.values()].map(({photo,searchIngredients,searchNames,...d})=>d);
 const {plan,unfilled,conflicts}=await calculateWeek([candidates,start,party,planningRules(),s,existing,shuffle?uid():start,{from,firstMeal,allowRepeats}]);
 if(ticket!==previewTicket||owner!==authEpoch||week!==requestedWeek||!$('#dialog').open||!$('#buildingWeek'))return;
 const rows=Object.fromEntries(Object.entries(plan).filter(([k])=>!existing[k]||pins.has(k)).sort(([a],[b])=>a.slice(0,10).localeCompare(b.slice(0,10))||MEALS.indexOf(plan[a].meal)-MEALS.indexOf(plan[b].meal)));
 draft={rows,pins,week,owner,scope,allowRepeats,from};
 const summary=Object.entries(rows).map(([key,p])=>{
  const prep=p.dishIds.some(id=>dishes.get(id)?.advancePrep);
  return `<div class="draft-row"><div><small>${dateLabel(p.date)} · ${p.meal} · ${headcount(p.party).servings} servings</small><b>${esc(p.name)}</b>${prep?'<small>Start prep early</small>':''}</div><button class="secondary" data-action="pin-meal" data-id="${esc(key)}" aria-pressed="${pins.has(key)}">${pins.has(key)?'Pinned':'Pin'}</button></div>`;
 }).join('');
 const choices=week===monday()?[['remaining','Rest of this week'],['week','Full week'],['seven','Next 7 days']]:[['week','Full week']];
 modal('Review your week',`<div class="draft-controls">${choices.map(([key,label])=>`<button data-action="preview-range" data-value="${key}" aria-pressed="${scope===key}">${label}</button>`).join('')}</div>
 <b>${dateLabel(from)} – ${dateLabel(addDays(start,6))}</b>
 <p>Pin favourites, then shuffle the rest. Saved meals stay in place.</p>
 ${unfilled?`<p class="notice">${unfilled} open slots</p>`:''}
 ${conflicts.map(c=>`<p class="notice">${dateLabel(c.date)} · ${c.meal} · ${esc(c.name)}<br><span>${c.repeatable?'Within the 8-day repeat window.':'Check your food rules before using this dish.'}</span></p>`).join('')}
 ${conflicts.some(c=>c.repeatable)?'<button class="secondary" data-action="allow-recurring">Allow these scheduled repeats</button>':''}
 ${summary||'<p>No new meals to add.</p>'}
 <div class="button-row action-dock"><button class="secondary" data-action="week-shuffle">Shuffle</button><button class="primary" data-action="week-save" ${summary?'':'disabled'}>Save week</button></div>`);
}
async function acceptWeek(){
 if(savingWeek||!draft||draft.week!==week||draft.owner!==authEpoch)return;
 const preview=draft;savingWeek=true;
 try{
  for(const [key,p] of Object.entries(preview.rows)){
   if(authEpoch!==preview.owner)return;
   if(state().plans.some(x=>x.date===p.date&&x.meal===p.meal))continue;
   await savePlan(p.date,p.meal,p.dishIds,p.name,!!p.allowRepeat,p.party);
  }
  if(authEpoch!==preview.owner)return;
  activeDay=preview.from;draft=null;nav('planner');notify('Your week is planned.');
 }finally{savingWeek=false;}
}
function dayView(plans){
 if(activeDay<week||activeDay>addDays(week,6))activeDay=dayKey()>=week&&dayKey()<=addDays(week,6)?dayKey():week;
 const days=Array.from({length:7},(_,i)=>addDays(week,i));
 return `<section class="phone-days"><div class="days-choice">${days.map(date=>{
  const d=new Date(date+'T12:00:00');
  return `<button data-action="pick-day" data-date="${date}" aria-pressed="${date===activeDay}"><small>${d.toLocaleDateString(getLocale(),{weekday:'narrow'})}</small>${d.getDate()}</button>`;
 }).join('')}</div>
 <div class="section-title"><b>${new Date(activeDay+'T12:00:00').toLocaleDateString(getLocale(),{weekday:'long',month:'short',day:'numeric'})}</b><button class="text-btn" data-action="day-menu" data-date="${activeDay}">•••</button></div>
 ${MEALS.map(meal=>{
  const p=plans.find(x=>x.date===activeDay&&x.meal===meal),d=dishes.get(canonical(p?.dishIds?.[0]));
  return `<button class="phone-slot" data-action="slot" data-date="${activeDay}" data-meal="${meal}">${d?.photo?dishPhoto(d):''}<span><small>${meal}</small><b>${esc(p?.name||'Add meal')}</b></span><span>${p?'→':'＋'}</span></button>`;
 }).join('')}</section>`;
}
function swapOptions(oldId){
 const current=dishes.get(oldId),s=state();
 if(!current)return '';
 const category=['Rice','Breads','Dal/Legumes','Sabzi/Curries','Salads','Soups','Desserts',...MEALS].find(c=>current.categories.includes(c));
 if(!category)return '';
 const options=recommend([...dishes.values()],{...planningRules(),category,party:menuParty||party},s,Infinity)
 .filter(d=>!basket.includes(d.id)).sort((a,b)=>Number(['plain-rice','jeera-rice','lemon-rice'].includes(b.id))-Number(['plain-rice','jeera-rice','lemon-rice'].includes(a.id))).slice(0,5);
 return `<h3>${category}</h3>${options.map(d=>`<button class="swap-pick" type="button" data-action="swap-pick" data-id="${esc(d.id)}" data-old="${esc(oldId)}">${dishPhoto(d)}<span>${esc(d.name)}</span><small>${d.time} min</small></button>`).join('')}`;
}
function homeInspirations(candidates){
 const signature=candidates.map(d=>d.id).join('|');
 if(signature!==inspirationSignature){
  const key='kkk-home-inspiration-history-v1';let recent=[];
  try{recent=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(recent))recent=[];}catch{}
  const selected=chooseInspiration(candidates,recent,5);inspirationIds=selected.map(d=>d.id);inspirationSignature=signature;
  try{localStorage.setItem(key,JSON.stringify([...recent,...inspirationIds].slice(-200)));}catch{}
 }
 const byId=new Map(candidates.map(d=>[d.id,d]));return inspirationIds.map(id=>byId.get(id)).filter(Boolean);
}
function homePreviewIdea(candidates){
 const signature=candidates.map(d=>d.id).join('|');
 if(signature!==previewSignature){
  const key='kkk-home-preview-history-v1';let recent=[];
  try{recent=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(recent))recent=[];}catch{}
  previewId=chooseInspiration(candidates,recent,1)[0]?.id||'';previewSignature=signature;
  if(previewId)try{localStorage.setItem(key,JSON.stringify([...recent,previewId].slice(-200)));}catch{}
 }
 return candidates.find(d=>d.id===previewId);
}
function inspirationFitsMode(d){
 if(party.mode==='home')return true;
 if(party.mode==='event')return d.categories.includes('Guest Menus');
 return scaleSuitability(d,headcount(party).servings,party.mode)>=8&&d.categories.some(c=>MEALS.includes(c));
}
function notify(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#toast').classList.remove('show'),5000);}
function error(e){notify(e?.message||String(e));}
function modal(title,body){$('#dialogBody').innerHTML=`<div class="modal-heading"><div><span class="eyebrow">KAVITA KA KITCHEN</span><h2 id="dialogTitle">${esc(title)}</h2></div>${languageControl()}<button class="icon-btn" data-action="close" aria-label="Close dialog">×</button></div>${body}`;if(!$('#dialog').open)$('#dialog').showModal();features?.decorateModal();$('#dialog').scrollTop=0;}
function close(){
 const cancelledJain=$('#dialog').open&&!!$('#jainRulesForm')&&!!jainAfter;
 if($('#dialog').open)$('#dialog').close();
 if(recipeReturnURL!==null){history.replaceState(null,'',recipeReturnURL);recipeReturnURL=null;}
 saveCallback=null;
 if(cancelledJain){
  // A dismissed first-time choice must not turn a search into a household rule.
  jainAfter=null;
  filters.jain=!!household.jain||party.jainMeals>0;
  if(filters.category==='Jain'&&!filters.jain){filters.category='Any';explicitFilters.delete('category');}
  searchCompleted=false;results=[];render();
 }
}
function requireUser(){if(user&&store)return true;authMode='login';showAuth();return false;}
async function put(kind,id,payload){if(!requireUser())return false;await store.put(kind,id,payload);return true;}
function nav(view){if(view==='today'&&currentView!=='today')inspirationSignature='';if(view!=='discover')planTarget=null;if(view==='grocery'&&currentView==='today')week=monday();close();currentView=view;render();window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});$('#main').focus({preventScroll:true});}
function render(){
 $('#nav').innerHTML=Object.entries(navs).filter(([key])=>key!=='more'&&(party.mode==='home'||key!=='family')).map(([key,label])=>`<button data-nav="${key}" class="nav-link ${key===currentView?'active':''}" ${key===currentView?'aria-current="page"':''}><span aria-hidden="true">${icon[key]}</span>${label}${key==='combos'&&state().combos.length?`<small>${state().combos.length}</small>`:''}</button>`).join('');
 $('#mobileNav').innerHTML=['today','discover','planner','grocery','more'].map(key=>`<button data-nav="${key}" aria-current="${key===currentView?'page':'false'}" class="${key===currentView?'active':''}"><span aria-hidden="true">${icon[key]}</span>${navs[key]}</button>`).join('');
 $('#kitchenButton').innerHTML=`<span aria-hidden="true">${{home:'⌂',office:'▥',factory:'▤',event:'♧'}[party.mode]}</span> ${MODES[party.mode]} <span aria-hidden="true">⌄</span>`;
 const profile=store?.value('profile:me',{});$('#accountButton').textContent=user?(profile?.name||user.email?.split('@')[0]||'My account'):'Sign in';
 $('#accountButton').className=user?'account-btn':'primary small';
 if(user){$('#accountButton').dataset.nav='settings';delete $('#accountButton').dataset.action;}
 else{$('#accountButton').dataset.action='auth';delete $('#accountButton').dataset.nav;}
 $('#main').innerHTML=({today:renderToday,discover:renderDiscover,planner:renderPlanner,combos:renderCombos,pantry:renderPantry,family:renderFamily,insights:renderInsights,settings:renderSettings,more:renderMore,grocery:renderGroceryLoading,privacy:renderPrivacy,terms:renderTerms,'delete-account':renderDeletionPage}[currentView]||renderToday)();
 mountTable($('.serving-stage'));
 if(currentView==='today'&&(progress||timers.length))$('#main').insertAdjacentHTML('afterbegin',`<button class="primary resume" data-action="resume-cooking">${progress?'Resume cooking':'Timers'}</button>`);updateSync();features?.decorate();if(currentView==='grocery')fillGrocery();
}
function heading(kicker,title,copy,actions=''){return `<div class="page-heading"><div><span class="eyebrow">${kicker}</span><h1>${title}</h1><p>${copy}</p></div>${actions}</div>`;}
function renderToday(){
 const name=store?.value('profile:me',{})?.name||'',hour=new Date().getHours(),greeting=hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
 const s=state(),rules=currentFilters();
 const choices=(manifest?.featured||[]).filter(d=>d.photo&&eligible(d,rules,s)&&inspirationFitsMode(d));
 const featured=homeInspirations(choices),today=s.plans.filter(p=>p.date===dayKey());
 if(party.mode==='home')return kitchenHome(s,featured,hour,choices);
 const upcoming=s.plans.filter(p=>p.date>=dayKey()&&!p.dishIds?.some(i=>foodConflict(i,s))&&p.dishIds?.some(id=>dishes.get(canonical(id))?.photo?.status==='reviewed')).sort((a,b)=>a.date.localeCompare(b.date)||MEALS.indexOf(a.meal)-MEALS.indexOf(b.meal))[0];
 const previewPool=(manifest?.featured||[]).filter(d=>d.photo?.status==='reviewed'&&d.recipeStatus==='complete'&&!d.side&&d.categories.some(c=>c==='Lunch'||c==='Dinner')&&!featured.some(f=>f.id===d.id)&&eligible(d,currentFilters(),s)&&inspirationFitsMode(d));
 const preview=createHeroPreview(upcoming&&{...upcoming,dishIds:upcoming.dishIds.map(canonical)},dishes,upcoming?null:homePreviewIdea(previewPool));
 return `<div class="welcome"><div><span class="eyebrow">A LITTLE PLANNING. A LOT OF JOY.</span><h1><span>${greeting}</span>${name?', <span data-user-content>'+esc(name)+'</span>':''}<span class="sun"> ✺</span></h1><p>Something delicious starts here.</p></div><span class="date-label">${new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</span></div>
 ${welcomeHero({dish:featured[4],mode:party.mode,preview})}
 <div class="quick-grid" aria-label="Three easy steps"><button class="quick-card" data-nav="discover"><span class="quick-icon peach">⌕</span><span><small>1 · FIND A DISH</small><b>Search recipes</b><span>Find by name or ingredient</span></span><i>→</i></button><button class="quick-card" data-action="combo-new"><span class="quick-icon sage">＋</span><span><small>2 · MAKE IT YOURS</small><b>Create or change a menu</b><span>Choose dishes and swap a side</span></span><i>→</i></button><button class="quick-card" data-nav="planner"><span class="quick-icon lavender">▦</span><span><small>3 · PLAN THE WEEK</small><b>See your meal plan</b><span>Save meals and make a shopping list</span></span><i>→</i></button></div>
 <section class="section"><div class="section-title"><div><span class="eyebrow">YOUR DAILY RHYTHM</span><h2>On the table today</h2></div><button class="text-btn" data-nav="planner">See my week →</button></div><div class="today-grid">${MEALS.map((meal,i)=>{const entry=today.find(x=>x.meal===meal);return `<button class="today-meal" data-action="today-meal" data-value="${meal}"><span class="meal-label">${['☀','◒','☾'][i]} ${meal}</span><b>${esc(entry?.name||'A delicious possibility')}</b><span>${entry?`${headcount(entry.party||party).servings} servings`:'＋ Add a little inspiration'}</span></button>`;}).join('')}</div></section>
 <section class="section"><div class="section-title"><div><span class="eyebrow">SIMPLE THINGS, DONE WELL</span><h2>A little inspiration</h2><p>Recipes to make your everyday a little more delicious.</p></div><button class="text-btn" data-nav="discover">Explore all dishes →</button></div><div class="inspiration-grid">${featured.slice(0,4).map(card).join('')||'<p>Loading inspiration…</p>'}</div></section>
 <section class="green-strip"><div><span class="eyebrow">YOUR NEXT FAVOURITE IS OUT THERE</span><h2>One kitchen. A world of possibilities.</h2><p>Discover regional Indian favourites and dishes from around the world.</p></div><button class="secondary" data-action="world">Explore cuisines ↗</button></section>`;
}
function card(d){const fav=state().favorites.includes(d.id),score=scaleSuitability(d,headcount(portions()).servings,party.mode);return `<article class="dish-card" draggable="true" data-dish="${esc(d.id)}"><div class="dish-art art-${['sage','peach','lavender','yellow'][d.name.length%4]}"><button class="art-open" data-action="recipe" data-id="${esc(d.id)}" aria-label="Open ${esc(d.name)} recipe">${dishPhoto(d)}</button><button class="heart ${fav?'selected':''}" data-action="favorite" data-id="${esc(d.id)}" aria-label="${fav?'Remove favourite':'Favourite'} ${esc(d.name)}">${fav?'♥':'♡'}</button><span class="time-badge">◷ ~${d.time} min${d.advancePrep&&!d.prepMinutes?" + resting":""}</span></div><div class="dish-content"><span class="dish-cuisine">${esc(d.cuisine)}${d.exact===false?' · SUGGESTION':''}</span><h3><button data-action="recipe" data-id="${esc(d.id)}">${esc(d.name)}</button></h3><div class="tags"><span>${d.recipeStatus==='complete'?'Full recipe':'Preparation outline'}</span>${matchesJainRules(d,household.jainRules)?'<span>Matches your Jain choices</span>':''}${party.mode!=='home'?`<span>${score}/10 bulk fit</span>`:''}</div>${d.pantryMatched?`<details class="match-list"><summary>You have ${d.pantryMatched.length} of ${d.ingredients.length} ingredients</summary><b>Still needed</b><p>${d.pantryMissing.map(x=>esc(translate(x))).join(', ')||'✓'}</p></details>`:''}<div class="dish-foot"><button class="text-btn" data-action="add-options" data-id="${esc(d.id)}">${basket.includes(d.id)?'✓ In menu':'+ Add to…'}</button><button class="more-btn" data-action="dish-more" data-id="${esc(d.id)}" aria-label="More options for ${esc(d.name)}">•••</button></div></div></article>`;}
function renderDiscover(){
 const counts=searchSummary(results,visible);
 const categoryLabel=filters.categoryGroup?.length?'breakfast and snack':filters.category==='Any'?'more':filters.category.toLowerCase();
 const notice=filters.needsClarification?'Please specify each ingredient to avoid. Use Exclusions to choose them.':searchCompleted&&filters.query&&!counts.matched?(counts.total?`No dishes matched that. Showing ${esc(categoryLabel)} ideas instead. Your selected filters still apply.`:'No dishes matched that. Try another search or change your selected filters.'):'';
 const interpretation=searchCompleted&&filters.categoryGroup?.length?`Showing breakfast and snack ideas for “${esc(filters.displayQuery||'nasta')}”.`:'';
 const chips=[['category',filters.category!=='Any'&&filters.category],['cuisine',filters.cuisine!=='Any'&&filters.cuisine],['time',filters.time&&filters.time+' min'],['effort',filters.effort],['pantry',filters.pantry&&'Pantry'],['leftovers',filters.leftovers&&'Leftovers'],['newOnly',filters.newOnly&&'Cook something new']].filter(([,v])=>v);
 return `<div class="recipe-heading"><h1>Recipes</h1><button class="portion-chip" data-action="headcount">${headcount(searchParty||party).servings} servings</button></div>
 ${interpretation?`<p class="quiet-note" role="status">${interpretation}</p>`:''}
<form id="discoverForm" class="discover-search"><div class="search-box"><span>⌕</span><input name="query" value="${esc(filters.displayQuery??filters.query)}" placeholder="${party.mode==='home'?'Try: Punjabi dinner for 6 adults, no potato':'Try: Punjabi lunch without potato'}" aria-label="Search dishes" maxlength="200"><button class="primary">Find ideas →</button></div><div class="filter-row"><details class="refine"><summary>Filters</summary><div class="filter-bar"><label>Category<select name="category">${opts(['Any',...CATEGORIES],filters.category)}</select></label><label>Cuisine<select name="cuisine">${opts(['Any',...(manifest?.cuisines||[])],filters.cuisine)}</select></label><label>Cooking time<select name="time">${opts([[0,'No limit'],[15,'15 minutes'],[30,'30 minutes'],[45,'45 minutes'],[60,'60 minutes']],filters.time)}</select></label><label>Effort<select name="effort">${opts([['','Any effort'],['easy','Easy'],['medium','Normal'],['special','Special effort']],filters.effort)}</select></label><label class="check-pill"><input name="jain" type="checkbox" ${filters.jain?'checked':''}>My Jain choices</label><button type="button" class="text-btn" data-action="exclusions">Exclusions${state().exclusions.length?' ('+state().exclusions.length+')':''}</button></div>
 <button class="primary">Find ideas →</button></details>
 <button type="button" data-action="exclusions">Exclusions <small>${state().exclusions.length}</small></button>
 <button type="button" data-action="basket-open">My selection (${basket.length})</button></div></form>
 <div class="daily-tools active-filters">${chips.map(([key,v])=>`<button data-action="remove-chip" data-value="${key}">${esc(v)} ×</button>`).join('')}${filters.jain?'<button data-action="jain-rules">My Jain choices</button>':''}
 ${[...new Set([...(filters.exclusions||[]),...state().exclusions])].map(n=>`<span class="exclude-chip">No ${esc(translate(n))}</span>`).join('')}</div>
 ${filters.exclusions?.length||state().exclusions.length?'<p class="quiet-note">Check packaged ingredients and allergen labels before cooking.</p>':''}
${notice?`<div class="info-panel search-notice" role="status"><div><strong>${notice}</strong>${!counts.total?`<div class="button-row">${filters.time?'<button class="secondary" data-action="relax-time">Remove time limit</button>':''}${filters.cuisine!=='Any'?'<button class="secondary" data-action="relax-cuisine">See all cuisines</button>':''}${filters.category!=='Any'?'<button class="secondary" data-action="relax-category">See all categories</button>':''}</div>`:''}</div></div>`:''}
 <div class="discover-links"><button class="text-btn" data-action="coordinated">Build a complete menu</button>${state().pantry.length?'<button class="text-btn" data-action="pantry-search">Pantry</button>':''}${state().leftovers.length?'<button class="text-btn" data-action="leftover-search">Leftovers</button>':''}</div><details class="discover-tools"><summary>More</summary><div class="button-row"><button class="secondary" data-action="custom">${party.mode==='home'?'＋ Family recipe':'＋ Private recipe'}</button><button class="text-btn" data-action="surprise">✧ Surprise me</button></div></details>
 <div class="result-count" role="status">${searchCompleted?`<strong>${counts.total===1?'1 dish':counts.total+' dishes'}</strong><span>Showing ${counts.shown} of ${counts.total}</span>`:'<button class="secondary" data-action="search">Explore all dishes →</button>'}</div>
 <div class="results-grid">${results.length?results.slice(0,visible).map(card).join(''):searchCompleted?'<p>No dishes fit this search and your selected filters.</p>':homeInspirations((manifest?.featured||[]).filter(d=>d.photo&&eligible(d,currentFilters(),state())&&inspirationFitsMode(d))).slice(0,4).map(card).join('')}</div>
 ${counts.remaining?`<div class="load-more"><button class="secondary" data-action="discover-more">Show ${counts.next} more ideas ↓</button></div>`:''}`;
}
function renderPlanner(){const s=state(),pending=user?readGuestPlans(localStorage).filter(p=>s.plans.some(x=>x._id===p._id)):[];return heading('A CALMER WEEK','Meal plan','',`<button class="primary" data-action="plan-week">✦ Plan my week</button>`)+
 `${!user?'<p class="quiet-note">Your meal plan is saved on this device. Sign in later to carry it to your account.</p>':''}${pending.length?`<section class="panel" role="status"><h2>Guest meals need your choice</h2><p>These dates already have a different meal in your account. Choose which one to keep.</p>${pending.map(p=>`<div class="rank-row"><span>${esc(p.date)} · ${esc(p.meal)}: ${esc(p.name)}</span><div class="button-row"><button class="text-btn" data-action="guest-plan-import" data-id="${esc(p._id)}">Use guest meal</button><button class="text-btn" data-action="guest-plan-discard" data-id="${esc(p._id)}">Keep account meal</button></div></div>`).join('')}</section>`:''}`+
 `<div class="calendar-toolbar"><button class="icon-btn" data-action="week-prev" aria-label="Previous week">←</button><h2>${new Date(week+'T12:00:00').toLocaleDateString(getLocale(),{day:'numeric',month:'short'})} – ${new Date(addDays(week,6)+'T12:00:00').toLocaleDateString(getLocale(),{day:'numeric',month:'short',year:'numeric'})}</h2><button class="icon-btn" data-action="week-next" aria-label="Next week">→</button><div class="spacer"></div><button class="text-btn" data-action="this-week">This week</button><button class="secondary" data-action="copy-week">Copy previous week</button><button class="secondary" data-nav="grocery">Shopping list ↗</button></div>
 ${dayView(s.plans)}
 <div class="calendar-scroll"><div class="week-calendar"><div class="calendar-corner">MEAL</div>${Array.from({length:7},(_,i)=>{const date=addDays(week,i);return `<div class="calendar-day ${date===dayKey()?'is-today':''}"><b>${new Date(date+'T12:00:00').toLocaleDateString(getLocale(),{weekday:'short'})}</b><span>${new Date(date+'T12:00:00').getDate()}</span><button class="text-btn" data-action="day-menu" data-date="${date}" aria-label="Day options for ${date}">•••</button></div>`;}).join('')}${MEALS.map(meal=>`<div class="meal-axis">${meal}</div>${Array.from({length:7},(_,i)=>{const date=addDays(week,i),p=s.plans.find(x=>x.date===date&&x.meal===meal);return `<button class="calendar-slot ${p?'filled':''}" data-action="slot" data-date="${date}" data-meal="${meal}" aria-label="${date} ${meal}: ${esc(p?.name||'Add meal')}">${p?`<span>${esc(p.name)}</span><small>${headcount(p.party||party).servings} servings</small>`:'<span class="slot-plus">＋</span><small>Add meal</small>'}</button>`;}).join('')}`).join('')}</div></div>
 <button class="secondary offline-week" data-action="cache-week">Save recipes offline</button><div class="info-panel"><span>✧</span><div><b>Good plans leave room for life.</b><p>Drag a dish into a day, add a saved menu, duplicate a day or generate the week. Your exclusions and 8-day rotation are checked when adding meals.</p></div></div>`;}
function renderCombos(){const s=state();return heading('KEEP THE GOOD ONES','Your menus, made personal.',party.mode==='home'?'Save a family meal and change any dish when you need to.':'Save a meal and change any dish when you need to.',`<button class="primary" data-action="combo-new">＋ Create a menu</button>`)+`<div class="section-title"><h2>Saved combinations <span class="count">${s.combos.length}</span></h2></div><div class="combo-grid">${s.combos.length?s.combos.map(c=>`<article class="combo-card"><div class="combo-symbol">${c.favorite?'♥':'♧'}</div><span class="eyebrow">${esc(c.cuisine||'YOUR KITCHEN')} · ${esc(MODES[c.party?.mode||'home'])}</span><h2>${esc(c.name)}</h2><p>${(c.dishNames||[]).map(esc).join(' · ')}</p><div class="tags"><span>${headcount(c.party||party).servings} servings</span><span>${esc(c.occasion||'Everyday')}</span></div><div class="button-row"><button class="primary small" data-action="combo-reuse" data-id="${esc(c._id)}">Reuse this menu</button><button class="text-btn" data-action="combo-edit" data-id="${esc(c._id)}">Edit</button><button class="text-btn" data-action="combo-more" data-id="${esc(c._id)}">•••</button></div></article>`).join(''):empty('A good meal deserves an encore.','Add dishes to a menu, give it a name and make it yours.','combo-new','Create my first menu')}</div><div class="section-title section"><div><span class="eyebrow">YOUR MEAL MEMORY</span><h2>Past menus & cooked meals</h2></div></div><div class="timeline">${s.history.length?s.history.sort((a,b)=>b.date.localeCompare(a.date)).map(h=>`<article class="history-row"><span class="history-date">${new Date(h.date).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</span><div><h3>${esc(h.name)}</h3><p>${esc(h.comments||'')}${h.party?' · '+headcount(h.party).servings+' servings':''}${h.cost?' · '+currency(h.cost):''}${h.rating?' · '+h.rating+'/5':''}</p><small>${h.dishIds?.map(id=>dishes.get(id)).filter(Boolean).map(d=>{const until=lockedUntil(d,[h]);return until?'🔒 '+d.name+' available '+new Date(until).toLocaleDateString():'';}).filter(Boolean).map(esc).join(' · ')||''}</small></div><button class="text-btn" data-action="history-reuse" data-id="${esc(h._id)}">Reuse →</button></article>`).join(''):empty('Your story starts with a meal.','Mark a dish or menu as cooked to remember it here.','discover','Find something delicious')}</div>`;}
function renderPantry(){const s=state();const rows=(items,kind)=>items.map(x=>`<article class="stock-row"><div class="stock-icon">${kind==='pantry'?'◉':'♻'}</div><div><b>${esc(x.name)}</b><p>${esc(x.quantity||'')}${x.expiry?' · Best before '+esc(x.expiry):''}</p>${x.expiry&&x.expiry<=addDays(dayKey(),1)?`<span class="badge peach">${x.expiry<dayKey()?'Past date — check before using':x.expiry===dayKey()?'USE TODAY':'USE TOMORROW'}</span>`:''}</div><button class="text-btn" data-action="stock-remove" data-id="${esc(x._id)}" aria-label="Remove ${esc(x.name)}">×</button></article>`).join('');return heading('MAKE THE MOST OF WHAT’S HERE','Good food. Less waste.','Keep ingredients and leftovers in view.',`<button class="primary" data-action="stock-add" data-kind="pantry">＋ Add ingredients</button>`)+`<div class="two-columns"><section class="panel"><div class="section-title"><h2>In your pantry</h2><button class="text-btn" data-action="pantry-search">Find matches →</button></div>${rows(s.pantry,'pantry')||'<p class="muted">A little stock check goes a long way. Add what you have.</p>'}</section><section class="panel"><div class="section-title"><h2>A second delicious life</h2><button class="text-btn" data-action="stock-add" data-kind="leftover">＋ Leftovers</button></div>${rows(s.leftovers,'leftover')||'<p class="muted">Leftover rice, dal or roti? Keep it in the plan.</p>'}<button class="secondary" data-action="leftover-search">Discover leftover ideas ♻</button></section></div><div class="info-panel"><span>◉</span><div><b>Use dates as reminders.</b><p>Check freshness and storage before cooking. Expired or uncertain leftovers should not be used just to reduce waste. Use Scan pantry photo when AI is enabled, then review the identified ingredients before adding them.</p></div></div>`;}
function renderFamily(){const s=state();return heading('EVERY TASTE HAS A PLACE','Meet your table.','Likes, dislikes and the people behind your favourite meals.',`<button class="primary" data-action="family-add">＋ Add a member</button>`)+`<div class="combo-grid">${s.family.map(p=>`<article class="panel"><span class="avatar">${esc(p.name[0])}</span><h2>${esc(p.name)}</h2><p>${p.child?'Child':'Adult'} · ${esc(p.spice||'Mild')} spice</p><p><b>Loves</b> ${esc(p.likes?.join(', ')||'Still discovering')}</p><p><b>Dislikes</b> ${esc(p.dislikes?.join(', ')||'None added')}</p><p>${esc(p.diet||'Vegetarian')}</p><div class="button-row"><button class="text-btn" data-action="family-edit" data-id="${esc(p._id)}">Edit</button><button class="text-btn danger-text" data-action="stock-remove" data-id="${esc(p._id)}">Remove</button></div></article>`).join('')||empty('Who makes your kitchen yours?','Add family members to build taste preferences and record votes.','family-add','Add a family member')}</div><div class="info-panel"><span>♡</span><div><b>Preferences learn as you cook.</b><p>Cooked dishes +5, favourites +3, ratings +1–5, votes +2. Skips reduce the score. Allergies belong in ingredient exclusions, which are hard rules.</p></div></div>`;}
function renderInsights(){const s=state(),hist=s.history,cuisines={};hist.forEach(h=>{if(h.cuisine)cuisines[h.cuisine]=(cuisines[h.cuisine]||0)+1;});return heading('YOUR KITCHEN, OVER TIME','Small habits. Good things.','Insights from your own cooking history.')+`<div class="metrics">${[[hist.length,'Meals remembered'],[s.favorites.length,'Favourite dishes'],[s.combos.length,'Saved combinations'],[new Set(hist.flatMap(h=>h.dishIds||[])).size,'Different dishes cooked']].map(([n,l])=>`<article class="metric"><b>${n}</b><span>${l}</span></article>`).join('')}</div><div class="two-columns"><section class="panel"><h2>Favourite cuisines</h2>${Object.entries(cuisines).sort((a,b)=>b[1]-a[1]).map(([c,n])=>`<div class="rank-row"><b>${esc(c)}</b><span>${n} meals</span></div>`).join('')||'<p>Your cooking history will tell this story.</p>'}</section><section class="panel"><h2>Favourite dishes</h2>${s.favorites.map(id=>`<div class="rank-row"><button class="text-btn" data-action="recipe" data-id="${esc(id)}">${esc(dishes.get(id)?.name||id.replaceAll('-',' '))}</button><span>♥</span></div>`).join('')||'<p>Tap the heart on a dish to keep it close.</p>'}</section></div><p class="quiet-note">Use Record consumption to track food used or wasted. Serving estimates appear after three portion records for the same dish.</p>`;}
function renderSettings(){const s=state(),p=store?.value('profile:me',{})||{};return heading(party.mode==='home'?'MAKE YOURSELF AT HOME':'YOUR KITCHEN SETTINGS','Your kitchen, your way.','Account, food rules and the little things that make it yours.')+`<div class="settings-grid"><section class="panel"><h2>Account & profile</h2>${user?`<p>${esc(user.email)}</p><form id="profileForm"><label>Display name<input name="name" value="${esc(p.name||'')}" maxlength="60"></label><label>Cooking experience<select name="skill">${opts(['Beginner','Regular Cook','Advanced','Professional'],p.skill||'Regular Cook')}</select></label><button class="primary small">Save profile</button></form><div class="button-row"><button class="text-btn" data-action="export">Export my kitchen</button><button class="text-btn" data-action="signout">Sign out</button></div><button class="text-btn danger-text" data-action="delete-account">Delete account</button>`:'<p>A private kitchen that follows you from device to device.</p><button class="primary" data-action="auth">Sign in</button>'}</section><section class="panel"><h2>Food rules</h2><p>Pure vegetarian.</p><label class="check-row"><input type="checkbox" data-household-jain ${filters.jain?'checked':''}> Use my Jain food choices</label><p>Your diet rules are remembered for future visits.</p><button class="secondary" data-action="jain-rules">Edit my Jain choices</button><div class="tags">${s.exclusions.map(x=>`<span>${esc(x)}</span>`).join('')||'<span>No additional exclusions</span>'}</div><button class="secondary" data-action="exclusions">Edit exclusions</button><h3>Hidden dishes</h3>${s.hidden.length?s.hidden.map(id=>`<div class="rank-row"><span>${esc(dishes.get(id)?.name||id.replaceAll('-',' '))}</span><button class="text-btn" data-action="restore" data-id="${esc(id)}">Restore</button></div>`).join(''):'<p>No hidden dishes.</p>'}</section><section class="panel"><h2>Comfort & accessibility</h2><label class="check-row"><input type="checkbox" data-metric-units ${household.metric?'checked':''}> Show grams and millilitres</label><label class="check-row"><input type="checkbox" id="largeText" ${document.body.classList.contains('large-text')?'checked':''}> Larger text</label><label class="check-row"><input type="checkbox" id="highContrast" ${document.body.classList.contains('high-contrast')?'checked':''}> High contrast</label><label class="check-row"><input type="checkbox" id="reducedMotion" ${document.body.classList.contains('reduced-motion')?'checked':''}> Reduce motion</label><button class="secondary" data-action="install">Install app (optional)</button><p class="muted">Choose English, Gujarati or Hindi from the language menu at any time. Your choice is saved on this device.</p></section><section class="panel"><h2>Kitchen preferences</h2><label>Kitchen experience<select id="kitchenExperience">${opts([['home','Home Kitchen'],['office','Office Kitchen'],['factory','Factory Canteen'],['event','Events / Catering']],party.mode)}</select></label><button class="secondary" data-action="headcount">${esc(MODES[party.mode])} · Change</button><button class="secondary" data-action="equipment">Equipment</button><h3>Weather mood</h3><div class="button-row">${['hot','rainy','cool','pleasant'].map(w=>`<button class="chip" data-action="weather" data-value="${w}">${w}</button>`).join('')}</div><button class="text-btn" data-action="location">Use my location</button><p class="muted">Location is requested only when you choose it. You can always select weather manually.</p></section></div>${syncState.conflicts?`<section class="panel"><h2>Edits need your choice</h2><p>The same item changed on another device.</p>${[...store.conflicts].map(id=>`<div class="rank-row"><span>${esc(id)}</span><button data-action="conflict-local" data-id="${esc(id)}">Keep this device</button><button data-action="conflict-cloud" data-id="${esc(id)}">Use cloud version</button></div>`).join('')}</section>`:''}<footer class="settings-footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/delete-account">Account deletion</a><span>Version ${VERSION}</span></footer>`;}
function renderGroceryLoading(){
 return `<div class="shop-intro"><h1>Shopping list</h1><button class="text-btn" data-nav="planner">Meal plan →</button></div>
 <div class="shop-dates"><button data-action="week-prev" aria-label="Previous week">‹</button><b>${dateLabel(week)} – ${dateLabel(addDays(week,6))}</b><button data-action="week-next" aria-label="Next week">›</button></div>
 <div id="groceryContent"><p role="status">Gathering your ingredients…</p></div>`;
}
function groceryName(name){const local=translate(name);return local===name?name:`${local} / ${name}`;}
function shopAmount(item){
 const householdText=displayQuantity(item),weight=quantity(item);
 return householdText===weight?weight:householdText+' · '+weight;
}
function groceryText(all=false){const items=(fillGrocery.items||[]).map(i=>all?i:neededAfterPurchase(i,i.bought)).filter(i=>i.qty>0),groups=new Map();for(const item of items){if(!groups.has(item.group))groups.set(item.group,[]);groups.get(item.group).push(`${groceryName(item.name)} — ${quantity(item)}`);}return [...groups].map(([group,rows])=>`${translate(group)}\n${rows.join('\n')}`).join('\n\n');}
function remainingGroceries(){
 const badge=$('#groceryRemaining');
 const left=document.querySelectorAll('#groceryContent [data-grocery]:not(:checked)').length;
 if(badge)badge.textContent=left===1?'1 item left':left+' items left';
}
async function setPurchase(id,checked){
 if(user)await put('grocery','grocery:'+id,{checked});
 else saveGuestGrocery(localStorage,id,checked);
}
async function fillGrocery(){
 try{
  const epoch=authEpoch,start=week,s=state(),plans=s.plans.filter(p=>p.date>=week&&p.date<=addDays(week,6)),scaled=[];
  fillGrocery.items=[];let outlines=0,flagged=false;
  for(const p of plans)for(const id of p.dishIds||[]){
   if(foodConflict(id,s)){flagged=true;continue;}
   const r=await recipeFor(id);
   if(r.status!=='complete'){outlines++;continue;}
   scaled.push({...scaleRecipe(r,p.party||party),date:p.date});
  }
  const items=shoppingList(scaled,s.pantry);
  if(epoch!==authEpoch||start!==week||currentView!=='grocery')return;
  const groups=new Map(),purchases=items.filter(i=>i.qty>0),guestChecks=user?{}:readGuestGrocery(localStorage);
  for(const i of purchases){
   i.storageKey=week+':'+i.key;
   const checked=user?store?.value('grocery:'+i.storageKey)?.checked:guestChecks[i.storageKey];
   i.bought=neededAfterPurchase(i,checked).purchased;
   if(checked===true)setPurchase(i.storageKey,i.qty).catch(error);
   if(!groups.has(i.group))groups.set(i.group,[]);
   groups.get(i.group).push(i);
  }
  fillGrocery.items=purchases;
  $('#groceryContent').innerHTML=`${flagged?'<p class="notice" role="alert">Dishes that conflict with your food rules were left off this list.</p>':''}
  ${purchases.length?`<div class="shop-buttons"><b id="groceryRemaining" role="status"></b><button class="text-btn" data-action="grocery-copy">Copy list</button><button class="primary" data-action="grocery-whatsapp">Share remaining</button><button class="text-btn" data-action="grocery-whatsapp" data-all="1">Share all</button></div>`:''}
  ${outlines?`<p class="notice">${outlines} recipe outlines have been excluded from shopping quantities. Add complete recipes to get reliable ingredient lists.</p>`:''}
  <div class="grocery-grid">${[...groups].map(([name,rows])=>`<section class="panel compact-list"><h3>${esc(name)}</h3>${rows.map(i=>{
   const need=neededAfterPurchase(i,i.bought);
   return `<label class="grocery-row"><input type="checkbox" data-grocery="${esc(i.storageKey)}" ${need.qty?'':'checked'}><span><span data-no-translate>${esc(groceryName(i.name))}</span>${i.onHand?`<small>Need ${displayQuantity({...i,qty:i.required})} · In pantry ${displayQuantity({...i,qty:i.onHand})}</small>`:''}<small>${need.qty&&i.bought?`Already bought · ${quantity({...i,qty:i.bought})}`:''}</small></span><b>${esc(shopAmount(need.qty?need:i))}</b></label>`;
  }).join('')}</section>`).join('')||(items.length?'<p>All items are in your pantry.</p>':empty('Your list starts with your plan.','Choose complete recipes for the week to combine ingredient quantities.','planner','Open my week'))}</div>`;
  remainingGroceries();
 }catch(e){if($('#groceryContent'))$('#groceryContent').textContent=e.message;}
}

function headcountDialog(after,force=false){
 if(!force&&needsJainRules()){showJainRules(()=>headcountDialog(after,force));return;}
 if(after&&household.confirmed&&!force)return after();
 const home=party.mode==='home';
 modal(home?'Your household':party.mode==='factory'?'Your canteen shifts':party.mode==='office'?'Your office team':'Your event guests',`<p>Save your usual numbers once. You can change them anytime from Settings.</p><form id="partyForm">${modeInputs(party.mode,party,true)}<label class="check-row"><input type="checkbox" name="householdJain" ${filters.jain?'checked':''}> Use my Jain food choices</label>${home?'<p>Children count as 0.6 adult portions for ingredient estimates.</p>':party.mode==='factory'?'<p>Shift counts are added for a daily serving estimate. Enter only shifts served by this kitchen.</p>':''}<div class="form-error" role="alert"></div><button class="primary wide">Save & continue →</button></form>`);saveCallback=after;
}

async function runSearch(){if(needsJainRules()){showJainRules(runSearch);return;}const ticket=++searchVersion;notify('Finding your next good meal…');const items=await (filters.categoryGroup?.length?loadCategories(filters.categoryGroup):loadCategory(filters.category));if(ticket!==searchVersion)return;const custom=customDishes();custom.forEach(d=>dishes.set(d.id,d));results=recommend([...items,...custom],{...currentFilters(),party:searchParty||party},state(),Infinity);searchCompleted=true;visible=12;nav('discover');if(!results.length&&!filters.needsClarification)notify('No eligible matches. Your hard food rules have been preserved.');}
function customDishes(){return state().custom.map(r=>({id:r.id||r._id.slice(7),canonicalId:r.id||r._id.slice(7),name:r.name,cuisine:r.cuisine||'Private recipe',categories:r.categories||[r.category||'Dinner'],ingredients:r.ingredients?.map?.(x=>typeof x==='string'?x:x.name)||r.majorIngredients||[],method:r.method||'curry',time:r.time||30,effort:r.effort||'medium',vegetarian:r.vegetarian===true,eggless:r.eggless===true,ingredientsComplete:r.status==='complete',jainVerified:r.jainVerified===true,kids:r.kids===true,nutrition:r.nutrition||['balanced'],recipeStatus:r.status||'outline',dietaryFacts:recipeDietaryFacts(r),bulkScore:5,equipment:[],allergens:[],custom:true}));}
async function recipeFor(id){const cid=canonical(id),custom=state().custom.find(x=>x.id===cid||x._id==='recipe:'+cid);if(custom)return {...custom,status:custom.status||'outline',ingredients:(custom.ingredients||[]).filter(x=>typeof x==='object'),steps:custom.steps||custom.instructions?.split('\n').filter(Boolean)||['This saved dish has no method yet. Edit it in the recipe vault.'],tips:[custom.notes||''],baseServings:custom.baseServings||4};return getRecipe(cid);}
async function openRecipe(id,people=party){const epoch=authEpoch,r=await recipeFor(id);if(epoch!==authEpoch)return;activeRecipe=r;recipeParty={...people};step=0;if(!r.custom&&!r.id.startsWith('family-')&&location.pathname!=='/recipe/'+r.id){if(recipeReturnURL===null)recipeReturnURL=location.pathname+location.search+location.hash;history.replaceState(null,'','/recipe/'+r.id);}showRecipe();}
function recipeMethodMarkup(r,scaled){
 const capacity=store?.value('config:production',{})?.servingsPerBatch;
 const batch=methodBatch(r,scaled,capacity),bulk=scaled.servings>20;
 const batchTable=bulk?`<div class="method-batch"><strong>Cook ${batch.batches} batch${batch.batches===1?'':'es'} of about ${Math.ceil(batch.servingsPerBatch)} servings each.</strong><p>Use these measured amounts for each batch. Follow cooking times and doneness checks once per batch; do not multiply the minutes.</p><div class="batch-ingredients">${batch.ingredients.map(i=>`<div><span>${esc(scaleYield(i.name,translate(i.name),r,scaled,batch.batches))}</span><b>${displayQuantity(i)}</b></div>`).join('')}</div></div>`:'';
 const steps=r.steps.map(s=>{const hints=stepAdjustments(s,r,scaled,batch);return `<li>${esc(cookingStep(s,translate(s),r,scaled,batch))}${hints.length?`<small class="step-adjustment">For this ${bulk?'batch':'cook'}: ${hints.map(esc).join(' · ')}</small>`:''}</li>`;}).join('');
 return `${batchTable}<p class="quiet-note">Ingredient quantities above are adjusted to your headcount. The method is performed once per batch; adjust seasoning to taste after a small test batch.</p><ol class="steps">${steps}</ol>`;
}
function showRecipe(){const r=activeRecipe,scaled=scaleRecipe(r,recipeParty),d=dishes.get(r.id),h=scaled;modal(r.name,`${foodConflict(r.id)?conflictNote():''}<div class="button-row recipe-actions"><button class="primary" data-action="start-cooking">${progress?.id===r.id?'Resume cooking':'Start cooking →'}</button><button class="secondary" data-action="basket" data-scaled="true" data-id="${esc(r.id)}">Add to menu</button></div><nav class="recipe-jumps"><button class="text-btn" data-action="jump-ingredients">Ingredients ↓</button><button class="text-btn" data-action="jump-method">Method ↓</button></nav><div class="recipe-banner">${r.privatePhoto?`<img class="food-photo" src="${esc(r.privatePhoto)}" alt="${esc(r.name)} — private recipe">`:dishPhoto(d||r,true)}<div><span class="badge">${r.status==='complete'?'Complete recipe':'Preparation outline'}</span><p>${h.servings} servings</p></div></div>${photoCredit(d||r)}${d?.prepMinutes?`<p class="quiet-note"><b>${d.time} min</b> · <span>${d.activeMinutes} min active</span> · <span>${d.prepMinutes} min waiting</span></p>`:''}${r.passiveTime?`<p class="quiet-note">${esc(r.passiveTime)}</p>`:""}${r.status!=='complete'?'<p class="notice">This is an incomplete preparation outline inherited from the earlier catalogue. Its provisional quantities are excluded from grocery and cost totals.</p>':''}<details class="scale-options"><summary>${h.servings} servings · <span>Update quantities</span></summary><form id="recipeScaleForm">${modeInputs(recipeParty.mode,recipeParty)}${recipeParty.mode==='home'?'':`<label>Buffer %<input type="number" name="buffer" min="0" max="50" value="${recipeParty.buffer||0}"></label>`}<button class="secondary">Update quantities</button></form></details><div class="recipe-stats"><b>${h.servings} servings</b><span>${Number(h.equivalent.toFixed(1))} adult portions</span>${r.status==='complete'?`<span>Ingredient estimate ${currency(h.cost)}${h.missingPrices.length?' + unpriced items':''}</span>`:''}</div>${d?.allergens?.length?`<p class="allergen-list"><b>Allergens</b> · ${d.allergens.map(t=>`<span>${esc(t)}</span>`).join(", ")}</p>`:""}<div class="recipe-columns"><section id="dish-ingredients" tabindex="-1"><h3>Ingredients</h3>${recipeParty.mode==='home'?`<label class="check-row"><input type="checkbox" data-metric-units ${household.metric?'checked':''}> Show grams and millilitres</label><p class="quiet-note">Household measures are approximate. 1 cup = 240 ml; 1 tbsp = 15 ml; 1 tsp = 5 ml. Ingredients without a reliable conversion keep their weight.</p>`:'<p class="quiet-note">Large kitchens use grams, kilograms, millilitres and litres for measured batches.</p>'}${h.ingredients.map(i=>`<div class="ingredient-row"><span>${esc(scaleYield(i.name,translate(i.name),r,scaled))}</span><b>${displayQuantity(i)}</b></div>`).join('')}</section><section id="dish-method" tabindex="-1"><h3>How it comes together</h3>${recipeMethodMarkup(r,scaled)}</section></div><p class="quiet-note">${esc(h.planningNote||(h.equivalent===r.baseServings?r.notes:'')||'')}</p><details><summary>Tips & substitutions</summary>${[...(r.tips||[]),...(r.substitutions||[])].map(t=>`<p>${esc(t)}</p>`).join('')}</details>${d?.nutrition?`<div class="tags">${d.nutrition.map(n=>`<span>${esc(n.replaceAll('-',' '))}</span>`).join('')}</div>`:''}<div class="button-row"><button class="text-btn" data-action="cook" data-id="${esc(r.id)}">Mark cooked</button>${!r.custom&&!r.id.startsWith('family-')?'<button class="text-btn" data-action="recipe-link">Share recipe link</button>':''}</div>`);}
function showCooking(){progress={id:activeRecipe.id,step,party:{...recipeParty}};persistCooking();const r=activeRecipe,scaled=scaleRecipe(r,recipeParty),batch=methodBatch(r,scaled,store?.value('config:production',{})?.servingsPerBatch),hints=stepAdjustments(r.steps[step],r,scaled,batch);modal('A little focus. Something delicious.',`<div class="cooking-progress"><span>Step ${step+1} of ${r.steps.length}</span><progress value="${step+1}" max="${r.steps.length}"></progress></div><h3 class="cooking-dish">${esc(r.name)}</h3>${batch.batches>1?`<p class="notice">Repeat this method for each of ${batch.batches} batches of about ${Math.ceil(batch.servingsPerBatch)} servings. Check doneness in every batch.</p>`:''}<p class="cooking-step">${esc(skillStep(cookingStep(r.steps[step],translate(r.steps[step]),r,scaled,batch),store?.value('profile:me',{})?.skill))}</p>${hints.length?`<p class="step-adjustment">For this batch: ${hints.map(esc).join(' · ')}</p>`:''}<details><summary>Measured ingredients for this batch</summary><div class="batch-ingredients">${batch.ingredients.map(i=>`<div><span>${esc(scaleYield(i.name,translate(i.name),r,scaled,batch.batches))}</span><b>${displayQuantity(i)}</b></div>`).join('')}</div></details><div class="button-row"><button class="secondary" data-action="step-prev" ${step===0?'disabled':''}>← Previous</button><button class="text-btn" data-action="step-repeat">Repeat step</button><button class="primary" data-action="step-next">${step===r.steps.length-1?'Finish cooking ✓':'Next step →'}</button></div><form id="timerForm" class="timer-form"><label>Timer name<input name="name" placeholder="Rice" maxlength="30" required></label><label>Minutes<input name="minutes" type="number" min="1" max="240" value="8" required></label><button class="secondary">Set timer</button></form><div id="timerList"></div><button class="text-btn" data-action="troubleshoot">Need a little help?</button>`);drawTimers();}
function drawTimers(){
 const list=$('#timerList');if(!list)return;
 const signature=JSON.stringify(timers.map(t=>t.id));
 if(list.dataset.timers!==signature){
  list.dataset.timers=signature;
  list.innerHTML=timers.map(t=>`<div class="rank-row"><b>${esc(t.name)}</b><span data-tick data-no-translate></span><button class="text-btn" data-action="timer-remove" data-id="${esc(t.id)}" aria-label="Remove timer ${esc(t.name)}">×</button></div>`).join('');
 }
 timers.forEach((t,i)=>{
  const secs=Math.max(0,Math.ceil((t.end-Date.now())/1000)),el=list.children[i].querySelector('[data-tick]');
  const value=secs?Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'):translate('Ready ✓');
  if(el.textContent!==value){el.textContent=value;el.classList.toggle('timer-finished',!secs);}
 });
}
setInterval(()=>{
 let active=false;
 for(const t of timers)if(!t.done){
  active=true;
  if(t.end<=Date.now()){t.done=true;persistCooking();notify(t.name+' timer is ready.');}
 }
 if(active)drawTimers();
},1000);

function dishName(id){return dishes.get(canonical(id))?.name||id;}
function dishNameList(){const s=state(),f=currentFilters();return `<datalist id="menuDishNames">${[...dishes.values()].filter(d=>eligible(d,f,s)).sort((a,b)=>translate(a.name).localeCompare(translate(b.name),getLocale())).map(d=>`<option value="${esc(translate(d.name))}"></option>`).join('')}</datalist>`;}
function menuDishRow(id=''){return `<div class="menu-dish-row"><label>Dish<input name="dishName" list="menuDishNames" value="${esc(id?translate(dishName(id)):'')}" placeholder="Type a dish name, such as jeera rice" required autocomplete="off"></label><button type="button" class="text-btn" data-action="menu-remove-dish" aria-label="Remove dish">Remove</button></div>`;}
function lookupDishName(name){
 const list=[...dishes.values()],ids=namedDish(name,manifest?.featured);
 return list.find(d=>norm(d.name)===norm(name)||norm(translate(d.name))===norm(name))||list.find(d=>ids?.includes(d.id));
}
function comboEditor(combo){const c=combo||{name:'',dishIds:[...basket],party:{...(menuParty||party)},notes:'',tags:[]};modal(c._id?'Edit your menu':'Create your own menu',`<form id="comboForm"><input type="hidden" name="id" value="${esc(c._id||'')}"><label>Menu name<input name="name" required maxlength="100" value="${esc(c.name)}" placeholder="My Saturday dinner"></label><div class="form-grid"><label>Cuisine<input name="cuisine" maxlength="60" value="${esc(c.cuisine||'')}" placeholder="Rajasthani"></label><label>Occasion<input name="occasion" maxlength="60" value="${esc(c.occasion||'')}" placeholder="Sunday lunch"></label></div><fieldset class="menu-dishes"><legend>Choose your dishes</legend><p class="quiet-note">Change a dish by typing another name. For example, replace jeera rice with plain rice.</p><div id="comboDishRows">${(c.dishIds?.length?c.dishIds:['']).map(menuDishRow).join('')}</div><button type="button" class="secondary" data-action="menu-add-dish">＋ Add another dish</button>${dishNameList()}</fieldset><label>Notes<textarea name="notes" rows="3" maxlength="2000">${esc(c.notes||'')}</textarea></label><label>Tags, separated by commas<input name="tags" maxlength="200" value="${esc(c.tags?.join(', ')||'')}"></label><label class="check-row"><input type="checkbox" name="favorite" ${c.favorite?'checked':''}> Favourite menu</label><p>Saved for ${headcount(c.party||party).servings} servings · ${esc(MODES[(c.party||party).mode])}. Your saved household size is used when you reuse it.</p>${user?'':'<p class="quiet-note">As a guest, your menus stay on this device. Sign in later to sync them.</p>'}<button class="primary wide">Save my menu</button></form>`);comboEditor.current=c;}
function basketDishPicker(oldId=''){modal(oldId?'Change this dish':'Add a dish to your menu',`${swapOptions(oldId)}<form id="basketDishForm"><input type="hidden" name="oldId" value="${esc(oldId)}"><label>Dish name<input name="dishName" list="menuDishNames" value="${esc(oldId?translate(dishName(oldId)):'')}" placeholder="Type a dish name" required autocomplete="off"></label>${dishNameList()}<button class="primary wide">${oldId?'Change dish':'Add dish'}</button></form>`);}
function proposalDialog(menu){
 const selected=(menu?.dishIds||basket).map(id=>dishes.get(canonical(id))).filter(Boolean);
 if(!selected.length)throw Error('Add dishes before exporting a menu.');
 proposalContext={party:{...(menu?.party||party)},dishes:selected.map(d=>({name:translate(d.name)}))};
 modal('A menu for your client',`<p>Make a printable menu proposal. Add a price only when you are ready to quote one; ingredient estimates stay private.</p><form id="proposalForm"><label>Menu title<input name="name" maxlength="100" value="${esc(menu?.name||'Your vegetarian menu')}" required></label><div class="form-grid"><label>Client or occasion<input name="client" maxlength="100" placeholder="Optional"></label><label>Service date<input name="date" type="date"></label><label>Service style<input name="service" maxlength="100" value="${esc(proposalContext.party.service||'Buffet')}"></label><label>Price per guest ₹<input name="pricePerGuest" type="number" min="0" max="1000000" step="0.01" placeholder="Optional"></label></div><label>Notes for client<textarea name="notes" rows="3" maxlength="2000" placeholder="Service details, dietary notes, exclusions…"></textarea></label><p class="quiet-note">This creates an HTML file you can open, print, or save as PDF. Review the price, tax and final terms before sharing.</p><button class="primary wide">Download menu proposal</button></form>`);
}
async function reuseMenu(menu){menuParty=null;planTarget=null;const ids=(menu.dishIds||[menu.dishId]).filter(Boolean).map(canonical);await loadCategories(['Lunch','Breakfast','Snacks','Desserts','Salads','Breads','Cold Drinks']);headcountDialog(async()=>{const rejected=ids.filter(id=>{const d=dishes.get(id);return !d||!eligible(d,currentFilters(),state());});if(rejected.length){notify('Some dishes are locked, hidden or conflict with your food rules. Review the menu before reusing it.');basket=ids.filter(id=>!rejected.includes(id));}else basket=ids;openBasket();});}
async function openBasket(){
 const people=menuParty||party;const list=basket.map(id=>dishes.get(id)).filter(Boolean);let cost=0,complete=0,missingPrices=0;for(const d of list){const r=await recipeFor(d.id);if(r.status==='complete'){const scaled=scaleRecipe(r,people);cost+=scaled.cost;missingPrices+=scaled.missingPrices.length;complete++;}}
 const h=headcount(people),production=productionPlan(list,people);
 modal('A menu that comes together',`${basket.some(i=>foodConflict(i))?conflictNote():''}<p>${people.mode==='home'?`${h.servings} servings`:`${h.total} people + ${h.buffer}% buffer = <b>${h.servings} servings</b>`}</p>${list.length?list.map(d=>`<div class="basket-row"><button class="basket-thumb" data-action="recipe" data-id="${esc(d.id)}" aria-label="Open ${esc(d.name)} recipe">${dishPhoto(d)}</button><div><b>${esc(d.name)}</b><small>${esc(d.cuisine)}${people.mode==='home'?'':` · ${scaleSuitability(d,h.servings,people.mode)}/10 scale suitability`}</small></div><button class="text-btn" data-action="basket-swap" data-id="${esc(d.id)}">Change</button><button class="text-btn" data-action="basket-remove" data-id="${esc(d.id)}" aria-label="Remove ${esc(d.name)}">×</button></div>`).join(''):'<p>Your menu is waiting for its first dish. Add something from Discover.</p>'}<button class="secondary basket-add" data-action="basket-add">＋ Add a dish</button><div class="cost-panel"><span>Ingredient subtotal${complete<list.length||missingPrices?' (incomplete)':''}</span><b>${currency(cost)}</b><p>${currency(cost/h.total)} / person${people.mode==='home'?'':` · ${currency(cost-cost/(1+h.buffer/100))} buffer cost`}</p><small>${complete} of ${list.length} dishes have complete recipes. Sample rates; labour, energy, service and unpriced items excluded.</small></div>${people.budget&&cost/h.total>people.budget?'<p class="notice">This ingredient subtotal is above your per-person budget.</p>':''}${people.mode!=='home'?`<details><summary>Production & staffing guidance</summary><p>${esc(production.note)}</p><div class="tags">${Object.entries(production.staff).map(([k,v])=>`<span>${k}: ${v}</span>`).join('')}</div>${production.timeline.map(x=>`<p><b>${x.when}</b><br>${esc(x.task)}</p>`).join('')}</details>`:''}<div class="button-row"><button class="primary" data-action="combo-new" ${list.length?'':'disabled'}>Save my menu</button><button class="secondary" data-action="basket-plan" ${list.length?'':'disabled'}>${planTarget?.editing?'Save changes to this meal':'Add to meal plan'}</button><button class="text-btn" data-action="basket-cook" ${list.length?'':'disabled'}>Mark cooked</button>${people.mode!=='home'?`<button class="secondary" data-action="proposal" ${list.length?'':'disabled'}>Export menu proposal</button>`:''}</div>`);openBasket.cost=cost;
}
function planDialog(ids=basket,people=menuParty||party){planDialog.portions={...people};if(!ids.length)return notify('Add a dish to your menu first.');const suggestedMeal=suggestedMealForPlan(planTarget?.meal,currentView==='discover'?filters.category:null,ids.map(id=>dishes.get(id)));modal('Find a place in your week',`<form id="planForm"><p>${headcount(people).servings} servings</p><label>Date<input type="date" name="date" required value="${planTarget?.date||dayKey()}"></label><label>Meal<select name="meal">${opts(MEALS,suggestedMeal)}</select></label><label>Menu name<input name="name" value="${esc(ids.map(id=>dishes.get(id)?.name||id).join(' + '))}" maxlength="200" required></label>${user?'<label class="check-row"><input type="checkbox" name="repeat"> Repeat on this weekday (manage in Recurring menus)</label>':'<p class="quiet-note">Saved on this device. Sign in later to sync your plan.</p>'}<button class="primary wide">Save to calendar</button></form>`);planDialog.ids=[...ids];}
async function putPlan(id,payload){warmWeek();if(user)return store.put('plan',id,payload);saveGuestPlan(localStorage,id,payload);}
async function removePlan(id){if(user)return store.remove(id);removeGuestPlan(localStorage,id);}
async function savePlan(date,meal,ids,name,allowRepeat=false,people=menuParty||party){
 const mapped=ids.map(canonical),s=state();const planningHistory=[...s.history,...s.plans.filter(p=>!(p.date===date&&p.meal===meal)).map(p=>({...p,planned:true,date:p.date+'T12:00:00'}))];
 const unsafe=mapped.filter(id=>{const d=dishes.get(id);return !d||!eligible(d,{...currentFilters(),party:people},{...s,allowRepeat,history:planningHistory},new Date(date+'T23:59:59').getTime());});
 if(unsafe.length)throw Error('This meal includes a locked, hidden, unavailable or excluded dish. Choose another dish or a later date.');
 return putPlan('plan:'+date+':'+meal,{date,meal,name,dishIds:mapped,canonicalIds:mapped.map(id=>dishes.get(id)?.canonicalId||id),party:{...people}});
}
function stockDialog(kind){if(!requireUser())return;modal(kind==='leftover'?'Give leftovers a plan':'What’s in your kitchen?',`<form id="stockForm"><input type="hidden" name="kind" value="${kind}"><label>${kind==='leftover'?'Leftover':'Ingredient'}<input name="name" required maxlength="100" placeholder="${kind==='leftover'?'Cooked rice':'Paneer'}"></label><label>Quantity<input name="quantity" maxlength="60" placeholder="e.g. 300 g"></label><label>${kind==='leftover'?'Use-by date':'Best-before date'}<input name="expiry" type="date"></label><button class="primary wide">Add to kitchen</button></form>`);}
function familyDialog(member){if(!requireUser())return;const p=member||{};modal('Everyone gets a seat',`<form id="familyForm"><input name="id" type="hidden" value="${esc(p._id||'')}"><label>Name<input name="name" required maxlength="60" value="${esc(p.name||'')}" placeholder="Mom, Papa, Ayaan…"></label><label class="check-row"><input type="checkbox" name="child" ${p.child?'checked':''}> Child profile</label><div class="form-grid"><label>Likes (ingredients)<input name="likes" maxlength="300" value="${esc(p.likes?.join(', ')||'')}" placeholder="paneer, peas"></label><label>Dislikes<input name="dislikes" maxlength="300" value="${esc(p.dislikes?.join(', ')||'')}" placeholder="bitter gourd"></label><label>Spice tolerance<select name="spice">${opts(['Mild','Medium','Spicy'],p.spice||'Mild')}</select></label><label>Favourite cuisines<input name="cuisines" maxlength="300" value="${esc(p.cuisines?.join(', ')||'')}"></label></div><label>Diet preferences<input name="diet" maxlength="300" value="${esc(p.diet||'Vegetarian')}"></label><p class="quiet-note">For allergies, also add the ingredient to Settings → Exclusions.</p><button class="primary wide">Save member</button></form>`);}
function voteDialog(id){if(!requireUser())return;const members=state().family,values=state().votes[id]||{};modal('What does your table think?',members.length?`<h3>${esc(dishes.get(id)?.name||id)}</h3><form id="voteForm"><input type="hidden" name="dishId" value="${esc(id)}">${members.map(m=>`<label>${esc(m.name)}<select name="${esc(m._id)}">${opts([[0,'No vote yet'],[1,'Yes, please!'],[-1,'Maybe another day']],values[m._id]||0)}</select></label>`).join('')}<button class="primary wide">Save family votes</button></form>`:'<p>Add your family members first so each person gets one vote per dish.</p><button class="primary" data-action="family-add">Add a member</button>');}
function customDialog(recipe){if(!requireUser())return;const r=recipe||{};modal('Your private recipe vault',`<p>Private to your account. Keep the recipe and the story behind it.</p><form id="customForm"><input name="id" type="hidden" value="${esc(r._id||'')}"><label>Recipe title<input name="name" maxlength="100" required value="${esc(r.name||'')}" placeholder="Nani’s gatte ki sabzi"></label><div class="form-grid"><label>Cook or source<input name="author" maxlength="60" value="${esc(r.author||'')}"></label><label>Cuisine<input name="cuisine" maxlength="60" value="${esc(r.cuisine||'Private recipe')}"></label><label>Category<select name="category">${opts(CATEGORIES,r.categories?.[0]||r.category||'Dinner')}</select></label><label>Time, minutes<input name="time" type="number" min="5" max="1440" required value="${r.time||30}"></label></div><label>Ingredients for a base of 4 servings (one per line: name, quantity, unit)<textarea name="ingredients" required rows="5" maxlength="8000" placeholder="gram flour, 200, g&#10;curd, 300, g">${esc(r.ingredients?.filter?.(i=>typeof i==='object').map(i=>`${i.name}, ${i.qty}, ${i.unit}`).join('\n')||'')}</textarea></label><label>Steps (one per line)<textarea name="steps" rows="5" maxlength="12000" required>${esc(r.steps?.join('\n')||'')}</textarea></label><label>Recipe story & notes<textarea name="notes" rows="3" maxlength="3000">${esc(r.notes||'')}</textarea></label><label class="check-row"><input type="checkbox" name="foodConfirmed" required> I have listed all ingredients, including sauces and seasonings, and checked that every ingredient is vegetarian.</label><button class="primary wide">Save private recipe</button></form>`);}
function cookDialog(ids,name,people=party){cookDialog.people={...people};if(!requireUser())return;modal('A meal worth remembering',`<form id="cookedForm"><h3>${esc(name)}</h3><label>Rating<select name="rating">${opts([[5,'5 · Loved it'],[4,'4 · Really good'],[3,'3 · Good'],[2,'2 · Could be better'],[1,'1 · Not for us']],4)}</select></label><label>Comments<textarea name="comments" maxlength="1000" rows="3"></textarea></label><p>Main dishes will rest for 8 days. Common sides remain available.</p><button class="primary wide">Save to meal memory</button></form>`);cookDialog.ids=ids;cookDialog.name=name;}
function updateSync(){const el=$('#syncStatus');if(!el)return;el.textContent=!user?'Your kitchen, kept private':syncState.error?'Sync needs attention':syncState.conflicts?'Edits need your choice':!navigator.onLine?'Offline · saved on this device':syncState.dirty?`${syncState.dirty} change${syncState.dirty===1?'':'s'} waiting to sync`:'Kitchen synced';el.classList.toggle('sync-error',!!syncState.error||!!syncState.conflicts);el.title=syncState.error||'';}
function showAuth(){
 const signup=authMode==='signup',forgot=authMode==='forgot',recovery=authMode==='recovery';
 if(signup&&!config?.emailSignupReady){
  modal('Public signup is paused',`<p>We are setting up confirmation emails. Public account creation is temporarily unavailable.</p><p>Your meal plan and menus can still be saved on this device. When account creation opens, you can move them into your account.</p><div class="button-row"><button class="primary" data-action="auth-guest-plan">Plan meals as a guest →</button><button class="secondary" data-action="auth-mode" data-mode="login">Sign in to an existing account</button></div>`);return;
 }
 modal(recovery?'A fresh start':signup?'Make this kitchen yours':forgot?'Forgot your password?':'Welcome to your kitchen',`<p>${signup?'One account. Your private kitchen, everywhere.':forgot?'We’ll send a password reset link to your email.':'Good food starts with feeling at home.'}</p><form id="authForm">${recovery?'':`<label>Email<input type="email" name="email" required autocomplete="email" maxlength="254"></label>`}${forgot?'':`<label>Password<input type="password" name="password" minlength="${signup||recovery?15:6}" maxlength="128" required autocomplete="${signup||recovery?'new-password':'current-password'}"></label>`}${recovery?'<label>Repeat password<input type="password" name="confirm" required minlength="15" autocomplete="new-password"></label>':''}${signup?'<p class="quiet-note">Creating an account means you accept our <a href="/terms" target="_blank" rel="noopener">Terms</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy notice</a>.</p>':''}${signup||recovery?'<p class="quiet-note">'+esc(newPasswordHint(getLocale()))+'</p>':''}<div id="authError" class="form-error" role="alert"></div><button class="primary wide">${signup?'Create account':forgot?'Send reset link':recovery?'Save new password':'Sign in'}</button></form><div class="auth-links"><button class="text-btn" data-action="auth-mode" data-mode="${signup||forgot?'login':'signup'}">${signup||forgot?'Back to sign in':'Create an account'}</button>${!forgot&&!recovery?'<button class="text-btn" data-action="auth-mode" data-mode="forgot">Forgot password?</button>':''}</div><button class="text-btn" data-action="close">Keep exploring as a guest →</button>`);
}async function initAuth(){
 try{config=await cachedJSON('/api/config');if(!config.configured)throw Error(config.message);
  const {createClient}=await import('./auth-client.js');
  client=await createClient(config.url,config.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'kavita-kitchen-auth-v2'}});
  client.auth.onAuthStateChange((event,session)=>{setTimeout(()=>{if(event==='PASSWORD_RECOVERY'){authMode='recovery';showAuth();}else if(event==='SIGNED_OUT')activateUser(null);else if(session?.user&&(event==='SIGNED_IN'||event==='INITIAL_SESSION'))activateUser(session.user);},0);});
  const {data,error:e}=await client.auth.getSession();if(e)throw e;if(data.session?.user)await activateUser(data.session.user);
 }catch(e){config={configured:false,message:e.message};updateSync();}
}
async function activateUser(next){
 if(next?.id===user?.id)return;features?.reset();
 const guestWelcome=!user&&household.introDone?{...household,party:{...party}}:null;
 const epoch=++authEpoch;resetKitchenDrafts();store?.close();store=null;user=next;syncState={};household=readHousehold(localStorage,next?.id,defaults);party=household.party;basket=[];results=[];searchCompleted=false;explicitFilters.clear();activeRecipe=null;restoreCooking();filters={category:'Any',cuisine:'Any',time:0,effort:'',jain:household.jain,query:''};for(const [id,d] of dishes)if(d.custom)dishes.delete(id);close();$('#dialogBody').replaceChildren();render();
 if(!next)return;
 const opened=await new KitchenStore(next.id,supabaseRemote(client,next.id,config),s=>{if(epoch!==authEpoch)return;syncState=s;updateSync();}).open();
 if(epoch!==authEpoch){opened.close();return;}store=opened;
 const saved=store.value('config:party');if(saved){try{headcount({...defaults,...saved});party={...defaults,...saved};household.confirmed=true;}catch{}}
 const diet=store.value('config:household');if(diet){household={...household,...diet};filters.jain=!!diet.jain;}else if(party.jainMeals>0)filters.jain=true;
 store.onChange=()=>{if(epoch!==authEpoch)return;const diet=store.value('config:household');if(diet){household={...household,...diet};filters.jain=!!diet.jain;}const p=store.value('config:party');if(p){try{headcount({...defaults,...p});party={...defaults,...p};}catch{}}refreshView();warmWeek();};refreshView();
 const {error:e}=await client.rpc('kkk_import_legacy');if(epoch!==authEpoch)return;
 if(e){syncState={error:'Database migration needed. Changes remain private on this device.'};updateSync();notify(syncState.error);return;}
 await store.sync();if(epoch!==authEpoch)return;
 const pendingMenus=guestMenus();
  if(pendingMenus.length){try{for(const {_id,...menu} of pendingMenus){if(epoch!==authEpoch)return;await store.put('combo',_id,menu);}if(epoch!==authEpoch)return;localStorage.removeItem(guestMenuKey);notify(`${pendingMenus.length} guest menu${pendingMenus.length===1?'':'s'} saved to your account.`);}catch(e){error(e);}}
  const guestPlans=readGuestPlans(localStorage);let imported=0,conflicts=0;
  for(const {_id,...plan} of guestPlans){if(epoch!==authEpoch)return;const saved=store.get('plan').find(p=>p._id===_id);if(saved){if(saved.name===plan.name&&JSON.stringify(saved.dishIds)===JSON.stringify(plan.dishIds))removeGuestPlan(localStorage,_id);else conflicts++;continue;}try{await store.put('plan',_id,plan);removeGuestPlan(localStorage,_id);imported++;}catch(e){error(e);break;}}
  if(epoch!==authEpoch)return;
  for(const [id,checked] of Object.entries(readGuestGrocery(localStorage))){if(!checked)continue;if(!store.value('grocery:'+id)){try{await store.put('grocery','grocery:'+id,{checked});saveGuestGrocery(localStorage,id,false);}catch(e){error(e);break;}}else saveGuestGrocery(localStorage,id,false);}
  if(imported||conflicts){render();notify(`${imported} guest meal${imported===1?'':'s'} moved to your account${conflicts?`; ${conflicts} need your choice in Meal plan`:''}.`);}
 const welcome=store.value('config:welcome');if(welcome?.complete){household.introDone=true;writeHousehold(localStorage,next.id,{...household,party});}
 else if(guestWelcome){household.introDone=true;if(!store.value('config:party')){party=guestWelcome.party;household.metric=guestWelcome.metric;if(!store.value('config:exclusions')){household.exclusions=guestWelcome.exclusions||[];await put('config','config:exclusions',household.exclusions);if(epoch!==authEpoch)return;}filters.jain=guestWelcome.jain;household.jainRules=guestWelcome.jainRules;household.confirmed=guestWelcome.confirmed;}await saveHousehold();await put('config','config:welcome',{complete:true});}
 maybeWelcome();
}
async function submitAuth(form){
 $('#authError').textContent='';
 if(!client)await initAuth();
 if(!client)throw Error('Failed to fetch account service');
 if(authMode==='signup'&&!config?.emailSignupReady)throw Error('Public account creation is temporarily unavailable while confirmation email is being set up.');
 const f=new FormData(form),email=String(f.get('email')||'').trim(),password=String(f.get('password')||'');
 const mode=authMode;let result;
 if(mode==='signup'||mode==='recovery')validateNewPassword(password,email,getLocale());
 if(mode==='signup')result=await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin}});
 else if(mode==='forgot')result=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin});
 else if(mode==='recovery'){if(password!==f.get('confirm'))throw Error('Passwords do not match.');result=await client.auth.updateUser({password});}
 else result=await client.auth.signInWithPassword({email,password});
 if(result.error){if(mode==='signup'&&/email address not authorized|email rate limit|error sending confirmation email/i.test(result.error.message||''))throw Error('Confirmation email is unavailable right now. You can still plan meals and edit menus as a guest on this device.');throw result.error;}
 if(mode==='signup'&&!result.data?.session){$('#authError').textContent='Check your email to confirm your account, then sign in.';return;}
 if(mode==='forgot'){$('#authError').textContent='If this email belongs to an account, a reset link will be sent.';return;}
 if(mode==='recovery'){close();notify('Password updated.');return;}
 close();if(result.data?.user)await activateUser(result.data.user);notify('Welcome to your kitchen.');
}
function deletionDialog(){if(!requireUser())return;modal('Delete your account',`<p>This permanently removes your account, saved plans, kitchen history and private recipes. Export a copy first if you want to keep them.</p><p>For protection, sign in again within 10 minutes before deleting.</p><form id="deleteForm"><label>Type DELETE to confirm<input name="confirmation" required pattern="DELETE" autocomplete="off"></label><div id="deleteError" class="form-error" role="alert"></div><button class="danger wide">Permanently delete account</button></form>`);}
function renderDeletionPage(){return heading('ACCOUNT CONTROL','Your kitchen belongs to you.','You can permanently delete your account and private kitchen data.')+`<section class="panel prose"><h2>Delete through the app</h2><p>Sign in, open Settings → Account → Delete account, and type DELETE. You may be asked to sign in again to confirm your identity.</p><p>This removes the Supabase Auth account and associated kitchen records, including the old cloud backup. Database backups may remain for the service provider’s configured retention period.</p><button class="danger" data-action="delete-account">Delete my account</button><p>If you need help deleting your account, email <a href="mailto:support.kavitakakitchen@gmail.com">support.kavitakakitchen@gmail.com</a>. Do not send passwords or secret keys.</p></section>`;}
function renderPrivacy(){return heading('PRIVACY','A private place for your kitchen.','Last updated 24 December 2026')+`<article class="panel prose"><p>We store the email address used for your account and the kitchen information you choose to save: preferences, family profiles, recipes, menus, pantry, votes and cooking history.</p><p>Supabase provides authentication and cloud storage. Vercel hosts the website. Your private kitchen records are associated with your account. Public recipe data is shared; your family recipes are not published automatically.</p><p>Menus and meal plans created as a guest are saved on this device and moved into your account when you sign in. Conflicting meal slots ask you which version to keep. Account-specific data is cached in this browser for offline use and synced when it reconnects while you are signed in. Signing out removes it from the screen; the account-specific offline copy remains for your next sign-in. Use your browser’s site-data controls to remove it from a shared device.</p><p>Location is optional and requested only when you choose weather suggestions. Coordinates are sent through this site’s weather endpoint to Open-Meteo to retrieve a forecast. Use manual weather if you prefer.</p><p>No advertising trackers are included. Optional AI assistance sends only the text or photo you explicitly submit to OpenAI. AI response storage is disabled; provider processing policies still apply. Voice recognition uses your browser’s service only after you start the microphone. Sharing a menu through your device shares only the content you choose.</p><p>Export your kitchen from Settings or use <a href="/delete-account">account deletion</a>. Encrypted recovery copies are retained separately. Removing live records does not immediately remove earlier backups.</p><p>For privacy and deletion requests, contact Kavita ka Kitchen at <a href="mailto:support.kavitakakitchen@gmail.com">support.kavitakakitchen@gmail.com</a>.</p></article>`;}
function renderTerms(){return heading('TERMS','A little clarity, before cooking.','Last updated 24 December 2026')+`<article class="panel prose"><p>Kavita ka Kitchen provides vegetarian meal-planning tools. You are responsible for checking actual ingredient labels, dietary suitability, freshness, cooking methods and equipment instructions.</p><p>Recipes include measured ingredients and step-by-step methods. Cooking times are estimates; follow the doneness checks in each recipe. Ingredient prices, staffing, serving yields and bulk timelines are planning estimates. Validate them with your kitchen team before purchasing or preparing large quantities.</p><p>Nutrition labels describe general meal characteristics and are not medical advice. Availability and online sync depend on the connected services. Keep exports of important personal recipes.</p><p>Only add content you have the right to use. Your private recipes stay private unless you explicitly share them.</p><p>For help with the service, contact Kavita ka Kitchen at <a href="mailto:support.kavitakakitchen@gmail.com">support.kavitakakitchen@gmail.com</a>. This release does not process payments.</p></article>`;}

async function action(name,el){
 if(name==='jain-rules'){showJainRules(()=>render());return;}
 const id=el?.dataset.id,s=state();
 if(navs[name])return nav(name);
 if(name==='swap-side'){
  await action('slot-view',{dataset:{id:el.dataset.slot}});
  if(basket.includes(id))return basketDishPicker(id);
  return;
 }
 if(name==='cook-pick'){
  if(foodConflict(id,s))return notify('Check your food rules before using this dish.');
  const meal=s.plans.find(p=>p.date===el.dataset.date&&p.meal===el.dataset.meal&&p.dishIds?.some(i=>canonical(i)===id));
  const owner=authEpoch,r=await recipeFor(id);if(authEpoch!==owner)return;
  activeRecipe=r;recipeParty={...(meal?.party||party)};
  return action('start-cooking',el);
 }
 if(name==='remove-chip'){
  const key=el.dataset.value;explicitFilters.delete(key);
  filters[key]=['cuisine','category'].includes(key)?'Any':key==='time'?0:key==='effort'?'':false;
  return runSearch();
 }
 if(name==='resume-cooking'){
  if(!progress){modal('Timers','<div id="timerList"></div>');drawTimers();return;}
  const p=progress;if(foodConflict(p.id,s))return notify('Check your food rules before using this dish.');await openRecipe(p.id,p.party);
  if(progress===p&&activeRecipe?.id===p.id){step=Math.min(p.step,activeRecipe.steps.length-1);showCooking();}return;
 }
 if(name==='pick-day'){activeDay=el.dataset.date;return render();}
 if(name==='cache-week'){
  el.disabled=true;
  try{const r=await cacheWeek();notify(!r.total?'Plan a meal first to make your list.':r.missing?'Some recipes could not be saved offline.':'Recipes saved offline.');}
  finally{el.disabled=false;}return;
 }
 if(name==='pin-meal'&&draft?.rows[id]){
  if(draft.pins.has(id))draft.pins.delete(id);else draft.pins.add(id);
  el.setAttribute('aria-pressed',String(draft.pins.has(id)));el.textContent=draft.pins.has(id)?'Pinned':'Pin';return;
 }
 if(name==='preview-range'&&!savingWeek)return previewWeek(false,el.dataset.value);
 if(name==='allow-recurring'&&draft&&!savingWeek)return previewWeek(true,draft.scope,true);
 if(name==='week-shuffle'&&!savingWeek)return previewWeek(true);
 if(name==='week-save')return acceptWeek();
 if(name==='swap-pick'){
  const at=basket.indexOf(el.dataset.old),d=dishes.get(id);
  if(at>=0&&!basket.includes(id)&&d&&eligible(d,currentFilters(),s))basket[at]=id;
  return openBasket();
 }
 if(name==='close')return close();
 if(name==='auth'){authMode='login';return showAuth();}
 if(name==='auth-mode'){authMode=el.dataset.mode;return showAuth();}
 if(name==='auth-guest-plan')return nav('planner');
 if(name==='welcome-start'){if(household.introDone){authMode='signup';return showAuth();}return showWelcomeKitchen();}
 if(name==='welcome-finish')return finishWelcome();
 if(name==='welcome-signup')return finishWelcome(true);
 if(name==='headcount')return headcountDialog(()=>{searchParty=null;results=[];searchCompleted=false;render();},true);
 if(name==='search')return headcountDialog(runSearch);
 if(name==='relax-time'||name==='relax-cuisine'||name==='relax-category'){const key=name.slice(6);filters[key]=key==='time'?0:'Any';explicitFilters.delete(key);return runSearch();}
 if(name==='quick'){resetDiscovery();explicitFilters.add('category');filters.category=el.dataset.value;filters.query='';filters.displayQuery='';filters.categoryGroup=undefined;if(filters.category==='Quick Meals')filters.time=30;return headcountDialog(runSearch);}
 if(name==='today-meal'){resetDiscovery();explicitFilters.add('category');filters.category=el.dataset.value;filters.query='';filters.displayQuery='';filters.categoryGroup=undefined;const p=s.plans.find(x=>x.date===dayKey()&&x.meal===filters.category);planTarget={date:dayKey(),meal:filters.category};if(p)return action('slot-view',{dataset:{id:p._id}});return headcountDialog(runSearch);}
 if(name==='surprise')return headcountDialog(async()=>{await runSearch();if(results.length)await openRecipe(results[Math.floor(Math.random()*results.length)].id);});
 if(name==='discover-more'){visible+=12;const y=scrollY;render();window.scrollTo(0,y);return;}
 if(name==='recipe'){
  const planned=el.dataset.date&&s.plans.find(p=>p.meal===el.dataset.meal&&p.date===el.dataset.date&&p.dishIds?.some(i=>canonical(i)===id));
  return openRecipe(id,planned?.party||(el.closest('.basket-row')?menuParty:null)||portions());
 }
 if(name==='recipe-link'){const r=activeRecipe;if(!r||r.custom||r.id.startsWith('family-'))return;const url=location.origin+'/recipe/'+r.id;if(navigator.share){try{await navigator.share({title:r.name,url});return;}catch(e){if(e.name==='AbortError')return;}}await navigator.clipboard.writeText(url);notify('Recipe link copied.');return;}
 if(name==='dish-more'){const d=dishes.get(id);return modal(d.name,`<div class="menu-actions"><button data-action="recipe" data-id="${id}">Open recipe</button>${party.mode==='home'?`<button data-action="vote" data-id="${id}">Family vote</button>`:''}<button data-action="single-plan" data-id="${id}">Add to calendar</button><button data-action="cook" data-id="${id}">Mark cooked & rate</button><button data-action="skip" data-id="${id}">Not interested today</button><button data-action="hide" data-id="${id}">Hide this dish</button>${d.custom?`<button data-action="custom-edit" data-id="${id}">Edit family recipe</button>`:''}</div>`);}
 if(name==='favorite'){if(!requireUser())return;const old=store.get('favorite').find(x=>canonical(x.dishId)===id);if(old)await store.remove(old._id);else await put('favorite','favorite:'+id,{dishId:id});render();return;}
 if(name==='hide'){if(!await put('hidden','hidden:'+id,{dishId:id}))return;results=results.filter(d=>d.id!==id);close();render();notify('Dish hidden. Restore it in Settings.');return;}
 if(name==='restore'){for(const row of store.get('hidden').filter(x=>canonical(x.dishId)===id))await store.remove(row._id);render();return;}
 if(name==='skip'){const p=s.preferences[id]||{};if(!await put('preference','preference:'+id,{dishId:id,value:{...p,skipped:(p.skipped||0)+1}}))return;results=results.filter(d=>d.id!==id);close();render();return;}
 if(name==='add-options')return modal(dishName(id),`<div class="menu-actions"><button data-action="single-plan" data-id="${esc(id)}">Choose a date</button><button data-action="${basket.includes(id)?'basket-open':'add-selection'}" data-id="${esc(id)}">${basket.includes(id)?'My selection':'Add to menu'}</button></div>`);
 if(name==='add-selection'){close();return action('basket',el);}
 if(name==='basket'){if(foodConflict(id,s))return notify('Check your food rules before using this dish.');if(el.dataset.scaled)menuParty={...recipeParty};else if(!basket.length)menuParty={...portions()};if(!basket.includes(id))basket.push(id);if(el.dataset.scaled)return openBasket();notify('Added to your menu.');if(!$('#dialog').open)render();else{document.querySelectorAll('[data-action="basket-open"]').forEach(button=>button.textContent=`My selection (${basket.length})`);document.querySelectorAll('[data-action="basket"][data-id]').forEach(button=>{if(basket.includes(button.dataset.id))button.textContent='✓ In menu';});}return;}
 if(name==='basket-add')return basketDishPicker();
 if(name==='basket-swap')return basketDishPicker(id);
 if(name==='basket-remove'){basket=basket.filter(x=>x!==id);return openBasket();}
 if(name==='basket-open')return openBasket();
 if(name==='proposal')return proposalDialog();
 if(name==='proposal-saved')return proposalDialog(s.combos.find(x=>x._id===id));
 if(name==='menu-add-dish'){document.querySelector('#comboDishRows')?.insertAdjacentHTML('beforeend',menuDishRow());document.querySelector('#comboDishRows .menu-dish-row:last-child input')?.focus();return;}
 if(name==='menu-remove-dish'){const rows=document.querySelectorAll('#comboDishRows .menu-dish-row');if(rows.length>1)el.closest('.menu-dish-row')?.remove();else if(rows[0])rows[0].querySelector('input').value='';return;}
 if(name==='basket-plan'){
  if(!planTarget?.editing)return planDialog();
  const {date,meal,editing}=planTarget;
  const previous=s.plans.find(p=>p.date===date&&p.meal===meal);
  if(!previous||previous.name!==editing.name||JSON.stringify(previous.dishIds)!==JSON.stringify(editing.dishIds)){
   close();nav('planner');return notify('This meal has changed. Please open it again.');
  }
  if(!basket.length)return notify('Add a dish to your menu first.');
  const original=editing.dishIds.map(dishName).join(' + ');
  const title=original===editing.name?basket.map(dishName).join(' + '):editing.name;
  await savePlan(date,meal,[...basket],title,false,menuParty||party);
  activeDay=date;week=monday(new Date(date+'T12:00:00'));menuParty=null;basket=[];nav('planner');
  return notify('Meal saved to your calendar.');
 }
 if(name==='single-plan'){if(el.closest('.serving-stage'))planTarget=null;if(el.dataset.meal)planTarget={date:dayKey(),meal:el.dataset.meal};return headcountDialog(()=>planDialog([id],s.plans.find(p=>p.date===planTarget?.date&&p.meal===planTarget?.meal)?.party||portions()));}
 if(name==='basket-cook')return cookDialog([...basket],basket.map(x=>dishes.get(x)?.name||x).join(' + '),menuParty||party);
 if(name==='cook')return cookDialog([id],dishes.get(id)?.name||activeRecipe?.name||id,activeRecipe?.id===id?recipeParty:party);
 if(name==='combo-new'){await loadCategories(['Lunch','Breakfast','Snacks','Desserts','Breads','Salads','Cold Drinks']);return comboEditor();}
 if(name==='combo-edit')return comboEditor(s.combos.find(x=>x._id===id));
 if(name==='combo-reuse')return reuseMenu(s.combos.find(x=>x._id===id));
 if(name==='history-reuse')return reuseMenu(s.history.find(x=>x._id===id));
 if(name==='combo-more'){const c=s.combos.find(x=>x._id===id);return modal(c.name,`<div class="menu-actions"><button data-action="combo-duplicate" data-id="${esc(id)}">Duplicate menu</button><button data-action="combo-share" data-id="${esc(id)}">Share meal card</button>${party.mode!=='home'?`<button data-action="proposal-saved" data-id="${esc(id)}">Export menu proposal</button>`:''}<button class="danger-text" data-action="combo-delete" data-id="${esc(id)}">Delete saved menu</button></div>`);}
 if(name==='combo-duplicate'){const c=s.combos.find(x=>x._id===id);const {_id,...copy}=c;copy.name+=' (copy)';if(user)await put('combo','combo:'+uid(),copy);else saveGuestMenu('combo:guest-'+uid(),copy);close();render();return;}
 if(name==='combo-delete'){if(user)await store.remove(id);else removeGuestMenu(id);close();render();return;}
 if(name==='combo-share'){const c=s.combos.find(x=>x._id===id);const text=c.name+'\n'+(c.dishNames||[]).map(translate).join('\n')+'\n\nMade with Kavita ka Kitchen';if(navigator.share){try{await navigator.share({title:c.name,text});}catch(e){if(e.name!=='AbortError')throw e;}}else{await navigator.clipboard.writeText(text);notify('Meal card text copied. Paste it into your favourite chat.');}return;}
 if(name==='coordinated')return headcountDialog(async()=>{const all=await loadCategories(['Mocktails','Soups','Snacks','Chaats','Sabzi/Curries','Dal/Legumes','Breads','Rice','Salads','Desserts']);menuParty=portions();const m=coordinatedMenu(all,menuParty,planningRules(),state());basket=m.dishes.map(d=>d.id);await openBasket();if(m.missing.length)notify('No eligible match for: '+m.missing.join(', ')+'. Dietary rules remain fixed.');});
 if(name==='world'){document.querySelector('[data-extra="map"]')?.click();if(!document.querySelector('[data-extra="map"]')){nav('discover');document.querySelector('[data-extra="map"]')?.click();}return;}
 if(name==='legacy-world'){modal('Follow your curiosity',`<p>Discover India’s regional kitchens and vegetarian ideas from around the world.</p><div class="cuisine-grid">${(manifest?.cuisines||[]).map(c=>`<button class="secondary" data-action="cuisine-search" data-value="${esc(c)}">${esc(c)} ↗</button>`).join('')}</div>`);return;}
 if(name==='cuisine-search'){filters.cuisine=el.dataset.value;filters.category='Any';filters.query='';filters.displayQuery='';filters.categoryGroup=undefined;return headcountDialog(runSearch);}
 if(name==='week-prev'){week=addDays(week,-7);render();return;}
 if(name==='week-next'){week=addDays(week,7);render();return;}
 if(name==='this-week'){week=monday();activeDay=dayKey();render();return;}
 if(name==='plan-week')return headcountDialog(async()=>{if(currentView==='today')week=monday();const owner=authEpoch;await loadCategories(MEALS);if(authEpoch===owner)await previewWeek();});
 if(name==='copy-week')return modal('Copy previous week',`<p>Allow repeats for this copy? Saved meals and food rules stay in place.</p><button class="primary" data-action="confirm-copy">Copy previous week</button>`);
 if(name==='confirm-copy'){close();const owner=authEpoch;await loadCategories(MEALS);let count=0,skips=0;for(const p of s.plans.filter(p=>p.date>=addDays(week,-7)&&p.date<week)){const date=addDays(p.date,7);if(owner!==authEpoch)return;if(s.plans.some(x=>x.date===date&&x.meal===p.meal))continue;try{await savePlan(date,p.meal,p.dishIds,p.name,true,p.party||party);count++;}catch{skips++;}}render();notify(`${count} meals copied${skips?`; ${skips} skipped to respect food rules`:''}. Existing slots were kept.`);return;}
 if(name==='slot'){planTarget={date:el.dataset.date,meal:el.dataset.meal};const p=s.plans.find(x=>x.date===planTarget.date&&x.meal===planTarget.meal);if(p)return modal(p.name,`<p>${esc(p.date)} · ${esc(p.meal)}</p>${p.dishIds.some(i=>foodConflict(i,s))?conflictNote():''}<div class="menu-actions">${p.dishIds.map(i=>`<button data-action="recipe" data-id="${esc(canonical(i))}" data-date="${p.date}" data-meal="${p.meal}">${esc(dishName(i))} →</button>`).join("")}<button data-action="slot-view" data-id="${esc(p._id)}">Edit dishes in this meal</button><button data-action="slot-replace">Choose a different menu</button><button data-action="slot-clear" data-id="${esc(p._id)}">Clear this meal</button></div>`);return slotPicker();}
 if(name==='slot-view'){const p=s.plans.find(x=>x._id===id);planTarget={date:p.date,meal:p.meal,editing:{name:p.name,dishIds:[...p.dishIds]}};menuParty={...defaults,...p.party};basket=p.dishIds.map(canonical);await loadCategories(['Lunch','Breakfast','Snacks','Breads','Salads']);return openBasket();}
 if(name==='slot-replace')return slotPicker();
 if(name==='slot-clear'){await removePlan(id);close();render();return;}
 if(name==='slot-discover'){close();resetDiscovery();explicitFilters.add('category');filters.category=planTarget.meal;return headcountDialog(runSearch);}
 if(name==='slot-basket')return headcountDialog(()=>planDialog());
 if(name==='slot-combo'){const c=s.combos.find(x=>x._id===id);menuParty=null;basket=c.dishIds.map(canonical);return headcountDialog(()=>planDialog());}
 if(name==='day-menu'){const date=el.dataset.date;modal('Make this day work for you',`<p>${date}</p><div class="menu-actions"><button data-action="day-duplicate" data-date="${date}">Duplicate this day</button><button data-action="day-clear" data-date="${date}">Clear this day</button></div>`);return;}
 if(name==='day-clear'){for(const p of s.plans.filter(x=>x.date===el.dataset.date))await removePlan(p._id);close();render();return;}
 if(name==='guest-plan-import'){const p=readGuestPlans(localStorage).find(x=>x._id===id);if(!user||!p)return;const {_id,...payload}=p;await store.put('plan',id,payload);removeGuestPlan(localStorage,id);render();notify('Guest meal saved to your account.');return;}
 if(name==='guest-plan-discard'){if(!user)return;removeGuestPlan(localStorage,id);render();notify('Account meal kept.');return;}
 if(name==='day-duplicate'){modal('Copy a day',`<form id="duplicateDayForm"><input type="hidden" name="source" value="${el.dataset.date}"><label>Copy to date<input type="date" name="target" value="${addDays(el.dataset.date,1)}" required></label><p>Occupied slots are kept. Rotation and exclusions remain in effect.</p><button class="primary">Copy day</button></form>`);return;}
 if(name==='stock-add')return stockDialog(el.dataset.kind||'pantry');
 if(name==='stock-remove'){if(!requireUser())return;await store.remove(id);render();return;}
 if(name==='pantry-search'){resetDiscovery();filters.pantry=true;filters.category='Any';filters.query='';filters.displayQuery='';filters.categoryGroup=undefined;return headcountDialog(runSearch);}
 if(name==='leftover-search'){resetDiscovery();filters.leftovers=true;filters.category='Leftover Recipes';filters.query='';filters.displayQuery='';filters.categoryGroup=undefined;return headcountDialog(runSearch);}
 if(name==='family-add')return familyDialog();
 if(name==='family-edit')return familyDialog(s.family.find(x=>x._id===id));
 if(name==='vote')return voteDialog(id);
 if(name==='custom')return customDialog();
 if(name==='custom-edit')return customDialog(s.custom.find(x=>x.id===id||x._id==='recipe:'+id));
 if(name==='exclusions'){return modal('Your food rules come first',`<form id="exclusionsForm"><fieldset class="allergen-checks"><legend>Allergens</legend>${allergens.map(a=>`<label><input type="checkbox" name="allergen" value="${a}" ${s.exclusions.includes(a)?"checked":""}><span>${a}</span></label>`).join("")}</fieldset><label>Exclude ingredients or allergens, separated by commas<textarea name="exclusions" rows="4" maxlength="1000" placeholder="potato, paneer, onion, garlic, nuts, gluten, fried foods">${esc(s.exclusions.filter(a=>!allergens.includes(a)).join(', '))}</textarea></label><p>Check ingredient labels and preparation for allergens. Filters cannot verify cross-contact.</p><button class="primary wide">Save exclusions</button></form>`);}
 if(name==='equipment'){if(!requireUser())return;const selected=store.value('config:equipment',[]);return modal('What does your kitchen have?',`<form id="equipmentForm"><p>When selected, required equipment becomes a hard filter.</p>${['Tilting pan','Steam kettle','Rice boiler','Tandoor','Fryer','Oven','Dosa plate','Chapati machine','Cold room','Blender'].map(x=>`<label class="check-row"><input type="checkbox" name="equipment" value="${x}" ${selected.includes(x)?'checked':''}>${x}</label>`).join('')}<button class="primary wide">Save equipment</button></form>`);}
 if(name==='weather'){if(!await put('config','config:weather',{kind:el.dataset.value,source:'manual'}))return;notify('Weather preference saved.');return;}
 if(name==='location'){if(!requireUser())return;if(!navigator.geolocation)throw Error('Location is unavailable. Choose weather manually.');navigator.geolocation.getCurrentPosition(async p=>{try{const r=await fetch('/api/weather?'+new URLSearchParams({lat:p.coords.latitude.toFixed(2),lon:p.coords.longitude.toFixed(2)}));const w=await r.json();if(!w.ok)throw Error('Weather is unavailable. Choose it manually.');await put('config','config:weather',{kind:w.kind,temperature:w.temperature,source:'location'});notify('Weather updated.');}catch(e){error(e);}},()=>notify('Location unavailable. You can choose weather manually.'),{timeout:8000,maximumAge:600000});return;}
 if(name==='jump-method'||name==='jump-ingredients'){
  const target=$(name==='jump-method'?'#dish-method':'#dish-ingredients');
  target?.focus({preventScroll:true});target?.scrollIntoView({block:'start'});return;
 }
 if(name==='start-cooking'){
  if(foodConflict(activeRecipe.id,s))return notify('Check your food rules before using this dish.');
  step=progress?.id===activeRecipe.id?Math.min(progress.step,activeRecipe.steps.length-1):0;
  if(progress?.id===activeRecipe.id)recipeParty={...progress.party};return showCooking();
 }
 if(name==='step-prev'){step=Math.max(0,step-1);return showCooking();}
 if(name==='step-next'){if(step<activeRecipe.steps.length-1){step++;return showCooking();}progress=null;persistCooking();if(!user){nav("today");return notify("Enjoy your meal!");}return cookDialog([activeRecipe.id],activeRecipe.name,recipeParty);}
 if(name==='step-repeat'){const spoken=$('.cooking-step')?.textContent||translate(activeRecipe.steps[step]);if('speechSynthesis'in window){speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(spoken);utterance.lang=getLocale();speechSynthesis.speak(utterance);}else notify(spoken);return;}
 if(name==='timer-remove'){timers=timers.filter(t=>t.id!==id);persistCooking();drawTimers();if(!progress&&!timers.length){close();render();}return;}
 if(name==='troubleshoot')return modal('A little help at the hob',`<p>Practical kitchen tips. Use your judgement for the particular recipe.</p><details open><summary>My gravy is too thin</summary><p>Simmer uncovered gently, stirring often. Add a small amount of the recipe’s cooked dal or vegetable puree where appropriate. Thickening changes quantities and flavour.</p></details><details><summary>My dal is too salty</summary><p>Add unsalted cooked dal and some water. Simmer and taste again; dilution works better than adding a raw potato.</p></details><details><summary>My paneer became hard</summary><p>Stop prolonged boiling. Try a brief soak in warm water and return it to a gentle sauce near serving time.</p></details><details><summary>My dhokla did not rise</summary><p>Check fresh leavening, batter consistency and a preheated steamer for your recipe. Mix the raising agent only just before steaming.</p></details><button class="secondary" data-action="start-cooking">Back to cooking</button>`);
 if(name==='grocery-copy'){if(!groceryText())return notify('All items purchased.');await navigator.clipboard.writeText(groceryText());notify('Grocery list copied.');return;}
 if(name==='grocery-whatsapp'){if(!fillGrocery.items?.length)return notify('Plan a meal first to make your list.');const list=groceryText(!!el.dataset.all);if(!list)return notify('All items purchased.');const link='https://wa.me/?text='+encodeURIComponent(list);window.open(link,'_blank','noopener,noreferrer');return;}
 if(name==='signout'){const old=store;await old?.sync();const result=await client.auth.signOut({scope:'local'});if(result.error)throw result.error;await activateUser(null);nav('today');notify('Signed out. Private data is no longer displayed.');return;}
 if(name==='sync'){if(store)await store.sync();else showAuth();return;}
 if(name==='conflict-local'||name==='conflict-cloud'){await store.resolve(id,name==='conflict-local');render();return;}
 if(name==='export'){if(!requireUser())return;const blob=new Blob([JSON.stringify({version:VERSION,exportedAt:new Date().toISOString(),records:[...store.rows.values()].filter(r=>!r.deleted_at)},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='my-kitchen-'+dayKey()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
 if(name==='delete-account')return deletionDialog();
 if(name==='install'){if(installPrompt){await installPrompt.prompt();installPrompt=null;}else modal('Your kitchen, one tap away',`<p>Installation is optional. You can always use this website directly.</p><p>On Android Chrome, open the browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>. On iPhone, choose Share → Add to Home Screen.</p><p>The recipes you open are available offline after loading. Account sign-in and first-time content downloads need a connection.</p>`);return;}
}
function slotPicker(){modal('What belongs here?',`<p>${esc(planTarget.date)} · ${esc(planTarget.meal)}</p><div class="menu-actions"><button data-action="slot-discover">Discover dishes</button>${basket.length?'<button data-action="slot-basket">Use my current menu selection</button>':''}${state().combos.map(c=>`<button data-action="slot-combo" data-id="${esc(c._id)}">${esc(c.name)}</button>`).join('')}</div>`);}
const split=x=>String(x||'').split(',').map(v=>toEnglishSearch(v).trim()).filter(Boolean);
document.addEventListener('click',e=>{const el=e.target.closest('[data-action],[data-nav]');if(!el)return;if(el.matches('a[href]')&&(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0))return;e.preventDefault();if(el.dataset.nav){close();nav(el.dataset.nav);return;}Promise.resolve(action(el.dataset.action,el)).catch(error);});
document.addEventListener('submit',async e=>{
 e.preventDefault();const submitOwner=user?.id;const form=e.target,f=new FormData(form),v=Object.fromEntries(f),submit=form.querySelector('button:not([type="button"])');if(submit)submit.disabled=true;
 try{
  if(form.getAttribute('id')==='authForm')return await submitAuth(form);
  if(form.getAttribute('id')==='jainRulesForm'){if(!JAIN_CHOICES.every(([key])=>['allow','exclude'].includes(v[key])))throw Error('Choose Allow or Exclude for every item.');household.jainRules={confirmed:true,...Object.fromEntries(JAIN_CHOICES.map(([key])=>[key,v[key]==='exclude']))};filters.jain=true;const after=jainAfter;jainAfter=null;await saveHousehold();close();if(after)await after();else render();return;}
  if(form.getAttribute('id')==='welcomeKitchenForm'){party=partyForMode(v.mode,v,party);filters.jain=f.has('jain');household.confirmed=true;await saveHousehold();if(needsJainRules())showJainRules(showWelcomeTour);else showWelcomeTour();return;}
  if(form.getAttribute('id')==='partyForm'){party=partyForMode(party.mode,v,party);filters.jain=f.has('householdJain')||party.jainMeals>0;household.confirmed=true;await saveHousehold();const callback=saveCallback;close();if(needsJainRules()){showJainRules(callback||(()=>render()));return;}if(callback)await callback();else render();return;}
  if(form.getAttribute('id')==='heroSearch'||form.getAttribute('id')==='discoverForm'){
   if(form.id==='heroSearch'){resetDiscovery();planTarget=null;}
   const picked={category:'Any',cuisine:'Any',time:0,effort:'',jain:!!household.jain||party.jainMeals>0};
   for(const k of explicitFilters)picked[k]=k==='time'?Number(v[k]):v[k];
   const englishQuery=toEnglishSearch(v.query||''),parsed=parseSearch(englishQuery,(manifest||await loadManifest()).featured,v.query);
   filters=picked;
   for(const key of ['category','cuisine','time','effort']){
    const selected=explicitFilters.has(key)&&filters[key]&&filters[key]!=='Any';
    if(!selected)continue;
    if(key==='category'&&parsed.category&&parsed.category!==filters.category){
     const categoryWord=englishQuery.match(/\b(?:sabzi|sabji|shaak|farsan|tiffin|kathol|bhaat|nasta|nashta|breakfast|lunch|dinner)\b/i)?.[0];
     if(categoryWord)parsed.query=[parsed.query,categoryWord].filter(Boolean).join(' ');
    }
    delete parsed[key];if(key==='category')delete parsed.categoryGroup;
   }
   filters={...filters,...parsed,displayQuery:v.query||'',jain:filters.jain||parsed.jain};applySearchHeadcount(parsed);if(parsed.budget)searchParty={...(searchParty||party),budget:parsed.budget};return headcountDialog(runSearch);
  }
  if(form.getAttribute('id')==='recipeScaleForm'){recipeParty=partyForMode(recipeParty.mode,v,recipeParty);if(progress?.id===activeRecipe.id){progress.party={...recipeParty};persistCooking();}showRecipe();return;}
  if(form.getAttribute('id')==='proposalForm'){
   if(!proposalContext)throw Error('Open your menu again before exporting.');
   const proposal=buildMenuProposal({...proposalContext,name:v.name,client:v.client,date:v.date,service:v.service,notes:v.notes,pricePerGuest:v.pricePerGuest,translate,language:getLocale().slice(0,2)});
   const url=URL.createObjectURL(new Blob([proposal.html],{type:'text/html;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=proposal.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);close();notify('Menu proposal downloaded. Review it before sharing.');return;
  }
  if(form.getAttribute('id')==='timerForm'){timers.push({id:uid(),name:v.name.trim(),end:Date.now()+Number(v.minutes)*60000});persistCooking();drawTimers();notify('Timer set. Keep the app open for its alert.');return;}
  if(form.getAttribute('id')==='exclusionsForm'){household.exclusions=[...new Set([...f.getAll("allergen"),...split(v.exclusions)])];if(user)await put('config','config:exclusions',household.exclusions);await saveHousehold();close();basket=basket.filter(i=>!foodConflict(i));results=[];searchCompleted=false;if(currentView==="discover")await runSearch();else render();notify('Hard exclusions saved.');return;}
  if(form.getAttribute('id')==='basketDishForm'){const dish=lookupDishName(v.dishName);if(!dish)throw Error('Choose a dish from the suggested names.');if(!eligible(dish,currentFilters(),state()))throw Error('That dish conflicts with your current food rules or recent meals. Choose another dish.');const old=v.oldId;if(old){const at=basket.indexOf(old);if(at<0)throw Error('This dish is no longer in your menu.');if(basket.includes(dish.id)&&dish.id!==old)throw Error('This dish is already in your menu.');basket[at]=dish.id;}else if(!basket.includes(dish.id))basket.push(dish.id);await openBasket();return;}
  if(form.getAttribute('id')==='comboForm'){const selected=f.getAll('dishName').map(lookupDishName);if(!selected.length||selected.some(d=>!d))throw Error('Choose every dish from the suggested names.');if(selected.some(d=>foodConflict(d.id)))throw Error('Check your food rules before using this dish.');const ids=selected.map(d=>d.id);if(new Set(ids).size!==ids.length)throw Error('A dish appears twice. Choose a different dish or remove the extra row.');const c={name:v.name.trim(),dishIds:ids,dishNames:selected.map(d=>d.name),notes:v.notes.trim(),cuisine:v.cuisine.trim(),occasion:v.occasion.trim(),tags:split(v.tags),favorite:f.has('favorite'),party:{...(comboEditor.current?.party||party)}};if(user)await put('combo',v.id||'combo:'+uid(),c);else saveGuestMenu(v.id||'combo:guest-'+uid(),c);basket=[];menuParty=null;close();nav('combos');notify(user?'Menu saved to your kitchen.':'Menu saved on this device.');return;}
  if(form.getAttribute('id')==='planForm'){await savePlan(v.date,v.meal,planDialog.ids,v.name.trim(),false,planDialog.portions);if(user&&f.has('repeat'))await put('recurrence','recurrence:'+new Date(v.date+'T12:00:00').getDay()+':'+v.meal,{weekday:new Date(v.date+'T12:00:00').getDay(),meal:v.meal,dishIds:planDialog.ids,name:v.name,party:{...planDialog.portions}});activeDay=v.date;week=monday(new Date(v.date+'T12:00:00'));planTarget=null;menuParty=null;basket=[];close();nav('planner');notify('Meal saved to your calendar.');return;}
  if(form.getAttribute('id')==='duplicateDayForm'){if(v.target===v.source)throw Error('Choose a different day.');await loadCategories(MEALS);let copied=0,skipped=0;for(const p of state().plans.filter(x=>x.date===v.source)){if(state().plans.some(x=>x.date===v.target&&x.meal===p.meal))continue;try{await savePlan(v.target,p.meal,p.dishIds,p.name,true,p.party||party);copied++;}catch{skipped++;}}close();render();notify(`${copied} meals copied; ${skipped} skipped because of food rules.`);return;}
  if(!requireUser())return;
  if(form.getAttribute('id')==='profileForm'){await put('profile','profile:me',{name:v.name.trim(),skill:v.skill});render();notify('Profile saved.');return;}
  if(form.getAttribute('id')==='stockForm'){if(!vegetarianText(toEnglishSearch(v.name)))throw Error('This kitchen is vegetarian.');await put(v.kind,v.kind+':'+uid(),{name:toEnglishSearch(v.name),quantity:toEnglishSearch(v.quantity),expiry:v.expiry||null});close();nav('pantry');return;}
  if(form.getAttribute('id')==='familyForm'){await put('family',v.id||'family:'+uid(),{name:v.name.trim(),child:f.has('child'),likes:split(v.likes),dislikes:split(v.dislikes),cuisines:split(v.cuisines),spice:v.spice,diet:v.diet.trim()});close();nav('family');return;}
  if(form.getAttribute('id')==='voteForm'){const values={};for(const p of state().family)values[p._id]=Number(f.get(p._id)||0);await put('vote','vote:'+v.dishId,{dishId:v.dishId,value:values});close();notify('Family votes saved.');return;}

  if(form.getAttribute('id')==='equipmentForm'){await put('config','config:equipment',f.getAll('equipment'));close();render();return;}
  if(form.getAttribute('id')==='customForm'){if(!vegetarianText(toEnglishSearch(v.name+' '+v.ingredients+' '+v.steps)))throw Error('Only vegetarian recipes are allowed.');const ingredients=v.ingredients.split('\n').filter(x=>x.trim()).map(line=>{const [name,qty,unit]=line.split(',').map(x=>toEnglishSearch(x).trim());if(!name||!Number.isFinite(Number(qty))||Number(qty)<=0||!['g','kg','ml','l','piece','slice'].includes(unit))throw Error('Use one ingredient per line: name, quantity, g / kg / ml / l / piece / slice.');return {name,qty:Number(qty),unit,group:'Other',scale:'linear'};});if(!ingredients.length)throw Error('Add your ingredients.');const privateInput=form.querySelector('#privatePhotoInput');const privatePhoto=privateInput?.files?.[0]?await features.resizePrivatePhoto(privateInput.files[0]):state().custom.find(x=>x._id===v.id)?.privatePhoto;if(submitOwner!==user?.id)throw Error('Account changed. Open this form again.');const id=v.id?v.id.slice(7):'family-'+uid(),recipe={id,privatePhoto,name:v.name.trim(),author:v.author,cuisine:v.cuisine,categories:[v.category],time:Number(v.time),ingredients,steps:v.steps.split('\n').map(x=>x.trim()).filter(Boolean),notes:v.notes,baseServings:4,status:'complete',vegetarian:true,eggless:true,jainVerified:!ROOTS.test(ingredients.map(x=>x.name).join(' ')),nutrition:['balanced']};await put('recipe','recipe:'+id,recipe);customDishes().forEach(d=>dishes.set(d.id,d));close();notify('Private family recipe saved.');return;}
  if(form.getAttribute('id')==='cookedForm'){const ids=cookDialog.ids.map(canonical),rating=Number(v.rating);await put('history','history:'+uid(),{name:cookDialog.name,date:new Date().toISOString(),dishIds:ids,canonicalIds:ids,party:{...cookDialog.people},rating,comments:v.comments,cost:ids.length>1?openBasket.cost||null:null,cuisine:dishes.get(ids[0])?.cuisine});for(const id of ids){const p=state().preferences[id]||{},r=state().ratings[id]||{sum:0,count:0};await put('preference','preference:'+id,{dishId:id,value:{...p,cooked:(p.cooked||0)+1}});await put('rating','rating:'+id,{dishId:id,value:{sum:r.sum+rating,count:r.count+1}});}results=results.filter(d=>!ids.includes(d.id));close();nav('combos');notify('Remembered. Here’s to a good meal.');return;}
  if(form.getAttribute('id')==='deleteForm'){const {data}=await client.auth.getSession();if(!data.session)throw Error('Sign in again before deleting.');const r=await fetch('/api/delete-account',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({confirmation:v.confirmation})});const data2=await r.json();if(!r.ok)throw Error(data2.error);await store.erase();await client.auth.signOut({scope:'local'});await activateUser(null);close();nav('today');notify('Your account and private kitchen data have been deleted.');return;}
 }catch(e){const target=form.querySelector('.form-error');if(target)target.textContent=form.id==='authForm'?authErrorMessage(e,getLocale()):e.message;else error(e);}finally{if(submit?.isConnected)submit.disabled=false;}
});
document.addEventListener('change',e=>{const el=e.target;if(el.matches('[data-metric-units]')){household.metric=el.checked;saveHousehold().then(()=>{if($('#dialog').open&&activeRecipe)showRecipe();else render();}).catch(error);return;}if(el.matches('[data-household-jain],#discoverForm [name="jain"]')){searchCompleted=false;results=[];filters.jain=el.checked;if(el.checked&&!confirmedJainRules(household.jainRules)){showJainRules(()=>render());}else saveHousehold().then(render).catch(error);return;}if(el.closest('#welcomeKitchenForm')&&el.name==='mode'){document.querySelector('#welcomePeopleFields').innerHTML=modeInputs(el.value,party);return;}if(el.id==='kitchenExperience'){if(!MODES[el.value])return;party={...defaults,mode:el.value,shifts:el.value==='factory'?[defaults.adults,0,0]:null};household.confirmed=false;render();headcountDialog(()=>render(),true);return;}if(el.closest('#discoverForm')&&['category','cuisine','time','effort'].includes(el.name)){explicitFilters.add(el.name);el.form.requestSubmit();return;}if(el.dataset.grocery){
 const item=fillGrocery.items?.find(x=>x.storageKey===el.dataset.grocery);if(!item)return;
 const before=item.bought;item.bought=el.checked?item.qty:0;
 const row=el.closest('label');row.querySelector('b').textContent=shopAmount(item);row.querySelector('small:last-child').textContent='';
 remainingGroceries();
 setPurchase(item.storageKey,item.bought).catch(e=>{item.bought=before;error(e);fillGrocery();});
 return;
}const flags={largeText:'large-text',highContrast:'high-contrast',reducedMotion:'reduced-motion'};if(flags[el.id]){document.body.classList.toggle(flags[el.id],el.checked);try{localStorage.setItem('kkk-accessibility',JSON.stringify(Object.values(flags).filter(k=>document.body.classList.contains(k))));}catch{}}});
document.addEventListener('dragstart',e=>{const card=e.target.closest('[data-dish]');if(card)e.dataTransfer.setData('text/plain',card.dataset.dish);});
document.addEventListener('dragover',e=>{if(e.target.closest('.calendar-slot'))e.preventDefault();});
document.addEventListener('drop',e=>{const slot=e.target.closest('.calendar-slot');if(!slot)return;e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(!dishes.has(id))return;planTarget={date:slot.dataset.date,meal:slot.dataset.meal};headcountDialog(()=>planDialog([id]));});
document.addEventListener('invalid',e=>{const form=e.target.closest?.('#partyForm');if(!form)return;const label=e.target.closest('label')?.textContent?.trim()||'This number';form.querySelector('.form-error').textContent=e.target.validity.rangeUnderflow?`${label} cannot be below 0.`:e.target.validity.rangeOverflow?`${label} must be 100,000 or fewer.`:`Enter a valid number for ${label}.`;},true);
document.addEventListener('input',e=>{if(e.target.closest?.('#partyForm')&&e.target.validity.valid)e.target.form.querySelector('.form-error').textContent='';});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
window.addEventListener('online',()=>{updateSync();store?.sync();});window.addEventListener('offline',updateSync);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')store?.sync();});
document.addEventListener('languagechange',()=>{cacheLanguage(getLocale().slice(0,2));if(currentView==='grocery')fillGrocery();
 if($('#dialog').open&&activeRecipe){
  if($('.cooking-step')){
   const r=activeRecipe,scaled=scaleRecipe(r,recipeParty),batch=methodBatch(r,scaled,store?.value('config:production',{})?.servingsPerBatch);
   $('.cooking-step').textContent=cookingStep(r.steps[step],translate(r.steps[step]),r,scaled,batch);drawTimers();
  }else if($('#recipeScaleForm')&&!$('#recipeScaleForm').closest('details')?.open)showRecipe();
 }
 const names=$('#menuDishNames');if(names)names.outerHTML=dishNameList();
});
setInterval(()=>store?.sync(),45000);
try{for(const c of JSON.parse(localStorage.getItem('kkk-accessibility')||'[]'))if(['large-text','high-contrast','reduced-motion'].includes(c))document.body.classList.add(c);}catch{}
features=installFeatures({user:()=>user,store:()=>store,view:()=>currentView,config:()=>config,client:()=>client,state,party:()=>party,filters:currentFilters,week:()=>week,basket:()=>basket,setBasket:ids=>basket=ids,activeRecipe:()=>activeRecipe,recipeFor,openRecipe,openBasket,showCooking,modal,close,notify,error,nav,put,requireUser,headcountDialog,cookingAction:name=>action(name,{}),addTimer:(name,minutes)=>{timers.push({id:uid(),name,end:Date.now()+minutes*60000});persistCooking();drawTimers();},search:next=>{if(next.displayQuery!==undefined){for(const k of ['category','time','effort','cuisine'])if(explicitFilters.has(k))next[k]=filters[k];filters={category:'Any',cuisine:'Any',time:0,effort:'',jain:household.jain};}else if(next.query===''){delete filters.targetIds;delete filters.displayQuery;delete filters.needsClarification;}filters={...filters,...next,jain:filters.jain||next.jain};applySearchHeadcount(next);if(next.budget>0)searchParty={...(searchParty||party),budget:next.budget};return headcountDialog(runSearch);}});
currentView=location.pathname==='/meal-plan'?'planner':['/privacy','/terms','/delete-account'].includes(location.pathname)?location.pathname.slice(1):new URLSearchParams(location.search).get('tab')||'today';
restoreCooking();void initializeLanguages();
render();
loadManifest().then(m=>{manifest=m;refreshView();warmWeek();}).catch(error);
cachedJSON('/data/aliases.json').then(x=>aliases=x).catch(()=>{});
const requestedRecipe=location.pathname.startsWith('/recipe/')?location.pathname.split('/').pop():null;
initAuth().finally(()=>{
 if(requestedRecipe&&!$('#dialog').open&&location.pathname.startsWith('/recipe/')){recipeReturnURL='/';openRecipe(requestedRecipe).catch(error);}
 else if(!user)maybeWelcome();
});
$('#dialog').addEventListener('cancel',e=>{e.preventDefault();close();});
if('serviceWorker'in navigator){
 // Use the new shell on the next navigation, preserving open forms and cooking steps.
 navigator.serviceWorker.addEventListener('controllerchange',()=>{cacheLanguage(getLocale().slice(0,2));warmWeek();});
 navigator.serviceWorker.register('/service-worker.js').catch(()=>{});
}
