(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const papers=state.papers??=await read('papers.json')
if(path==='/papers')return papers
const key=path.slice(1),date=new Date().toISOString(),api='https://api.github.com/repos/'
if(/^[\w.-]+\/[\w.-]+$/.test(key)){
 const releases=await read(api+key+'/releases')
 return {date,data:releases.filter(x=>!x.draft&&!x.prerelease&&x.published_at).slice(0,5).map(x=>[x.tag_name,x.published_at.slice(0,10)])}
}
if(!/^PMC\d+$/.test(key))throw Error()
// Europe PMC publishes full text only where it can be redistributed.
// Parse as data. No article or provider markup goes into the page.
const url='https://www.ebi.ac.uk/europepmc/webservices/rest/'+key+'/fullTextXML'
const response=await net(url,{signal:AbortSignal.timeout(12000),referrerPolicy:'no-referrer'})
if(!response.ok)throw Error()
const xml=new DOMParser().parseFromString(await response.text(),'application/xml')
const info=xml.querySelector('article-meta')
if(!info||xml.querySelector('parsererror')||![...info.querySelectorAll('article-id')].some(id=>['pmcid','pmc','pmcaid'].includes(id.getAttribute('pub-id-type'))&&'PMC'+id.textContent.trim().replace(/^PMC/,'')===key))throw Error()
const clean=t=>String(t||'').replace(/\s+/g,' ').trim()
const title=clean(info.querySelector('article-title')?.textContent)
if(!title)throw Error()
const links=new Map()
const paragraphs=[...xml.querySelectorAll('abstract p,body p,back p')]
if(!paragraphs.length)throw Error()
for(const [i,paragraph]of paragraphs.entries()){
 const text=clean(paragraph.textContent)
 const section=clean(paragraph.closest('sec')?.querySelector('title')?.textContent)||'Article'
 const sources=[text,...Array.from(paragraph.querySelectorAll('ext-link,uri'),a=>a.getAttribute('xlink:href')||a.getAttribute('href')||'')]
 const seen=new Set()
 for(const part of sources)for(const match of part.matchAll(/https?:\/\/(?:www\.)?github\.com\/([a-z\d-]+\/[\w.-]+)/gi)){
   const repo=match[1].replace(/[.]+$/,'').replace(/\.git$/i,'')
   if(!/^[a-z\d-]+\/[\w.-]+$/i.test(repo)||seen.has(repo.toLowerCase()))continue
   seen.add(repo.toLowerCase())
   const entry=links.get(repo.toLowerCase())||{repo,passages:[]}
   links.set(repo.toLowerCase(),entry)
   const at=part===text?match.index:0
   entry.passages.push({section,n:i+1,role:'Mention',raw:match[0],text:text.slice(Math.max(0,at-138),at+match[0].length+65)})
 }
}
const queue=[...links.values()].slice(0,12)
await Promise.all([1,2,3].map(async()=>{
 while(queue.length){
  const a=queue.shift()
  try{
   const r=await read(api+a.repo)
   if(!Number.isInteger(r.id))continue
   a.meta={date,data:{id:r.id,license:r.license?.spdx_id,archived:r.archived,fork:r.fork}}
  }catch{}
 }
}))
const credit=[clean(info.querySelector('contrib surname')?.textContent),clean(info.querySelector('pub-date year')?.textContent)].filter(Boolean).join(' · ')
return {title,credit:credit||key,license:clean(info.querySelector('license')?.textContent).slice(0,150)||'See article',source:'Europe PMC',url,id:key,date,links:[...links.values()],capture:date}

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
