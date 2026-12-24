export function chooseInspiration(candidates, recentIds = [], count = 4, random = Math.random) {
  const seen = new Set(recentIds);
  const fresh = candidates.filter(d => d?.id && !seen.has(d.id));
  const pool = fresh.length >= count ? fresh : candidates.filter(d => d?.id);
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

// A single shuffle covers the full eligible catalogue. Avoid the four
// inspiration cards and recently viewed recipes at the front of the queue.
export function homeDishOrder(candidates,{plannedId,recent=[],cards=[],random=Math.random}={}){
  const unique=new Map();
  for(const dish of candidates){
    if(!dish?.id||dish.recipeStatus!=='complete'||!dish.photo?.src||dish.photo.status!=='reviewed')continue;
    const id=dish.canonicalId||dish.id;
    if(!unique.has(id)||dish.id===plannedId)unique.set(id,dish);
  }
  const shown=new Set(cards.map(d=>d.canonicalId||d.id));
  const recentIds=new Set(recent);
  const planned=[],newIdeas=[],onPage=[],seen=[];
  for(const [id,dish] of unique){
    if(dish.id===plannedId)planned.push(dish);
    else if(recentIds.has(id))seen.push(dish);
    else if(shown.has(id))onPage.push(dish);
    else newIdeas.push(dish);
  }
  // Once every dish has been seen, favour the least recently displayed ones.
  const position=new Map(recent.map((id,i)=>[id,i]));
  const age=d=>position.get(d.canonicalId||d.id);
  seen.sort((a,b)=>age(a)-age(b));
  const shuffle=rows=>chooseInspiration(rows,[],rows.length,random);
  const result=[...planned,...shuffle(newIdeas),...shuffle(onPage),...seen];
  // Break up runs of the same category without dropping any recipes.
  for(let i=1;i<planned.length+newIdeas.length;i++){
    const previous=result[i-1].categories?.[0];
    if(!previous||result[i].categories?.[0]!==previous)continue;
    for(let j=i+1;j<Math.min(i+12,planned.length+newIdeas.length);j++){
      if(result[j].categories?.[0]===previous)continue;
      [result[i],result[j]]=[result[j],result[i]];break;
    }
  }
  return result;
}
