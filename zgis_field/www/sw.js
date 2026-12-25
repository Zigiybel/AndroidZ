const C='zgis-field-v1';
const FILES=['./','./index.html','./app.js','./style.css','./vendor/leaflet/leaflet.js','./vendor/leaflet/leaflet.css','./vendor/world/world_data.js','./vendor/world/offline_base.js','./icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES))));
self.addEventListener('fetch',e=>{ if(e.request.method!=='GET')return;
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).catch(()=>caches.match('./index.html')))); });
