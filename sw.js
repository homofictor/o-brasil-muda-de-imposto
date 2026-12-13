/* Somente o shell público do aplicativo fica disponível offline.
   Dados de empresas, contas, APIs e simuladores não são armazenados pelo service worker. */
const VERSION='brmi-pwa-20261213-shell1';
const CORE=[
 '/app/','/app/index.html','/app/app.css','/app/app.js','/app/offline.html',
 '/manifest.webmanifest','/assets/brmi-icon.svg','/assets/brmi-app-192.png',
 '/assets/brmi-app-512.png','/assets/news-dialog-2026.js?v=20261213-news6',
 '/assets/noticias-editorial-2026.css?v=20261213-news6',
 '/assets/radar-home-2026.js?v=20261213-news6',
 '/assets/platform-shell.css?v=20261213-shell1','/assets/platform-shell.js?v=20261213-shell1'
];
const CORE_URLS=new Set(CORE);
const NETWORK_FIRST_PATHS=new Set([
 '/app/app.js','/assets/news-dialog-2026.js',
 '/assets/noticias-editorial-2026.css','/assets/radar-home-2026.js','/assets/platform-shell.css','/assets/platform-shell.js'
]);
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(Promise.all([
  caches.keys().then(keys=>Promise.all(
   keys.filter(k=>k.startsWith('brmi-pwa-')&&k!==VERSION).map(k=>caches.delete(k))
  )),
  self.clients.claim()
 ]));
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 const url=new URL(req.url);
 const path=url.pathname;
 const pathAndQuery=path+url.search;
 if(path.startsWith('/api/')||path.startsWith('/auth/')||path.startsWith('/simulador/')||path.startsWith('/360/')||path.startsWith('/motor-rt-credito-360/')||path==='/cadastro.html'||path==='/comunidade.html')return;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).catch(async()=>await caches.match(path.startsWith('/app/')?'/app/':'/app/offline.html')||Response.error()));
  return;
 }
 if(NETWORK_FIRST_PATHS.has(path)){
  event.respondWith((async()=>{
   try{
    const response=await fetch(req);
    if(response.ok){
     const cache=await caches.open(VERSION);
     await cache.put(pathAndQuery,response.clone());
    }
    return response;
   }catch(_){
    return await caches.match(pathAndQuery)||await caches.match(path)||Response.error();
   }
  })());
  return;
 }
 if(CORE_URLS.has(pathAndQuery)){
  event.respondWith(caches.match(pathAndQuery).then(cached=>cached||fetch(req)));
 }
});
