const root=self.registration.scope, prefix='local-edition:'+root, version=prefix+'@2282c01223fb1bc3i'
const assets=['index.html',"111.mp3","156.mp3","399.mp3"].map(p=>new URL(p,root).href)
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const store=await caches.open(version)
 await store.addAll(assets.map(url=>new Request(url,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix+'@')&&name!==version)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||!url.href.startsWith(root))return
 url.search='';url.hash=''
 const asset=url.href===root?assets[0]:url.href
 if(!assets.includes(asset))return
 event.respondWith((async()=>{
  const cache=await caches.open(version),cached=await cache.match(asset)
  if(!cached)return fetch(req)
  const range=req.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/)
  if(range&&asset!==assets[0]){
   const blob=await cached.blob(),start=+range[1],end=Math.min(blob.size-1,range[2]?+range[2]:blob.size-1)
   if(start>end)return new Response(null,{status:416})
   return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Type':blob.type,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+blob.size}})
  }
  return cached
 })())
})

/*touch-v1*/