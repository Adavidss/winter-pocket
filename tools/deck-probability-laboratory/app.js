'use strict'
const $=id=>document.getElementById(id),copy=x=>JSON.parse(JSON.stringify(x)),role=['Other','A','B','A+B']
const sample=[20932152,9742784,63977008,77202120,52840598,25652655,56286179,19642774,40348946,56897896,48421595,96182448,97682931,71971554]
function demo(){
 const deck={main:sample.flatMap((id,i)=>i===0?[id,id]:i===13?[id]:[id,id,id]).concat(48355999),extra:[],side:[],roles:{20932152:1,9742784:2,48355999:1}}
 return {deck,original:copy(deck),k:5,rule:'a',index:2,example:true}
}
let vault={view:demo(),saved:[]}
try{vault=JSON.parse(localStorage.getItem('firstDraw1'))||vault}catch{}
let view=vault.view,cards={},historyStack=[],hand=[],revision=0,ticket=0
const worker=new Worker('odds.js')
function persist(){
 vault.view=view
 try{localStorage.setItem('firstDraw1',JSON.stringify(vault));$('alert').textContent='';return true}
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
function change(fn){
 historyStack.push(copy(view));if(historyStack.length>100)historyStack.shift()
 fn();persist();render()
}
function swap(id){change(()=>{view.deck.main[view.index]=id})}
function deal(){
 const pool=view.deck.main.map((_,i)=>i)
 hand=Array.from({length:view.k},()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0])
 fan()
}
function fan(){
 const ids=hand.map(i=>view.deck.main[i]),m=ids.map(id=>mask(id))
 const a=m.filter(x=>x&1).length,b=m.filter(x=>x&2).length
 const win=view.rule==='a'?a:view.rule==='aa'?a>=2:a&&b&&m.filter(Boolean).length>=2
 $('outcome').textContent=(win?'Hit':'Miss')+' · '+a+' A / '+b+' B'
 $('fan').replaceChildren();$('readout').textContent=''
 ids.forEach((id,i)=>{
  const el=document.createElement('div'),r=m[i],t=(i-(ids.length-1)/2)/Math.max(2,(ids.length-1)/2)
  el.className='card m'+r
  el.style.transform='translateY('+t*t*9+'px) rotate('+t*8+'deg)'
  el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label','Show '+name(id)+' · '+role[r]);el.onclick=()=>{$('readout').textContent=name(id)+' · '+role[r]+' · #'+id};el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}}
  el.innerHTML='<em>'+role[r]+'</em><svg aria-hidden="true" viewBox="0 0 60 50"><g stroke="#ffc977" fill="none"><circle cx="30" cy="22" r="17"/><circle cx="30" cy="22" r="14"/><path d="M2 44L22 20L38 44Z M20 44L41 15L58 44Z" fill="#785988"/><path d="M2 44H58M30 3L33 12L40 14L33 16L30 25L27 16L20 14L27 12Z" fill="#ffcf81"/></g></svg>'
  const title=document.createElement('span');title.textContent=cards[id]?name(id):String(id);if(!cards[id])title.style.fontSize="9px";el.append(title)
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
 editor();deal()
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
$('deal').onclick=deal
$('size').onchange=e=>change(()=>view.k=+e.target.value)
$('rule').onchange=e=>change(()=>view.rule=e.target.value)
$('undo').onclick=()=>{if(historyStack.length){view=historyStack.pop();persist();render()}}
$('pin').onclick=()=>change(()=>view.original=copy(view.deck))
$('reset').onclick=()=>change(()=>view.deck=copy(view.original))
$('load').onclick=()=>$('importBox').showModal()
$('file').onchange=async e=>{if(e.target.files[0])$('ydk').value=await e.target.files[0].text()}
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
$('save').onclick=()=>{
 $('list').replaceChildren();$('warning').textContent=''
 vault.saved.forEach(s=>btn('list','Open · '+s.name,()=>{change(()=>view=copy(s.view));$('variants').close()}))
 $('variants').showModal()
}
$('demo').onclick=()=>{change(()=>view=demo());$('variants').close()}
$('store').onclick=()=>{
 const n=$('title').value.trim()
 if(!n||vault.saved.some(s=>s.name===n)){$('warning').textContent='Choose a unique name.';return}
 vault.saved.push({name:n,view:copy(view)})
 if(!persist()){vault.saved.pop();$('warning').textContent='Save failed.';return}
 $('title').value='';$('variants').close()
}
async function data(){
 const key=++ticket
 const read=async path=>(await fetch(path+'.json',{cache:'no-store'})).json()
 try{
  const [c,check]=await Promise.all([read('catalog'),read('check').catch(()=>null)])
  if(ticket!==key)return
  if(!c.cards?.[20932152])throw Error()
  cards=c.cards;editor();fan()
  $('status').textContent='Local v'+c.version+' · '+c.at.slice(0,10)+' · TCGplayer USD reference '+new Date(c.priceTime*1000).toISOString().slice(0,10)+'. '+(!check?.at||Date.now()-Date.parse(check.at)>86400000?'Revision unverified. ':check.version!==c.version?'New revision available. ':'Checked '+check.at.slice(0,10)+'. ')+(Date.now()/1000-c.priceTime>86400?'Prices stale. ':'')
 }catch{if(key===ticket)$('status').textContent='Catalog unavailable. Using last loaded names or IDs.'}
}
$('retry').onclick=data
render();data()
