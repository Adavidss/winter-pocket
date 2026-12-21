const $=id=>document.getElementById(id)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const read=(k,d)=>JSON.parse(localStorage.getItem(k)||'null')??d
const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v))
const initial={minutes:60,genres:[],tried:[],active:null,history:false,ids:null,term:'',all:false}
let state=read('view',structuredClone(initial)), rows=[], prior=read('undo',null), ticket=0
const previous=read('lengths',{})
let seen=read('known',null), dragging=false, loading=false
const year=r=>r.premiered?.slice(0,4)||'Undated'
const cover=r=>`<span class="cover"><i>${esc(r.name)}</i>${r.pic?`<img loading="lazy" alt="" src="${esc(r.pic)}" onerror="this.remove()">`:''}<b>${r.ep.runtime} min</b>${seen&&(!seen.includes(r.ep.id)||(previous[r.ep.id]>state.minutes&&r.ep.runtime<=state.minutes))?'<span class="new">New</span>':''}</span>`
let comparing=null
const pairs={}
function comparison(r){
 if(comparing!==r.id)return '<button id="pair">Room for episode 2? +</button>'
 const ep=pairs[r.id]
 const total=r.ep.runtime+(ep?.runtime||0)
 const detail=ep===undefined?'Checking episode 2…':!ep?'Episode 2 length unavailable':`E2 · ${esc(ep.name)} · ${ep.runtime} min<br>${total} min total · ${total<=state.minutes?'Fits tonight':(total-state.minutes)+' min over budget'}`
 return `<button id="pair">Pilot only −</button><div id="comparison" aria-live="polite">${detail}</div>`
}
let shelf=[]
const active=()=>rows.find(r=>r.id===state.active?.show)
function render(){
 const focus=document.activeElement.id
 if(active()?.id!==comparing)comparing=null
 const s=state
 if(s.first&&active()&&active().id!==s.first)s.secondPilot=active().id
 write('view',s)
 $('undo').disabled=!prior
 $('query').value=s.term
 for(const b of $('presets').children){
  const mins=Number(b.textContent)
  b.setAttribute('aria-label',mins+' minutes')
  b.setAttribute('aria-pressed',s.minutes===mins)
  b.onclick=()=>{if(state.minutes!==mins)change(()=>state.minutes=mins)}
 }
 $('time').value=s.minutes
 $('value').textContent=s.minutes+' min'
 $('time').setAttribute('aria-valuetext',s.minutes+' minutes')
 $('more').textContent=s.all?'Fewer genres ▴':'All genres ▾'
 const genres=[...new Set(['Any','Comedy','Drama','Crime','Mystery','Action',...s.genres,...(s.all?rows.flatMap(r=>r.genres).sort():[])])]
 $('chips').innerHTML=genres.map((g,i)=>`<button id="genre${i}" data-g="${esc(g)}" aria-pressed="${i?s.genres.includes(g):!s.genres.length}">${esc(g)}</button>`).join('')
 const filtered=rows.filter(r=>(s.ids===null||s.ids.includes(r.id))&&s.tried.includes(r.id)===s.history&&r.ep.runtime<=s.minutes&&(!s.genres.length||r.genres.some(g=>s.genres.includes(g))))
 if(s.ids)filtered.sort((a,b)=>s.ids.indexOf(a.id)-s.ids.indexOf(b.id))
 shelf=filtered
 const r=active()
 $('pin').innerHTML=r?`${cover(r)}<div><button id="close" aria-label="Dismiss selection">×</button>
 ${filtered.includes(r)?'<small class="fit">Pilot '+(s.minutes===r.ep.runtime?'fits exactly':'leaves '+(s.minutes-r.ep.runtime)+' min')+'</small>':`<b class="warn">Excluded · ${r.ep.runtime>s.minutes?r.ep.runtime-s.minutes+' min over budget':'outside filters'}</b>`}
 <h2>${esc(r.name)} (${year(r)})</h2>
 S1 E1 · ${esc(r.ep.name)} · ${r.ep.runtime} min
 <small>${esc(r.genres.join(' / '))}</small>
 <button class="mark" id="mark">${s.tried.includes(r.id)?'Unmark tried':'Mark tried'}</button>
 <a target="_blank" rel="noopener" href="${esc(r.ep.url)}">TVmaze ↗</a>${comparison(r)}
 ${s.first===r.id?'':'<button id="first">Keep for double bill +</button>'}
 ${filtered.length>1&&filtered.includes(r)?`<nav aria-label="Browse filtered pilots"><button id="prevPilot">‹ Prev</button><span>${filtered.indexOf(r)+1} / ${filtered.length}</span><button id="nextPilot">Next ›</button></nav>`:''}</div>`:''
 const first=rows.find(x=>x.id===s.first)
 const other=rows.find(x=>x.id===s.secondPilot&&x!==first)
 const total=(first?.ep.runtime||0)+(other?.ep.runtime||0)
 $('bill').innerHTML=first?`<button id="release">Clear bill</button><strong>Double bill · ${total} / ${s.minutes} min</strong>
 <div class="running">${[first,other].filter(Boolean).map(x=>`<button aria-pressed="${r===x}" data-show="${x.id}">${cover(x)}<span>${esc(x.name)} · ${x.ep.runtime} min${s.tried.includes(x.id)?' · tried':''}</span></button>`).join('')}</div>
 <div class="meter" style="--a:${first.ep.runtime*100/Math.max(total,s.minutes)}%;--b:${total*100/Math.max(total,s.minutes)}%"></div>
 ${total>s.minutes?(total-s.minutes)+' min over budget':(s.minutes-total)+' min left'} · ${other?'Tap a title to revisit it':'Pick another pilot below'}`:''
 suggestPair(first,filtered)
 $('count').textContent=filtered.length+(s.history?' tried':filtered.length===1?' pilot':' pilots')+(s.term?' for “'+s.term+'”':'')
 $('grid').innerHTML=filtered.map(r=>`<button class="tile" id="show${r.id}" data-id="${r.id}" aria-pressed="${s.active?.show===r.id}">${cover(r)}${esc(r.name)}<small>${year(r)} · ${esc(r.genres[0]||'Series')}</small></button>`).join('')||'<p>No matches. Try more time or reset the filters.</p>'
 $('tried').textContent=s.history?'Back to pilots':'Tried ('+s.tried.length+')'
 if(focus&&$(focus)&&$(focus)!==document.activeElement)$(focus).focus({preventScroll:true})
}
// One candidate per runtime is sufficient for a fixed leading title.
function suggestPair(kept,filtered){
 const button=$('suggest')
 button.hidden=true
 if(!filtered.length)return
 let best=0,a,b
 const minutes=new Map()
 for(const item of filtered){
  if(item===kept)continue
  const remaining=state.minutes-item.ep.runtime
  const consider=first=>{
   if(!first||first.ep.runtime>remaining)return
   const sum=first.ep.runtime+item.ep.runtime
   if(sum>best){best=sum;a=first;b=item}
  }
  if(kept)consider(kept)
  else{
   for(const prior of minutes.values())consider(prior)
   if(!minutes.has(item.ep.runtime))minutes.set(item.ep.runtime,item)
  }
 }
 if(!best||kept&&state.secondPilot===b.id)return
 button.hidden=false
 button.innerHTML='<span class="duo">'+cover(a)+cover(b)+'</span><span><b>'+(kept?'Pair with your pick':'Double bill')+' · '+best+' min</b><span>'+esc(a.name)+' + '+esc(b.name)+'</span></span><span class="take">Try pair →</span>'
 button.onclick=()=>{
   change(()=>{state.first=a.id;state.secondPilot=b.id;state.active={show:b.id,episode:b.ep.id}},true)
   $('release').focus({preventScroll:true})
 }
}
function snapshot(){
 prior={state:structuredClone(state),y:scrollY}
 write('undo',prior)
}
function cancel(){
 ticket++
 $('status').textContent=''
}
function change(fn,top=false){
 snapshot();cancel();fn();render()
 if(top)scrollTo(0,0)
}
function toggle(arr,x){return arr.includes(x)?arr.filter(i=>i!==x):arr.concat(x)}
$('grid').onclick=e=>{
 const id=Number(e.target.closest('button')?.dataset.id)
 if(!id)return
 change(()=>state.active={show:id,episode:rows.find(r=>r.id===id).ep.id},true)
 $('close').focus({preventScroll:true})
}
$('bill').onclick=e=>{
 const id=+e.target.closest('button')?.dataset.show
 if(e.target.id==='release')change(()=>{state.first=null;state.secondPilot=null})
 if(id)change(()=>state.active={show:id,episode:rows.find(x=>x.id===id).ep.id})
}
$('pin').onclick=async e=>{
 if(e.target.id==='first'){change(()=>{state.secondPilot=state.first;state.first=active().id});($('nextPilot')||$('release')).focus();return}
 if(['prevPilot','nextPilot'].includes(e.target.id)){
  const r=shelf[(shelf.indexOf(active())+(e.target.id==='nextPilot'?1:-1)+shelf.length)%shelf.length]
  change(()=>state.active={show:r.id,episode:r.ep.id})
  return
 }
 if(e.target.id==='pair'){
  const id=active().id
  comparing=comparing===id?null:id
  render()
  if(comparing&&!pairs[id]){
   try{pairs[id]=(await get('/second?id='+id)).ep}
   catch{pairs[id]=null}
   if(comparing===id&&active()?.id===id)render()
  }
  return
 }
 if(e.target.id==='close')change(()=>state.active=null)
 if(e.target.id==='mark')change(()=>{
  state.tried=toggle(state.tried,state.active.show)
  state.active=null
 })
 if(!state.active)comparing=null
 if(!state.active)$('undo').focus({preventScroll:true})
}
$('chips').onclick=e=>{
 const g=e.target.dataset.g
 if(g)change(()=>state.genres=g==='Any'?[]:toggle(state.genres,g))
}
$('more').onclick=()=>change(()=>state.all=!state.all)
$('reset').onclick=()=>change(()=>state={...structuredClone(initial),tried:state.tried},true)
$('tried').onclick=()=>change(()=>state={...structuredClone(initial),history:!state.history,tried:state.tried,minutes:180},true)
$('undo').onclick=()=>{
 const p=prior
 snapshot();cancel();state=p.state;render();scrollTo(0,p.y)
}
$('time').oninput=e=>{
 if(!dragging)snapshot()
 dragging=true;cancel();state.minutes=+e.target.value;render()
}
$('time').onchange=()=>dragging=false
$('minus').onclick=()=>change(()=>state.minutes=Math.max(5,state.minutes-1))
$('plus').onclick=()=>change(()=>state.minutes=Math.min(180,state.minutes+1))
async function get(url){
 const res=await fetch(url)
 if(!res.ok)throw Error()
 return res.json()
}
async function reload(){
 if(loading)return
 loading=true
 try{
  const d=await get('/catalog')
  rows=d.rows
  const times=rows.map(r=>r.checked)
  const stale=times.filter(t=>Date.now()/1000-t>604800).length
  $('date').textContent=(rows.length?rows.length+' openers · Latest check '+new Date(Math.max(...times)*1000).toLocaleDateString():'No local records')+(stale?' · '+stale+' stale':'')+(d.busy?' · Updating…':'')
  if(d.busy)setTimeout(reload,4500)
  if(rows.length){
   seen??=rows.map(r=>r.ep.id)
   write('known',rows.map(r=>r.ep.id))
   write('lengths',Object.fromEntries(rows.map(r=>[r.ep.id,r.ep.runtime])))
  }
  if(active())state.active.episode=active().ep.id
  const text=$('query').value
  render()
  $('query').value=text
 }catch{$('date').textContent='Server unavailable · Reload shelf to retry'}
 finally{loading=false}
}
async function discover(term){
 const key=++ticket, offset=read('offset',113)
 $('status').textContent='Checking listed runtimes on TVmaze…'
 try{
  const d=await get('/discover?'+new URLSearchParams(term?{q:term}:{offset}))
  if(key!==ticket)return
  await reload()
  if(key!==ticket)return
  if(!term&&!d.failed)write('offset',d.advance)
  if(!d.failed||d.ids.length)change(()=>{state.ids=d.ids;state.term=term;state.history=false},true)
  $('status').textContent=d.ids.length+' resolved · '+d.missing+' missing openers or lengths · '+d.failed+' unavailable. Reset to see the full shelf.'
 }catch{if(key===ticket)$('status').textContent='TVmaze unavailable. Saved pilots are still here. Try again later.'}
}
$('retry').onclick=reload
$('search').onsubmit=e=>{e.preventDefault();if($('query').value.trim())discover($('query').value.trim())}
$('next').onclick=()=>{scrollTo(0,0);discover('')}
reload()
