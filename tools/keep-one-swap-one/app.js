'use strict'
// Keep tabs and the in-world player from replacing one another's saved work.
// Accesses only keys read by this product. Never enumerates the host's storage.
const notebook=(()=>{
 const seen=new Map()
 let prompt
 function getItem(k){
   const raw=localStorage.getItem(k)
   if(!seen.has(k))seen.set(k,raw)
   return raw
 }
 function write(k,value){
   const now=localStorage.getItem(k)
   if(now!==value&&seen.has(k)&&now!==seen.get(k)){
     if(!prompt){
       prompt=document.createElement('dialog')
       prompt.className='conflict'
       prompt.setAttribute('aria-labelledby','conflictTitle')
       prompt.innerHTML='<h2 id="conflictTitle">Another window saved changes</h2><p>This window still has your version. New edits here won’t replace the other copy. Keep this window open to copy your edits or reload to open the newer save.</p><form method="dialog"><button>Keep this view</button> <button type="button">Reload newer save</button></form>'
       document.body.append(prompt)
       prompt.querySelector('button[type=button]').onclick=()=>location.reload()
       prompt.showModal()
     }
     throw new Error('Save changed in another window')
   }
   if(now!==value){
     if(value===null)localStorage.removeItem(k)
     else localStorage.setItem(k,value)
   }
   seen.set(k,value)
 }
 return {getItem,setItem:(k,v)=>write(k,String(v)),removeItem:k=>write(k,null)}
})()

const $=s=>document.querySelector(s), el=id=>$('#'+id)
function hours(i,d){
 const w=new Date(d+'T12:00:00').getDay(),m=d.slice(5),x=m==='12-25',t=['2026-11-26','2027-11-25'].includes(d),n=m==='01-01',eve=m==='12-24',z='Closed',q='Check hours',normal='9 am–5 pm'
 if(d<'2026-11-21'||d>'2027-12-31')return 'Outside guide dates'
 switch(i){
 case 0:case 1:
 if(x||t||(!i&&d>='2027-05-03'&&d<='2027-05-06'))return z
 if(eve)return d.startsWith('2026')?'9 am–2 pm':'9 am–3 pm'
 if(i&&d>'2027-01-03'&&d<'2027-03-01')return 'Seasonal • no hours listed'
 if(i&&d>='2027-03-01'&&d<'2027-04-05'&&[2,3,4].includes(w))return z
 return (!i&&d<'2027-01-04'&&(w===0||w>=4||d>='2026-12-21'&&d<='2026-12-23')?'9 am–3 pm':'9 am–5 pm')+' • enter 1 hr before close'
 case 2:return x||t||n||eve||m==='12-31'||w===2||d==='2027-03-28'?z:'11 am–4 pm'
 case 3:return d<='2027-01-02'?'Closed • winter lights by ticket only':'Seasonal • check garden dates'
 case 4:return x||t||n||w===3?z:d.startsWith('2026')&&(eve||m==='12-31')?'10 am–2 pm':w===0||w===6?'10 am–5 pm':'10 am–4 pm'
 case 5:return m<'05-01'||m>'10-30'?'Closed • out of season':'Seasonal • confirm May–Oct'
 case 6:case 7:return '6 am–11:30 pm • check signs'
 case 8:return d==='2026-12-26'||x?z:t||n?q:!w?'11 am–5 pm':w>=5||eve?normal:'9 am–8 pm'
 case 9:return '24 hours • grounds only'
 case 10:return w===2||w===3||x||t||n?z:d==='2026-12-24'?'10 am–1 pm':'10 am–5 pm'
 case 11:return [2,3,4].includes(w)?z:x||t||n?q:'10 am–4 pm • check tours'
 case 12:return x||t||n||m==='07-04'||d==='2027-03-28'?z:w===1||w===2?'Usually closed • check holidays':'10 am–4 pm'
 case 13:return 'Check posted hours'
 case 14:return x||n||t?z:w===1&&!['2027-01-18','2027-02-15','2027-04-19','2027-05-31','2027-09-06','2027-10-11'].includes(d)?z:'10 am–5 pm • sales end 4'
 case 15:return 'Public sidewalk • daylight suggested'
 case 16:return 'Sunrise–sunset • detour posted'
 }
}
const link=(u,t)=>'<a target="_blank" rel="noopener" href="'+u+'">'+t+' ↗</a>'
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/New_York'})
const initial=()=>({base:'Newport, RI',date:today(),party:'Two adults',a:0,b:16})
let s,prev,data,places,groups
// Keep an unreadable save intact. Edits use a separate slot with the same cross-tab checks.
const recoveryKeys=new Map()
function saveAddress(key){
 const id=recoveryKeys.get(key)
 if(id===false)throw Error('Recovery unavailable')
 return id||key
}
function readLocal(key,get){
 const raw=get(key)
 if(raw===null)return null
 try{return JSON.parse(raw)}catch{}
 const alt=key+'.recovered'
 recoveryKeys.set(key,false)
 let el=document.getElementById('saveRecovery')
 if(!el){
  el=document.createElement('p')
  el.id='saveRecovery';el.setAttribute('role','status')
  el.style.cssText='padding:10px 14px;background:#fff3d5;color:#442812;font:15px/1.45 system-ui'
  document.querySelector('header').after(el)
 }
 el.textContent='An older save could not be read. It is untouched. New edits use a separate save.'
 try{
  const value=JSON.parse(get(alt))
  recoveryKeys.set(key,alt)
  return value
 }catch{
  el.textContent='Both saves are unreadable. Neither was replaced. Keep this tab open to retain edits.'
  throw Error('Recovery unavailable')
 }
}
const read=()=>{try{return readLocal('pair1',notebook.getItem)||{}}catch{return {}}}
const options=(arr,fn)=>arr.map(v=>'<option value="'+v+'">'+fn(v)+'</option>').join('')
function apply(change){
 prev=s;s={...s,...change};draw()
}
function draw(){
 const {a,b,base,date,party}=s;refreshWeather()
 try{notebook.setItem(saveAddress('pair1'),JSON.stringify({s,prev}))}catch{
   if(!el('noStore')){
    const note=document.createElement('p')
    note.id='noStore';note.setAttribute('role','status')
    note.textContent='Could not save. This trip is temporary.'
    el('warning').after(note)
   }
  }
 const ids=groups[base],road=i=>[a,i].includes(14)?null:data.roads[a+'-'+i],mins=i=>road(i)?(road(i).sec/60).toFixed(1)+' min':'Unknown'
 const status=i=>hours(i,date),pending=i=>/closed|^Check|Seasonal|Outside/i.test(status(i))
 el('base').value=base;el('date').value=date;el('party').value=party
 el('pin').innerHTML=options(ids,i=>places[i].name);el('pin').value=a
 el('undo').disabled=!prev
 let stale=Date.now()-Date.parse(data.checked)>7*86400000
 el('warning').textContent=[stale?'Hours over a week old. Recheck before visiting.':'',pending(a)||pending(b)?'Idea only • access needs review.':''].join(' ').trim()
 function card(id,i,label){
  const p=places[i],node=el(id)
  if(node.dataset.id!=i){
   node.innerHTML='<figure><img alt="'+p.name+'" src="'+i+'.jpg"><span class=tag>'+label+'</span></figure><div><h2>'+p.name+'</h2><small>'+p.kind+' · '+p.address+'</small><div></div>'+link(p.sources[0],'Visitor info')+'</div>'
   node.dataset.id=i
  }
  let h=node.querySelector(':scope > div > div')
  h.className=pending(i)?'bad':''
  h.textContent=(pending(i)||[0,1,9,15,16].includes(i)||[4,8,10].includes(i)&&date.startsWith('2026-12-24')?'':'Usual ')+status(i)
 }
 card('first',a,'01 · Keep');card('second',b,'02 · Swap')
 const switchOrder=el('reverseStops')||document.createElement('button')
 switchOrder.id='reverseStops';switchOrder.textContent='Reverse stops'
 switchOrder.onclick=()=>apply({a:b,b:a})
 if(!switchOrder.isConnected)el('pair').after(switchOrder)
 const path=road(b)?.line
 let map='↓'
 if(path){
  const xx=path.map(p=>p[0]*.75),yy=path.map(p=>-p[1])
  const scale=Math.max((Math.max(...xx)-Math.min(...xx))/95,(Math.max(...yy)-Math.min(...yy))/56)
  const points=path.map((_,i)=>[(xx[i]-Math.min(...xx))/scale+7,(yy[i]-Math.min(...yy))/scale+7])
  map='<svg viewBox="0 0 110 70" aria-label="Approximate driving route"><polyline fill="none" stroke="#a14125" stroke-width="3" points="'+points.join(' ')+'"/>'+[points[0],points.at(-1)].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="5" fill="#193d38"/>').join('')+'</svg>'
 }
 el('drive').innerHTML=!road(b)?'<small>Drive unverified</small>':map+'<b>≈ '+mins(b)+'</b><small>by car'+(path?' · '+(road(b).meters/1609).toFixed(1)+' mi':'')+'</small>'
 const days=el('days'), focused=[...days.children].indexOf(document.activeElement)
 days.replaceChildren()
 if(date>='2026-01-01'&&date<='2028-12-31')for(const shift of [-1,0,1]){
   const day=new Date(date+'T12:00:00Z')
   day.setUTCDate(day.getUTCDate()+shift)
   const iso=day.toISOString().slice(0,10),button=document.createElement('button')
   button.setAttribute('aria-pressed',shift===0)
   button.innerHTML='<b>'+day.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})+'</b>'+[a,b].map((id,index)=>{
     const h=hours(id,iso)
     return '<span><small>0'+(index+1)+' · '+places[id].name+'</small><em class="'+(/closed|Seasonal|Outside|^Check/i.test(h)?'bad':'')+'">'+h+'</em></span>'
   }).join('')
   button.onclick=()=>{if(shift)apply({date:iso})}
   days.append(button)
 }
 if(!days.children.length)days.textContent='Choose a date in 2026–2028 to compare schedules.'
 if(focused>=0)days.children[1]?.focus({preventScroll:true})
 el('swapStatus').textContent=date+' · '+places[a].name+' → '+places[b].name
 const difference=i=>{
   if(!road(i)||!road(b))return ''
   const diff=Number(((road(i).sec-road(b).sec)/60).toFixed(1))
   return '<span class=delta>'+(diff?Math.abs(diff)+' min '+(diff<0?'less':'more')+' driving':'Similar drive')+'</span>'
 }
 el('options').innerHTML=ids.filter(i=>i!==a&&i!==b).map(i=>'<button data-i="'+i+'"><img alt="" src="'+i+'.jpg"><span>'+places[i].name+'<small>'+places[i].kind+' · '+mins(i)+'</small><small class="'+(pending(i)?'bad':'')+'">'+status(i)+'</small>'+difference(i)+'</span></button>').join('')
 el('notes').innerHTML=[a,b,...ids.filter(i=>i!==a&&i!==b)].map(i=>{
  const p=places[i],cc=p.lic.startsWith('CC BY')
  const resourceLabel=u=>u.includes('/mansions-and-gardens/')?'Mansion details':u.includes('/guest-info/')?'Guest info':u.includes('/parks-rules-and-regulations')?'Park rules':'Access'
  return '<p><b>'+p.name+'</b> · '+p.note+' '+p.sources.slice(1).map(u=>link(u,resourceLabel(u))).join(' ')+'</p><small>'+link(p.photo,'Wikimedia Commons')+' · '+p.by+' · '+(cc?link('https://creativecommons.org/licenses/'+p.lic.slice(3,-4).toLowerCase()+'/'+p.lic.slice(-3)+'/',p.lic):p.lic)+' · resized and cropped</small>'
 }).join('')
 el('checked').textContent='Schedule sources checked '+data.checked.slice(0,10)+' • Weekly hours may change on holidays.'
}
document.addEventListener('error',e=>{
 if(e.target.tagName==='IMG'){
 e.target.alt='Photo unavailable'
 // A missing thumbnail should never hide access or holiday warnings.
 const figure=e.target.closest('figure')
 if(figure){
   e.target.hidden=true
   figure.classList.add('missingPhoto')
   const label=document.createElement('small')
   label.textContent='Photo unavailable'
   figure.append(label)
 }
 e.target.closest('button')?.classList.add('missingPhoto')
 }
},true)
async function start(){
 try{
 data=await (await fetch('data.json',{cache:'no-store'})).json()
 ;({groups,places}=data)
 if(!places?.length||!groups)throw Error()
 el('base').innerHTML=options(Object.keys(groups),x=>x)
 const valid=o=>o&&groups[o.base]?.includes(o.a)&&groups[o.base].includes(o.b)&&o.a!==o.b&&/^\d{4}-\d\d-\d\d$/.test(o.date)
 const saved=read()
 s=valid(saved.s)?saved.s:initial();prev=valid(saved.prev)?saved.prev:null
 el('base').onchange=e=>{const base=e.target.value,[a,b]=groups[base];apply({base,a,b})}
 el('pin').onchange=e=>{let a=+e.target.value;apply({a,b:a===s.b?s.a:s.b})}
 el('party').onchange=e=>apply({party:e.target.value})
 el('date').onchange=e=>e.target.value?apply({date:e.target.value}):draw()
 el('reset').onclick=()=>apply(initial())
 el('undo').onclick=()=>{if(prev)apply(prev)}
 el('options').onclick=e=>{
 const button=e.target.closest('button');if(!button)return
 const k=[...button.parentNode.children].indexOf(button)
 apply({b:+button.dataset.i})
 el('options').children[k]?.focus({preventScroll:true})
 }
 draw();el('loading').hidden=true;$('main').hidden=false
 }catch(e){console.error(e);el('loading').innerHTML='Guide unavailable. <button onclick="location.reload()">Retry</button>'}
}
start()
let controller,weatherKey
const towns={'Newport, RI':[41.49,-71.31],'Boston, MA':[42.36,-71.06],'Salem, MA':[42.52,-70.89],'Stockbridge, MA':[42.28,-73.31],'Worcester, MA':[42.27,-71.8]}
function refreshWeather(){
 if(weatherKey&&weatherKey!==s.base+s.date)clearWeather()
}
function clearWeather(){
 controller?.abort();controller=null;weatherKey=null
 el('forecast').textContent=''
 el('rain').textContent='Check rain & sunset'
}
el('rain').onclick=async()=>{
 if(weatherKey)return clearWeather()
 weatherKey=s.base+s.date
 el('rain').textContent='Hide weather'
 const [latitude,longitude]=towns[s.base],d=s.date
 const out=el('forecast'),task=controller=new AbortController()
 const stop=setTimeout(()=>task.abort(),8000)
 out.textContent='Checking '+s.base+'…'
 try{
 if(d<today()||Date.parse(d)-Date.parse(today())>15*86400000)throw Error()
 const params=new URLSearchParams({latitude,longitude,timezone:'America/New_York',start_date:d,end_date:d,hourly:'precipitation_probability,temperature_2m',temperature_unit:'fahrenheit',daily:'sunrise,sunset'})
 const res=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{signal:task.signal})
 if(!res.ok)throw Error()
 const {hourly:h,daily:r}=await res.json()
 const start=r.sunrise[0],end=r.sunset[0]
 const day=h.time.map((v,i)=>v>=start&&v<end?i:-1).filter(i=>i>=0)
 const rain=day.map(i=>h.precipitation_probability[i]),temp=day.map(i=>h.temperature_2m[i])
 if(!end.startsWith(d)||day.length<8||!rain.every(v=>Number.isFinite(v)&&v>=0&&v<=100)||!temp.every(Number.isFinite))throw Error()
 if(controller===task)out.innerHTML=s.base+' · Peak daytime precipitation '+Math.max(...rain)+'% · High '+Math.round(Math.max(...temp))+'°F · Sunset '+end.slice(-5)+' · '+link('https://open-meteo.com/','Open-Meteo')+' '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')
 }catch{
 if(controller===task)out.textContent='Forecast unavailable. Check a date within the next 16 days.'
 }finally{clearTimeout(stop)}
}
