const files=["06845.jpg", "13396.jpg", "3g05158.jpg", "PDF-LICENSE.txt", "abril-fatface.txt", "abril-fatface.woff2", "index.html", "limelight.txt", "limelight.woff2", "pdf.js", "records.json", "./"],key="Press-f231a3d6e367i";
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{if(e.request.url.startsWith(self.registration.scope))e.respondWith(fetch(e.request).then(r=>{if(!r.ok&&e.request.url.endsWith('records.json'))return r;return r}).catch(()=>caches.open(key).then(c=>c.match(e.request))))}

/*touch-v1*/