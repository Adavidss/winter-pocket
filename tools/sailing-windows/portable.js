(()=>{
const net=window.fetch.bind(window),enc=encodeURIComponent,now=()=>Math.floor(Date.now()/1000),state={}
async function read(url){
 const r=await net(url,{cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(r.status)
 return r.json()
}
async function handle(path,q,body){
const location=q.p.split(',').map(Number),[a,b]=location
const verified={'41.43167,-71.37667':[41.375,-71.37499],'41.25,-71.48':[41.291664,-71.45833],'64.21,-22.12':[64.208336,-22.124985]}[q.p]
const names={wind:['wind_speed_10m','wind_gusts_10m','wind_direction_10m'],sea:['wave_height','wave_period','wave_direction']}
const params='?latitude='+a+'&longitude='+b+'&forecast_days=3&cell_selection=sea&hourly='
const urls={wind:'https://api.open-meteo.com/v1/forecast'+params+names.wind.join(',')+'&wind_speed_unit=kn'}
if(verified)urls.sea='https://marine-api.open-meteo.com/v1/marine'+params+names.sea.join(',')
if(b>=-180&&b<=-64&&a>=17&&a<=72)urls.alerts='https://api.weather.gov/alerts/active?point='+q.p
if(q.p==='41.43167,-71.37667'){
 const base='https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?time_zone=gmt&format=json&',dates='begin_date='+new Date().toISOString().slice(0,10).replaceAll('-','')+'&range=72&'
 Object.assign(urls,{obs:base+'product=wind&station=8452660&date=latest&units=english',tide:base+dates+'product=predictions&station=8452660&datum=MLLW&units=metric&interval=h',current:base+dates+'product=currents_predictions&station=ACT2096&units=english&interval=MAX_SLACK'})
}
const out={location,urls},hour=t=>typeof t==='string'?Date.parse(t.replace(' ','T')+'Z')/1000:NaN
const valid=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(+v)
const dist=([x,y],[u,v])=>111.195*Math.hypot(x-u,(y-v)*Math.cos((x+u)*Math.PI/360))
await Promise.allSettled(Object.entries(urls).map(async ([k,url])=>{
 const r=await read(url)
 if(k==='alerts'){out.alerts=r.features.map(x=>x.properties.headline||x.properties.event);out.updated=r.updated;return}
 if(k==='tide'){out.tide=Object.fromEntries(r.predictions.filter(x=>valid(x.v)&&Number.isFinite(hour(x.t))).map(x=>[hour(x.t),+x.v]));return}
 if(k==='current'){out.current=r.current_predictions.cp.filter(x=>valid(x.Velocity_Major)&&Number.isFinite(hour(x.Time))&&['ebb','slack','flood'].includes(x.Type)).map(x=>[hour(x.Time),x.Type,Math.abs(+x.Velocity_Major)]);return}
 if(k==='obs'){const x=r.data.at(-1),t=hour(x.t);if(r.metadata.id==='8452660'&&now()-t>=0&&now()-t<=3600&&x.f==='0,0'&&valid(x.s)&&+x.s>=0&&+x.s<=250)out.obs=[t,+x.s];return}
 const point=[r.latitude,r.longitude],km=+dist(point,location).toFixed(2),sea=k==='sea',units=sea?['m','s','°']:['kn','kn','°'],rows={}
 if(!point.every(Number.isFinite)||!Number.isFinite(km)||km>50||r.utc_offset_seconds!==0||sea&&(km>8||dist(point,verified)>.15||r.elevation!==0)||names[k].some((n,i)=>r.hourly_units[n]!==units[i]))throw Error()
 r.hourly.time.forEach((s,i)=>{
  const t=hour(s),vals=names[k].map(n=>r.hourly[n][i])
  if(!Number.isFinite(t)||t%3600||t in rows)throw Error()
  if(vals.every((v,j)=>Number.isFinite(v)&&v>=0&&v<=(sea?[60,100,360]:[300,350,360])[j]))rows[t]=vals
 })
 if(!Object.keys(rows).some(t=>t>=Math.floor(now()/3600)*3600&&t<now()+48*3600))throw Error()
 out[k]={point,km,units,rows,cadence:3600,issue:r.issue_time||null,retrieved:now()}
}))
if(!out.wind)throw Error()
return out

}
window.fetch=async(url,opt)=>{
 if(typeof url!=='string'||!url.startsWith('/')||url.startsWith('//'))return net(url,opt)
 const u=new URL(url,location.origin)
 return Response.json(await handle(u.pathname,Object.fromEntries(u.searchParams),opt?.body?JSON.parse(opt.body):{}))
}
})()
