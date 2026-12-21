(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const pt={gett:'39.812,-77.231',anti:'39.47,-77.74',mono:'39.36,-77.4'}[body.code]
if(!pt)throw Error()
if(path==='/alerts')return (await read('https://developer.nps.gov/api/v1/alerts?parkCode='+body.code+'&api_key=DEMO_KEY')).data.map(x=>x.title)
return (await read((await read('https://api.weather.gov/points/'+pt)).properties.forecastHourly)).properties.periods

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
