import {headcount} from './core.js';

const day=86400000;
const key=owner=>'kkk-cooking-v1:'+(owner||'guest');
export function clearCooking(storage,owner){
 try{storage.removeItem(key(owner));}catch{}
}
export function saveCooking(storage,owner,progress,timers,now=Date.now()){
 // Keep only the current step, serving settings and timer deadlines on this
 // device. Never serialize recipes, photographs or the signed-in session.
 if(!progress&&!timers.length)return clearCooking(storage,owner);
 try{storage.setItem(key(owner),JSON.stringify({savedAt:now,progress,timers}));}catch{}
}
export function readCooking(storage,owner,now=Date.now()){
 const empty={progress:null,timers:[]};
 let data;
 try{data=JSON.parse(storage.getItem(key(owner)));}catch{return empty;}
 if(!Number.isFinite(data?.savedAt)||data.savedAt<now-day||data.savedAt>now+60000){
  clearCooking(storage,owner);return empty;
 }
 const timers=Array.isArray(data.timers)?data.timers.filter(t=>
  /^[a-z0-9-]{1,100}$/i.test(t?.id)&&typeof t.name==='string'&&t.name.length<=100&&
  Number.isFinite(t.end)&&t.end>=now-day&&t.end<=now+day
 ).map(t=>({id:t.id,name:t.name,end:t.end,done:t.done===true&&t.end<=now})):[];
 const p=data.progress;
 if(p&&typeof p.id==='string'&&/^[a-z0-9-]+$/.test(p.id)&&Number.isInteger(p.step)&&p.step>=0){
  try{headcount(p.party);return {progress:{id:p.id,step:p.step,party:p.party},timers};}catch{}
 }
 return {progress:null,timers};
}
