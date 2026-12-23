(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const lib=state.lib??=await read('library.json')
if(path==='/library')return lib
if(!body.sub||!Object.values(lib).some(x=>x.items.some(e=>e.sub===body.sub)))throw Error()
const response=await net(body.sub,{signal:AbortSignal.timeout(10000)})
if(!response.ok)throw Error()
const text=await response.text()
const sec=s=>s.replace(',','.').split(':').reduce((a,x)=>60*a+Number(x),0)
const cues=[]
for(const block of text.replaceAll('\r','').split(/\n\s*\n/)){
 const m=block.match(/([\d:.,]+) --> ([\d:.,]+).*\n([\s\S]+)/)
 if(!m)continue
 const start=sec(m[1]),end=sec(m[2]),words=m[3].replace(/<[^>]*>/g,'').trim()
 if(start>=0&&Number.isFinite(end)&&end>start&&words)cues.push([start,end,words])
}
if(!cues.length)throw Error()
return cues.sort((a,b)=>a[0]-b[0])

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
