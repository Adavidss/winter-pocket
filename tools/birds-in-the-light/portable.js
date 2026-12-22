(() => {
const net = window.fetch.bind(window)
const regions = {'Chapel Hill':[35.9,-79.05],Asheville:[35.59,-82.55],Wilmington:[34.22,-77.94]}
async function read(url) {
  const response = await net(url,{signal:AbortSignal.timeout(12000)})
  if (!response.ok) throw Error(response.status)
  return response.json()
}
async function localRecords(place) {
  const birds = await read('birds.json')
  // A missing regional file must not block the plates or the local solar calculation.
  const regional = Object.fromEntries(await Promise.all(Object.keys(regions).map(async name => {
    try {
      const record = await read(encodeURIComponent(name)+'-reports.json')
      const value = {}
      for(const [key,series] of Object.entries(record.value)) {
        if(Array.isArray(series) && series.length===12 && series.every(n=>Number.isSafeInteger(n)&&n>=0))value[key]=series
      }
      return [name,{at:record.at,value}]
    } catch { return [name,null] }
  })))
  return {birds,reports:regional[place],regional,regions}
}
async function forecast(place) {
  const [lat,lon]=regions[place]
  const {daily:d,hourly:h}=await read('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&hourly=cloud_cover&daily=sunrise,sunset&forecast_days=3&timezone=America%2FNew_York')
  const hours=new Map()
  // Match by local clock stamp, never slide the rest of the day over a gap.
  h.time.forEach((stamp,i)=>{
    const cloud=h.cloud_cover[i]
    if(!hours.has(stamp))hours.set(stamp,Number.isFinite(cloud)&&cloud>=0&&cloud<=100?cloud:null)
  })
  const value={}
  d.time.forEach((day,i)=>{
    if(!/^\d{4}-\d\d-\d\d$/.test(day))return
    const valid=s=>typeof s==='string'&&s.startsWith(day+'T')&&/T([01]\d|2[0-3]):[0-5]\d$/.test(s)
    if(!valid(d.sunrise[i])||!valid(d.sunset[i])||d.sunrise[i]>=d.sunset[i])return
    const cloud=Array.from({length:24},(_,j)=>hours.get(day+'T'+String(j).padStart(2,'0')+':00')??null)
    value[day]={rise:d.sunrise[i].slice(-5),set:d.sunset[i].slice(-5),cloud}
  })
  return {at:Math.floor(Date.now()/1000),value}
}
window.fetch=async(url,opt)=>{
  if(typeof url!=='string'||!/^\/(region|weather)\?/.test(url))return net(url,opt)
  const u=new URL(url,location.origin),place=u.searchParams.get('place')
  if(!Object.hasOwn(regions,place))throw Error('Unknown region')
  return Response.json(await (u.pathname==='/region'?localRecords(place):forecast(place)))
}
})()
