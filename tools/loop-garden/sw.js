const id=self.registration.scope+'06c5aac168d8i';
 self.oninstall=e=>e.waitUntil(caches.open(id).then(c=>c.addAll(["./", "index.html", "stamp.json", "0.jpg", "1.jpg", "2.jpg", "3.jpg"])).then(()=>self.skipWaiting()));
 self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(self.registration.scope)&&k!==id).map(k=>caches.delete(k)))).then(()=>clients.claim()));
 self.onfetch=e=>{if(e.request.url.startsWith(self.registration.scope)&&!e.request.url.includes('stamp.json'))e.respondWith(fetch(e.request).catch(()=>caches.open(id).then(c=>c.match(e.request))))}
/*touch-v1*/