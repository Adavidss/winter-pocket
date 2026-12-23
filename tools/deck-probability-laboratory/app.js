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

const $=id=>document.getElementById(id),copy=x=>JSON.parse(JSON.stringify(x)),role=['Other','A','B','A+B']
const sample=[20932152,9742784,63977008,77202120,52840598,25652655,56286179,19642774,40348946,56897896,48421595,96182448,97682931,71971554]
function demo(){
 const deck={main:sample.flatMap((id,i)=>i===0?[id,id]:i===13?[id]:[id,id,id]).concat(48355999),extra:[],side:[],roles:{20932152:1,9742784:2,48355999:1}}
 return {deck,original:copy(deck),k:5,rule:'a',index:2,example:true}
}
let vault={view:demo(),saved:[]}

function validVariant(v){
 const deck=d=>Array.isArray(d?.main)&&d.main.length&&Array.isArray(d.side)&&Array.isArray(d.extra)&&d.roles&&Object.values(d.roles).every(r=>[0,1,2,3].includes(r))
 return deck(v?.deck)&&deck(v.original)&&Number.isInteger(v.index)&&v.index>=0&&v.index<v.deck.main.length&&
  ['a','aa','ab'].includes(v.rule)&&Number.isInteger(v.k)&&v.k>0&&v.k<=Math.min(10,v.deck.main.length)
}

function openSession(){
 const key='firstDraw1'
 const fallback=vault
 let raw=null,alt=key+'.recovered'
 try{
   raw=notebook.getItem(key)
   if(raw===null)return [key,fallback]
   const data=JSON.parse(raw)
   if(accept(data))return [key,data]
 }catch{}
 function accept(t){return t&&(validVariant(t.view)&&Array.isArray(t.saved)&&t.saved.every(o=>typeof o?.name==='string'&&validVariant(o.view)))}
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
vault=restored
let view=vault.view,cards={},historyStack=[],hand=[],revision=0,ticket=0
const worker=new Worker('odds.js')
function persist(){
 vault.view=view
 try{notebook.setItem(storageAddress,JSON.stringify(vault));$('alert').textContent='';return true}
 catch{$('alert').textContent='Browser storage unavailable. Changes are temporary.';return false}
}
function btn(parent,label,action,pressed,cls=''){
 const b=document.createElement('button')
 b.textContent=label;b.onclick=action;b.className=cls
 if(pressed!==undefined)b.setAttribute('aria-pressed',pressed)
 $(parent).append(b);return b
}
function name(id){return cards[id]?.[0]||'#'+id}
function mask(id,d=view.deck){return d.roles[id]||0}
function sampleKey(v){
 return JSON.stringify([v.deck.main,v.deck.main.map(id=>mask(id,v.deck)),v.rule,v.k])
}
function change(fn){
 const previous=view,key=sampleKey(view)
 historyStack.push(copy(view));if(historyStack.length>100)historyStack.shift()
 fn()
 if(previous===view&&sampleKey(view)!==key){
   // Reuse the positions for a controlled comparison, never count a
   // deliberately edited hand as another random trial.
   view.table=view.k===hand.length?{positions:hand.slice(),hits:[],held:true}:null
 }
 render();persist()
}
function swap(id){change(()=>{view.deck.main[view.index]=id})}
let series=[]
function emblem(id){
 const seed=Number(id)%999983
 const ink=['#ffcd87','#71edd1','#ff9da3','#b9b6ff','#ffe881','#a4d4ff'][seed%6]
 const marks=['M30 4L42 25L30 42L18 25Z','M12 29L22 10L30 31L38 10L48 29L30 40Z','M30 5L36 20L50 24L36 28L30 43L24 28L10 24L24 20Z','M14 12L30 24L46 12L30 41Z','M31 5Q4 12 21 36Q31 47 46 30Q22 31 31 5Z','M10 23Q30 1 50 23Q30 45 10 23Z']
 const rays=5+Math.floor(seed/7)%9
 return '<svg aria-hidden="true" viewBox="0 0 60 50"><g stroke="'+ink+'" fill="none"><circle cx="30" cy="24" r="20"/>'+Array.from({length:rays},(_,i)=>'<path transform="rotate('+360*i/rays+' 30 24)" d="M28 6L30 1L32 6L30 11Z" fill="'+ink+'"/>').join('')+'<circle cx="30" cy="24" r="15" fill="#2c1e40"/><path d="'+marks[Math.floor(seed/53)%6]+'" fill="'+ink+'"/><circle cx="30" cy="24" r="4" fill="#33233f"/></g></svg>'
}
function tally(win){
 if(win!==undefined){
 series.unshift(!!win);series.length=Math.min(series.length,20)
 }
 const n=series.filter(Boolean).length
 $('record').textContent=!series.length?'Edited hand · deal to start a new set':n+' / '+series.length+' hit · '+(100*n/series.length).toFixed(1)+'% observed'
 $('recent').replaceChildren(...series.map(hit=>{
   const tag=document.createElement('span')
   tag.textContent=hit?'✓':'×';tag.className=hit?'hit':'miss';tag.title=hit?'Hit':'Miss'
   return tag
 }))
}
$('redeal').onclick=()=>{series=[];deal()}
function resumeTable(){
 const table=view.table
 if(!table||!Array.isArray(table.positions)||table.positions.length!==view.k||
    new Set(table.positions).size!==view.k||
    !table.positions.every(x=>Number.isInteger(x)&&x>=0&&x<view.deck.main.length)||
    !Array.isArray(table.hits)||table.hits.length>20||
    !table.hits.every(x=>typeof x==='boolean')||
    (table.held===true)!==(table.hits.length===0)){
   series=[];deal(false)
   return
 }
 hand=table.positions.slice();series=table.hits.slice()
 fan();tally()
}
function deal(save=true){
 const pool=view.deck.main.map((_,i)=>i)
 hand=Array.from({length:view.k},()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0])
 view.table={positions:hand.slice(),hits:series,held:false}
 fan(true)
 view.table.hits=series.slice()
 if(save)persist()
}
function fan(record=false){
 const ids=hand.map(i=>view.deck.main[i]),m=ids.map(id=>mask(id))
 const a=m.filter(x=>x&1).length,b=m.filter(x=>x&2).length
 const win=view.rule==='a'?a:view.rule==='aa'?a>=2:a&&b&&m.filter(Boolean).length>=2
 if(record)tally(win)
 $('outcome').textContent=(view.table?.held?'Same slots · ':'')+(win?'Hit':'Miss')+' · '+a+' A / '+b+' B'
 $('fan').replaceChildren();$('readout').textContent=''
 ids.forEach((id,i)=>{
  const el=document.createElement('div'),r=m[i],t=(i-(ids.length-1)/2)/Math.max(2,(ids.length-1)/2)
  el.className='card m'+r
  el.style.transform='translateY('+t*t*9+'px) rotate('+t*8+'deg)'
  el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label','Show '+name(id)+' · '+role[r]);el.setAttribute('aria-pressed','false')
  el.onclick=()=>{
    const open=el.getAttribute('aria-pressed')==='true'
    for(const card of $('fan').children)card.setAttribute('aria-pressed',String(!open&&card===el))
    $('readout').replaceChildren()
    if(open)return
    const label=document.createElement('span')
    label.textContent=name(id)+' · '+['Other','Starter','Extender','Starter and extender'][r]+' · #'+id
    $('readout').append(label)
    btn('readout','Edit slot '+(hand[i]+1),()=>{
      view.index=hand[i];persist();editor()
      $('roles').children[r].focus({preventScroll:true})
      $('editor').scrollIntoView({block:'center'})
    })
  }
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}}
  el.innerHTML='<em>'+role[r]+'</em>'+emblem(id)
  const title=document.createElement('span');title.textContent=cards[id]?name(id).split(' ').slice(0,2).map(x=>x.length>7?x.slice(0,5)+'…':x).join(' '):'#'+id;el.append(title)
  el.title=name(id);$('fan').append(el)
 })
}
const previewWorker=new Worker('odds.js')
let previewRevision=0
previewWorker.onmessage=({data:{rev,results,error}})=>{
 if(rev!==previewRevision||error)return
 Array.from($('swaps').children).forEach((button,i)=>{
  const diff=results[i+1].p-results[0].p
  const text=document.createElement('strong')
  text.textContent=diff===0?'No change':(diff>0?'+':'')+diff.toFixed(4)+' pp'
  text.className=diff<0?'loss':diff>0?'gain':'same'
  button.append(text)
 })
}
for(const [key,step] of [['previousSlot',-1],['nextSlot',1]]){
 $(key).onclick=()=>{
  const length=view.deck.main.length
  view.index=(view.index+step+length)%length
  persist();editor()
 }
}
function editor(){
 const {main,roles}=view.deck,id=main[view.index],r=mask(id)
 $('chosen').textContent='Slot '+(view.index+1)+' · '+name(id)
 $('roles').replaceChildren()
 ;['Other','A Starter','B Extender','A+B'].forEach((label,i)=>btn('roles',label,()=>{change(()=>roles[id]=i);$('roles').children[i].focus({preventScroll:true})},r===i))
 const price=cards[id]?.[1]
 $('info').textContent='Roles apply to all '+main.filter(x=>x===id).length+' copies · #'+id+(+price>0?' · $'+price:'')
 $('swaps').replaceChildren()
 const options=[...new Set([...Object.keys(roles).map(Number),...view.deck.side,...main,...view.original.main,...sample])].filter(x=>x!==id)
 const masks=main.map(x=>mask(x))
 previewWorker.postMessage({rev:++previewRevision,k:view.k,rule:view.rule,sets:[masks,...options.slice(0,2).map(x=>masks.map((m,i)=>i===view.index?mask(x):m))]})
 options.slice(0,2).forEach(x=>btn('swaps','Swap → '+name(x)+' ('+role[mask(x)]+')',()=>{swap(x);$('swaps').firstChild.focus({preventScroll:true})}))
 results()
 $('slots').replaceChildren()
 main.forEach((x,i)=>{
  const b=btn('slots',name(x),()=>{
   view.index=i;persist();editor()
   $('roles').children[mask(x)].focus({preventScroll:true})
   if($('editor').getBoundingClientRect().top<0)$('editor').scrollIntoView({block:'center'})
  },i===view.index,'m'+mask(x))
  const small=document.createElement('small')
  small.textContent=(i+1)+' · '+role[mask(x)]
  b.prepend(small)
 })
}
function results(){
 $('found').replaceChildren()
 const q=$('query').value.toLowerCase().trim()
 if(!q)return
 const all=new Set([...view.deck.side,...view.deck.main,...view.original.main,...Object.keys(cards).map(Number)])
 if(/^\d{1,10}$/.test(q)&&+q)all.add(+q)
 for(const id of all){
  if(String(id)===q||name(id).toLowerCase().includes(q)){
   btn('found','Swap → '+name(id)+' #'+id+' · '+role[mask(id)],()=>{
    $('query').value='';$('search').open=false;swap(id);$('search').querySelector('summary').focus()
   })
   if($('found').childElementCount>=6)return
  }
 }
 if(!$('found').childElementCount)$('found').textContent='No match. Enter a numeric ID for a missing card.'
}
$('query').oninput=results
const sizeWorker=new Worker('odds.js')
let previewSize
function handSizes(){
 const {deck,original,k,rule}=view
 previewSize=k
 $('plot').replaceChildren()
 $('explain').textContent='Computing…'
 $('applySize').disabled=true
 for(let i=1;i<=Math.min(deck.main.length,10);i++){
  const b=btn('plot',i,()=>inspectSize(i),i===k)
  b.disabled=true
  sizeWorker.postMessage({rev:[revision,i],sets:[original,deck].map(d=>d.main.map(id=>mask(id,d))),rule,k:i})
 }
}
sizeWorker.onmessage=({data:{rev:[rev,i],results,error}})=>{
 if(rev!==revision)return
 const b=$('plot').children[i-1]
 if(error){$('explain').textContent=error;return}
 b.disabled=false
 const [a,c]=results.map(x=>x.p)
 b.innerHTML='<i><u style="height:'+c+'%"></u><span style="bottom:'+a+'%">○</span><b style="bottom:'+c+'%">◆</b></i>'+i
 b.title='Draw '+i+' · '+pct(a)+' → '+pct(c)+' ('+(c-a).toFixed(4)+' pp)'
 b.setAttribute('aria-label',b.title)
 if(i===previewSize)inspectSize(i)
}
function inspectSize(i){
 previewSize=i
 Array.from($('plot').children).forEach((b,j)=>b.setAttribute('aria-pressed',i===j+1))
 $('explain').textContent=$('plot').children[i-1].title
 $('applySize').disabled=i===view.k
 $('applySize').textContent=i===view.k?'Current draw':'Draw '+i+' instead of '+view.k
}
$('applySize').onclick=()=>change(()=>view.k=previewSize)
function render(){
 const {deck,original,k,rule}=view
 $('rule').value=rule
 $('size').replaceChildren(...Array.from({length:Math.min(10,deck.main.length)},(_,i)=>new Option(i+1,i+1)))
 $('size').value=k;$('undo').disabled=!historyStack.length
 $('total').textContent=deck.main.length+' cards · '+deck.main.filter(id=>mask(id)&1).length+' starters'
 $('caption').textContent=(view.example?'Example · ':'')+'Extra '+deck.extra.length+' / Side '+deck.side.length+' excluded. Pick a slot to tag or swap.'
 editor();resumeTable()
 $('liveOdds').textContent='Calculating revised odds…'
 for(const id of ['base','now','delta','counts'])$(id).textContent='…'
 for(const id of ['first','second'])$(id).hidden=true
 worker.postMessage({rev:++revision,sets:[original,deck].map(d=>d.main.map(id=>mask(id,d))),k,rule})
 handSizes()
}
const pct=p=>p.toFixed(4)+'%'
worker.onmessage=({data:{rev,results,error}})=>{
 if(rev!==revision)return
 if(error){$('liveOdds').textContent='';$('alert').textContent=error;return}
 const [a,b]=results,d=b.p-a.p
 $('base').textContent=pct(a.p);$('now').textContent=pct(b.p)
 $('delta').textContent=(d>0?'+':'')+d.toFixed(4)
 $('liveOdds').textContent='Revised '+pct(b.p)+' · '+$('delta').textContent+' pp'
 ;[a,b].forEach((r,i)=>{
  const mark=$(i?'second':'first');mark.hidden=false;mark.style.left=r.p+'%'
 })
 if(d&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('delta').animate([{opacity:.45},{opacity:1}],230)
 $('counts').textContent='Revised target hits '+b.hit+' of '+b.total+' hands.'
 if(window.breakdown)window.breakdown($('counts'),results)
}
worker.onerror=()=>{$('liveOdds').textContent='';$('alert').textContent='Calculation unavailable. Reload to retry.'}
$('toHand').onclick=()=>{
 const i=hand.indexOf(view.index)
 const target=i<0?$('deal'):$('fan').children[i]
 target.focus({preventScroll:true});$('fan').scrollIntoView({block:'center'})
}
$('deal').onclick=()=>deal()
$('size').onchange=e=>change(()=>view.k=+e.target.value)
$('rule').onchange=e=>change(()=>view.rule=e.target.value)
$('undo').onclick=()=>{if(historyStack.length){view=historyStack.pop();render();persist()}}
$('pin').onclick=()=>change(()=>view.original=copy(view.deck))
$('reset').onclick=()=>change(()=>view.deck=copy(view.original))
$('load').onclick=()=>$('importBox').showModal()
// A failed or slow file read must never apply the preceding deck.
let reading=0
$('ydk').oninput=()=>{
 reading++
 $('file').value=''
 $('bad').textContent=''
 $('apply').disabled=!$('ydk').value.trim()
}
$('file').onchange=async e=>{
 const input=e.target,file=input.files[0]
 if(!file)return
 const request=++reading
 $('apply').disabled=true
 $('bad').textContent='Reading deck…'
 try{
   if(file.size>65536)throw Error()
   const text=await file.text()
   if(request!==reading)return
   parse(text)
   $('ydk').value=text;$('bad').textContent=''
   $('apply').disabled=false
 }catch{
   if(request!==reading)return
   input.value=''
   $('bad').textContent='Could not load this file. Choose a YDK file under 64 KB with a #main section, or edit the text below. Your deck is unchanged.'
 }
}
function parse(text){
 const deck={main:[],extra:[],side:[],roles:{}}
 let section
 for(let line of text.split(/\r?\n/)){
  line=line.trim()
  if(!line||/^#created by/i.test(line))continue
  if(['#main','#extra','!side'].includes(line)){section=line.slice(1);continue}
  if(!section||!/^\d{1,10}$/.test(line)||!+line)throw Error('Expected a section and card IDs. Check '+line.slice(0,28))
  deck[section].push(+line)
  if(deck[section].length>60)throw Error('Maximum 60 per section.')
 }
 if(!deck.main.length)throw Error('Add a #main section with at least one card.')
 return deck
}
$('apply').onclick=()=>{
 try{
  const deck=parse($('ydk').value)
  change(()=>view={deck,original:copy(deck),k:Math.min(5,deck.main.length),rule:'a',index:0})
  $('bad').textContent='';$('importBox').close()
 }catch(e){$('bad').textContent=e.message}
}
// Every comparison holds draw count and target fixed. Role tags belong to each list.
const shelves=new Worker('odds.js')
let shelfEpoch=0
function downloadDeck(){
 const {main,extra,side}=view.deck
 const contents=['#created by First Draw','#main',...main,'#extra',...extra,'!side',...side,''].join('\r\n')
 const a=document.createElement('a')
 a.download='first-draw.ydk';a.href=URL.createObjectURL(new Blob([contents],{type:'text/plain;charset=utf-8'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function differences(deck,selected,diff){
 const counts=d=>d.main.reduce((n,x)=>(n[x]=(n[x]||0)+1,n),{})
 const a=counts(deck),b=counts(selected)
 for(const id of new Set([...deck.main,...selected.main])){
   const count=(b[id]||0)-(a[id]||0),tags=mask(id,deck)!==mask(id,selected)&&a[id]&&b[id]
   if(!count&&!tags)continue
   const p=document.createElement('div')
   p.textContent=(count?(count>0?'+':'')+count+'  ':'')+name(id)+(tags?' · '+role[mask(id,deck)]+' → '+role[mask(id,selected)]:'')
   diff.append(p)
 }
 if(diff.children.length===1)diff.append('Same main deck and tags.')
}
function compareShelf(){
 const {deck,k,rule}=view,rev=++shelfEpoch
 $('list').replaceChildren();$('warning').textContent=''
 $('policy').textContent='Draw '+k+' · '+$('rule').selectedOptions[0].textContent+' · using each deck’s own tags'
 const compare=[deck],rows=[]
 for(const entry of vault.saved){
  const d=entry.view.deck
  const row=document.createElement('section'),open=document.createElement('button'),caption=document.createElement('p')
  open.textContent='Open · '+entry.name
  open.onclick=()=>{change(()=>view=copy(entry.view));$('variants').close()}
  const diff=document.createElement('details'),title=document.createElement('summary')
  title.textContent='Main deck changes from current'
  diff.append(title);differences(deck,d,diff)
  const remove=document.createElement('button')
  remove.type='button'
  remove.textContent='Remove variant'
  remove.setAttribute('aria-label','Remove variant '+entry.name)
  remove.onclick=()=>{
   if(!confirm('Remove “'+entry.name+'” from this browser? The active deck will stay open.'))return
   const index=vault.saved.indexOf(entry)
   if(index<0)return
   vault.saved.splice(index,1)
   if(!persist()){
    vault.saved.splice(index,0,entry)
    $('warning').textContent='Removal failed. Your variant is still here.'
    return
   }
   compareShelf()
   $('warning').textContent='Removed “'+entry.name+'”. Your active deck is unchanged.'
   const next=$('list').children[Math.min(index,vault.saved.length-1)]
   ;(next?.querySelector('button')||$('title')).focus()
  }
  row.append(open,caption,diff,remove)
  $('list').append(row)
  if(d.main.length<k){caption.textContent='Only '+d.main.length+' cards. Reduce the draw to compare.';continue}
  caption.textContent='Calculating…'
  compare.push(d);rows.push(caption)
 }
 shelves.onmessage=({data})=>{
  if(data.rev!==shelfEpoch||data.error)return
  $('reference').textContent='Current · '+pct(data.results[0].p)
  rows.forEach((label,i)=>{
   const p=data.results[i+1].p,delta=p-data.results[0].p
   label.textContent=pct(p)+' · '+(delta===0?'same odds':(delta>0?'+':'')+delta.toFixed(4)+' pp')
  })
 }
 shelves.postMessage({rev,k,rule,sets:compare.map(d=>d.main.map(id=>mask(id,d)))})
}
$('downloadDeck').onclick=downloadDeck
$('save').onclick=()=>{compareShelf();$('variants').showModal()}
$('demo').onclick=()=>{change(()=>view=demo());$('variants').close()}
$('store').onclick=()=>{
 const n=$('title').value.trim()
 if(!n||vault.saved.some(s=>s.name===n)){$('warning').textContent='Choose a unique name.';return}
 vault.saved.push({name:n,view:copy(view)})
 if(!persist()){vault.saved.pop();$('warning').textContent='Save failed.';return}
 $('title').value='';compareShelf();$('warning').textContent='Saved '+n+'. Compare under the current target below.'
}
async function data(){
 const key=++ticket
 const read=async path=>{
  const response=await fetch(path+'.json',{cache:'no-store',signal:AbortSignal.timeout(10000)})
  if(!response.ok)throw Error('Unavailable')
  return response.json()
 }
 // Revision metadata is optional. It must not delay names or a usable deck.
 const revisionCheck=read('check').catch(()=>null)
 try{
  const c=await read('catalog')
  if(ticket!==key)return
  if(!c.cards?.[20932152]||typeof c.at!=='string'||!Number.isFinite(+c.priceTime))throw Error()
  cards=c.cards;editor();fan()
  function describe(check){
   $('status').textContent='Local v'+c.version+' · '+c.at.slice(0,10)+' · TCGplayer USD reference '+new Date(c.priceTime*1000).toISOString().slice(0,10)+'. '+(!check?.at||Date.now()-Date.parse(check.at)>86400000?'Revision unverified. ':check.version!==c.version?'New revision available. ':'Checked '+check.at.slice(0,10)+'. ')+(Date.now()/1000-c.priceTime>86400?'Prices stale. ':'')
  }
  describe(null)
  const check=await revisionCheck
  if(ticket===key&&typeof check?.at==='string'&&Number.isFinite(Date.parse(check.at)))describe(check)
 }catch{if(key===ticket)$('status').textContent='Catalog unavailable. Using last loaded names or IDs.'}
}
$('retry').onclick=data
render();data()
