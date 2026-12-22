(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
if(path==='/match'&&(!q.id||q.id==="20261129-M-Davis_Cup_Finals-F-Lorenzo_Musetti-Rafael_Jodar")){
 try{
  const first=await read('opener.json?v=4d704ceefc1348940b5daaab15d8c424ee21d984')
  if(first.id==="20261129-M-Davis_Cup_Finals-F-Lorenzo_Musetti-Rafael_Jodar"&&first.sha==='4d704ceefc1348940b5daaab15d8c424ee21d984'&&first.points?.length)return first
 }catch{}
}
const [[def,meta],rows]=state.m??=await read('matches.json')
if(path==='/find'){
 const terms=q.q.toLowerCase().split(/\s+/)
 return rows.filter(([id,t])=>terms.every(w=>t.toLowerCase().includes(w))).slice(0,60).map(r=>r.slice(0,2))
}
const [id,title,b]=rows.find(x=>x[0]===(q.id||def))
const buffer=await (await net(b+'.gz')).arrayBuffer()
const raw=new Blob([buffer]).stream()
const [credit,points]=(await new Response(new Uint8Array(buffer)[0]===31?raw.pipeThrough(new DecompressionStream('gzip')):raw).json())[id]
return {...meta,id,title,credit,points}

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
