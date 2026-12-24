// A method is performed once per cooking batch. Times and doneness cues are not
// multiplied by headcount; measured ingredients are divided across the batches.
export function methodBatch(recipe, scaled, vesselLimit) {
 const limit=Math.max(1,Math.min(Number(recipe.batchSize)||50,Number(vesselLimit)||Infinity));
 const batches=Math.max(1,Math.ceil(scaled.servings/limit));
 const servingsPerBatch=scaled.servings/batches;
 const ingredients=scaled.ingredients.map(item=>({...item,qty:Math.round(item.qty/batches*100)/100}));
 return {batches,servingsPerBatch,ingredients};
}

// Scale the number to form or serve, never dimensions, temperatures or minutes.
const counts=['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const countWords=[counts,'एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह'.split(' '),'એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર'.split(' ')];
export function scaleYield(original,localized,recipe,scaled,batches=1){
 const piece=original.match(/\((\d+) pieces?\)/i);
 const portion=original.match(/\b(?:divide|shape|form|make|split|cut|roll|pour|serve)\b[^.;]{0,55}?\b(\d+|two|three|four|five|six|eight|ten|twelve)\s+(?:equal |small |large |individual )?(?:portions|parts|patties|tikkis|burgers|rolls|balls|pieces|buns|glasses|bowls|wraps|sandwiches|discs|rounds|pizzas|flatbreads|rotis|parathas|pancakes)\b/i);
 if(!piece&&!portion)return localized;
 const raw=(piece||portion)[1],count=Number(raw)||counts.indexOf(raw.toLowerCase())+1;
 const target=Math.max(1,Math.round(count*scaled.equivalent/(recipe.baseServings||4)/batches));
 if(count===target)return localized;
 const words=[count,...countWords.map(list=>list[count-1]).filter(Boolean)].join('|');
 const token=new RegExp('(?<![\\p{L}\\p{M}\\d])(?:'+words+')(?![\\p{L}\\p{M}\\d])','iu');
 const value=localized.replace(token,String(target));
 return target===1?value.replace(/\b1 pieces\b/,'1 piece').replace(/\b1 (equal )?(portions|balls|patties)\b/,(_,adj,word)=>'1 '+(adj||'')+(word==='patties'?'patty':word.slice(0,-1))):value;
}
export function cookingStep(original,localized,recipe,scaled,batch){
 let text=scaleYield(original,localized,recipe,scaled,batch.batches);
 const replacements=stepAdjustments(original,recipe,scaled,batch);
 for(const label of replacements){
  const [base,adjusted]=label.split(' → ').map(v=>v.split(' ')[0]);
  const pattern=new RegExp('(?<![\\d.])'+base.replace('.','\\.')+'(?=\\s*(?:kg|g|ml|l|cups?|tbsp|tsp|pieces?|मिली|ग्राम|मि\\.ली|कप|चम्मच|કપ|ગ્રામ|મિલી|ચમચી)(?![\\p{L}\\p{M}]))','iu');
  text=text.replace(pattern,adjusted);
 }
 return text;
}

const measure=/\b(\d+(?:\.\d+)?)\s*(kg|g|ml|l|cups?|tbsp|tsp|pieces?)\b/gi;
const format=n=>String(Math.round(n*100)/100);

// A basket dose or the filling of one wrap stays constant. The number made
// changes. Keep the decision local to the sentence so another stage of the
// same step (e.g. heating oil for the whole pan) still gets scaled.
function fixedMeasure(step,match) {
 const start=match.index,end=start+match[0].length;
 const left=step.slice(0,start).split(/(?<!\d)\.(?=\s)|[;!?]/).at(-1);
 const right=step.slice(end).split(/(?<!\d)\.(?=\s)|[;!?]/)[0];
 const context=left+' '+right;
 if(/\b(?:per (?:cup|shot|glass|portion|serving|piece|wrap|roll|basket|person)|each(?! side\b)|one at a time)\b/i.test(context))return true;
 // Never convert only the upper endpoint of a range, a fraction's denominator,
 // or a quantity describing vessel size.
 return /(?:\d\s*[-–—/]|½|¼|¾)\s*$/.test(left)||/^\s*(?:capacity|pan|pot|tin|bowl|jar|mould|mold|glass|cup|bottle)\b/i.test(right);
}

// Keep the original, translated method intact. Show conversions beside explicit
// base-recipe quantities, using the ingredient's adjusted amount when unique.
export function stepAdjustments(step,recipe,scaled,batch){
 const factor=scaled.equivalent/(recipe.baseServings||4)/batch.batches;
 if(Math.abs(factor-1)<0.00001)return [];
 const found=[];
 for(const match of step.matchAll(measure)){
  if(fixedMeasure(step,match))continue;
  const amount=Number(match[1]),unit=match[2];
  const sameUnit=(recipe.ingredients||[]).map((item,index)=>({item,index})).filter(({item})=>item.unit.toLowerCase()===unit.toLowerCase());
  const after=step.slice(match.index+match[0].length).trimStart().toLowerCase(),before=step.slice(0,match.index).toLowerCase();
  const named=sameUnit.filter(({item})=>after.startsWith(item.name.toLowerCase())||after.startsWith('of '+item.name.toLowerCase())||before.trimEnd().endsWith(item.name.toLowerCase()));
  const exact=sameUnit.filter(({item})=>Math.abs(item.qty-amount)<0.00001);
  const chosen=named.length===1?named[0]:exact.length===1&&new RegExp(`\\b${exact[0].item.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i').test(step)?exact[0]:null;
  const adjusted=chosen?amount/chosen.item.qty*batch.ingredients[chosen.index].qty:amount*factor;
  if(!Number.isFinite(adjusted)||adjusted<0.005)continue;
  const label=`${match[1]} ${unit} → ${format(adjusted)} ${unit} per batch`;
  if(!found.includes(label))found.push(label);
 }
 return found;
}
