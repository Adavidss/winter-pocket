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

const $=id=>document.getElementById(id), put=(id,value)=>$(id).textContent=value
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
const init={code:'gett',pin:true,visit:35,spare:46,day:today(),depart:'09:00',from:'Chambersburg',to:'York',direct:5774.4/60,first:3004.3/60,last:3440/60,a:'-77.72,39.93',b:'-76.73,39.96',c:'-77.231,39.812',mode:'example'}
let x={...init},previous,catalog,revision=0,stamp=0

function openSession(){
 const key='detour15'
 const fallback={...init}
 let raw=null,alt=key+'.recovered'
 try{
   raw=notebook.getItem(key)
   if(raw===null)return [key,fallback]
   const data=JSON.parse(raw)
   if(accept(data))return [key,data]
 }catch{}
 function accept(t){return t&&(
 ['gett','mono','anti'].includes(t.code)&&['depart','from','to','day'].every(k=>typeof t[k]==='string')&&
 t.visit>=1&&t.visit<=180&&t.spare>=0&&t.spare<=240)}
 function notice(msg){
   const p=document.createElement('p')
   p.setAttribute('role','status');p.textContent=msg
   p.style.cssText='padding:12px;margin:8px 0;background:#fff1cb;color:#442912;font:15px/1.4 system-ui'
   document.querySelector('header').after(p)
 }
 if(raw===null){notice('Storage blocked. Changes last for this visit.');return [key,fallback]}
 try{
   const alternate=notebook.getItem(alt)
   if(alternate===null){
     notice('An older save could not be read. It has been left untouched. New changes use a separate save.')
     return [alt,fallback]
   }
   const v=JSON.parse(alternate)
   if(accept(v))return [alt,v]
 }catch{}
 notice('Both saves are unreadable. Neither was replaced. Keep this tab open to retain your selection.')
 return [null,fallback]
}
const [storageAddress,restored]=openSession()
x={...init,...restored}
const names={gett:'Gettysburg',anti:'Antietam',mono:'Monocacy'}
const fields=Object.keys(init).filter(k=>!['pin','mode'].includes(k))
const seconds=v=>v?Math.round(v*600):0
const time=v=>v?v.split(':').reduce((a,b)=>a*60+Number(b),0)*600:NaN
function clock(t){
 let mins=Math.floor(t/600)
 return [Math.floor(mins/60)%24,mins%60,Math.floor(t/10)%60].map(n=>String(n).padStart(2,'0')).join(':')+(mins>=1440?' +'+Math.floor(mins/1440)+'d':'')
}
function span(v){
 let t=Math.round(Math.abs(v)/10)
 return [(t>=60?Math.floor(t/60)+'m':''),(t%60?t%60+'s':'')].join(' ').trim()||'0s'
}
function render(){
 if(storageAddress!==null)try{notebook.setItem(storageAddress,JSON.stringify(x))}catch{put('saveNotice','Changes are temporary. Save a trip card before leaving.')}
 const p=catalog?.parks?.[x.code], d=seconds(x.direct),l=seconds(x.first),r=seconds(x.last),v=x.visit*600,
 t=time(x.depart),start=t+l,finish=start+v,cost=l+r-d,left=x.spare*600-cost-v,
 valid=d>0&&Number.isFinite(t)&&x.day&&x.from.trim()&&x.to.trim()&&['direct','first','last'].every(k=>$(k).validity.valid),
 via=valid&&l>0&&r>0&&x.pin
 $('undo').disabled=!previous
 $('visit').disabled=!x.pin
 put('pin',x.pin?'Remove stop':'Pin stop')
 put('v',x.visit);put('s',x.spare)
 put('title',x.pin?names[x.code]:'Direct drive')
 put('region',x.pin?(x.code==='gett'?'Pennsylvania':'Maryland')+' • Battlefield':'No stop')
 put('windowTime',via?clock(start)+' – '+clock(finish)+' ET':x.pin?'Enter drive times below':'')
 let img=$('photo')
 if(p&&x.pin){
  img.hidden=false;if(img.getAttribute('src')!==p.pic) {img.hidden=false;img.alt=p.alt;img.src=p.pic}
  $('credit').href=p.url;put('credit',p.credit)
 }else img.hidden=true
 $('credit').hidden=!p||!x.pin
 put('empty',x.pin?'Photo unavailable':'')
 $('empty').setAttribute('aria-hidden',String(!x.pin||!img.hidden))
 $('slot').hidden=!via
 document.querySelectorAll('.track>*').forEach((e,i)=>{e.style.flexGrow=via?[l,v,r][i]:1;e.style.display=!via&&i>0?'none':''})
 put('origin',x.from);put('destination',x.to)
 put('start',isFinite(t)?clock(t):'—');put('end',via?clock(finish+r):valid&&!x.pin?clock(t+d):'—')
 put('source',x.day+' ET · '+({example:'Dec 2026 OSRM example via park area, not entrance',manual:'Your drive estimates',osrm:'Your OSRM estimate'}[x.mode]))
 put('result',!x.pin?'Direct only':!via?'Drive times needed':left<0?span(left)+' over':span(left)+' spare')
 $('result').classList.toggle('ok',!!via&&left>=0)
 $('proof').parentElement.classList.toggle('late',!!via&&left<0)
 put('proof',valid?'Direct '+clock(t+d)+' · Due '+clock(t+d+x.spare*600):'Complete the route below.')
 put('arrival',via?'Arrival via '+names[x.code]+' · '+clock(finish+r)+' ET':'')
 put('limit',via?span(cost)+(cost>=0?' extra driving':' less driving')+' · '+Math.max(0,Math.floor((left+v)/600))+' whole minutes available':'')
 const budget=Math.floor((left+v)/600)
 $('choices').hidden=!via
 if(via){
  const due=d+x.spare*600
  const options=[15,30,60,90],scale=Math.max(due,l+r+Math.max(90,x.visit)*600)
  const paths=$('paths')
  if(!paths.children.length)for(const minutes of options){
   const b=document.createElement('button')
   b.onclick=()=>{save();x.visit=minutes;$('visit').value=minutes;render()}
   paths.append(b)
  }
  options.forEach((minutes,i)=>{
   const b=paths.children[i],duration=minutes*600,delta=due-l-r-duration
   const w=t=>100*t/scale+'%'
   b.setAttribute('aria-pressed',+x.visit===minutes)
   b.innerHTML=minutes+' min <i><b style="width:'+w(l+r+duration)+'"></b><em style="left:'+w(l)+';width:'+w(duration)+'"></em><u style="left:'+w(due)+'"></u></i><span>'+span(delta)+(delta<0?' over':' spare')+'</span>'
  })
 }
 $('trim').hidden=!via||budget<1||budget>180||budget===Number(x.visit)
 put('trim','Use full time budget · '+budget+' min')
 $('trim').onclick=()=>{save();x.visit=budget;$('visit').value=budget;render();$('visit').focus({preventScroll:true})}
 let msg='Access unconfirmed · Check entrance, alerts, hours and daylight below.'
 const [open,close,rise,set]=['opens','closes','rise','set'].map(k=>time($(k).value))
 let cutoff=set-($('margin').checked?9000:0),latest=cutoff-v
 put('latest',!$('margin').checked?'':!via||!isFinite(set)?'Enter sunset and drive times to compare.':latest<0?'No daylight window':'Latest arrival '+clock(latest)+' · '+(start>latest?'Too late':'Within sunset buffer')+' (comparison only)')
 if(!x.pin)msg='Stop removed. Your drive times are saved.'
 else if(!via)msg='Add the two legs of your drive below.'
 else if(start<open||finish>close)msg='Outside opening hours'
 else if(start<rise||finish>set)msg='Outside daylight'
 else if(finish>cutoff)msg='Ends inside your 15-minute sunset buffer.'
 else if(x.mode==='example')msg='Access unconfirmed · Replace all three example times with entrance estimates below.'
 else if(x.day<today())msg='Past date · Update your drive.'
 else if($('entrance').checked&&$('clearance').checked&&[open,close,rise,set].every(Number.isFinite)&&Date.now()-stamp<900000){
  let max=Math.floor((Math.min(close,cutoff,t+d+x.spare*600-r)-start)/600)
  msg=left>=0?'Fits your checks · Stay up to '+max+' min. Recheck before leaving.':'Too long for your schedule.'
 }
 $('ticket').hidden=!via
 if(via){
   const lines=[x.from+' → '+names[x.code]+' → '+x.to,x.day+' · Eastern time',clock(t)+'  Leave '+x.from,clock(start)+'  Arrive at stop',clock(finish)+'  Depart after '+x.visit+' min',clock(finish+r)+'  Reach '+x.to,span(left)+(left<0?' over budget':' spare'),$('source').textContent,msg,'Recheck access, entrance and hours before traveling.','https://www.nps.gov/'+x.code+'/index.htm']
   put('itinerary',lines.join('\n'))
   $('exportTrip').onclick=()=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));a.download='trip-'+x.day+'.txt';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),10000)
   }
 }
 put('access',msg);put('decision',msg)
 $('rv').hidden=x.code!=='gett'
 put('address',names[x.code]+(x.code==='gett'&&p?' · Visitor center at '+p.address:' · Verify the exact vehicle entrance.'))
 for(let k of ['directions','hours','conditions'])$(k).href=p?.links[k]||'https://www.nps.gov/'+x.code+'/index.htm'
 put('fresh',catalog?'NPS metadata '+catalog.updated.slice(0,10)+(Date.now()-Date.parse(catalog.updated)>604800000?' (stale)':''):'Metadata unavailable')
}
function sync(){
 for(let k of fields)$(k).value=x[k]
 $('photo').removeAttribute('src')
 render()
}
function invalidate(){
 revision++
 put('alertResult','');put('weatherResult','');put('message','')
 for(let k of ['opens','closes','rise','set'])$(k).value=''
 $('margin').checked=false
 $('entrance').checked=$('clearance').checked=false
}
function save(){previous={...x}}
for(let k of fields){
 let change
 $(k).oninput=()=>{
  if(!change){save();change=true}
  x[k]=$(k).value
  if(['visit','spare'].includes(k)){render();return}
  invalidate()
  if(['code','to','from','a','b','c'].includes(k)){
   for(let key of ['first','last',...(['code','c'].includes(k)?[]:['direct'])])x[key]=$(key).value=''
   if(k==='code'){x.pin=true;x.c=$('c').value='';$('trip').open=true}
   if(k==='from')x.a=$('a').value=''
   if(k==='to')x.b=$('b').value=''
  }
  if(!['day','depart'].includes(k))x.mode=x.mode==='example'&&[x.direct,x.first,x.last].some(n=>typeof n==='number')?'example':'manual'
  render()
 }
 $(k).onchange=()=>change=false
}
$('undo').onclick=()=>{x=previous;previous=null;invalidate();sync()}
$('reset').onclick=()=>{save();x={...init,day:today()};invalidate();sync()}
$('pin').onclick=()=>{save();x.pin=!x.pin;invalidate();sync()}
$('checks').oninput=e=>{if(e.target.id==='clearance')stamp=Date.now();render()}
$('photo').onerror=()=>{$('photo').hidden=true;$('empty').setAttribute('aria-hidden',String(!x.pin))}
$('photo').onload=()=>{$('photo').hidden=!x.pin;$('empty').setAttribute('aria-hidden','true')}
// A weather lookup and a park alert can finish in either order. Neither
// should cancel the other, and neither may follow the user to a new stop.
const latest={alerts:0,weather:0,route:0}
for(let id of ['alerts','weather','route'])$(id).onclick=async()=>{
 const rev=revision,request=++latest[id]
 const current=()=>rev===revision&&request===latest[id]
 const where={route:'message',alerts:'alertResult',weather:'weatherResult'}[id]
 const label={route:'Drive time',alerts:'NPS alerts',weather:'Hourly forecast'}[id]
 if(id==='alerts'){$('clearance').checked=false;render()}
 put(where,label+' · Checking…')
 try{
 let res=await fetch('/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:x.code,points:[x.a,x.b,x.c]})})
 let rows=await res.json()
 if(!current())return
 if(id==='route'){
  if(rows.length!==3||!rows.every(n=>n>0))throw Error()
  save();invalidate();[x.direct,x.first,x.last]=rows.map(n=>n/60);x.mode='osrm';sync()
  put(where,' Updated. Verify snapped locations.')
 }else if(id==='alerts')put(where,label+' · '+(rows.join('\n')||'No titles returned. Verify on NPS.'))
 else put(where,label+' · '+(rows.filter(r=>r.startTime.startsWith(x.day)).map(r=>r.startTime.slice(11,16)+' '+r.shortForecast).join('\n')||'No forecast for this date.'))
 }catch{if(current())put(where,label+' · Unavailable. '+(id==='route'?'Check OSRM_URL or enter drive times.':'Check official sources.'))}
}
document.querySelectorAll('a').forEach(a=>a.target='_blank')
sync()
fetch('parks.json',{cache:'no-store'}).then(r=>r.json()).then(d=>{catalog=d;render()}).catch(()=>render())
setInterval(render,60000)
