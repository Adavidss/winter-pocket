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
const saveSlot=selectSaveSlot('sail3',v=>v&&Array.isArray(v.waters)&&v.waters.length&&Number.isInteger(v.index)&&v.waters[v.index]&&v.waters.every(w=>Array.isArray(w)&&typeof w[0]==='string'&&Number.isFinite(w[1])&&Number.isFinite(w[2]))&&Array.isArray(v.limits))
let lastRead
function storeChoice(value){
 if(!saveSlot)throw Error('No safe save slot')
 const encoded=JSON.stringify(value)
 const current=(saveSlot?localStorage.getItem(saveSlot):null)
 if(current!==lastRead&&current!==encoded){
  canStore=false
  const message=$('persistence')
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

const $=id=>document.getElementById(id), H=3600, now=()=>Date.now()/1000
const date=t=>new Date(t*1000).toUTCString().slice(5,22)
const stamp=t=>date(t).replace(/ \d{4}/,'')
const escapeText=s=>{let d=document.createElement('span');d.textContent=s;return d.innerHTML}
const matches=(r,[g,w])=>!!r&&r[0]<=w&&r[1]<=g
const delta=(a,b)=>(b-a+540)%360-180
function groups(rows,limits){
 const list=[]
 rows.forEach((r,i)=>{
   if(!matches(r,limits))return
   let last=list.at(-1)
   if(last&&last[1]===i-1)last[1]=i
   else list.push([i,i])
 })
 return list
}
const defaults={index:2,waters:[
 ['Newport · Brenton Point',41.43167,-71.37667],['Block Island Sound',41.25,-71.48],['Faxaflói · Iceland',64.21,-22.12]
],limits:[20,20],times:{}}
let state={...defaults,waters:defaults.waters.slice()}, canStore=true
const pair=x=>Array.isArray(x)&&x.length===2&&x.every(n=>Number.isFinite(n)&&n>=0&&n<=150)
function storageWarning(message){
 canStore=false
 $('persistence').textContent=message
}
try{
 const old=JSON.parse((lastRead=(saveSlot?localStorage.getItem(saveSlot):null)))
 if(old!=null){
  if(!old.waters?.length||!old.waters.every(([name,a,b])=>typeof name==='string'&&Number.isFinite(a)&&Math.abs(a)<=90&&Number.isFinite(b)&&Math.abs(b)<=180)||
   !Number.isInteger(old.index)||!old.waters[old.index]||!pair(old.limits)||old.pin&&!pair(old.pin)||
   old.times!=null&&(typeof old.times!=='object'||Array.isArray(old.times)))throw Error()
  state={...defaults,...old,times:old.times||{}}
  if(![2,3,4,6,8,12].includes(state.samples))state.samples=3
 }
}catch{storageWarning('Saved waters could not be read. Using temporary settings. Existing saves are untouched.')}
let data,rows=[],times=[],idx=0,ticket=0,historyStack=[],timer,dragStart
function save(){
 if(!canStore)return
 try{storeChoice(state)}
 catch{storageWarning('Storage unavailable. Changes only last in this tab.')}
}
const point=()=>state.waters[state.index].slice(1).join(',')
const forgetWater=document.createElement('button')
forgetWater.id='forgetWater'
forgetWater.type='button'
forgetWater.textContent='Remove this location'
forgetWater.hidden=true
$('places').after(forgetWater)
function removalState(){
 const water=state.waters[state.index]
 forgetWater.hidden=state.waters.length<=1||defaults.waters.some(w=>w[1]===water[1]&&w[2]===water[2])
 if(!forgetWater.hidden)forgetWater.setAttribute('aria-label','Remove '+water[0]+' from saved waters')
}
forgetWater.onclick=()=>{
 if(forgetWater.hidden)return
 const [name,lat,lon]=state.waters[state.index]
 if(!confirm('Remove '+name+' ('+lat+', '+lon+') from saved waters?'))return
 delete state.times[point()]
 state.waters.splice(state.index,1)
 state.index=Math.min(state.index,state.waters.length-1)
 options()
 $('water').focus()
 $('water').onchange()
}
function options(){
 $('water').replaceChildren(...state.waters.map(([name],i)=>new Option(name,i)))
 $('water').value=state.index;removalState()
}
function report(msg,warn=false){
 $('status').textContent=msg;$('status').className=warn?'warn':''
}
const expired=item=>!Number.isFinite(item?.retrieved)||now()-item.retrieved>=H||now()<item.retrieved
function authority(){
 const official={
  '64.21,-22.12':['https://www.vedur.is/vedur/sjovedur/','Icelandic Met Office'],
  '41.43167,-71.37667':['https://www.weather.gov/marine/boxmz','NWS Boston marine forecast'],
  '41.25,-71.48':['https://www.weather.gov/marine/boxmz','NWS Boston marine forecast']
 }[point()]||['https://worldweather.wmo.int/','WMO forecast directory']
 const a=document.createElement('a')
 a.target='_blank';a.rel='noopener';a.href=official[0];a.textContent=official[1]+' ↗'
 $('authority').replaceChildren(a)
}
async function refresh(force=false){
 clearTimeout(timer)
 const id=++ticket, key=point()
 authority()
 sunTrack.update()
 if(data&&(expired(data.wind)||times[0]!==Math.floor(now()/H)*H))$('view').hidden=true
 sunTrack.autoExpand()
 report('Updating forecast…')
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),23000)
 // A slow manual refresh must not extend an already visible model's lifetime.
 if(data&&!expired(data.wind)){
   const remaining=Math.min(data.wind.retrieved+H-now(),H-now()%H)
   timer=setTimeout(()=>{if(ticket===id)$('view').hidden=true},remaining*1000+1)
 }
 let failed=false
 try{
   const response=await fetch('/forecast?p='+key+(force?'&refresh=1':''),{signal:controller.signal})
   if(!response.ok)throw Error()
   const result=await response.json()
   if(ticket!==id)return
   if(result.location.join(',')!==key)throw Error()
   if(data?.wind.retrieved!==result.wind.retrieved)historyStack=[]
   data=result;failed=result.failed
 }catch{failed=true}
 finally{clearTimeout(timeout)}
 if(ticket!==id)return
 clearTimeout(timer)
 let retry=300
 if(data&&expired(data.wind)){
   $('view').hidden=true
   report('Previous forecast expired. Refresh to check for a new model run.',true)
 }else if(data){
   const start=Math.floor(now()/H)*H
   times=Array.from({length:48},(_,i)=>start+i*H)
   rows=times.map(t=>data.wind.rows[t])
   const age=now()-data.wind.retrieved
   idx=times.indexOf(state.times[key])
   if(idx<0)idx=0
   state.times[key]=times[idx];save()
   report((failed?'Update failed · ':'')+'Retrieved '+stamp(data.wind.retrieved)+' UTC · '+data.wind.km+' km grid offset',failed)
   $('view').hidden=false
   render(true)
   retry=Math.min(failed?300:H,H-age,H-now()%H)+.1
 }else report('Forecast unavailable. Refresh to try again.',true)
 sunTrack.autoExpand()
 timer=setTimeout(()=>refresh(),retry*1000)
}
$('water').onchange=()=>{
 originalTime=null
 state.index=+$('water').value;removalState();save()
 data=null;historyStack=[];$('view').hidden=true;$('scroll').scrollLeft=0
 render();refresh()
}
$('reload').onclick=()=>refresh(true)
$('add').onclick=()=>{$('newplace').hidden=!$('newplace').hidden;$('add').setAttribute('aria-expanded',!$('newplace').hidden);if(!$('newplace').hidden)$('place').focus()}
$('newplace').onsubmit=e=>{
 e.preventDefault()
 const a=+$('lat').value,b=+$('lon').value
 let i=state.waters.findIndex(w=>w[1]===a&&w[2]===b)
 if(i<0)i=state.waters.push([$('place').value.trim()||a+', '+b,a,b])-1
 state.index=i;options();$('newplace').hidden=true;$('add').setAttribute('aria-expanded','false');$('water').focus();e.target.reset();$('water').onchange()
}
function change(limits,pin=state.pin,record=true){
 if(record)historyStack.push([state.limits,state.pin])
 state.limits=limits;state.pin=pin;save();render()
}
$('plus').onclick=()=>change([Math.min(150,+(state.limits[0]+1).toFixed(1)),state.limits[1]])
$('minus').onclick=()=>change([Math.max(0,+(state.limits[0]-1).toFixed(1)),state.limits[1]])
;['limit','speed'].forEach((id,i)=>$(id).onchange=e=>{
 const v=e.target
 if(v.value&&v.validity.valid){let limits=[...state.limits];limits[i]=+v.value;change(limits)}
 else render()
})
$('slide').oninput=e=>{
 change([+e.target.value,state.limits[1]],state.pin,!dragStart);dragStart=true
}
$('slide').onchange=()=>dragStart=false
$('undo').onclick=()=>{let [l,p]=historyStack.pop();change(l,p||null,false)}
$('reset').onclick=()=>change([20,20],null)
$('pin').onclick=()=>change(state.limits,state.pin?null:[...state.limits])
$('shift').onchange=()=>{state.shift=$('shift').checked;save();render()}
function select(i){
 idx=Math.min(47,Math.max(i,0));state.times[point()]=times[idx];save();render(true)
}
$('prev').onclick=()=>select(idx-1)
$('next').onclick=()=>select(idx+1)
$('scroll').onkeydown=e=>{
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(idx+(e.key==='ArrowRight'?1:-1))}
}
$('jump').oninput=e=>select(+e.target.value)
function overview(runs){
 const available=rows.filter(Boolean).length
 const count=runs.reduce((n,[a,b])=>n+b-a+1,0)
 const longest=runs.reduce((best,r)=>!best||r[1]-r[0]>best[1]-best[0]?r:best,null)
 $('overviewTitle').textContent=count+' of '+available+' samples match'
 $('coverage').textContent='48 hours · UTC'+(available<48?' · '+(48-available)+' missing':'')
 const b=$('longest')
 b.disabled=!longest
 b.textContent=longest?'Longest run →':'No matches'
 if(longest&&longest[0]===longest[1])b.textContent='First point →'
 b.title=longest?'Jump to '+span(longest)+' UTC':'Adjust the limits'
 b.onclick=()=>{if(longest)select(longest[0])}
 $('hours').innerHTML=rows.map((r,i)=>'<i class="'+(!r?'gap':matches(r,state.limits)?'pass':'over')+(i===idx?' here':'')+'"></i>').join('')
 $('begin').textContent=stamp(times[0])
 $('end').textContent=stamp(times[47])
 $('jump').value=idx
 $('jump').setAttribute('aria-valuetext',stamp(times[idx])+' UTC · '+(!rows[idx]?'Missing':matches(rows[idx],state.limits)?'Matches':'Over limit'))
}
const W=50
$('plot').onclick=e=>select(Math.floor((e.clientX-$('plot').getBoundingClientRect().left)/W))
function chart(reveal){
 const [g]=state.limits,p=state.pin
 const top=Math.ceil(Math.max(20,g,p?.[0]||0,...rows.flatMap(r=>r?r.slice(0,2):[]))/5)*5
 const y=v=>159-117*v/top, x=i=>i*W+W/2
 let annotations=''
 let svg='<svg width="2400" height="'+(p?254:231)+'" xmlns="http://www.w3.org/2000/svg" font-family="system-ui" font-size="12" text-anchor="middle" fill="#183d5b">'
 svg+='<rect x="'+idx*W+'" y="0" width="50" height="100%" fill="#e3f2ff"/>'
 const line=(a,b,c,d,color,width=1,dash='')=>svg+='<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
 const label=(i,h,text)=>annotations+='<text paint-order="stroke" stroke="white" stroke-width="3" x="'+x(i)+'" y="'+h+'">'+text+'</text>'
 for(let n=0;n<=top;n+=10)line(0,y(n),2400,y(n),'#e0e9eb')
 rows.forEach((r,i)=>{
   const a=x(i),time=stamp(times[i])
   label(i,209,time.slice(-5));if(!i||times[i]%86400===0)label(i,225,time.slice(0,6))
   if(!r){label(i,112,'gap');return}
   const [wind,gust,dir]=r
   if(wind>=1)svg+='<path d="M0 10V-10M-5 -3L0 -10L5 -3" transform="translate('+a+' 17) rotate('+dir+')" fill="none" stroke="#124976" stroke-width="2"/>'
   else label(i,20,'light')
   line(a,y(wind),a,y(gust),'#f7cdb5',10)
   line(a,y(wind),a,159,'#377bb2',10)
   if(rows[i-1])line(a-W,y(rows[i-1][1]),a,y(gust),'#cc4d1e',2)
   svg+='<circle cx="'+a+'" cy="'+y(gust)+'" r="4" fill="#bc4218"/>'
   label(i,y(gust)-8,gust)
   ;[state.limits,p].forEach((limits,j)=>{
     if(!limits||!matches(r,limits))return
     let h=j?241:179,c=j?'#7d648f':'#123e60'
     if(matches(rows[i-1],limits))line(a-W,h,a,h,c,5)
     svg+='<circle cx="'+a+'" cy="'+h+'" r="5" fill="'+c+'"/>'
   })
 })
 if(p)line(0,y(p[0]),2400,y(p[0]),'#7d648f',2,'2 5')
 line(0,y(g),2400,y(g),'#aa3511',1.7,'8 4')
 $('tag').style.top=(y(g)-12)+'px';$('tag').textContent=g
 $('plot').style.width='2400px';$('plot').innerHTML=svg+annotations+'</svg>'
 const sc=$('scroll')
 if(reveal&&(idx*W<sc.scrollLeft||(idx+1)*W>sc.scrollLeft+sc.clientWidth))sc.scrollLeft=(idx-2)*W
}
function span([a,b]){
 return stamp(times[a])+(a===b?' · point':' – '+(stamp(times[b]).slice(0,6)===stamp(times[a]).slice(0,6)?stamp(times[b]).slice(-5):stamp(times[b])))
}
let originalTime
$('need').onchange=()=>{state.samples=+$('need').value;save();starts()}
$('returnTime').onclick=()=>{const i=times.indexOf(originalTime);originalTime=null;if(i>=0)select(i)}
function starts(){
 const n=state.samples||3
 $('need').value=n
 const focus=document.activeElement?.dataset.start
 const cells=$('grid')
 cells.replaceChildren()
 const fits=[]
 let count=0,detail
 times.forEach((t,i)=>{
  const slice=rows.slice(i,i+n)
  const complete=slice.length===n&&slice.every(Boolean)
  const ok=complete&&slice.every(r=>matches(r,state.limits))
  if(ok){count++;fits.push(i)}
  const peak=j=>Math.max(...slice.map(r=>r[j]))
  const description=complete?span([i,i+n-1])+' UTC · peak wind '+peak(0)+' / gust '+peak(1)+' kn · '+(ok?'within limits':'over limits'):stamp(t)+' UTC · incomplete'
  if(i===idx)detail=description
  const b=document.createElement('button')
  b.textContent=complete?new Date(t*1000).toISOString().slice(11,13):'–'
  if(!i||!new Date(t*1000).getUTCHours()){
   const day=document.createElement('small')
   day.textContent=stamp(t).slice(0,6)
   b.prepend(day)
  }
  b.dataset.start=i;b.className=ok?'fits':''
  b.setAttribute('aria-label',description);b.title=description
  b.setAttribute('aria-pressed',i===idx)
  b.onclick=()=>{originalTime??=times[idx];select(i)}
  cells.append(b)
  if(focus===String(i))b.focus({preventScroll:true})
 })
 $('fitCount').textContent=count+' matches · '+n+' samples'
 for(const [name,target] of [['firstFit',fits[0]],['nextFit',fits.find(i=>i>idx)]]){
  const button=$(name)
  button.disabled=target===undefined||target===idx
  button.textContent=(name==='firstFit'?'First':'Next')+(target===undefined?' · none':' · '+stamp(times[target]))
  button.onclick=()=>{if(target!==undefined){originalTime??=times[idx];select(target)}}
 }
 $('read').textContent=count+' matching starts in teal · gaps marked –. '+detail
 const back=times.indexOf(originalTime)
 $('returnTime').hidden=back<0||back===idx
 if(back>=0)$('returnTime').textContent='Return to '+stamp(originalTime)
}
function render(reveal=false){
 let [g,w]=state.limits,p=state.pin
 $('limitLabel').textContent='Gust ≤ '+g+' · wind ≤ '+w+' kn'+(p?' · pinned':'')
 $('limit').value=$('slide').value=g;$('speed').value=w
 $('undo').disabled=!historyStack.length
 $('pin').textContent=p?'Unpin':'Pin limits';$('pin').setAttribute('aria-pressed',!!p)
 $('shift').checked=!!state.shift
 if(!data||$('view').hidden)return
 if(expired(data.wind)||times[0]!==Math.floor(now()/H)*H){refresh();return}
 chart(reveal)
 const runs=groups(rows,state.limits),r=rows[idx],t=times[idx]
 overview(runs)
 starts()
 const current=runs.find(([a,b])=>a<=idx&&idx<=b)
 watch(r,t)
 $('when').textContent=stamp(t)+' UTC'
 $('nav').dataset.match=!r?'gap':current?'yes':'no'
 $('when').dataset.state=!r?'Missing':current?'Filter match':'Above filter'
 $('prev').disabled=!idx;$('next').disabled=idx===47
 let reason=!r?'Missing sample':current?span(current):[r[1]>g?'Gust above '+g+' kn':'',r[0]>w?'Wind above '+w+' kn':''].filter(Boolean).join(' · ')
 let message='<b>'+reason+'</b>'
 if(r)message+='<p>Wind '+r[0]+' kn '+(r[0]>=1?'from '+r[2]+'°':'(light)')+' · Gust '+r[1]+' kn</p>'
 if(state.shift){
   const last=rows[idx-1]
   const d=current&&idx>current[0]&&r[0]>=1&&last[0]>=1?delta(last[2],r[2]):null
   message+='<p>'+(d===null?'Needs adjacent matches with winds ≥ 1 kn.':'From previous hour '+(d>0?'+':'')+d+'°')+'</p>'
 }
 $('detail').innerHTML=message
 if(p){
   const lost=rows.map((v,i)=>matches(v,p)&&!matches(v,state.limits)?i:-1).filter(i=>i>=0)
   const gained=rows.filter(v=>!matches(v,p)&&matches(v,state.limits)).length
   $('diff').textContent='Bottom row · pinned gust '+p[0]+' / wind '+p[1]+' kn · '+gained+' added · '+lost.length+' lost'
   if(lost.length){const b=document.createElement('button');b.textContent='Why '+stamp(times[lost[0]])+'?';b.onclick=()=>select(lost[0]);$('diff').append(' ',b)}
 }else $('diff').textContent=''
 const box=$('runs'),focus=document.activeElement?.dataset?.run
 box.replaceChildren()
 if(!runs.length)box.textContent=rows.some(Boolean)?'No matching samples in 48 hours. Adjust limits.':'No hourly samples available.'
 runs.forEach(run=>{
  const b=document.createElement('button');b.textContent=span(run);b.dataset.run=run[0]
  b.setAttribute('aria-pressed',run===current)
  b.className=run===current?'active':'';b.onclick=()=>select(run[0]);box.append(b)
  if(focus===String(run[0]))b.focus({preventScroll:true})
 })
 context(t)
}
function context(t){
 const {sea,wind,obs,tide,current,urls,alerts}=data
 const alertText=urls.alerts?(alerts?.length?'NWS at retrieval · '+alerts.join(' · '):'NWS coverage or alerts unconfirmed'):''
 $('official').textContent=alertText
 const wave=!expired(sea)&&sea.rows[t]
 let info=wave?'Significant waves '+wave[0]+' m · '+wave[1]+' s · from '+wave[2]+'° · grid '+sea.km+' km away':'No verified wave sample'
 if(urls.tide){
   const event=current?.find(([time])=>time>=t)
   info+='<p>Newport 8452660 · predicted tide '+(tide?.[t]!=null?tide[t]+' m MLLW':'unavailable')+'</p><p>Observed wind '+(obs&&now()>=obs[0]&&now()-obs[0]<=H?obs[1]+' kn at '+stamp(obs[0])+' UTC':'unavailable or stale')+'</p><p>Brenton ACT2096 · next predicted current event at 7 ft depth · '+(event?stamp(event[0])+' UTC '+event[1]+' '+event[2]+' kn':'unavailable')+'</p>'
 }else info+='<p>No linked tide or current stations.</p>'
 $('sea').innerHTML=info
 $('source').innerHTML='Requested '+point()+' · wind grid '+wind.point.join(', ')+' · '+wind.km+' km away. '+(sea?'Wave grid '+sea.point.join(', ')+' · retrieved '+date(sea.retrieved)+' UTC. ':'')+'Hourly UTC · wind retrieved '+date(wind.retrieved)+' UTC · model issue '+escapeText(wind.issue||'unavailable')+'. Coastal cells may differ from local conditions. Custom points have no water verification.<p>'+Object.entries(urls).map(([k,url])=>'<a target="_blank" rel="noopener" href="'+url+'">'+k+'</a>').join(' · ')+'</p>'
}
const cardinal=dir=>'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ')[Math.round(dir/22.5)%16]
const roseFace=`
 <circle r="53" fill="#0b304b" stroke="#80c2d3" stroke-width="1.2"/>
 <circle r="31" fill="none" stroke="#527485" stroke-dasharray="2 3"/>
 ${Array.from({length:72},(_,i)=>`<path transform="rotate(${i*5})" d="M0 -52v${i%9?i%3?3:6:10}" stroke="${i%9?'#84b5c6':'#fcf9e7'}" stroke-width="${i%9?1:2}"/>`).join('')}
 <path d="M0 -41V41M-41 0H41" stroke="#527485"/>
 <g text-anchor="middle" fill="#fff8df" font-family="system-ui" font-size="13" font-weight="bold">
 <text y="-58">N</text><text x="65" y="5">E</text><text y="69">S</text><text x="-65" y="5">W</text></g>`
function watch(r,t){
 const wave=!expired(data.sea)&&data.sea.rows[t]
 const hasWind=r&&r[0]>=1
 const hasWave=wave&&wave[0]>0
 $('rose').innerHTML=roseFace+
 (hasWave?`<g transform="rotate(${wave[2]})" fill="none" stroke="#67e8dd" stroke-width="3"><path d="M-12 -52Q0 -58 12 -52M-8 -47Q0 -51 8 -47"/></g>`:'')+
 (hasWind?`<g transform="rotate(${r[2]})"><path d="M0 -44L-8 0H8Z" fill="#ffca79"/><path d="M0 -44L8 0H0Z" fill="#f69354"/><path d="M-8 0H8L0 31Z" fill="#e0f1f0"/></g>`:'')+
 '<circle r="4" fill="#0e3245" stroke="#fff9e2" stroke-width="2"/>'
 $('windBearing').textContent=hasWind?cardinal(r[2])+' · '+r[2]+'°':r?'Light wind':'No sample'
 $('windValue').textContent=r?r[0]+' kn · gust '+r[1]+' kn':'Wind unknown'
 $('seaValue').textContent=wave?'Waves '+wave[0]+' m'+(hasWave?' from '+cardinal(wave[2])+' · '+wave[2]+'°':''):'Waves unknown'
 for(const b of $('increments').children){
  const step=+b.dataset.step,next=rows[idx+step]
  b.disabled=idx+step>=48
  b.textContent='+'+step+'h · '+(next?next[0]+(next[0]>=1?' '+cardinal(next[2]):''):b.disabled?'—':'gap')
  b.setAttribute('aria-label','Forward '+step+' hours · '+(next?next[0]+' knots'+(next[0]>=1?' from '+next[2]+' degrees':''):b.disabled?'out of range':'wind missing'))
 }
}
for(const step of [1,3,6]){
 const b=document.createElement('button')
 b.dataset.step=step
 b.onclick=()=>select(idx+step)
 $('increments').append(b)
}
$('limits').open=matchMedia('(min-width:980px)').matches
function wake(){
 if(!document.hidden&&(!data||expired(data.wind)||times[0]!==Math.floor(now()/H)*H))refresh()
}
document.addEventListener('visibilitychange',wake)
window.addEventListener('pageshow',e=>{if(e.persisted)wake()})
window.addEventListener('online',()=>refresh(true))
// Independent of model weather. Approximate solar declination at noon as in the
// bird atlas. For a geometric horizon cos(hour angle) = -tan(latitude) tan(declination).
const sunTrack=(()=>{
 const track=$('sunTrack'), slider=$('sunDay'), graph=$('yearArc')
 const day=86400000, pi=Math.PI, x=i=>14+316*i/(minutes.length-1), y=n=>102-88*n/1440
 let year,first,minutes=[],today,latitude,manual=false
 function duration(i,n){
  const g=2*pi*i/n,c=Math.cos,s=Math.sin
  const decl=.006918-.399912*c(g)+.070257*s(g)-.006758*c(2*g)+.000907*s(2*g)-.002697*c(3*g)+.00148*s(3*g)
  const angle=-Math.tan(latitude*pi/180)*Math.tan(decl)
  return Math.round(1440*Math.acos(Math.max(-1,Math.min(1,angle)))/pi)
 }
 const span=m=>Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min'
 const index=(month,date)=>Math.round((Date.UTC(year,month,date)-first)/day)
 const dates=()=>[['sunJun',index(5,21)],['sunNow',today],['sunDec',index(11,21)]]
 function selectDay(i){
  slider.value=i
  const n=minutes[i],d=new Date(first+i*day).toUTCString().slice(5,16),diff=n-minutes[today]
  $('sunValue').textContent='≈ '+span(n)
  $('sunDate').textContent=d
  $('sunDelta').textContent=i===today?'Today · UTC':diff===0?'About the same as today':span(Math.abs(diff))+(diff<0?' less':' more')+' than today'
  $('sunHint').textContent=span(n)+' · '+d.slice(0,6)
  slider.setAttribute('aria-valuetext',d+' · about '+span(n)+' above the horizon')
  $('sunMark').setAttribute('transform','translate('+x(i)+' '+y(n)+')')
  $('sunStem').setAttribute('d','M'+x(i)+' 103V'+y(n))
  for(const [id,v] of dates())$(id).setAttribute('aria-pressed',i===v)
 }
 function update(){
  const d=new Date(),lat=state.waters[state.index][1]
  const current=Math.floor(+d/day)
  if(latitude===lat&&today===current-first/day)return
  const follow=!minutes.length||+slider.value===today||d.getUTCFullYear()!==year
  year=d.getUTCFullYear();first=Date.UTC(year,0,1);today=current-first/day;latitude=lat
  const count=(Date.UTC(year+1,0,1)-first)/day
  minutes=Array.from({length:count},(_,i)=>duration(i,count))
  slider.max=count-1
  $('sunLat').textContent=Math.abs(lat).toFixed(3)+'°'+(lat>0?' N':lat<0?' S':'')+' · '+year
  const points=minutes.map((m,i)=>x(i).toFixed(2)+','+y(m).toFixed(2)).join(' ')
  graph.innerHTML=`
   <defs><linearGradient id="wake" x2="0" y2="1"><stop stop-color="#58cbbf" stop-opacity=".5"/><stop offset="1" stop-color="#58cbbf" stop-opacity=".08"/></linearGradient></defs>
   <polygon points="14,102 ${points} 330,102" fill="url(#wake)"/>
   <g fill="#bcd7e4" font-family="system-ui" font-size="12">
   ${[0,12,24].map(h=>`<path d="M14 ${y(h*60)}H330" stroke="#52788c" stroke-dasharray="${h===12?'3 4':'0'}"/><text x="16" y="${y(h*60)-3}">${h} h</text>`).join('')}
   ${['Jan','Apr','Jul','Oct','Dec'].map((month,j)=>{
     const pos=x(index([0,3,6,9,11][j],1))
     return `<path d="M${pos} 102v5" stroke="#bcd7e4"/><text x="${pos}" y="122" text-anchor="middle">${month}</text>`
   }).join('')}</g>
   <polyline points="${points}" fill="none" stroke="#84e6d6" stroke-width="2.3"/>
   <path id="sunStem" stroke="#ffc878" stroke-width="1.4"/>
   <g id="sunMark"><circle r="11" fill="#fbb459" opacity=".28"/><circle r="6.4" fill="#ffca77" stroke="#ffefd4" stroke-width="1.5"/></g>`
  for(const [id,v] of dates())$(id).onclick=()=>selectDay(v)
  selectDay(follow?today:+slider.value)
 }
 for(const event of ['click','input','keydown','pointerdown'])track.addEventListener(event,()=>manual=true)
 slider.oninput=()=>selectDay(+slider.value)
 graph.onclick=e=>{
   const p=graph.createSVGPoint()
   p.x=e.clientX;p.y=e.clientY
   const u=p.matrixTransform(graph.getScreenCTM().inverse()).x
   selectDay(Math.round(Math.max(0,Math.min(1,(u-14)/316))*(minutes.length-1)))
 }
 return {update,autoExpand(){if(!manual&&!track.contains(document.activeElement))track.open=$('view').hidden}}
})()
options();render();refresh()
