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

const $=id=>document.getElementById(id),dialog=document.querySelector('dialog')
const systems=[
 ['All'],['Air bags',184,49,/AIR BAG/],['Steering',139,64,/STEERING/],
 ['Power train',125,111,/POWER TRAIN/],['Engine',79,63,/ENGINE|FUEL|COOLING/],
 ['Electrical',31,105,/ELECTRIC|LIGHT/],['Brakes +',322,113,/BRAKE|SUSPENSION|WHEEL|TIRE/],
 ['Other',267,47,/.*/]]
const group=s=>systems.findIndex(t=>t[3]?.test(s))
const initial={make:'Acura',model:'RDX',a:'2012',b:'2013',part:1}
function isPair(v){return typeof v?.make==='string'&&typeof v.model==='string'&&v.a&&v.b&&systems[v.part]}
// Keep older installations intact. Never adopt another tool's shared-origin data.
const prefix='winter.v2.used-car-detective.'
function storageNote(){
 if(document.getElementById('noStore'))return
 const note=document.createElement('p')
 note.id='noStore';note.role='status'
 note.textContent='Could not save on this device. Changes may last only for this visit.'
 note.style='background:#fff1ca;color:#42270f;padding:12px;margin:6px 0;font:15px/1.4 system-ui'
 document.querySelector('header').after(note)
}
// Keep an unreadable save intact. Edits use a separate slot with the same cross-tab checks.
const recoveryKeys=new Map()
function saveAddress(key){
 const id=recoveryKeys.get(key)
 if(id===false)throw Error('Recovery unavailable')
 return id||key
}
function readLocal(key,get,legacy){
 const raw=get(key)
 if(raw===null)return JSON.parse(legacy())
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
function restoreItem(k,d){
 try{
  const v=readLocal(prefix+k,notebook.getItem,()=>notebook.getItem(k))
  if(v==null)return d
  const valid=k==='state'?isPair(v):k==='watch'?isPair(v.state)&&Array.isArray(v.ids):
  Array.isArray(v)&&v.every(p=>typeof p?.text==='string'&&typeof p.key==='string'&&systems[p.part])
  return valid?v:d
 }catch{storageNote();return d}
}
function recordItem(k,v){
 try{notebook.setItem(saveAddress(prefix+k),JSON.stringify(v));return true}
 catch{storageNote();return false}
}
const get=restoreItem,save=recordItem
let compareIds=false,reportsFirst=false
// Read the current pair even when a watch opens first. That records its
// original value before the initial render can write to this slot.
const lastPair=get('state')
let watched=get('watch'),state=watched?.state||lastPair||initial,pins=get('pins')||[],historyList=[],epoch=0,data=[],pending=false
const key=s=>JSON.stringify([s.make.toUpperCase(),s.model.toUpperCase(),s.a,s.b])
const active=()=>watched&&key(state)===key(watched.state)
function el(parent,tag,text,cls='',fn){
 const n=document.createElement(tag);n.textContent=text;n.className=cls
 if(fn)n.onclick=fn
 parent.append(n);return n
}
function btn(p,t,f,c=''){return el(p,'button',t,c,f)}
function link(p,t,url){const n=el(p,'a',t);n.href=url;n.target='_blank';n.rel='noopener'}
function openSheet(title){
 $('body').replaceChildren();el($('body'),'h2',title);dialog.showModal();dialog.scrollTop=0
}
$('close').onclick=()=>dialog.close()
function question(){
 openSheet('Inspection question')
 const field=el($('body'),'textarea','');field.rows=4;field.setAttribute('aria-label','Question')
 field.value='Can you show repair records for '+(state.part?systems[state.part][0].toLowerCase():'all systems')+' on this car?'
 btn($('body'),'Pin to comparison',()=>{
 if(!field.value.trim())return
 if(!pins.some(q=>q.key===key(state)&&q.text===field.value.trim()&&q.part===state.part))pins.push({key:key(state),text:field.value.trim(),part:state.part});save('pins',pins);showPins();dialog.close()
 },'primary')
 field.focus()
}
$('pin').onclick=question
function showPins(){
 const p=$('pinArea');p.replaceChildren()
 const mine=pins.filter(q=>q.key===key(state))
 if(!mine.length)return
 const status=el(p,'h3','')
 function count(){status.textContent=mine.filter(q=>q.done).length+' of '+mine.length+' questions answered'}
 count()
 btn(p,'Save inspection list',()=>{
   const lines=[state.make+' '+state.model+' · '+state.a+' / '+state.b,...mine.map(q=>(q.done?'[x] ':'[ ] ')+systems[q.part][0]+' · '+q.text)]
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));a.download='inspection.txt';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),10000)
 })
 pins.forEach((item,i)=>{
 if(item.key!==key(state))return
 const label=el(p,'label','','question'),box=el(label,'input','')
 box.type='checkbox';box.checked=!!item.done
 box.onchange=()=>{item.done=box.checked;save('pins',pins);count()}
 el(label,'span',systems[item.part][0]+' · '+item.text)
 btn(p,'Remove question',()=>{pins.splice(i,1);save('pins',pins);showPins()})
 })
}
function detail(d,r,c){
 openSheet(d.year+' · '+r.id)
 const p=$('body')
 el(p,'p',(c?'Official recall campaign':'Owner report · unverified')+' · '+r.date)
 el(p,'strong',r.parts.join(' / '))
 el(p,'p',r.summary)
 if(c)for(const [field,name] of [['risk','Consequence'],['remedy','Remedy'],['notes','Notes']]){
 el(p,'strong',name);el(p,'p',r[field]||'Not supplied')
 }
 el(p,'p','First seen locally '+date(r.first))
 link(p,'NHTSA source records ↗',d[c?'recallsUrl':'complaintsUrl'])
 el(p,'p','');link(p,'Verify a specific VIN ↗','https://www.nhtsa.gov/recalls')
}
function select(i){
 if(state.part===i)return
 historyList.push(state);state={...state,part:i}
 if(active()){watched.state=state;save('watch',watched)}
 render()
}
systems.forEach(([name,x,y],i)=>{
 btn($('controls'),(i?i+' ':'')+name,()=>select(i))
 if(!i)return
 const g=document.createElementNS('http://www.w3.org/2000/svg','g')
 g.setAttribute('transform','translate('+x+' '+y+')')
 g.setAttribute('role','button');g.setAttribute('aria-label',name);g.setAttribute('tabindex',0);g.setAttribute('class','point')
 g.innerHTML='<circle r="18"/><text y="6">'+i+'</text>'
 g.onclick=()=>select(i);g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();select(i)}}
 $('targets').append(g)
})
const date=t=>new Date(t*1000).toISOString().slice(0,10)
function render(){
 save('state',state)
 $('undo').disabled=!historyList.length
 $('watch').textContent=active()?'✓ Watching':watched?'Saved pair':'Watch pair'
 $('watch').disabled=!watched&&(pending||data.some(d=>!d.time))
 $('refresh').disabled=pending
 $('car').textContent=state.make.toUpperCase()+' '+state.model.toUpperCase()+' · '+state.a+' / '+state.b
 $('part').textContent=systems[state.part][0]
 for(const [i,n] of [...$('controls').children].entries())n.setAttribute('aria-pressed',i===state.part)
 for(const [i,n] of [...$('targets').children].entries())n.setAttribute('aria-pressed',i+1===state.part)
 showPins()
 $('columns').replaceChildren();$('extra').replaceChildren()
 $('status').textContent=pending?'Checking NHTSA…':active()?'Watching · checks when opened.':''
 if(active()&&!pending){
 const changes=data.flatMap(d=>['recalls','complaints'].flatMap(k=>(d[k]||[]).filter(r=>isNew(d,k,r)).map(r=>[d,r,k])))
 if(changes.length){
 btn($('status'),changes.length+' new · review',()=>{
 openSheet('Since saved')
 for(const [d,r,k] of changes)el($('body'),'p',d.year+' · '+k+' · '+r.id+' · '+r.component)
 btn($('body'),'Mark reviewed',()=>{baseline();dialog.close()})
 })
 }}
 const available=data.length===2&&data.every(d=>d.time&&!d.error)&&!pending
 $('countKey').textContent=available?(reportsFirst?'Owner reports':'Recall campaigns')+' · '+state.a+' / '+state.b:''
 for(const b of $('controls').children)b.querySelector('small')?.remove()
 const table=$('matrix')
 table.replaceChildren()
 if(!available)table.textContent=pending?'Loading both years…':'Both years needed for this view.'
 else{
  const mode=btn(table,reportsFirst?'Owner reports ⇄':'Campaigns ⇄',()=>{
   reportsFirst=!reportsFirst;render();table.firstChild.focus()
  })
  mode.title='Switch record type and sort records below'
  const counts=systems.map((sys,j)=>data.map(d=>d[reportsFirst?'complaints':'recalls'].filter(r=>!j||r.parts.some(s=>group(s)===j)).length))
  counts.forEach((pair,i)=>el($('controls').children[i],'small',pair.join(' / ')))
  const peak=Math.max(1,...counts.slice(1).flat())
  el(table,'strong',state.a+' ←　→ '+state.b)
  systems.slice(1).forEach(([label],i)=>{
   const b=btn(table,'',()=>{select(i+1);table.children[i+2].focus({preventScroll:true})},'pair')
   b.setAttribute('aria-current',state.part===i+1)
   el(b,'span',label)
   counts[i+1].forEach(n=>el(b,'b',n).style.setProperty('--pct',100*n/peak+'%'))
  })
 }
 if(available){
 const toggle=btn($('extra'),'Compare campaign IDs',()=>{
 compareIds=!compareIds;render();$('extra').firstChild.focus({preventScroll:true})
 })
 toggle.setAttribute('aria-pressed',compareIds)
 }
 if(data.some(d=>d.time)){
  const order=btn($('extra'),'Reports first',()=>{
   reportsFirst=!reportsFirst
   render()
   $('order').focus({preventScroll:true})
  })
  order.id='order'
  order.setAttribute('aria-pressed',reportsFirst)
 }
 data.forEach((d,i)=>{
 const p=el($('columns'),'section','','year')
 el(p,'h3',i?state.b:state.a)
 if(d.error)el(p,'p',(d.time?'Stale · ':'')+d.error,'error')
 if(!d.time)return
 el(p,'small','Checked '+date(d.time)+' UTC')
 if(d.direct)el(p,'small','Matched by year, make and model in NHTSA records. Model list unavailable.')
 el(p,'small','All · '+d.recalls.length+' campaigns · '+d.complaints.length+' reports')
 const filtered=k=>d[k].filter(r=>!state.part||r.parts.some(s=>group(s)===state.part))
 if(state.part){
  const totals=el(p,'div',systems[state.part][0],'totals')
  el(totals,'b','◆ '+filtered('recalls').length+' campaigns')
  el(totals,'b','○ '+filtered('complaints').length+' reports')
 }
 for(const k of reportsFirst?['complaints','recalls']:['recalls','complaints']){
 const c=k==='recalls'
 const rows=filtered(k)
 el(p,'div',(c?'◆ Campaigns':'○ Owner reports')+' · '+rows.length,'category')
 for(const r of rows){
 const n=btn(p,r.id,()=>detail(d,r,c),c?'row recall':'row')
 if(c&&available&&compareIds)el(n,'b',data[1-i].recalls.some(other=>other.id===r.id)?'Shared campaign':'Only in '+d.year+' of this pair')
 if(isNew(d,k,r))el(n,'b','New since saved')
 el(n,'span',c?r.component.replaceAll(':',' · ').toLowerCase():r.date+' · '+r.component.toLowerCase())
 if(!c)el(n,'span',r.summary.slice(0,85)+(r.summary.length>85?'…':''))
 }
 }
 })
}
const token=(d,k,r)=>d.year+k+r.id
function isNew(d,k,r){return active()&&!watched.ids.includes(token(d,k,r))}
function baseline(){
 const ids=data.flatMap(d=>['recalls','complaints'].flatMap(k=>(d[k]||[]).map(r=>token(d,k,r))))
 watched={state,ids:[...new Set([...(active()?watched.ids:[]),...ids])]};save('watch',watched);render()
}
$('watch').onclick=()=>{
 if(!watched)return baseline()
 openSheet('Saved comparison')
 const s=watched.state
 el($('body'),'p',s.make+' '+s.model+' · '+s.a+' / '+s.b)
 if(!active()){
 btn($('body'),'Restore saved',()=>{dialog.close();load(s)})
 if(!pending&&data.every(d=>d.time))btn($('body'),'Replace saved',()=>{dialog.close();baseline()})
 }
 btn($('body'),'Stop watching',()=>{watched=null;save('watch',null);dialog.close();render()})
}
async function request(q){
 try{
 const res=await fetch('/api?'+new URLSearchParams(q))
 if(!res.ok)throw Error()
 return await res.json()
 }catch{return {error:'Source unavailable. Reconnect and refresh.'}}
}
async function load(s,refresh=false,remember=true){
 const id=++epoch
 if(active()&&key(s)===key(state)){watched.state=s;save('watch',watched)}
 if(remember&&(key(s)!==key(state)||s.part!==state.part))historyList.push(state)
 if(key(s)!==key(state)){data=[];compareIds=false}
 state=s
 for(const k of ['make','model','a','b'])$(k).value=s[k]
 $('options').replaceChildren();pending=true;render()
 const next=await Promise.all([s.a,s.b].map(year=>request({make:s.make,model:s.model,year,refresh:+refresh})))
 if(id!==epoch)return
 data=next.map((d,i)=>d.error&&!d.time&&data[i]?.time?{...data[i],error:d.error}:d)
 pending=false;render()
}
$('query').onsubmit=e=>{
 e.preventDefault()
 const [make,model,a,b]=['make','model','a','b'].map(k=>$(k).value.trim())
 if(!make||!model||a===b){$('options').textContent='Enter make, model and two different years.';return}
 load({make,model,a,b,part:state.part})
}
$('refresh').onclick=()=>load(state,true)
$('undo').onclick=()=>load(historyList.pop(),false,false)
$('reset').onclick=()=>{compareIds=false;load(initial)}
let catalog=0
$('choose').onclick=async()=>{
 const id=++catalog,view=epoch,make=$('make').value.trim(),year=$('a').value
 const p=$('options');p.textContent='Finding models for year A…'
 const d=await request({make,year})
 if(id!==catalog||view!==epoch)return
 p.textContent=d.error||(!d.models.length?'No vPIC models found.':'Choose a '+year+' model, then compare. ')
 for(const m of d.models||[])btn(p,m,()=>{$('model').value=m;p.replaceChildren();$('model').focus()})
}
$('query').oninput=()=>{catalog++;$('options').replaceChildren()}
load(state)
