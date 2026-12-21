(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const day=q.date
if(!/^\d{4}-\d\d-\d\d$/.test(day))throw Error()
const base=await read('2026-11-01.json')
if(day==='2026-11-01'&&!q.refresh)return base
try{
 const sources={c:base.sources.c}
 const [o,p,h]=await Promise.all(['o','p','h'].map(async k=>{
  const url=base.sources[k].url.replaceAll('20261101',day.replaceAll('-','')),r=await read(url)
  sources[k]={url,stamp:new Date().toISOString(),stale:false}
  if(k==='o'&&r.metadata.id!=='8452660')throw Error()
  return (r.data||r.predictions).filter(x=>x.t.startsWith(day+' ')).map(x=>({...x,t:x.t.slice(11),v:x.v===''?null:Math.round(Number(x.v)*1000)}))
 }))
 if(!o.length||p.length!==240||!h.length)throw Error()
 const rows=p.map(({t,v})=>{const x=o.find(a=>a.t===t);return [t,x?.v,v,x?.v==null?null:x.v-v,x?.q,x?.f]})
 return {day,rows,components:base.components,sources,events:h.map(x=>[60*Number(x.t.slice(0,2))+Number(x.t.slice(3)),x.t,x.v,x.type==='H'?'High':'Low'])}
}catch(e){if(!['2026-11-01','2026-11-02'].includes(day))throw e;return read(day+'.json')}

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
