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

const $=id=>document.getElementById(id), data=window.snapshot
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
function init(){
 const {coords,shops,lines}=data
 $('count').textContent=shops.length
 if(!data.shops.length||Object.keys(data.lines).length!==data.shops.length*(data.shops.length+1))throw Error("Incomplete snapshot")
 const escapeLabel=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
 const all=Object.values(lines).flat()
 const xs=all.map(p=>p[0]),ys=all.map(p=>p[1])
 const left=Math.min(...xs),rightEdge=Math.max(...xs),low=Math.min(...ys),high=Math.max(...ys)
 const scale=Math.min(340/(rightEdge-left)/.81,205/(high-low))
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
 const defaults={day:today,start:600,end:720,parking:5,dwell:25,pins:[],skip:[]}
 function read(k,d){try{return readLocal('loop2'+k,notebook.getItem)||d}catch{return d}}
 const pendingWrites=new Set()
 function save(k,v){
   if(k==='view'&&storageAddress===null)return
   try{
     notebook.setItem(k==='view'?storageAddress:saveAddress('loop2'+k),JSON.stringify(v))
     pendingWrites.delete(k)
   }catch{pendingWrites.add(k)}
   const note=pendingWrites.size?'Some changes are temporary. Copy your route and notes before leaving.':''
   if($('saveStatus').textContent!==note)$('saveStatus').textContent=note
 }

function openSession(){
 const key='loop2view'
 const fallback=defaults
 let raw=null,alt=key+'.recovered'
 try{
   raw=notebook.getItem(key)
   if(raw===null)return [key,fallback]
   const data=JSON.parse(raw)
   if(accept(data))return [key,data]
 }catch{}
 function accept(t){return t&&(typeof t.day==='string'&&['start','end','parking','dwell'].every(k=>Number.isFinite(t[k]))&&Array.isArray(t.pins)&&Array.isArray(t.skip))}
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
 let state=restored,journal=read('notes',{}),checks=read('verified',{}),history=[],drag
 const time=t=>[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':')
 function edit(change){
   history.push(state)
   state={...state,...change}
   render()
 }
 $('reset').onclick=()=>edit(defaults)
 $('undo').onclick=()=>{state=history.pop();render()}
 $('parking').innerHTML=[0,3,5,10,15,20].map(n=>'<option value="'+n+'">'+n+' min</option>').join('')
 for(const id of ['start','end','day','parking']){
   $(id).onchange=e=>{
     const v=e.target.value
     if(!v)return render()
     edit({...(id==='day'?{skip:[]}:{}),[id]:id==='day'?v:id==='parking'?+v:+v.slice(0,2)*60 + +v.slice(3,5)})
   }
 }
 $('dwell').oninput=e=>{
   if(!drag){drag=true;history.push(state)}
   state={...state,dwell:+e.target.value};render()
 }
 $('dwell').onchange=()=>drag=false
 $('dates').textContent='Overture release '+data.release+' · retail hours checked '+data.date+' · OSRM roads '+data.routeDate+'.'
 shops.forEach(({id,name,full,addr,url},i)=>{
   const el=document.createElement('article')
   el.innerHTML='<div class=row><i></i><div><b></b><small></small></div><button></button></div><details><summary>Hours, entrance & finds</summary><p></p><div class=actions><a target=_blank rel=noopener>Check store hours ↗</a><a target=_blank rel=noopener>Inspect location ↗</a></div><label><input type=checkbox>Retail hours and entrance confirmed <span></span></label><br><label><input type=checkbox>Visited</label><br><label><input type=checkbox>Skip this shop on this date</label><textarea rows=2 placeholder="What did you find?"></textarea></details>'
   $('list').append(el)
   const q=s=>el.querySelector(s)
   q('b').textContent=name
   q('p').textContent=full+' · '+addr+', Raleigh'
   q('a').href=url
   const [x,y]=coords[i+1]
   q('a+a').href='https://www.openstreetmap.org/?mlat='+y+'&mlon='+x+'#map=19/'+y+'/'+x
   const [verified,visited,closed]=el.querySelectorAll('input')
   closed.onchange=()=>edit({skip:closed.checked?[...(state.skip||[]),id]:(state.skip||[]).filter(x=>x!==id)})
   const note=journal[id]??={}
   visited.checked=!!note.visited
   visited.onchange=()=>{note.visited=visited.checked;save('notes',journal);render()}
   q('textarea').value=note.text||''
   q('textarea').ariaLabel=name+' finds'
   q('textarea').oninput=e=>{note.text=e.target.value;save('notes',journal)}
   verified.onchange=()=>{checks[key(id)]=verified.checked;save('verified',checks);render()}
   q('button').onclick=()=>{
     if(state.pins.includes(id))edit({pins:state.pins.filter(p=>p!==id)})
     else edit({pins:[...state.pins,id],skip:(state.skip||[]).filter(p=>p!==id)})
     if($('result').getBoundingClientRect().top<0)$('result').scrollIntoView({block:'center'})
   }
 })
 function key(id){return [data.release,data.date,state.day,id].join('/')}
 function render(){
   save('view',state)
   $('undo').disabled=!history.length
   for(const id of ['day','parking','dwell'])$(id).value=state[id]
   for(const id of ['start','end'])$(id).value=time(state[id])
   $('mins').textContent=state.dwell+' min / shop'
   const {best,extra,windows}=plan(data,state,Object.fromEntries(shops.map(s=>[s.id,journal[s.id].visited])))
   const visited=Object.fromEntries(shops.map(s=>[s.id,journal[s.id].visited]))
   const schedule=$('schedule')||document.createElement('details')
   schedule.id='schedule';$('details').after(schedule)
   schedule.replaceChildren()
   schedule.hidden=!best
   if(best){
    const summary=document.createElement('summary')
    summary.textContent='Take the itinerary with you';schedule.append(summary)
    const text=[state.day+' · Raleigh ET','Leave '+time(state.start),...best.order.map((o,n)=>time(Math.ceil(o.browse/60))+' · '+shops[o.i].name+' · '+shops[o.i].addr), 'Home '+time(best.finish)+' · '+state.dwell+' min per shop','Preview only. Confirm opening times and entrances.'].join('\n')
    const trip=document.createElement('p');trip.textContent=text
    const copy=document.createElement('button');copy.textContent='Copy route'
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(text);copy.textContent='Route copied'}catch{const r=document.createRange();r.selectNodeContents(trip);getSelection().removeAllRanges();getSelection().addRange(r);copy.textContent='Select Copy to keep this route'}}
    schedule.append(trip,copy)
   }
   const pace=$('pace'),focused=[...pace.children].indexOf(document.activeElement)
   pace.replaceChildren()
   for(const dwell of [state.dwell-5,state.dwell,state.dwell+5].filter(x=>x>=5&&x<=90)){
     const trip=plan(data,{...state,dwell},visited).best
     const button=document.createElement('button')
     button.setAttribute('aria-pressed',state.dwell===dwell)
     button.innerHTML='<b>'+dwell+' min each</b><span>'+(trip?trip.order.map(o=>escapeLabel(shops[o.i].name)).join(' → '):'No loop')+'</span>'+(trip?'Home '+time(trip.finish)+(trip.finish>state.end?' · late':''):'')
     button.onclick=()=>{if(dwell!==state.dwell)edit({dwell})}
     pace.append(button)
   }
   pace.children[focused]?.focus({preventScroll:true})
   const order=best?.order||[], pos=i=>order.findIndex(o=>o.i===i)+1
   const late=best?best.finish-state.end:0
   const stale=[data.date,data.routeDate].some(d=>Date.parse(today)-Date.parse(d)>30*86400000)
   const ready=order.length && order.every(o=>checks[key(shops[o.i].id)])&&!stale&&state.day>=today&&late<=0
   $('result').textContent=!best?'No loop fits':late>0?'No fit · '+late+' min late':order.length+' stop'+(order.length===1?'':'s')+' · '+(-late)+' min spare'
   $('status').textContent=best?(ready?'Checked':'Preview')+' · '+Math.ceil(best.drive/60)+' min driving':'Check pins, skips and closing times'
   $('result').className=late>0?'late':''
   const tick=(n,t)=>'<span><i class="'+(typeof n==='string'?'home':'')+'">'+n+'</i>'+time(t)+'</span>'
   $('ribbon').innerHTML=tick('Go',state.start)+order.map((o,i)=>tick(i+1,Math.ceil(o.browse/60))).join('')+tick('⌂',best?.finish??state.start)
   order.forEach(({i},k)=>{
     const stop=$('ribbon').children[k+1], jump=document.createElement('button')
     jump.append(...stop.childNodes)
     const shop=document.createElement('strong')
     shop.textContent=shops[i].name
     jump.append(shop)
     jump.title='Hours and finds at '+shops[i].name
     jump.setAttribute('aria-label',shops[i].name+' at '+time(Math.ceil(order[k].browse/60))+'. Show hours and finds')
     jump.onclick=()=>{
       const d=$('list').children[i].querySelector('details')
       d.open=true
       d.querySelector('summary').focus({preventScroll:true})
       d.parentElement.scrollIntoView({block:'center'})
     }
     stop.append(jump)
   })
   $('details').textContent=best?'Tap a numbered time for shop details · Home '+time(best.finish)+' · '+state.parking+' min to park per shop'+(order.some(o=>o.wait)?' · Wait '+Math.ceil(order.reduce((s,o)=>s+o.wait,0)/60)+' min for opening':''):'No eligible visits with these hours. Staying home.'
   $('notice').textContent=(stale?'Snapshot over 30 days old. ': '')+(state.day<today?'Past date. ':'')+(ready?'Checked for '+state.day+'.':'Preview only. Confirm retail hours and entrances for '+state.day+' below each shop.')
   shops.forEach(({id,name,addr},i)=>{
     const el=$('list').children[i],q=s=>el.querySelector(s)
     q('i').textContent=pos(i)||'–'
     el.classList.toggle('onRoute',!!pos(i))
     q('i').style.background=pos(i)?'':'#69746d'
     const [open,close]=windows[i]
     const skipped=state.skip?.includes(id)
     el.querySelectorAll('input')[2].checked=!!skipped
     const pinned=state.pins.includes(id)
     const skippedLabel=pinned?'Skipped · pin paused for this date':'Skipped'
     q('small').textContent=addr+' · '+(skipped?skippedLabel:close?time(open)+'–'+time(close):'Closed')+(pos(i)?' · Browse '+time(Math.ceil(order[pos(i)-1].browse/60)):'')+(journal[id].visited?' · Visited':'')
     q('button').textContent=pinned?'✓ Pinned':'+ Pin'
     q('button').ariaLabel=(pinned?'Unpin ':skipped?'Include and pin ':'Pin ')+name
     q('button').setAttribute('aria-pressed',pinned)
     q('input').checked=!!checks[key(id)]
     q('span').textContent='for '+state.day
   })
   const xy=([x,y])=>shops.length>4?[Math.round(200+(x-(left+rightEdge)/2)*scale*.81),Math.round(124-(y-(high+low)/2)*scale)]:[Math.round(200+(x+78.625)*1930),Math.round(124-(y-35.805)*2190)]
   const path=k=>'<polyline points="'+lines[k].map(xy).join(' ')+'"/>'
   const seq=[0,...order.map(o=>o.i+1),0]
   $('map').innerHTML='<svg role="img" aria-label="Raleigh route. '+order.map(o=>escapeLabel(shops[o.i].name)).join(', ')+'" viewBox="0 0 400 248"><g fill="none" stroke-linejoin="round" stroke="#b2c3b2" stroke-width="2">'+Object.keys(lines).map(path).join('')+'</g><g fill="none" stroke="#ba431b" stroke-width="4" stroke-linejoin="round">'+(best?seq.slice(1).map((v,i)=>path(String(seq[i])+v)).join(''):'')+'</g>'+coords.map((p,i)=>{
     const [x,y]=xy(p),n=pos(i-1),right=[0,3,4].includes(i)
     return '<g transform="translate('+x+' '+y+')" font-size="16" font-weight="bold"><circle r="14" stroke="#fffdf5" stroke-width="2" fill="'+(!i?'#194940':n?'#ba431b':'#69746d')+'"/><text text-anchor="middle" fill="white" y="5">'+(!i?'⌂':n||'–')+'</text><text fill="#183c35" stroke="#e2e8d9" paint-order="stroke" stroke-width="4" x="'+(right?19:-19)+'" y="6" text-anchor="'+(right?'start':'end')+'">'+(shops.length>4?'':i?escapeLabel(shops[i-1].name):'Raleigh')+'</text></g>'
   }).join('')+'</svg>'
   $('more').replaceChildren()
   if(extra&&ready&&!location.search.includes('simple')){
     const added=extra.order.find(o=>!pos(o.i)),shop=shops[added.i]
     const b=document.createElement('button')
     b.textContent=checks[key(shop.id)]?'Keep these + '+shop.name+' · extend '+(extra.finish-state.end)+' min':'Confirm '+shop.name+' to compare one more stop'
     b.onclick=()=>{
       if(!checks[key(shop.id)]){const d=$('list').children[added.i].querySelector('details');d.open=true;d.querySelector('a').focus();return}
       edit({end:extra.finish,pins:extra.order.map(o=>shops[o.i].id)})
       $('undo').focus()
     }
     $('more').append(b)
   }
 }
 render()
}
try{init()}catch(e){$('error').hidden=false;console.error(e)}
