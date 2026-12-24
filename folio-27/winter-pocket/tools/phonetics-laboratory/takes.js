'use strict'
const lanes=['a','b'].map((key,i)=>{
  const el=document.createElement('div')
  el.className='lane'
  el.innerHTML='<div class="line"><b></b><button>● Record</button></div><button class="wave" disabled>No take</button><div hidden><label><span></span><input type="range" min="0" step=".001"></label><label><span></span><input type="range" min="0" step=".001"></label></div>'
  $('tracks').append(el)
  const lane={key,el,title:el.querySelector('b'),rec:el.querySelector('button'),wave:el.querySelector('.wave'),sliders:[...el.querySelectorAll('input')]}
  lane.rec.onclick=()=>record(lane)
  lane.wave.onclick=()=>play(lane)
  lane.sliders.forEach((input,k)=>{
    input.setAttribute('aria-label','Lane '+(i+1)+(k?' end':' start')+' seconds')
    input.oninput=()=>{
      stop()
      const t=lane.take
      if(k)t.end=Math.min(t.buffer.duration,Math.max(t.start+.01,+input.value))
      else t.start=Math.max(0,Math.min(t.end-.01,+input.value))
      draw(lane)
    }
  })
  return lane
})
let ctx,source,busy,recorder,endTake,requesting=false
function context(){return ctx??=new AudioContext()}
let sequence=[],playToken=0,compareTimer
function stop(){
 playToken++
 source?.stop();source=null
 clearTimeout(compareTimer)
 sequence.forEach(n=>{n.onended=null;n.stop()});sequence=[]
 $('alternating').textContent='Play A → B'
 lanes.forEach(l=>l.el.classList.remove('listening'))
}
$('alternating').onclick=async()=>{
 if(sequence.length){stop();$('notice').textContent='Comparison stopped.';return}
 stop()
 const generation=playToken
 try{
   const ac=context()
   await ac.resume()
   if(generation!==playToken||busy||!lanes.every(l=>l.take))return
   const rate=+$('tempo').value
   let when=ac.currentTime+0.03
   for(const [i,l] of lanes.entries()){
     const t=l.take,n=ac.createBufferSource()
     n.buffer=t.buffer;n.playbackRate.value=rate;n.connect(ac.destination)
     sequence.push(n)
     if(!i)l.el.classList.add('listening')
     else{
       compareTimer=setTimeout(()=>{lanes[0].el.classList.remove('listening');l.el.classList.add('listening')},1000*(when-ac.currentTime))
       n.onended=()=>{if(generation===playToken){stop();$('notice').textContent='Heard both takes. Adjust the trim or replay.'}}
     }
     n.start(when,t.start,t.end-t.start);when+=(t.end-t.start)/rate+0.32
   }
   $('alternating').textContent='Stop A → B'
   $('notice').textContent=lanes.map(l=>l.take.label).join(' → ')+' · '+rate+'×'
 }catch{stop();$('notice').textContent='Comparison could not play. Try each take separately.'}
}
$('tempo').onchange=stop
function hush(){
 stop()
 endTake?.()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hush()})
addEventListener('pagehide',hush)
async function play(l){
  stop()
  try{
    const ac=context(),t=l.take,generation=playToken
    await ac.resume()
    if(l.take!==t||generation!==playToken||busy)return
    stop()
    source=ac.createBufferSource()
    source.buffer=t.buffer;source.playbackRate.value=+$('tempo').value
    source.connect(ac.destination)
    source.start(0,t.start,t.end-t.start)
    $('notice').textContent='Replay · '+t.label+' · '+t.start.toFixed(3)+'–'+t.end.toFixed(3)+' s'
  }catch{$('notice').textContent='Playback unavailable. Try recording again.'}
}
function updateLanes(){
  for(const l of lanes){
    l.title.textContent=(l.key==='a'?'A · ':'B · ')+(l.take?.label||state[l.key]||'Choose a match')
    l.rec.disabled=busy?busy!==l||(!requesting&&recorder?.state!=='recording'):!state[l.key]
    l.rec.textContent=busy===l?(requesting?'Cancel':recorder?.state==='recording'?'■ Stop':'Waiting…'):l.take?'● Retake':'● Record'
    l.wave.disabled=!!busy||!l.take
    l.wave.setAttribute('aria-label','Replay '+l.title.textContent)
  }
  const stale=lanes.filter(l=>l.take&&l.take.label!==state[l.key])
  $('mismatch').hidden=!stale.length
  $('mismatch').textContent=stale.map(l=>'Lane '+l.key.toUpperCase()+' holds “'+l.take.label+'”. '+(state[l.key]?'Retake for “'+state[l.key]+'” or save words only.':'Choose a match before retaking.')).join(' ')
  $('clear').disabled=!!busy||!lanes.some(l=>l.take)
  $('alternating').disabled=!!busy||!lanes.every(l=>l.take)
  $('tempo').disabled=!!busy
  $('sequence').hidden=!lanes.some(l=>l.take)
  $('include').disabled=!lanes.some(l=>l.take)
  if($('include').disabled)$('include').checked=false
}
function draw(l){
  const t=l.take
  l.el.lastElementChild.hidden=!t
  if(!t){l.wave.textContent='No take';return}
  const d=t.buffer.duration
  l.wave.innerHTML='<svg viewBox="0 0 320 72" preserveAspectRatio="none"><rect fill="currentColor" opacity=".18" x="'+320*t.start/d+'" width="'+320*(t.end-t.start)/d+'" height="72"/><path stroke="currentColor" stroke-width="2" d="'+t.path+'"/></svg>'
  l.sliders.forEach((input,i)=>{
    input.max=d
    input.value=i?t.end:t.start
    input.previousElementSibling.textContent=(i?'End ':'Start ')+Number(input.value).toFixed(3)+' s'
  })
}
async function decode(t){
  if(!t)return null
  if(t.bytes)t={...t,blob:new Blob([t.bytes],{type:t.mime})}
  const buffer=await context().decodeAudioData(await t.blob.arrayBuffer())
  if(buffer.duration<.02)throw Error()
  const data=buffer.getChannelData(0)
  let path=''
  for(let j=0;j<107;j++){
    let peak=0
    for(let k=Math.floor(j*data.length/107);k<(j+1)*data.length/107;k++)peak=Math.max(peak,Math.abs(data[k]))
    const h=Math.min(35,peak*55)
    path+='M'+(j*3+1)+' '+(36-h)+'V'+(36+h)
  }
  return {...t,buffer,path,end:Math.min(buffer.duration,t.end??buffer.duration)}
}
async function record(l){
  if(busy){
    if(busy===l)endTake?.()
    return
  }
  stop()
  const label=state[l.key],chunks=[]
  busy=l;requesting=true;updateLanes()
  let stream,timer,deadline,closed=false,stopping=false
  const release=()=>{
    clearTimeout(timer)
    stream?.getTracks().forEach(t=>t.stop())
    stream=null
  }
  const finish=message=>{
    if(closed)return
    closed=true
    clearTimeout(deadline)
    release()
    requesting=false;endTake=busy=recorder=null
    updateLanes()
    $('notice').textContent=message
  }
  const failedTake=()=>finish('Could not finish this take. Try recording again. Earlier takes are unchanged.')
  // A recorder can stop without delivering its final event, or the codec can
  // hang. Release the stream and ignore any result from an abandoned take.
  const watch=()=>{deadline??=setTimeout(failedTake,8000)}
  try{
    $('notice').textContent='Waiting for microphone access. You can cancel and keep comparing words.'
    endTake=()=>finish('Recording cancelled. Earlier takes are unchanged.')
    stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(closed){release();return}
    requesting=false
    if(document.hidden){finish('Recording cancelled while away.');return}
    const capture=recorder=new MediaRecorder(stream)
    capture.ondataavailable=e=>{if(!closed)chunks.push(e.data)}
    capture.onerror=failedTake
    capture.onstop=async()=>{
      if(closed)return
      watch();release()
      try{
        const take=await decode({label,start:0,blob:new Blob(chunks,{type:capture.mimeType})})
        if(closed)return
        l.take=take
        draw(l)
        finish('Adjust start and end, then tap the waveform to replay.')
      }catch{failedTake()}
    }
    endTake=()=>{
      if(closed||stopping)return
      stopping=true
      watch()
      try{
        if(capture.state==='recording')capture.stop()
        release()
        if(!closed){$('notice').textContent='Preparing your take…';updateLanes()}
      }catch{failedTake()}
    }
    capture.start()
    timer=setTimeout(endTake,15000)
    $('notice').textContent='Recording '+label+' · stops after 15 seconds'
    updateLanes()
  }catch{
    finish('Microphone unavailable. You can still compare and save words.')
  }
}
$('clear').onclick=()=>{
  if(lanes.some(l=>l.take)&&!confirm('Clear the current recordings? Your saved pairs will stay.'))return
  stop()
  for(const l of lanes){l.take=null;draw(l)}
  $('notice').textContent='Current takes cleared. Saved pairs are unchanged.'
  updateLanes()
}
const database=new Promise((resolve,reject)=>{
  const r=indexedDB.open('sound-pairs-v1',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('pairs',{autoIncrement:true,keyPath:'id'})
  r.onsuccess=()=>resolve(r.result)
  r.onerror=reject
})
async function storage(op,value){
  const db=await database
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('pairs','readwrite')
    const store=tx.objectStore('pairs')
    let request
    if(op==='add'&&!value.takes.some(Boolean)){
      // Check and write in one transaction so a double tap cannot race itself.
      const cursor=store.openCursor()
      cursor.onsuccess=()=>{
        const row=cursor.result
        if(!row){request=store.add(value);return}
        const old=row.value
        // Trail and filter describe how the pair was reached, not the pair.
        if(old.state&&Array.isArray(old.takes)&&!old.takes.some(Boolean)&&['a','b','i'].every(k=>old.state[k]===value.state[k])
            &&JSON.stringify(old.phones)===JSON.stringify(value.phones))return
        row.continue()
      }
    }else request=store[op](value)
    tx.oncomplete=()=>resolve(request?.result)
    tx.onabort=reject
  })
}
function failed(){$('msg').textContent='Browser storage unavailable. Check free space or privacy settings.'}
$('save').onclick=async()=>{
  if(busy){$('msg').textContent='Finish recording before saving.';return}
  try{
    if($('include').checked&&lanes.some(l=>l.take&&l.take.label!==state[l.key])){
      $('msg').textContent='A recording is for a different word. Retake it or uncheck Include current takes.'
      return
    }
    const takes=$('include').checked?lanes.map(({take:t})=>t?{blob:t.blob,start:t.start,end:t.end,label:t.label}:null):[]
    const item={state,phones:[words.get(state.a),words.get(state.b)],takes}
    for(const t of takes)if(t){
      t.mime=t.blob.type
      t.bytes=await t.blob.arrayBuffer()
      delete t.blob
    }
    const id=await storage('add',item)
    $('include').checked=false
    $('msg').textContent=id==null?'Already saved. Choose another contrast to add a new pair.':'Saved in this browser.'
    if(id!=null)announceShelf()
    await refreshList()
  }catch{failed()}
}
async function restore(item){
  if(busy||!state)return
  const {a,b,i}=item.state||{}
  if(!words.has(a)||!words.has(b)||!words.get(a)[i]||!Array.isArray(item.takes)){
    $('msg').textContent='This saved pair is unreadable. Your copy is retained.'
    return
  }
  if(JSON.stringify(item.phones)!==JSON.stringify([words.get(a),words.get(b)])){
    $('msg').textContent='Dictionary changed. This pair is unavailable. Your copy is retained.'
    return
  }
  if(item.takes.some(Boolean)){
    if(lanes.some(l=>l.take)&&!confirm('Replace both current takes with saved audio?'))return
    busy=true;updateLanes();stop()
    try{
      const saved=await Promise.all(item.takes.map(decode))
      lanes.forEach((l,i)=>{l.take=saved[i];draw(l)})
    }catch{$('msg').textContent='Saved audio unavailable. Opening the words only.'}
    finally{busy=null;updateLanes()}
  }
  change({...item.state,trail:Array.isArray(item.state.trail)?item.state.trail:[]})
  $('score').scrollIntoView({block:'center'})
}
async function refreshList(){
  const items=await storage('getAll')
  $('saved').replaceChildren()
  items.reverse().forEach(item=>{
    const row=document.createElement('div')
    row.className='items'
    const open=document.createElement('button'),remove=document.createElement('button')
    open.textContent=item.state?.a&&item.state?.b?item.state.a+' / '+item.state.b+(Array.isArray(item.takes)&&item.takes.some(Boolean)?' · audio':''):'Unreadable pair'
    open.onclick=()=>restore(item)
    remove.textContent='Delete'
    remove.onclick=async()=>{
      if(!confirm('Delete this saved pair and its saved takes?'))return
      try{await storage('delete',item.id);announceShelf();await refreshList()}catch{failed()}
    }
    row.append(open,remove)
    $('saved').append(row)
  })
}
// The world and Full app share IndexedDB. Send only an invalidation,
// never words or audio. Keep the current comparison and unsaved takes intact.
let shelfUpdates
function announceShelf(){try{shelfUpdates?.postMessage('changed')}catch{}}
function watchShelf(){
  try{
    shelfUpdates=new BroadcastChannel('sound-pairs-v1.shelf')
    shelfUpdates.onmessage=()=>refreshList().catch(failed)
  }catch{shelfUpdates=null}
}
watchShelf()
window.addEventListener('pagehide',()=>{shelfUpdates?.close();shelfUpdates=null})
window.addEventListener('pageshow',e=>{if(e.persisted){watchShelf();refreshList().catch(failed)}})
document.addEventListener('visibilitychange',()=>{
  if(!shelfUpdates&&!document.hidden)refreshList().catch(failed)
})
refreshList().catch(failed)
load()

$('jumpTakes').onclick=()=>{
 $('recording').scrollIntoView({block:'start'})
 $('tracks').querySelector('button').focus({preventScroll:true})
}
