(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
// Reopen the catalogue that powers lookups as well as the rendered shelf.
// Refresh bundled records without throwing out a saved live work or edition.
async function openCatalog(){
 const db=await read('data.json')
 let prior
 const key='winter.v2.follow-the-shelf.cache'
 try{prior=JSON.parse(localStorage.getItem(key))}
 catch{try{prior=JSON.parse(localStorage.getItem(key+'.recovered'))}catch{}}
 if(!prior?.books||!prior?.pages)return db
 for(const [id,work] of Object.entries(prior.books)){
  if(!/^OL\d+W$/.test(id)||work?.id!==id||typeof work.title!=='string'||
    typeof work.body!=='string'||!Array.isArray(work.authors)||!work.authors.every(a=>/^OL\d+A$/.test(a))||
    !Array.isArray(work.terms)||!work.terms.every(t=>typeof t==='string')||!Array.isArray(work.ed))continue
  const seed=db.books[id]
  const editions=new Map((seed?.ed||[]).map(e=>[e.id,e]))
  for(const e of work.ed){
   if(/^OL\d+M$/.test(e?.id)&&e.work===id&&typeof e.title==='string'&&typeof e.lang==='string'&&!editions.has(e.id))editions.set(e.id,e)
  }
  const current=!seed||Date.parse(work.updated)>Date.parse(seed.updated)?work:seed
  db.books[id]={...current,ed:[...editions.values()]}
 }
 for(const [key,value] of Object.entries(prior.pages)){
  if(!/^(?:authors\/OL\d+A\/works|works\/OL\d+W(?:\/editions)?)\.json(?:\?limit=50(?:&offset=\d+)?)?$/.test(key))continue
  if(Array.isArray(value)&&Number.isInteger(value[1])&&(!db.pages[key]||Date.parse(value[0])>Date.parse(db.pages[key][0])))db.pages[key]=value
 }
 return db
}
async function handle(path,q,body){
const db=state.db??=await openCatalog(),base='https://openlibrary.org/'
if(path==='/data')return db
if(path==='/find')return (await read(base+'search.json?q='+enc(body.q)+'&limit=10&fields=key,title,author_name')).docs
const {id,page=0,ed}=body
if(!/^OL\d+[AW]$/.test(id))throw Error()
const author=id.endsWith('A'),key=(author?'authors/'+id+'/works':'works/'+id+(ed?'/editions':''))+'.json'+(author||ed?'?limit=50'+(page?'&offset='+page*50:''):'')
const result=await read(base+key),entries=result.entries||[result],updated=new Date().toISOString()
for(const r of entries){
 const wid=r.key.split('/').pop(),cover=r.covers?.find(n=>n>0),title=r.title
 if(!title||!/^OL\d+[WM]$/.test(wid))continue
 if(ed){
  const b=db.books[id]
  b.ed=b.ed.filter(x=>x.id!==wid).concat({id:wid,work:id,title,cover,lang:r.languages?.map(l=>l.key.split('/').pop()).join(', ')||'Unknown',year:r.publish_date||''})
 }else{
  const text=r.description?.value||r.description||''
  const terms='ring rings war king magic kingdom power dragon dragons wizard wizards sword quest fantasy adventure world stories earth sea journey shadow dark evil love death city exile space science secret family history'.split(' ').filter(w=>text.toLowerCase().split(/\W+/).includes(w))
  db.books[wid]={id:wid,cover,title,updated,authors:(r.authors||[]).map(a=>(a.author||a).key?.split('/').pop()).filter(a=>/^OL\d+A$/.test(a)),ed:db.books[wid]?.ed||[],body:text,terms}
 }
}
db.pages[key]=[updated,entries.length]
return db

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
