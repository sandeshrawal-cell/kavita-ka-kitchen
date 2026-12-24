// Meal suitability is editorial metadata; cooking method alone cannot establish it.
const mealCorrections={
 'pav-bhaji':['Lunch','Dinner','Snacks','Street Food'],
 'ragda-pattice':['Lunch','Dinner','Snacks','Chaats','Street Food'],
 'corn-chaat':['Snacks','Chaats','Street Food'],
 'sprouts-chaat':['Snacks','Chaats'],
 'patra':['Snacks'],
 'hummus':['Snacks'],
 'roasted-makhana':['Snacks'],
 'sakkarai-pongal':['Desserts','Indian Sweets','Festival Food'],
 'hot-chocolate':['Hot Drinks'],
 'saffron-milk':['Hot Drinks'],
 'rose-milk':['Cold Drinks'],
};
const coldCoffee=/^(iced-|cold-|nitro-|orange-espresso|coffee-lemonade|sparkling-americano|espresso-tonic)/;
const mealTags=['Breakfast','Lunch','Dinner'];
// Avoid assigning a protein category to every dish containing a small topping
// or a spoonful of dal. These are editorial categories, not nutrition analyses.
const removeProteinLabel=new Set([
 'stuffed-paratha','stuffed-capsicum','vegetable-sambar','methi-muthiya','dry-fruit-shake',
 'kesar-badam-shake','peanut-butter-shake','mor-kuzhambu','sprouts-chaat','moong-sprouts-dosa',
]);
function hasProteinBase(recipe){
 if(!recipe?.ingredients?.length)return false;
 return recipe.ingredients.some(({name,unit,qty})=>{
  if(unit!=='g')return false;
  const perPortion=qty/recipe.baseServings;
  if(/\b(paneer|tofu)\b/i.test(name))return perPortion>=100;
  if(/\b(dry|dried)\b.*\b(soya chunks|soya granules)\b/i.test(name))return perPortion>=35;
  if(/\b(dal|lentils?|chickpeas?|kidney beans|moong)\b/i.test(name)&&!/\b(sprouts?|flour|paste|powder|fresh|split roasted|fried)\b/i.test(name))
   return perPortion>=(/\b(cooked|boiled|canned|drained|soaked)\b/i.test(name)?150:55);
  return false;
 });
}
export function correctCategories(d,recipe){
 const corrected=mealCorrections[d.id];
 if(corrected){
  const remove=new Set(['Breakfast','Lunch','Dinner','Lunchbox','Kids Meals','Coffee','Tea','Hot Drinks','Cold Drinks','Salads','One-Pot Meals','Rice']);
  d.categories=d.categories.filter(c=>!remove.has(c));
  d.categories.push(...corrected);
 }
 if(d.categories.includes('Coffee')&&coldCoffee.test(d.id)){
  d.categories=d.categories.filter(c=>c!=='Hot Drinks');d.categories.push('Cold Drinks');
 }
 if(d.method==='chaat')d.categories.push('Chaats','Snacks');
 if(/soup|minestrone|rasam/.test(d.id))d.categories.push('Soups');
 if(d.id==='fresh-lime-soda'){d.categories=d.categories.filter(c=>c!=='Salads');d.categories.push('Cold Drinks');}
 const drinks=d.categories.some(c=>['Coffee','Tea','Shakes','Smoothies','Juices','Mocktails','Hot Drinks','Cold Drinks'].includes(c));
 if(drinks)d.categories=d.categories.filter(c=>c!=='Salads');
 if(d.id.endsWith('-bowl'))d.categories=d.categories.filter(c=>c!=='Wraps');
 if(drinks||d.categories.includes('Desserts'))d.categories=d.categories.filter(c=>!['Breakfast','Lunch','Dinner','Light Meals','Lunchbox'].includes(c));
 // This filter presents guest-ready dishes for building a menu, not duplicate recipes.
 if(d.recipeStatus==='complete'&&(d.categories.includes('Party Food')||d.categories.includes('Festival Food')||(d.categories.includes('Sabzi/Curries')&&d.bulkScore>=8)))d.categories.push('Guest Menus');
 // All sources, including approved imports, use the same meal eligibility.
 const meal=d.categories.some(c=>mealTags.includes(c));
 const quick=meal&&d.time>0&&d.time<=30&&!d.advancePrep&&!recipe?.passiveTime;
 d.categories=d.categories.filter(c=>c!=='Quick Meals');
 if(quick)d.categories.push('Quick Meals');
 if(d.nutrition){
  const proteinTag='High Protein Vegetarian';
  const protein=!removeProteinLabel.has(d.id)&&
    (d.categories.includes(proteinTag)||d.nutrition.includes('protein-rich')||meal&&hasProteinBase(recipe));
  if(protein&&!d.categories.includes(proteinTag))d.categories.push(proteinTag);
  if(!protein)d.categories=d.categories.filter(c=>c!==proteinTag);
  d.nutrition=d.nutrition.filter(tag=>(tag!=='protein-rich'||protein)&&(tag!=='quick'||quick));
  if(protein&&!d.nutrition.includes('protein-rich'))d.nutrition.push('protein-rich');
  if(!d.nutrition.length)d.nutrition.push('balanced');
 }
 d.categories=[...new Set(d.categories)];
}
