/* Service worker do Personal Stylist. A versão vai no nome do cache: a cada publicação, mude VERSAO
   (e a VERSAO_APP de js/registro-sw.js). Rede primeiro para os arquivos do app (pega a versão nova sempre que há internet),
   cache como reserva (abre sem internet). Chamadas às IAs e à Open-Meteo nunca passam pelo cache. */
"use strict";
const VERSAO="2026.12.31-2";
const CACHE="personal-stylist-"+VERSAO;
const ARQUIVOS=["./","index.html","css/app.css","img/foto-look.jpg","img/foto-mala.jpg","js/tema.js","js/comum.js","js/dados.js","js/ia.js","js/clima.js","js/regras.js","js/app-base.js","js/app-trabalho.js","js/app-ia.js","js/app-pecas.js","js/app-backup.js","js/app-look.js","js/app-viagem.js","js/app-salvos.js","js/app-conversa.js","js/app-config.js","js/app-estilo.js","js/app-inicio.js","js/registro-sw.js",
  "manifest.webmanifest","fonts/figtree-latin.woff2","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/apple-touch-icon.png"];
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ARQUIVOS.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("personal-stylist-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",e=>{
  const req=e.request;if(req.method!=="GET")return;
  const url=new URL(req.url);if(url.origin!==self.location.origin)return;
  e.respondWith((async()=>{
    try{
      const r=await fetch(req,{cache:"no-cache"});
      if(r&&r.ok&&r.type==="basic"){const c=await caches.open(CACHE);c.put(req,r.clone())}
      return r;
    }catch(err){
      const c=await caches.open(CACHE);
      const hit=await c.match(req,{ignoreSearch:true})||(req.mode==="navigate"?await c.match("index.html"):undefined);
      if(hit)return hit;throw err;
    }
  })());
});
