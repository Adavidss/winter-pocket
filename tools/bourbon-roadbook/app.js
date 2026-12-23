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
       const retry=document.createElement('button')
       retry.type='button'
       retry.textContent='Temporary view · Reload newer save…'
       retry.hidden=true
       retry.style.cssText='display:none;max-width:100%;white-space:normal;min-height:42px;line-height:1.3'
       retry.onclick=()=>{if(!prompt.open)prompt.showModal()}
       prompt.onclose=()=>{
         retry.hidden=false
         retry.style.removeProperty('display')
       }
       document.querySelector('header').after(retry)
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

const $=id=>document.getElementById(id), put=(id,t)=>$(id).textContent=t
const rows=window.catalog?.rows||[], stores=window.shops?.rows||[]
const money=n=>'$'+(n/100).toFixed(2)
const date=d=>new Date(d.slice(0,10)+'T12:00:00').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'})
const today=()=>new Date().toLocaleDateString('sv-SE')
const identity=r=>JSON.stringify([...r.slice(0,6),r[8]])
const exact=r=>r[2]+' · '+r[3]+' · '+r[4]+' proof'+(r[5]?' · '+r[5]:'')+(r[8]?' · Possible bundle':'')
const fallback={gid:'manual',city:'Atlanta',state:'GA'}
const initial=()=>({row:rows.find(r=>r[1]==='0139B')||rows.find(r=>!r[8]),stop:stores[0]||fallback,trail:[],quote:'',fuel:false,values:['8','12','3.5'],log:[]})
let state=initial(),undo=[],current,stop,total

function openSession(){
 const key='roadbook'
 const fallback=initial()
 let raw=null,alt=key+'.recovered'
 try{
   raw=notebook.getItem(key)
   if(raw===null)return [key,fallback]
   const data=JSON.parse(raw)
   if(accept(data))return [key,data]
 }catch{}
 function accept(t){return t&&(Array.isArray(t.trail)&&Array.isArray(t.values)&&typeof t.stop?.city==='string'&&
     (!t.row||Array.isArray(t.row))&&Array.isArray(t.log)&&t.log.every(q=>typeof q?.date==='string'&&typeof q.key==='string'&&Number.isFinite(q.cents)))}
 function notice(msg){
   const p=document.createElement('p')
   p.setAttribute('role','status');p.textContent=msg
   p.style.cssText='padding:12px;margin:8px 0;background:#fff1cb;color:#442912;font:15px/1.4 system-ui'
   document.querySelector('header').after(p)
 }
 if(raw===null){notice('Storage blocked. Changes last for this visit.');return [key,fallback]}
 try{
   const v=JSON.parse(notebook.getItem(alt))
   if(accept(v))return [alt,v]
 }catch{}
 notice('An older save could not be read. It has been left untouched. New changes use a separate save.')
 return [alt,fallback]
}
const [storageAddress,restored]=openSession()
state=restored
function persist(){
 try{notebook.setItem(storageAddress,JSON.stringify(state))}catch{put('warning','Unable to save on this device.')}
}
function checkpoint(){
 undo.push(JSON.stringify(state))
 if(undo.length>50)undo.shift()
 $('undo').disabled=false
}
function change(fn){
 checkpoint()
 fn();render()
}
const inputs=[...$('cost').querySelectorAll('input')]
function calculate(){
 const value=$('price').valueAsNumber
 const cents=Math.round(value*100)
 const valid=$('price').checkValidity()&&value>0
 const enabled=!!window.extraFuel&&state.fuel
 const fuel=enabled?window.extraFuel(state.values):0
 $('cost').hidden=!enabled
 total=cents+fuel
 put('ceiling',enabled&&current&&Number.isFinite(fuel)?(fuel>=current[6]?'Fuel alone reaches the Oregon price.':'Shelf price to match Oregon after fuel · '+money(current[6]-fuel)):'')
 $('price').setAttribute('aria-invalid',String(!valid&&!!($('price').validity.badInput||state.quote)))
 $('save').disabled=!valid||!Number.isFinite(total)||!state.row
 const duplicate=state.log.some(e=>state.row&&e.key===identity(state.row)&&e.date===today()&&e.city===stop.city+', '+stop.state&&(!e.merchant||e.merchant===stop.name)&&e.cents===cents&&e.total===total)
 $('save').disabled=$('save').disabled||duplicate
 put('save',duplicate?'Quote recorded today':'Save quote')
 const box=$('meter')
 box.replaceChildren()
 if(current&&valid&&Number.isFinite(total)){
   const max=Math.max(current[6],total)
   for(const [name,base,extra] of [['Oregon',current[6],0],['This stop',cents,fuel]]){
     const row=document.createElement('div')
     row.innerHTML='<span style="width:5em">'+name+'</span><i><b style="width:'+100*base/max+'%"></b><em style="width:'+100*extra/max+'%"></em></i>'+money(base+extra)
     box.append(row)
   }
   if(enabled){
     const [,mpg,rate]=state.values.map(Number)
     const limit=(current[6]-cents)*mpg/(100*rate)
     box.append('Stripes = fuel · '+(limit<0?'Already over list':rate===0?'No fuel charge':'Break-even ≈ '+limit.toFixed(1)+' extra mi'),document.createElement('br'))
     for(const miles of [0,5,10,20]){
       const b=document.createElement('button')
       b.textContent=miles+' mi · '+money(cents+window.extraFuel([String(miles),...state.values.slice(1)]))
       b.onclick=()=>change(()=>state.values[0]=String(miles))
       box.append(b)
     }
   }
 }
 const delta=current?current[6]-total:0
 const last=state.log.find(e=>state.row&&e.key===identity(state.row))
 $('answer').dataset.sign=valid&&Number.isFinite(total)&&current?(delta>0?'below':'above'):''
 put('last',last&&valid?cents===last.cents?'Same shelf price as last time.':money(Math.abs(cents-last.cents))+(cents<last.cents?' less':' more')+' than your last shelf quote.':'')
 put('answer',!valid?($('price').validity.badInput||state.quote?'Enter $0.01 to $999,999 with up to two decimals.':'Enter a shelf price to compare.') :
 !Number.isFinite(total)?'Check miles, mpg and fuel price.' :
 (enabled?money(fuel)+' fuel · '+money(total)+' total · ':'')+
 (!current?'Oregon comparison unavailable.':delta===0?'Matches Oregon list.':money(Math.abs(delta))+(delta>0?' below':' above')+' Oregon list.') )
}
function render(){
 const r=state.row
 current=r&&rows.find(x=>identity(x)===identity(r))
 stop=stores.find(s=>s.gid===state.stop.gid)||{city:state.stop.city,state:state.stop.state}
 const city=stop.city+', '+stop.state
 put('bottle',r?r[2].toLowerCase().replace(/\b\w/g,s=>s.toUpperCase()):'Catalog missing')
 put('spec',r?exact(r).slice(r[2].length+3)+' · #'+r[1]:'Restore price report and reload.')
 put('date',current?date(current[7]):'Unavailable')
 put('amount',current?money(current[6]):'—')
 put('where',city);put('today',date(today()));put('city',city)
 put('shop',stop.name||'Find local retailers');put('address',stop.address||'No verified merchant here. Search maps for leads.')
 put('notice','')
 $('search').textContent=stop.search?'Retailer search ↗':'Map search ↗'
 $('search').href=stop.search?stop.search+encodeURIComponent(r?.[2]||''):'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('liquor stores '+city)
 $('order').hidden=!r
 if(r)$('order').href='https://www.reservebar.com/search?q='+encodeURIComponent(exact(r).replace(' · Possible bundle','').replaceAll(' · ',' '))
 $('copy').disabled=!r
 $('price').value=state.quote
 $('undo').disabled=!undo.length
 $('back').disabled=!state.trail.length
 $('option').hidden=!window.extraFuel
 $('fuel').checked=state.fuel
 inputs.forEach((i,n)=>i.value=state.values[n])
 calculate()
 $('historyList').replaceChildren()
 const entries=state.log.filter(e=>r&&e.key===identity(r))
 if(!entries.length) put('historyList','No saved quotes for this bottle yet.')
 if(entries.length){
  const low=entries.reduce((best,e)=>e.cents<best.cents?e:best)
  const summary=document.createElement('div');summary.className='lowest'
  summary.textContent='Lowest shelf price · '+money(low.cents)+' in '+low.city+' · '+date(low.date)
  $('historyList').append(summary)
 }
 for(const e of entries){
  const p=document.createElement('p')
  p.textContent=date(e.date)+' · '+(e.merchant?e.merchant+' · ':'')+e.city+' · '+money(e.cents)+(e.total!==e.cents?' ('+money(e.total)+' with fuel)':'')+(e.list?' · OR '+money(e.list)+' on '+date(e.edition):'')
  const reuse=document.createElement('button')
  reuse.textContent='Use '+money(e.cents)
  reuse.onclick=()=>{
   change(()=>state.quote=(e.cents/100).toFixed(2))
   $('price').focus()
  }
  const remove=document.createElement('button')
  remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+money(e.cents)+' quote in '+e.city+' on '+date(e.date))
  remove.onclick=()=>change(()=>{state.log=state.log.filter(item=>item!==e)})
  p.append(remove)
  p.prepend(reuse)
  $('historyList').append(p)
 }
 const stale=current&&current[7].slice(0,7)!==today().slice(0,7)
 put('warning',(!current?'No current match. Change bottle or refresh. ':stale?'Oregon list outside this month. Refresh before comparing. ':'')+(!stores.length?'Merchant data unavailable. ':Date.now()-Date.parse(shops.checked)>35*86400000?'Merchant data may be stale. ':''))
 $('notes').replaceChildren()
 function note(t,url){
  let n=document.createElement(url?'a':'p')
  if(url){n.href=url;n.target='_blank';n.rel='noreferrer'}
  n.textContent=t;$('notes').append(n)
 }
 if(window.catalog)note('Oregon OLCC · checked '+date(catalog.checked),catalog.source)
 if(r)note('Item '+r[1]+' / '+r[0]+'. State list only. Taxes and fees excluded from comparison.')
 if(stop.home){
  note('Merchant address · checked '+date(shops.checked),stop.home)
  note('Overture Places '+shops.source.split('/').at(-2)+' · '+stop.category+' · GERS '+stop.gid)
  note('Overture Maps Foundation & contributors · licenses','https://docs.overturemaps.org/attribution/#places')
 }
 note('This browser keeps your quotes. Reset keeps history. Other cities use map search only.')
 persist()
}
// One focused edit is one correction. Undoing a new price must not
// silently remove yesterday's or today's saved receipt.
for(const field of [$('price'),...inputs]){
 let recording=false
 field.addEventListener('input',()=>{
  if(!recording){checkpoint();recording=true}
 })
 field.addEventListener('blur',()=>recording=false)
}
$('price').onfocus=()=>$('price').select()
$('clearPrice').onclick=()=>{change(()=>state.quote='');$('price').focus()}
$('price').oninput=()=>{state.quote=$('price').value;persist();calculate()}
$('fuel').onchange=()=>change(()=>state.fuel=$('fuel').checked)
inputs.forEach(i=>i.oninput=()=>{state.values=inputs.map(j=>j.value);calculate();persist()})
$('undo').onclick=()=>{state=JSON.parse(undo.pop());render()}
$('reset').onclick=()=>change(()=>state={...initial(),log:state.log})
$('save').onclick=()=>change(()=>{
 state.log.unshift({date:today(),key:identity(state.row),merchant:stop.name||'',city:stop.city+', '+stop.state,cents:Math.round(Number(state.quote)*100),total,list:current?.[6],edition:current?.[7]})
})
$('back').onclick=()=>change(()=>{state.stop=state.trail.pop();state.fuel=false;state.quote=''})
$('copy').onclick=async()=>{
 const name=exact(state.row)
 try{await navigator.clipboard.writeText(name);if(name===exact(state.row))put('notice','Copied '+name)}
 catch{put('notice','Select and copy: '+name)}
}
function result(t,fn){
 const b=document.createElement('button')
 b.textContent=t;b.onclick=()=>{$('drawer').close();change(fn)}
 $('results').append(b)
}
function results(){
 $('results').replaceChildren()
 const words=$('query').value.trim().toUpperCase().split(/\s+/)
 const matches=rows.filter(r=>(!$('size').checked||r[3]==='750 ML')&&($('bundles').checked||!r[8])&&words.every(w=>[r[2],r[0],r[1]].join(' ').includes(w)))
 if(!matches.length)put('results','No match. Check size, gift packs or spelling.')
 else if(matches.length>60)put('results','First 60 of '+matches.length+' · type to narrow')
 for(const r of matches.slice(0,60))result(exact(r)+' · #'+r[1]+' · '+money(r[6]),()=>{
  if(!state.row||identity(state.row)!==identity(r))state.quote=''
  state.row=r
 })
}
function select(s){
 if(s.gid!==state.stop.gid){state.trail.push(state.stop);state.stop=s;state.fuel=false;state.quote=''}
}
function openDrawer(bottle){
 $('results').replaceChildren()
 $('custom').hidden=bottle
 $('filters').hidden=!bottle
 put('heading',bottle?'Pin a bottle':'Choose RV stop')
 if(bottle){$('query').value='';results()}
 else for(const s of stores)result(s.city+', '+s.state+' · '+s.name,()=>select(s))
 $('drawer').showModal()
 if(bottle)$('query').focus()
}
$('town').oninput=()=>$('town').setCustomValidity('')
$('add').onclick=()=>{
 const m=$('town').value.trim().match(/^([a-z .'-]+),\s*([a-z]{2})$/i)
 if(!m){$('town').setCustomValidity('Use City, ST');$('town').reportValidity();return}
 const city=m[1].trim(),state=m[2].toUpperCase()
 $('drawer').close()
 change(()=>select(stores.find(s=>s.city.toLowerCase()===city.toLowerCase()&&s.state===state)||{city,state,gid:city+state}))
}
$('pick').onclick=()=>openDrawer(true)
$('change').onclick=()=>openDrawer(false)
for(const id of ['query','bundles','size'])$(id).oninput=results
render()
