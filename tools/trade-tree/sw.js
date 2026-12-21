const files=["index.html", "records.json", "./"],key="Trade-1dae8256e519i";
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{if(e.request.url.startsWith(self.registration.scope))e.respondWith(fetch(e.request).then(r=>{if(!r.ok&&e.request.url.endsWith('records.json'))return r;return r}).catch(()=>caches.open(key).then(c=>c.match(e.request))))}

/*touch-v1*/