const CACHE='kkk-public-v3.0.0';
const SHELL=['/index.html','/assets/styles.css','/art/kavita-mark.svg','/art/brand.svg','/art/kitchen-bowl.svg','/manifest.webmanifest','/data/manifest.json','/data/aliases.json','/fonts/manrope.woff2','/fonts/fraunces.woff2','/icons/icon-v2-192.png','/icons/icon-v2-512.png','/icons/icon-maskable-v2-512.png','/icons/apple-touch-icon-v2.png','/icons/favicon-v2-48.png',/* BUILD_ASSETS */];
// The active language pack and planned meals are fetched by the app once
// this worker controls it. Other languages never block shell installation.
SHELL.push('/fonts/indic.css');
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...new Set(SHELL)])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kkk-public-')&&k!==CACHE||k.startsWith('kavita-kitchen-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function remember(key,response){
 try{const cache=await caches.open(CACHE);await cache.put(key,response.clone());}
 catch{/* A full device should still receive the live response. */}
 return response;
}
async function publicAsset(req,url){
 const active=await caches.open(CACHE);
 const cached=await (active.match?active.match(req):caches.match(req));if(cached)return cached;
 try{
  const r=await fetch(req);
  if(r.ok)return remember(req,r);
  return await caches.match(req)||await smallPhoto(url)||r;
 }catch(error){
  const saved=await caches.match(req)||await smallPhoto(url);if(saved)return saved;
  throw error;
 }
}
function smallPhoto(url){
 if(/^\/photos\/[a-z0-9-]+-1200\.webp$/.test(url.pathname)){
  return caches.match(url.href.replace('-1200.webp','-600.webp'));
 }
}
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 // Installed apps must see current icon metadata, even when the shell is cached.
 if(url.pathname==='/manifest.webmanifest'){
  event.respondWith(fetch(req,{cache:'no-cache'}).then(async r=>{
   if(r.ok)return remember(req,r);
   return await caches.match(req)||r;
  }).catch(async()=>await caches.match(req)||Response.error()));return;
 }
 if(req.mode==='navigate'){
  const key=url.pathname==='/'?'/index.html':url.pathname;
  const fallback=async()=>await caches.match(key)||await caches.match('/index.html');
  event.respondWith(fetch(req).then(async r=>{
   if(r.ok&&(r.headers.get('content-type')||'').includes('text/html'))return remember(key,r);
   return r.status>=500?(await fallback()||r):r;
  }).catch(fallback));return;
 }
 const allowed=/^\/(assets|art|icons|fonts|data|photos)\//.test(url.pathname);if(!allowed)return;
 event.respondWith(publicAsset(req,url));
});
// Private changes use the authenticated per-user IndexedDB queue, never Cache Storage.
// Foreground reconnect / visibility events flush it. No credentials are exposed to the worker.
