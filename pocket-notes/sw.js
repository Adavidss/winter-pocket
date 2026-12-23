const base=self.registration.scope,cacheName=base+'desk-c5e3416d5665c516'
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(cacheName)
 await c.add(new Request(base,{cache:'reload'}))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(base+'desk-')&&k!==cacheName)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const r=e.request
 if(r.method!=='GET'||r.mode!=='navigate'||![base,base+'index.html'].includes(r.url.split('#')[0]))return
 e.respondWith((async()=>{
  const c=await caches.open(cacheName)
  try{
   const resp=await fetch(r,{signal:AbortSignal.timeout(4500)})
   if(resp.ok)return resp
  }catch{}
  return (await c.match(base))||Response.error()
 })())
})
