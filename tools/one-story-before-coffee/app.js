'use strict'
const $=id=>document.getElementById(id), key='coffee.v1'
const defaults={min:13,full:false,id:'126569',pair:false,index:0}
let saved={}
try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
let view={...defaults,...saved.view}, times=saved.times||{}, scrolls=saved.scrolls||{}
let rows=[],historyStack=[],current,audio,choices=[],revision=0,reading=0,delay,broken=false
const stamp=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const author=s=>s.book==='388'?'O. Henry':'Hans Christian Andersen'
const kind=s=>s.decision==='complete'?'Full story':'Abridged tale'
const save=()=>{
 try{localStorage.setItem(key,JSON.stringify({view,times,scrolls}))}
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
 if(!pick)view.index=0; const s=pick?.items[view.index]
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
  if(view.pair&&!view.index){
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
window.addEventListener('pagehide',()=>{audio?.pause();save()})
$('close').onclick=()=>$('reader').close()
$('reader').onclose=()=>{reading++;save()}
$('reader').onscroll=()=>{if($('reader').open&&$('prose').children.length)scrolls[current.id]=$('reader').scrollTop}
$('read').onclick=async()=>{
 const token=++reading,s=current,top=scrolls[s.id]||0
 audio.pause();cancelDelay()
 $('prose').textContent='Opening text…'
 $('reader').showModal()
 try{
  const ps=await (await fetch(s.id+'.json')).json()
  if(token!==reading||s!==current)return
  const h=document.createElement('h2');h.textContent=s.title
  $('prose').replaceChildren(h,...ps.map(p=>{let el=document.createElement('p');el.textContent=p;return el}))
  $('reader').scrollTop=top
 }catch{if(token===reading)$('prose').textContent='Text unavailable. Close to return to audio.'}
}
async function refresh(){
 const token=++revision
 $('notice').textContent='Opening the shelf…'
 try{
  const data=await (await fetch('catalog.json',{signal:AbortSignal.timeout(8000)})).json()
  if(token!==revision)return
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
window.addEventListener('online',refresh)
if(!window.pairs&&view.pair){view.id=view.single;view.pair=false;view.index=0}
$('pairLabel').hidden=!window.pairs
refresh()
