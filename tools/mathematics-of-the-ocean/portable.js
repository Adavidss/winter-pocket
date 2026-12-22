(() => {
const net=window.fetch.bind(window)
async function read(url,local=false){
 const r=await net(url,{signal:AbortSignal.timeout(12000),cache:local?'default':'no-store'})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
const times=Array.from({length:240},(_,i)=>String(Math.floor(i/10)).padStart(2,'0')+':'+String(i%10*6).padStart(2,'0'))
function slots(records,day,events){
 const result=new Map()
 for(const r of records){
  if(typeof r.t!=='string'||!r.t.startsWith(day+' '))continue
  const t=r.t.slice(11)
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)||(!events&&!times.includes(t)))continue
  if(events&&!['H','L'].includes(r.type))continue
  const v=typeof r.v==='string'&&r.v.trim()!==''?Number(r.v):r.v
  // An ambiguous timestamp is a gap. Null, blank and nonnumeric are never a zero-height tide.
  if(result.has(t)||!Number.isFinite(v)){result.set(t,null);continue}
  result.set(t,{...r,t,v:Math.round(v*1000)})
 }
 return result
}
async function handle(q){
 const day=q.date
 if(!/^\d{4}-\d\d-\d\d$/.test(day))throw Error()
 if(q.cache&&['2026-11-01','2026-11-02'].includes(day))return read(day+'.json',true)
 const base=await read('2026-11-01.json',true)
 const sources={c:base.sources.c}
 const [observations,predictions,extremes]=await Promise.all(['o','p','h'].map(async k=>{
  const url=base.sources[k].url.replaceAll('20261101',day.replaceAll('-',''))
  try{
   const r=await read(url)
   if(k==='o'&&r.metadata?.id!=='8452660')throw Error()
   const map=slots(k==='o'?r.data:r.predictions,day,k==='h')
   if(![...map.values()].some(Boolean))throw Error()
   sources[k]={url,stamp:new Date().toISOString(),stale:false}
   return map
  }catch{
   sources[k]={url,stamp:null,stale:true}
   return new Map()
  }
 }))
 if(!observations.size&&!predictions.size)throw Error('No readings')
 const rows=times.map(t=>{
   const o=observations.get(t),a=o?.v??null,b=predictions.get(t)?.v??null
   return [t,a,b,a==null||b==null?null:a-b,o?.q,o?.f]
 })
 const events=[...extremes.values()].filter(Boolean).map(x=>[60*Number(x.t.slice(0,2))+Number(x.t.slice(3)),x.t,x.v,x.type==='H'?'High':'Low']).sort((a,b)=>a[0]-b[0])
 return {day,rows,components:base.components,sources,events}
}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/day?'))return net(url,opt)
 return Response.json(await handle(Object.fromEntries(new URL(url,location.origin).searchParams)))
}
})()
