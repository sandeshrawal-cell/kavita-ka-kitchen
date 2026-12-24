import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
const code=await fs.readFile(new URL('../service-worker.js',import.meta.url),'utf8');
function setup(fetchOverride){
 const handlers={},saved=new Map(),origin='https://kavita-kitchen-v2.vercel.app';
 const key=x=>typeof x==='string'?x:x.url;
 const cache={put:async(k,v)=>saved.set(key(k),v),addAll:async()=>{}};
 vm.runInNewContext(code,{URL,Response,self:{location:{origin},addEventListener:(name,fn)=>handlers[name]=fn},caches:{open:async()=>cache,match:async k=>saved.get(key(k))?.clone()},fetch:fetchOverride|| (async req=>new Response(req.url,{status:200,headers:{'content-type':req.mode==='navigate'?'text/html':'image/webp'}}))});
 async function request(path,mode='same-origin',method='GET'){
  let response;handlers.fetch({request:{url:origin+path,method,mode},respondWith:p=>response=p});return response?await response:null;
 }
 return {request,saved};
}
test('service worker caches visited local dish images but never API responses or writes',async()=>{
 const {request,saved}=setup();assert.equal((await request('/photos/dal-tadka-600.webp')).status,200);assert.equal(saved.size,1);
 assert.equal(await request('/api/account'),null);assert.equal(await request('/data/private','same-origin','POST'),null);assert.equal(saved.size,1);
});

test('a saved future recipe survives activation and is only used as a fallback',async()=>{
 const origin='https://kavita-kitchen-v2.vercel.app',url=origin+'/data/recipes/aloo-gobi.json';
 const cachesByName=new Map([['kkk-public-old',new Map()],['kkk-saved-recipes-v1',new Map([[url,'stored']])]]);
 const handlers={},caches={
  keys:async()=>[...cachesByName.keys()],delete:async k=>cachesByName.delete(k),
  match:async r=>{for(const c of cachesByName.values())if(c.has(r.url))return new Response(c.get(r.url));},
  open:async key=>{
   if(!cachesByName.has(key))cachesByName.set(key,new Map());
   const c=cachesByName.get(key);
   return {match:async r=>c.has(r.url)?new Response(c.get(r.url)):undefined,put:async(r,v)=>c.set(r.url,await v.text())};
  }
 };
 let online=false;
 vm.runInNewContext(code,{URL,Response,caches,self:{location:{origin},clients:{claim(){}},addEventListener:(name,fn)=>handlers[name]=fn},fetch:async()=>{if(!online)throw Error('offline');return new Response('current');}});
 let task;
 handlers.activate({waitUntil:p=>task=p});await task;
 assert.ok(!cachesByName.has('kkk-public-old'));
 const read=async()=>{handlers.fetch({request:{url,method:'GET'},respondWith:p=>task=p});return (await task).text();};
 assert.equal(await read(),'stored');
 online=true;assert.equal(await read(),'current');
});
test('public recipe navigation cannot replace the offline planner shell',async()=>{
 const {request,saved}=setup();await request('/','navigate');const shell=saved.get('/index.html');await request('/recipe/dal-tadka','navigate');assert.equal(saved.get('/index.html'),shell);assert.ok(saved.has('/recipe/dal-tadka'));
});

test('installed-app metadata refreshes from the network instead of keeping old icon URLs',async()=>{
 let requestedCache;
 const {request,saved}=setup(async(req,options)=>{requestedCache=options.cache;return new Response('new icon');});
 const path='/manifest.webmanifest',key='https://kavita-kitchen-v2.vercel.app'+path;
 saved.set(key,new Response('old icon'));
 assert.equal(await (await request(path)).text(),'new icon');
 assert.equal(await saved.get(key).text(),'new icon');
 assert.equal(requestedCache,'no-cache');
});

test('installed-app metadata remains available offline and survives failed server responses',async()=>{
 for(const fetcher of [async()=>{throw new Error('offline');},async()=>new Response('unavailable',{status:503})]){
  const {request,saved}=setup(fetcher),path='/manifest.webmanifest';
  saved.set('https://kavita-kitchen-v2.vercel.app'+path,new Response('saved manifest'));
  assert.equal(await (await request(path)).text(),'saved manifest');
 }
});
