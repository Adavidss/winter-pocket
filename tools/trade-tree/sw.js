// Only manage this app's cache. Install all the files as one matching edition.
const scope=self.registration.scope, prefix=scope+'atelier-',name=prefix+'887c74898ff7415a', legacy="Trade-1dae8256e519i"
const files=["index.html", "records.json", "./", "touch.png"]
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const bucket=await caches.open(name)
 await bucket.addAll(files.map(f=>new Request(new URL(f,scope),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys()){
  if(key===legacy||key!==name&&key.startsWith(prefix))await caches.delete(key)
 }
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(scope)||req.url.endsWith('/stamp.json'))return
 event.respondWith((async()=>{
  let response
  try{
   response=await fetch(req)
   if(response.ok||response.status<500)return response
  }catch{}
  const cache=await caches.open(name)
  const saved=await cache.match(req,{ignoreSearch:true})
  return saved||response||new Response('Reconnect to load this file.',{status:503})
 })())
})
