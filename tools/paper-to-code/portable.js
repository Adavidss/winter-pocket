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
const url='https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/'+key+'/unicode'
const p=(await read(url))[0].documents[0].passages,links=new Map()
for(const r of p)for(const m of r.text.matchAll(/https?:\/\/github\.com\/([a-z\d-]+\/[\w.-]+)/gi)){
 const repo=m[1].replace(/\.$|\.git$/g,'')
 if(!links.has(repo))links.set(repo,{repo,passages:[]})
 links.get(repo).passages.push({section:r.infons.section_type,n:r.offset,role:'Mention',raw:m[0],text:r.text.slice(Math.max(0,m.index-138),m.index+m[0].length+65)})
}
for(const a of [...links.values()].slice(0,12)){
 try{const r=await read(api+a.repo);a.meta={date,data:{id:r.id,license:r.license?.spdx_id,archived:r.archived,fork:r.fork}}}catch{}
}
return {title:p[0].text,credit:p[0].infons.name_0||key,license:p[0].infons.license||'See source',source:'BioC',url,id:key,date,links:[...links.values()],capture:date}

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
