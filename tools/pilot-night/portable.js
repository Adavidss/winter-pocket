(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const rows=state.rows??=await read('catalog.json'),base='https://api.tvmaze.com/'
const episode=async(id,n)=>{const e=await read(base+'shows/'+enc(id)+'/episodebynumber?season=1&number='+n);return {...e,summary:(e.summary||'').replace(/<[^>]+>/g,'')}}
if(path==='/catalog')return {rows,busy:false}
if(path==='/second')return {ep:await episode(q.id,2)}
const off=Number(q.offset)||0,list=q.q?(await read(base+'search/shows?q='+enc(q.q))).map(x=>x.show):(await read(base+'shows?page='+Math.floor(off/250))).slice(off%250,off%250+10)
const d={ids:[],missing:0,failed:0,count:list.length,advance:off+list.length}
for(const x of list){
 try{
  if(!rows.some(r=>r.id===x.id)){
   const ep=await episode(x.id,1)
   if(!ep.runtime){d.missing++;continue}
   rows.push({id:x.id,name:x.name,genres:x.genres,premiered:x.premiered,pic:x.image?.medium,ep,checked:now()})
  }
  d.ids.push(x.id)
 }catch{d.failed++}
}
return d

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
