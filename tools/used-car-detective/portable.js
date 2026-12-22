(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const {make,model,year}=q,time=now(),v='https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/'+enc(make)+'/modelyear/'+enc(year)+'?format=json'
const cache=state.cache??=await read('examples.json'),key=[make,model,year].filter(Boolean).join('|').toUpperCase()
try{
 let match,verified=false
 try{
   const models=[...new Set((await read(v)).Results.filter(r=>r.Make_Name.toUpperCase()===make.toUpperCase()).map(r=>r.Model_Name))].sort()
   if(!model)return {models,time,v}
   match=models.find(x=>x.toUpperCase()===model.toUpperCase())
   if(!match)return {models,error:'No exact vPIC match for this year.'}
   verified=true
 }catch{
   if(!model)throw Error()
   match=model.toUpperCase()
 }
 const result={make:make.toUpperCase(),model:match,year,time,v}
 for(const kind of ['recalls','complaints']){
  const url='https://api.nhtsa.gov/'+kind+'/'+kind+'ByVehicle?'+new URLSearchParams({make,model:match,modelYear:year})
  result[kind+'Url']=url
  const r=await read(url),rows=r.results||r.Results
  if(!Array.isArray(rows)||+(r.Count??r.count)!==rows.length)throw Error()
  const map=new Map()
  for(const x of rows){
   const campaign=kind==='recalls',ok=(a,b,c)=>[a,b,c].join('|').toUpperCase()===key
   if(!(campaign?ok(x.Make,x.Model,x.ModelYear):x.products.some(p=>ok(p.productMake,p.productModel,p.productYear))))throw Error()
   const id=String(campaign?x.NHTSACampaignNumber:x.odiNumber),component=x.Component||x.components,summary=x.Summary||x.summary
   const parts=[...new Set([...(map.get(id)?.parts||[]),...component.split(',').map(s=>s.trim()).filter(Boolean)])]
   map.set(id,{id,component,parts,summary,date:x.ReportReceivedDate||x.dateComplaintFiled,remedy:x.Remedy,risk:x.Consequence,notes:x.Notes,first:cache[key]?.[kind]?.find(a=>a.id===id)?.first||time})
  }
  result[kind]=[...map.values()]
 }
 if(!verified){
   // Both datasets must be complete. Returned records above must exactly identify this vehicle.
   if(!result.recalls.length&&!result.complaints.length)throw Error()
   result.direct=true
 }
 return cache[key]=result
}catch{return {...cache[key],error:'Live source unavailable. Check NHTSA directly.'}}

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
