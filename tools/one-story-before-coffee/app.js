'use strict'
const $=id=>document.getElementById(id), key='coffee.v1'
const defaults={min:13,full:false,id:'126569',pair:false,index:0}
/* bindings: tab guard */
// Keep stale tabs from replacing a newer saved version. Read the actual
// bytes again before writing, even when storage events have been delayed.
const deviceSave=(()=>{
 const baseline=new Map()
 let blocked=false
 function read(id){
  const raw=localStorage.getItem(id)
  baseline.set(id,raw)
  return raw
 }
 function current(){
  if(blocked)return false
  for(const [id,raw] of baseline){
   if(localStorage.getItem(id)===raw)continue
   blocked=true
   const bar=document.createElement('section')
   bar.id='otherDeviceSave'
   bar.setAttribute('role','status')
   bar.setAttribute('aria-label','Save conflict')
   bar.style.cssText='position:sticky;top:0;z-index:50;display:flex;flex-flow:row nowrap;align-items:center;gap:10px;padding:10px;background:#fff1ce;color:#352218;border-bottom:2px solid #a26935;font:15px/1.35 system-ui;letter-spacing:normal;grid-column:1/-1'
   const message=document.createElement('span')
   message.textContent='Another tab saved changes. Edits here are temporary. Copy what you need before reloading.'
   const restore=document.createElement('button')
   restore.type='button'
   restore.style.cssText='min-height:44px;border:none;background:#492f24;color:#fff4dc;font:600 15px/1.25 system-ui;padding:8px 12px;border-radius:5px;flex:0 0 90px'
   restore.textContent='Load latest'
   restore.onclick=()=>location.reload()
   bar.append(message,restore)
   document.body.prepend(bar)
   const status=document.getElementById('save')
   if(status?.tagName==='SPAN')status.textContent='This tab only'
   const info=document.getElementById('status')
   if(info?.textContent.includes('Saved on this device'))info.textContent=info.textContent.replace('Saved on this device','This tab only')
   return false
  }
  return true
 }
 function write(id,value){
  if(!baseline.has(id))throw Error('Storage unavailable')
  if(!current())return false
  if(value!==baseline.get(id))localStorage.setItem(id,value)
  baseline.set(id,value)
  return true
 }
 function check(event){
  if(event.key&&!baseline.has(event.key))return
  try{current()}catch{} // Each app already handles denied storage.
 }
 addEventListener('storage',check)
 addEventListener('pageshow',check)
 return {read,write,get blocked(){return blocked}}
})()
/* end bindings: tab guard */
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
let saved={}
try{saved=readLocal(key,deviceSave.read)||{}}catch{}
let view={...defaults,...saved.view}, times=saved.times||{}, scrolls=saved.scrolls||{}
let rows=[],historyStack=[],current,audio,choices=[],revision=0,reading=0,delay,broken=false
const stamp=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const author=s=>s.book==='388'?'O. Henry':'Hans Christian Andersen'
const kind=s=>s.decision==='complete'?'Full story':'Abridged tale'
const save=()=>{
 try{deviceSave.write(saveAddress(key),JSON.stringify({view,times,scrolls,places,typeLevel}))}
 catch{$('notice').textContent='Storage unavailable. Positions may disappear on reload.'}
}
for(let n=3;n<=30;n++)$('budget').add(new Option(n+' min',n))
const fits=(s,min)=>s.seconds<=min*60
function singles(){
 return rows.filter(s=>fits(s,view.min)&&(!view.full||s.decision==='complete')).sort((a,b)=>b.seconds-a.seconds)
}
function render(){
 const list=singles()
 choices=view.pair?window.pairs(list,view.min*60):list.map(s=>({items:[s],total:s.seconds}))
 let pick=choices.find(c=>c.items.map(s=>s.id).join('/')===view.id)||choices[0]
 if(pick)view.id=pick.items.map(s=>s.id).join('/')
 if(!pick?.items[view.index])view.index=0
 const s=pick?.items[view.index]
 $('another').hidden=choices.length<2
 $('another').onclick=()=>{
  const next=choices[(choices.indexOf(pick)+1)%choices.length]
  if(next)change({id:next.items.map(r=>r.id).join('/')})
 }
 $('budget').value=view.min
 $('pair').checked=view.pair
 $('full').checked=view.full
 $('undo').disabled=!historyStack.length
 $('player').hidden=$('actions').hidden=!s
 $('title').textContent=s?.title||'A little more time?'
 $('tag').textContent=s?(view.pair?(view.index+1)+' of 2 · ':'')+kind(s)+' · '+stamp(s.seconds):'No match'
 $('credit').textContent=s?author(s)+' · Read by '+s.reader:'Try a longer break or include abridged tales.'
 $('fit').textContent=s?(view.pair?stamp(pick.total)+' with 30 s pause · ':'')+stamp(view.min*60-pick.total)+' left in your break':''
 const box=$('ribbon'),mark=view.mark
 box.replaceChildren()
 function ribbon(items){
   const track=document.createElement('div')
   const times=items.map(r=>r.seconds)
   if(items.length===2)times.splice(1,0,30)
   const width=Math.max(view.min*60,times.reduce((a,b)=>a+b,0))
   for(const time of times){
     const section=document.createElement('i')
     section.style.width=time/width*100+'%'
     track.append(section)
   }
   box.append(track)
 }
 function action(label,patch){
   const b=document.createElement('button')
   b.textContent=label
   b.onclick=()=>{change(patch);$('title').tabIndex=-1;$('title').focus({preventScroll:true})}
   box.append(b)
 }
 if(s){
   if(view.pair)box.append(pick.items.map(r=>r.title).join(' + '))
   ribbon(pick.items)
 }
 if(mark){
   const items=mark.id.split('/').map(id=>rows.find(r=>r.id===id))
   if(items.every(Boolean)&&(!mark.pair||window.pairs)){
     const total=items.reduce((t,r)=>t+r.seconds,mark.pair?30:0)
     const diff=total-(pick?.total||0)
     const p=document.createElement('p')
     p.textContent='Kept · '+items.map(r=>r.title).join(' + ')+' · '+stamp(total)+(total>view.min*60?' · over break by '+stamp(total-view.min*60):pick&&diff?' · '+stamp(Math.abs(diff))+(diff>0?' longer':' shorter'):'')
     box.append(p)
     if(mark.id!==view.id||mark.min!==view.min||mark.index!==view.index||mark.full!==view.full){
       if(total<=view.min*60)ribbon(items)
       action('Return to '+mark.min+' min',mark)
     }
   }else box.append('Kept selection unavailable.')
   action('Let go',{mark:null,index:view.index})
 }else if(s){
   const {mark,...original}=view
   action('Keep to compare',{mark:original,index:view.index})
 }
 $('read').hidden=s?.decision!=='complete'
 $('read').textContent=s&&scrolls[s.id]>35?'Continue reading':'Read along'
 $('next').hidden=!view.pair
 $('next').textContent=view.index?'First story':'Second story'
 $('source').href=s?.link||''
 $('count').textContent=choices.length+(view.pair?' pairs':' '+(choices.length===1?'story':'stories'))+' in '+view.min+' min'
 let now=$('now')
 if(!now){now=document.createElement('div');now.id='now';$('player').prepend(now)}
 now.textContent=s?.title||''
 const buttons=choices.map((c,i)=>{
  const id=c.items.map(t=>t.id).join('/')
  const b=document.createElement('button'), time=document.createElement('span'), sub=document.createElement('small')
  const active=id===view.id
  b.setAttribute('aria-pressed',active)
  b.textContent=(active?'✓ ':'')+c.items.map(t=>t.title).join(' + ')
  time.textContent=stamp(c.total)
  sub.textContent=c.items.map(t=>kind(t)+(times[t.id]?' · Resume '+stamp(times[t.id]):'')).join(' + ')
  b.append(time,sub)
  b.onclick=()=>{change({id,index:0});$('title').tabIndex=-1;$('title').focus();$('title').scrollIntoView({block:'center'})}
  const row=document.createElement('div'), quick=document.createElement('button')
  row.className='story'
  quick.className='quick'
  quick.textContent='▶'
  quick.setAttribute('aria-label','Play '+c.items.map(t=>t.title).join(' then '))
  quick.onclick=()=>{
   if(!active)change({id,index:0})
   start()
   $('list').children[i].lastChild.focus({preventScroll:true})
  }
  row.append(b,quick)
  return row
 })
 $('list').replaceChildren(...buttons)
 $('browseShelf').hidden=!choices.length
 $('browseShelf').textContent='Browse '+choices.length+(view.pair?' pairs':choices.length===1?' story':' stories')
 $('browseShelf').onclick=()=>{
  const target=$('list').querySelector('[aria-pressed=true]')||$('list').querySelector('button')
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'center'})
 }
 if(s?.id!==current?.id)loadAudio(s)
 current=s
 save()
}
function change(patch){
 historyStack.push({...view})
 cancelDelay()
 view={...view,index:0,...patch}
 render()
}
$('budget').onchange=()=>change({min:+$('budget').value,id:''})
$('full').onchange=()=>change({full:$('full').checked,id:''})
$('reset').onclick=()=>change({...defaults,mark:null})
$('undo').onclick=()=>{cancelDelay();view=historyStack.pop();render()}
$('pair').onchange=()=>change({pair:$('pair').checked,id:$('pair').checked?'':view.single,single:view.id})
$('next').onclick=()=>change({index:1-view.index})
function cancelDelay(){clearTimeout(delay);delay=null;$('error').textContent=''}
function progress(){
 if(!current)return
 const t=times[current.id]||0
 updateListen()
 $('elapsed').textContent=stamp(t)
 $('bar').value=t
 $('bar').setAttribute('aria-valuetext',stamp(t))
 $('play').textContent=broken?'Retry audio':!audio.paused?'Ⅱ Pause':t?'▶ Resume':'▶ Play'
}
function loadAudio(s){
 cancelDelay()
 if(audio){const old=audio;audio=null;old.pause();old.removeAttribute('src');old.load()}
 if(!s)return
 current=s
 broken=false
 const a=audio=new Audio()
 a.preload='metadata'
 const event=(name,fn)=>a.addEventListener(name,()=>{if(audio===a)fn()})
 const fail=()=>{broken=true;$('error').textContent='Audio unavailable. Retry or pick another story.';progress()}
 event('error',fail)
 event('loadedmetadata',()=>{
  if(times[s.id]>=a.duration)times[s.id]=0
  if(times[s.id])a.currentTime=times[s.id]
  progress()
 })
 event('timeupdate',()=>{
  if(a.readyState&&!a.ended){times[s.id]=a.currentTime;progress()}
 })
 event('pause',()=>{if(a.readyState&&!a.ended)times[s.id]=a.currentTime;save();progress()})
 event('play',progress)
 event('playing',()=>{$('error').textContent=''})
 event('waiting',()=>{$('error').textContent='Loading audio…'})
 event('ended',()=>{
  times[s.id]=0
  a.currentTime=0
  render();progress()
  if(view.pair&&!view.index&&!$('reader').open){
   $('error').textContent='30 second pause before story two. Play to repeat.'
   delay=setTimeout(()=>{change({index:1});start()},30000)
  }
 })
 $('duration').textContent=stamp(s.seconds)
 $('bar').max=s.seconds
 a.src='audio/'+s.id+'.mp3'
 progress()
}
function start(){
 cancelDelay()
 if(broken)loadAudio(current)
 const a=audio
 a.play().catch(()=>{if(a===audio&&!broken)$('error').textContent='Tap Play to start listening.'})
}
$('play').onclick=()=>audio.paused||broken?start():audio.pause()
function seek(t){
 cancelDelay()
 if(!audio.readyState)return
 audio.currentTime=Math.max(0,Math.min(audio.duration-.05,t))
 times[current.id]=audio.currentTime
 progress();save()
}
$('bar').oninput=()=>seek(+$('bar').value)
$('back').onclick=()=>seek(audio.currentTime-15)
$('ahead').onclick=()=>seek(audio.currentTime+15)
function keepPlace(){
 if(audio?.readyState&&!audio.ended&&current)times[current.id]=audio.currentTime
 save()
}
window.addEventListener('pagehide',()=>{audio?.pause();keepPlace()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)keepPlace()})
/* bindings: reading */
const folio=$('reader'), prose=$('prose'), places=saved.places||{}
let typeLevel=[0,1,2,3].includes(saved.typeLevel)?saved.typeLevel:1
let openedId=null,bookmarkDelay=0
const etching={
 '126569': '<circle cx="75" cy="10" r="6"/><rect x="71" y="16" width="8" height="6"/><circle cx="75" cy="43" r="23"/><circle cx="75" cy="43" r="19"/><path d="M75 28v4m0 22v4m-15-15h4m22 0h4M75 34v9l-9 6M81 10Q118 0 125 29T96 63" stroke-dasharray="2 2"/><path d="M75 34v9l-9 6"/>',
 '126578': '<path d="M41 43l-6-10 10-9 7 3 8-13h9l7 4 8-3 6 10 13 1 8 8-6 5-8-5-6 6 5 9-9 12H60L50 51l4-12-7-3Z"/><path d="M54 39L60 23M91 40L84 21M67 42q7-4 13 0l-6 5-7-5Zm7 5q-4 10-10 4m10-4q4 10 10 4M61 64h25"/><circle cx="66" cy="34" r="1.6"/><circle cx="82" cy="34" r="1.6"/>',
 '126588': '<path d="M60 62h30M69 62l3-23m6 0 3 23M66 38h18l5-21H61Zm-7-24h32L75 5Zm12 23-2-20m10 20 2-20M48 25h-8m9 10-9 4m11-24-7-4M102 25h8m-9 10 9 4m-11-24 7-4"/><circle cx="75" cy="27" r="2"/>',
 '126590': '<g transform="rotate(-11 75 35)"><rect x="40" y="16" width="70" height="45"/><path d="M40 16l35 27 35-27M40 61l27-23m43 23-27-23"/><circle fill="#fff5dc" cx="75" cy="41" r="7"/><path d="M72 41h6m-3-3v6"/></g>'
}
function frontispiece(id){
 const el=document.createElementNS('http://www.w3.org/2000/svg','svg')
 el.setAttribute('viewBox','0 0 150 73');el.setAttribute('aria-hidden','true')
 el.innerHTML='<g fill="none" stroke="#86502c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 38h23M8 42h14m106 0h14m-17-4h23M12 32l4-5 4 5-4 5Z M130 32l4-5 4 5-4 5Z"/>'+(etching[id]||'')+'</g>'
 return el
}
function updateListen(){
 if(!folio.open||!current)return
 $('folioListen').textContent=broken?'Retry':audio.paused?'▶ Play':'Ⅱ Pause'
 const message=$('error').textContent
 if($('folioInfo').textContent!==message)$('folioInfo').textContent=message
}
new MutationObserver(updateListen).observe($('error'),{childList:true,subtree:true,characterData:true})
$('folioListen').onclick=()=>$('play').click()
function typeset(){
 prose.style.fontSize=[1.05,1.2,1.38,1.6][typeLevel]+'rem'
 $('largerType').disabled=typeLevel===3
 $('smallerType').disabled=typeLevel===0
}
const pageLine=()=>$('folioTools').getBoundingClientRect().bottom
function markPlace(){
 if(!openedId)return
 const top=folio.scrollTop
 const max=Math.max(0,folio.scrollHeight-folio.clientHeight)
 const pos=max?Math.max(0,Math.min(1,top/max)):0
 $('folioProgress').value=pos*100
 scrolls[openedId]=top
 const y=pageLine()
 const pars=prose.querySelectorAll('p')
 let lo=0,hi=pars.length-1
 while(lo<hi){
  const m=(hi+lo+1)>>1
  if(pars[m].getBoundingClientRect().top<=y)lo=m
  else hi=m-1
 }
 const box=pars[lo]?.getBoundingClientRect()
 places[openedId]=!box||box.top>y?null:{paragraph:lo,fraction:Math.min(1,(y-box.top)/Math.max(1,box.height)),end:pos>.999}
}
function placePage(id){
 const place=places[id],p=prose.querySelectorAll('p')[place?.paragraph]
 if(place?.end)folio.scrollTop=folio.scrollHeight
 else if(p){
  const box=p.getBoundingClientRect()
  folio.scrollTop+=box.top-pageLine()+box.height*place.fraction
 }else folio.scrollTop=scrolls[id]||0
 markPlace()
}
function resizeType(diff){
 markPlace()
 typeLevel=Math.max(0,Math.min(3,typeLevel+diff))
 typeset()
 if(openedId)placePage(openedId)
 save()
}
$('smallerType').onclick=()=>resizeType(-1)
$('largerType').onclick=()=>resizeType(1)
$('folioStart').onclick=()=>{folio.scrollTop=0;$('close').focus({preventScroll:true});markPlace();save()}
$('close').onclick=()=>folio.close()
folio.onclose=()=>{
 reading++
 if(openedId)$('read').textContent=scrolls[openedId]>35?'Continue reading':'Read along'
 openedId=null
 clearTimeout(bookmarkDelay);save()
}
folio.onscroll=()=>{
 if(!folio.open||!openedId)return
 markPlace();clearTimeout(bookmarkDelay);bookmarkDelay=setTimeout(save,220)
}
$('read').onclick=async()=>{
 const token=++reading,s=current
 if(!s||s.decision!=='complete')return
 clearTimeout(delay);delay=null
 if(!broken&&$('error').textContent.startsWith('30 second pause'))$('error').textContent=''
 openedId=null
 prose.textContent='Opening text…'
 $('folioStart').hidden=true
 $('folioProgress').value=0
 folio.showModal()
 folio.scrollTop=0
 typeset();updateListen()
 try{
  const reply=await fetch(s.id+'.json',{signal:AbortSignal.timeout(8000)})
  if(!reply.ok)throw Error()
  const ps=await reply.json()
  if(!Array.isArray(ps)||!ps.length||ps.some(p=>typeof p!=='string'))throw Error()
  if(token!==reading||s!==current||!folio.open)return
  const h=document.createElement('h2');h.textContent=s.title
  const by=document.createElement('small');by.textContent=author(s)
  prose.replaceChildren(frontispiece(s.id),h,by,...ps.map(p=>{const el=document.createElement('p');el.textContent=p;return el}))
  $('folioStart').hidden=false
  openedId=s.id
  placePage(s.id)
 }catch{
  if(token!==reading||!folio.open)return
  prose.textContent='Text unavailable. Your reading position is unchanged. '
  const retry=document.createElement('button')
  retry.textContent='Try the text again'
  retry.onclick=()=>$('read').click()
  prose.append(retry)
 }
}
/* end bindings: reading */
async function refresh(){
 const token=++revision
 $('notice').textContent='Opening the shelf…'
 try{
  const data=await (await fetch('catalog.json',{signal:AbortSignal.timeout(8000)})).json()
  if(token!==revision)return
  if($('reader').open){$('notice').textContent='';return}
  if(!data.stories.length)throw Error('No reviewed stories available.')
  rows=data.stories
  const date=new Date(data.updated)
  $('updated').textContent='Catalog · '+date.toLocaleDateString(undefined,{dateStyle:'medium'})
  $('notice').textContent=Date.now()-date>604800000?'Catalog over a week old. Using saved stories.':''
  $('app').hidden=false
  render()
 }catch(e){
  if(token===revision)$('notice').textContent=(e.message.startsWith('No reviewed')?e.message:'Shelf unavailable.')+(rows.length?' Keeping your selection.':' Try reloading.')
 }
}
$('retry').onclick=refresh
window.addEventListener('online',()=>{if(!$('reader').open)refresh()})
if(!window.pairs&&view.pair){view.id=view.single;view.pair=false;view.index=0}
$('pairLabel').hidden=!window.pairs
refresh()
