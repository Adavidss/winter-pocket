'use strict'
// Keep the unreadable original intact. Read and write one scoped slot
// throughout this visit, including conflict checks and explicit removal.
function selectSaveSlot(primary,valid){
 for(let n=0;n<4;n++){
  const name=n?primary+'.recovered'+(n===1?'':n):primary
  let raw
  try{raw=localStorage.getItem(name)}catch{return primary}
  if(raw!==null){
   try{if(!valid(JSON.parse(raw)))continue}catch{continue}
  }
  if(n){
   const note=document.createElement('p')
   note.setAttribute('role','status')
   note.style.cssText='margin:0;padding:5px 12px;font-size:14px;line-height:1.3;text-align:center'
   note.textContent='Unreadable save preserved. Using a separate save.'
   document.querySelector('header').after(note)
  }
  return name
 }
 // Four damaged versions are unusual. Stop rather than overwriting one.
 return null
}
const saveSlot=selectSaveSlot('birds.v1',v=>v&&Number.isInteger(v.bird)&&typeof v.place==='string'&&Number.isInteger(v.hour))
let lastRead
function storeChoice(value){
 if(!saveSlot)throw Error('No safe save slot')
 const encoded=JSON.stringify(value)
 const current=(saveSlot?localStorage.getItem(saveSlot):null)
 if(current!==lastRead&&current!==encoded){
  canStore=false
  const message=$('storage')
  message.setAttribute('role','status')
  message.textContent='A different window updated these choices. Changes here are temporary. '
  const reload=document.createElement('button')
  reload.type='button';reload.textContent='Load newer choices'
  reload.onclick=()=>location.reload()
  message.append(reload)
  return
 }
 localStorage.setItem(saveSlot,encoded)
 lastRead=encoded
}

const $=id=>document.getElementById(id)
const ids=[9083,12727,5206,4956,6432,10094], months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const et={timeZone:'America/New_York'}
const today=()=>new Date().toLocaleDateString('sv-SE',et)
const hourNow=()=>+new Date().toLocaleTimeString('en-GB',{...et,hour:'2-digit',hourCycle:'h23'})
const stamp=t=>new Date(t*1000).toLocaleString('en-US',{...et,dateStyle:'medium',timeStyle:'short'})+' ET'
const initial=()=>({bird:9083,place:'Chapel Hill',day:today(),hour:12,month:null})
let s=initial(),historyStack=[],generation=0,data,active,drag
let canStore=true,checking=false
try{s={...s,...JSON.parse((lastRead=(saveSlot?localStorage.getItem(saveSlot):null)))}}catch{
 canStore=false;$('storage').textContent='Unable to read saved choices. Changes stay in this tab.'
}
if(!Number.isInteger(s.month)||s.month<0||s.month>11)s.month=null
if(!ids.includes(s.bird)||!Array.from($('place').options).some(o=>o.value===s.place)||!Number.isInteger(s.hour)||s.hour<0||s.hour>23)s=initial()
function save(){
  if(canStore)try{storeChoice(s)}catch{
   canStore=false;$('storage').textContent='Storage unavailable. Changes stay in this tab.'
  }
  $('undo').disabled=!historyStack.length
}
function change(patch,record=true){
  const before=s
  if(record&&Object.keys(patch).every(k=>patch[k]===s[k]))return
  if(record)historyStack.push(s)
  s={...s,...patch}
  if(before.place!==s.place||active!==s.place)load()
  else{
    if(before.bird!==s.bird||before.month!==s.month||before.held!==s.held)reports()
    light()
    save()
  }
}
$('place').onchange=e=>change({place:e.target.value})
$('undo').onclick=()=>change(historyStack.pop(),false)
$('reset').onclick=()=>change({...initial(),held:null})
$('now').onclick=()=>change({day:today(),hour:hourNow()})
$('day').onchange=e=>change({day:e.target.value})
$('hour').oninput=e=>{
  if(!drag){drag=true;historyStack.push(s)}
  change({hour:+e.target.value},false)
}
$('hour').onchange=()=>drag=false
for(const h of [0,6,12,18,23]){
  const b=document.createElement('button')
  b.textContent=h+':00'
  b.onclick=()=>change({hour:h})
  $('ticks').append(b)
}
for(const [id,step] of [['prev',-1],['next',1]])$(id).onclick=()=>change({bird:ids[(ids.indexOf(s.bird)+step+ids.length)%ids.length]})

function gallery(){
  if($('birds').children.length)return
  for(const id of ids){
    const bird=data.birds[id],b=document.createElement('button')
    b.id='b'+id
    b.innerHTML='<img alt=""><span></span>'
    b.lastChild.textContent=bird.name
    b.firstChild.onerror=()=>{b.firstChild.hidden=true;b.lastChild.textContent=bird.name+' · No photo'}
    b.firstChild.src='images/'+bird.photo+'.jpg'
    b.onclick=()=>s.bird===id?openPlate():change({bird:id})
    $('birds').append(b)
    const p=document.createElement('p')
    p.innerHTML='<a href="https://www.inaturalist.org/taxa/'+id+'"></a> · <a href="https://www.inaturalist.org/photos/'+bird.photo+'"></a> · <a href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC</a>'
    p.children[0].textContent=bird.name
    p.children[1].textContent='© '+bird.credit
    $('credits').append(p)
  }
}
function showPlate(){
 const bird=data.birds[s.bird],img=$('fullPhoto')
 $('photoError').hidden=true;img.hidden=false
 img.alt=bird.name
 img.onerror=()=>{img.hidden=true;$('photoError').hidden=false}
 img.src='images/'+bird.photo+'.jpg'
 $('plateName').textContent=bird.name
 $('plateLatin').textContent=bird.latin
 $('plateIndex').textContent='Plate '+String(ids.indexOf(s.bird)+1).padStart(2,'0')+' / 06'
 const credit=$('credits').children[ids.indexOf(s.bird)].cloneNode(true)
 for(const link of credit.children){link.target='_blank';link.rel='noopener'}
 $('creditLine').replaceChildren(credit)
}
function openPlate(){
 showPlate()
 $('plate').showModal()
}
$('expand').onclick=openPlate
$('closePlate').onclick=()=>$('plate').close()
$('plate').onkeydown=e=>{
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();$(e.key==='ArrowLeft'?'prev':'next').click()}
}
for(const name of ['prev','next'])$(name+'Plate').onclick=()=>$(name).click()
$('thisMonth').onclick=()=>change({month:Number(today().slice(5,7))-1})
function regionalCounts(m){
 $('thisMonth').hidden=m!==null
 $('atlas').hidden=m===null
 if(m===null)return
 $('atlasMonth').textContent=months[m]+' reports · choose a region'
 const counts=$('regionCounts')
 if(!counts.children.length){
   for(const place of Object.keys(data.regions)){
     const b=document.createElement('button')
     b.dataset.place=place
     b.onclick=()=>change({place})
     counts.append(b)
   }
 }
 for(const b of counts.children){
   const place=b.dataset.place,count=data.regional[place]?.value?.[s.bird]?.[m]
   b.setAttribute('aria-pressed',place===s.place)
   const stat=document.createElement('strong')
   stat.textContent=count??'—'
   b.replaceChildren(stat,place)
   b.setAttribute('aria-label',place+' · '+(count==null?'reports unavailable':count+' reports'))
 }
}
function reports(){
  gallery()
  if($('plate').open)showPlate()
  for(const id of ids)$('b'+id).setAttribute('aria-pressed',id===s.bird)
  $('position').textContent=(ids.indexOf(s.bird)+1)+' / '+ids.length
  const strip=$('birds'),selected=$('b'+s.bird)
  strip.scrollLeft=selected.offsetLeft-strip.offsetLeft-(strip.clientWidth-selected.offsetWidth)/2
  const b=data.birds[s.bird],r=data.reports,a=r?.value?.[s.bird]
  $('title').textContent=b.name
  $('scientific').textContent=b.latin+' · '+s.place
  $('records').textContent=r?.at?'iNaturalist archive · '+stamp(r.at):'No saved reports'
  const m=s.month, focus=document.activeElement?.dataset.month
  for(const id of ids){
    const card=$('b'+id),count=r?.value?.[id]?.[m]
    let badge=card.querySelector('small')
    if(m===null){badge?.remove();continue}
    if(!badge){badge=document.createElement('small');card.insertBefore(badge,card.lastChild)}
    badge.textContent=months[m]+' · '+(count??'—')
  }
  regionalCounts(m)
  $('clearMonth').hidden=m===null
  $('monthReport').textContent=m===null?'See all six birds by month':months[m]+' · '+(a?.[m]===undefined?'no data':a[m]+' reports')
  const held=ids.includes(s.held)?data.birds[s.held]:null
  $('hold').textContent=held?'Release':'Hold to compare'
  $('restoreBird').hidden=!held||s.held===s.bird
  $('hold').onclick=()=>change({held:held?null:s.bird})
  $('restoreBird').onclick=()=>change({bird:s.held,held:null})
  $('reference').replaceChildren()
  if(held){
   const img=$('b'+s.held).firstChild.cloneNode()
   img.onerror=()=>img.hidden=true
   $('reference').append(img,held.name+' · '+(s.held===s.bird?'Pick another portrait':r?.value?.[s.held]?.length===12?'orange bars':'no comparison data'))
  }
  $('peakMonth').hidden=true
  $('chart').replaceChildren()
  if(a?.length!==12){$('summary').textContent='Monthly reports unavailable';return}
  const compare=s.held&&s.held!==s.bird?r.value[s.held]:null
  const paired=compare?.length===12
  if(paired&&m!==null)$('monthReport').textContent+= ' · '+compare[m]+' held'

  const peak=Math.max(...a)
  if(peak){
   const i=a.indexOf(peak)
   $('peakMonth').hidden=false
   $('peakMonth').textContent='Peak · '+months[i]+' · '+peak
   $('peakMonth').setAttribute('aria-label','Show '+months[i]+', first peak month for '+b.name+', '+peak+' reports')
   $('peakMonth').setAttribute('aria-pressed',m===i)
   $('peakMonth').onclick=()=>change({month:m===i?null:i})
  }
  $('summary').textContent=peak?a.reduce((x,y)=>x+y,0).toLocaleString('en-US')+' reports · Most in '+months.filter((_,i)=>a[i]===peak).join(', '):'No reports in this period'
  const scale=Math.max(peak,paired?Math.max(...compare):0,1)
  $('chart').innerHTML='<svg viewBox="0 0 384 145" role="img" aria-label="'+a.map((v,i)=>months[i]+' '+v).join(', ')+'">'+a.map((n,i)=>{
    const y=118-94*n/scale
    return `<g transform="translate(${16+i*32},0)" font-size="13" fill="#183832" text-anchor="middle">${paired?'<rect x="1" width="10" rx="3" y="'+(118-94*compare[i]/scale)+'" height="'+94*compare[i]/scale+'" fill="#c87037"/>':''}<rect x="-11" width="${paired?10:22}" rx="4" y="${y}" height="${118-y}" fill="${!paired&&n===peak?'#ab552b':'#317464'}"/><text y="${paired?Math.min(y,118-94*compare[i]/scale)-6:y-6}">${n}</text><text y="138">${months[i]}</text></g>`
  }).join('')+'</svg>'
  const targets=document.createElement('div')
  targets.className='targets'
  a.forEach((count,i)=>{
    const button=document.createElement('button')
    button.dataset.month=i
    button.setAttribute('aria-label',months[i]+' · '+count+' reports'+(paired?' versus '+compare[i]+' held':''))
    button.setAttribute('aria-pressed',m===i)
    button.onclick=()=>{button.focus({preventScroll:true});change({month:m===i?null:i})}
    button.onkeydown=e=>{
      if(['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault()
        const next=(i+(e.key==='ArrowRight'?1:11))%12
        targets.children[next].focus()
        change({month:next})
      }
    }
    targets.append(button)
  })
  $('chart').append(targets)
  if(focus!==undefined)targets.children[focus].focus({preventScroll:true})
}
$('clearMonth').onclick=()=>{const i=s.month;change({month:null});$('chart').querySelectorAll('button')[i]?.focus({preventScroll:true})}
$('light').onclick=e=>{
  const box=$('light').getBoundingClientRect()
  const hour=Math.max(0,Math.min(23,Math.round((e.clientX-box.left)*23/box.width)))
  if(s.hour!==hour)change({hour})
}
const expired=(r,t)=>!r?.at||Date.now()/1000-r.at>=t||Date.now()/1000<r.at
let anglesFor,cachedAngles
function angles(){
  const key=s.place+'|'+s.day
  if(key===anglesFor)return cachedAngles
  anglesFor=key
  const [lat,lon]=data.regions[s.place],d=Date.parse(s.day),rad=Math.PI/180
  const n=1+(d-Date.UTC(+s.day.slice(0,4),0,1))/86400000
  return cachedAngles=Array.from({length:24},(_,h)=>{
    const utc=new Date(d+(h+4)*3600000)
    const localHour=time=>+time.toLocaleTimeString('en-GB',{...et,hour:'2-digit',hourCycle:'h23'})
    // Eastern clocks can skip 02:00 or repeat 01:00. Prefer the first occurrence.
    const offset=localHour(utc)===h?-4:localHour(new Date(+utc+3600000))===h?-5:null
    if(offset===null)return null
    const year=+s.day.slice(0,4),days=(Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/86400000
    const g=2*Math.PI/days*(n-1+(h-12)/24),c=Math.cos,t=Math.sin
    const eq=229.18*(.000075+.001868*c(g)-.032077*t(g)-.014615*c(2*g)-.040849*t(2*g))
    const dec=.006918-.399912*c(g)+.070257*t(g)-.006758*c(2*g)+.000907*t(2*g)-.002697*c(3*g)+.00148*t(3*g)
    return Math.asin(t(lat*rad)*t(dec)+c(lat*rad)*c(dec)*c(rad*(15*(h-offset-12)+lon+eq/4)))/rad
  })
}
function light(){
  const w=data.weather,fresh=!expired(w,3600)
  clearTimeout(light.expiry)
  if(fresh)light.expiry=setTimeout(()=>{
    if(!document.hidden&&active===s.place&&!checking){light();load()}
  },Math.max(1,(w.at+3600)*1000-Date.now()))
  // The light curve is available for all three days even without forecast data.
  const days=Array.from({length:3},(_,i)=>new Date(Date.parse(today())+86400000*i).toISOString().slice(0,10))
  $('day').disabled=days.length===1
  if(!days.includes(s.day))s.day=days[0]
  $('day').replaceChildren(...days.map(day=>new Option(new Date(day+'T12:00Z').toLocaleDateString('en-US',{...et,month:'short',day:'numeric'})+(day===today()?' · Today':''),day,false,day===s.day)))
  const forecast=fresh&&w.value?.[s.day],h=s.hour,clock=String(h).padStart(2,'0')+':00'
  const a=angles(),skipped=a[h]===null,lit=!skipped&&(forecast?clock>=forecast.rise&&clock<forecast.set:a[h]>=-.833)
  $('hour').value=h
  $('hour').setAttribute('aria-valuetext',clock+' Eastern'+(skipped?' · skipped hour':''))
  $('sun').textContent=clock+' · '+(skipped?'Clock change':lit?'Daylight':'Sun down')
  $('sky').classList.toggle('night',!lit)
  const cloud=forecast?forecast.cloud[h]:null
  $('cloud').textContent=skipped?'This local hour is skipped. Choose another hour.':'Sun elevation ≈ '+Math.round(a[h])+'° · '+(cloud==null?'Clouds unknown':cloud+'% cloud cover')
  $('forecast').textContent=checking?'Checking clouds · estimated sun shown':(forecast?'Open-Meteo · ':w?.at?'Forecast expired or unavailable · Last update ':'Forecast unavailable · Calculated sun only')+(w?.at?stamp(w.at):'')
  $('edges').textContent=forecast?'Sunrise '+forecast.rise+'   ·   Sunset '+forecast.set:'Estimated sun position · Local calculation'
  const daylight=a.map((angle,h)=>h).filter(h=>{
    const stamp=String(h).padStart(2,'0')+':00'
    return a[h]!==null&&(forecast?stamp>=forecast.rise&&stamp<forecast.set:a[h]>=-.833)
  })
  for(const [name,i,label] of [['morning',daylight[0],'First'],['evening',daylight.at(-1),'Last']]){
   const button=$(name)
   button.hidden=i===undefined
   button.setAttribute('aria-pressed',i===h)
   button.textContent=label+' lit hour · '+String(i).padStart(2,'0')+':00'
   button.setAttribute('aria-label',label+' hourly point in daylight, '+i+':00 Eastern')
   button.onclick=()=>change({hour:i})
  }
  const points=a.map((v,i)=>v===null?null:[i*16,75-v*.79])
  $('light').innerHTML=`<svg viewBox="0 0 368 151" role="img" aria-label="Estimated solar elevation throughout the day. Horizontal line marks the horizon."><defs><linearGradient id="sunWash" x2="0" y2="1"><stop stop-color="#ef952b" stop-opacity=".36"/><stop offset="1" stop-color="#ef952b" stop-opacity=".03"/></linearGradient><clipPath id="above"><rect width="368" height="75"/></clipPath></defs><polygon points="0,75 ${points.filter(Boolean).join(' ')} 368,75" fill="url(#sunWash)" clip-path="url(#above)"/><text x="0" y="68" fill="#594c3f" font-size="11">Horizon</text><path d="M0 75H368" stroke="#646660" stroke-dasharray="4 4"/><polyline points="${points.filter(Boolean).join(' ')}" stroke="#6b5844" stroke-width="2" fill="none"/><path d="M${h*16} 0V150" stroke="#914520"/><circle visibility="${skipped?'hidden':'visible'}" cx="${h*16}" cy="${points[h]?.[1]??0}" r="10" fill="${lit?'#ffb539':'#354566'}" stroke="#fff" stroke-width="3"/></svg>`
  for(const [i,b] of Array.from($('ticks').children).entries())b.setAttribute('aria-current',[0,6,12,18,23][i]===h)
}
async function load(){
  const id=++generation,place=s.place,key=encodeURIComponent(place)
  $('place').value=place
  $('view').hidden=active!==place&&!data?.regional[place]
  $('error').textContent=active===place?'':'Loading regional records…'
  $('retry').textContent='Checking…'
  checking=true
  try{
    if(!data||!data.regional[place]||!data.regional[place].value[s.bird]){
      const next=await (await fetch('/region?place='+key)).json()
      if(id!==generation)return
      data=next
    }
    if(id!==generation)return
    if(active!==place)data.weather=null
    data.reports=data.regional[place]
    active=place
    $('view').hidden=false
    $('error').textContent=''
    reports();light();save()
    try {
      const weather=await (await fetch('/weather?place='+key)).json()
      if(id===generation)data.weather=weather
    }catch{if(id===generation)data.weather=null}
  }catch{
    if(id!==generation)return
    $('error').innerHTML='Portrait records unavailable. <button>Retry</button>'
    $('error').lastChild.onclick=load
  }finally{
    if(id===generation){
      checking=false
      if(active===place&&data)light()
      $('retry').textContent='Check updates'
    }
  }
}
$('retry').onclick=load
window.addEventListener('online',load)
function checkAge(){
  if(!data||s.place!==active)return
  if(!checking&&(expired(data.weather,3600)||$('day').options[0]?.value!==today())){
    light()
    if(!document.hidden)load()
  }
}
setInterval(checkAge,180000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(data&&active===s.place)light();checkAge()}})
load()
