(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const regions={'Chapel Hill':[35.9,-79.05],Asheville:[35.59,-82.55],Wilmington:[34.22,-77.94]},[lat,lon]=regions[q.place]
const [birds,reports]=await Promise.all([read('birds.json'),read(enc(q.place)+'-reports.json')])
let weather=null
try{
 const {daily:d,hourly:h}=await read('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&hourly=cloud_cover&daily=sunrise,sunset&forecast_days=3&timezone=America%2FNew_York')
 weather={at:now(),value:Object.fromEntries(d.time.map((t,i)=>[t,{rise:d.sunrise[i].slice(-5),set:d.sunset[i].slice(-5),cloud:h.cloud_cover.slice(24*i,24*i+24)}]))}
}catch{}
return {birds,reports,regions,weather}

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
