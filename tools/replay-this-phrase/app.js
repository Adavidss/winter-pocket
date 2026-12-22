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

const $=id=>document.getElementById(id)
const key='phrase.radio.v1'
let list=[],episode,audio,rows=[],start=0,end=0,history=[],origin=null,looping=false,seq=0,saved=null,compatible=false,cycles=0
const segmenter=Intl.Segmenter && new Intl.Segmenter('ja',{granularity:'word'})
const stamp=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
function note(s){$('notice').textContent=s}
function save(){
 if(!compatible)return
 saved={guid:episode.guid,source:episode.source,version:episode.version,start,end,a:rows[start][0],b:rows[end][1],origin,looping,time:audio.currentTime}
 try{notebook.setItem(key,JSON.stringify(saved))}catch{note('Browser storage unavailable. Positions will expire.')}
}
function stop(){
 seq++;looping=false;compatible=false
 if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null}
 $('dial').hidden=!episode
 $('player').replaceChildren()
 $('practice').hidden=$('actions').hidden=true
 $('check').hidden=false
 $('term').value=''
 $('wave').replaceChildren()
 rows=[];history=[];origin=null;start=end=0
}
async function library(){
 const section=document.querySelector('main section')||document.querySelector('section')
 section.hidden=true
 stop()
 const id=seq
 $('dial').hidden=true
 $('earlier').disabled=$('later').disabled=true
 $('check').disabled=$('episodes').disabled=$('kind').disabled=true
 note('Checking feeds…')
 try{
 const data=await (await fetch('/library')).json()
 if(id!==seq)return
 list=Object.values(data).flatMap(x=>x.items)
 $('dates').textContent=Object.entries(data).map(([k,x])=>k+' · '+x.items.filter(e=>e.sub).length+'/'+x.items.length+' timed · '+(x.date?new Date(x.date*1000).toLocaleDateString():'unavailable')+(x.failed || Date.now()/1000-x.date>=86400?' (stale)':'')).join('   /   ')
 if(!list.length)throw Error()
 try{saved=JSON.parse(notebook.getItem(key))}catch{}
 $('kind').disabled=false
 populate(true)
 }catch{if(id===seq)note('Library unavailable. Reconnect and reload.')}finally{if(id===seq||episode)section.hidden=false}
}
function searchLibrary(){
 const normalize=t=>t.normalize('NFKC').toLowerCase().trim()
 const q=normalize($('lookup').value)
 $('matches').hidden=!q
 $('picks').replaceChildren()
 if(!q)return
 const hits=[...$('episodes').options].filter(o=>normalize(o.text+' '+list[o.value].show).includes(q))
 $('found').textContent=hits.length?hits.length+' found':'No match. Try a shorter title or switch groups.'
 $('picks').scrollTop=0
 for(const hit of hits){
  const b=document.createElement('button')
  b.textContent=hit.text
  b.onclick=()=>{
   if($('episodes').value!==hit.value){$('episodes').value=hit.value;choose()}
   $('lookup').value=''
   searchLibrary()
   $('episodes').focus()
  }
  $('picks').append(b)
 }
}
$('lookup').oninput=searchLibrary
function populate(restore=false){
 $('check').textContent='Check timing & audio'
 const options=list.filter(x=>!!x.sub===!$('kind').selectedIndex)
 $('episodes').replaceChildren(...options.map(x=>new Option(x.source+' · '+x.title,list.indexOf(x))))
 $('episodes').disabled=!options.length
 searchLibrary()
 const prev=restore && options.find(x=>x.guid===saved?.guid&&x.source===saved.source)
 if(prev)$('episodes').value=list.indexOf(prev)
 choose()
}
function choose(){
 stop()
 episode=list[$('episodes').value]
 const index=$('episodes').selectedIndex,count=$('episodes').length
 $('position').textContent=count?(index+1)+' / '+count:'No episodes'
 $('earlier').disabled=index<=0
 $('later').disabled=index<0||index>=count-1
 $('dial').hidden=!episode
 if(episode){
  $('tuning').style.setProperty('--tune',((index+.5)/count*100)+'%')
  $('band').textContent=episode.source
  $('mode').textContent=episode.sub?'Listen on repeat':'Listen straight through'
  $('steps').textContent=episode.sub?'Check this recording, then select up to three cues. Loop the phrase and return to where you left off.':'This episode has no timing track. Switch to timed attachments to find a phrase to practice.'
 }
 $('check').disabled=!episode
 $('cover').hidden=true
 $('title').textContent=$('credit').textContent=$('info').textContent=''
 $('credit').removeAttribute('href')
 if(!episode)return note('No episodes in this group.')
 $('title').textContent=episode.title
 $('credit').textContent=episode.show+' ↗'
 $('credit').href=episode.link
 $('cover').onload=()=>$('cover').hidden=false
 $('cover').onerror=()=>$('cover').hidden=true
 $('cover').removeAttribute('src')
 if(episode.image)$('cover').src=episode.image
 const same=saved?.guid===episode.guid && saved.source===episode.source
 if(same && saved.version!==episode.version){saved=null;try{notebook.removeItem(key)}catch{};note('Recording changed. Saved positions cleared.')}
 else note(!episode.sub?'Audio only · No timed attachment.':same?'Check this episode to restore your phrase.':'Timing and seeking have not been checked yet.')
 $('check').textContent=episode.sub?'Check timing & audio':'Open audio'
 $('check').disabled=false
}
function canSeek(t){
 for(let i=0;i<audio.seekable.length;i++)if(t>=audio.seekable.start(i)&&t<=audio.seekable.end(i))return true
 return false
}
function seek(t){
 if(!canSeek(t)){note('This position is unavailable. Reload to retry.');looping=false;render();return false}
 audio.currentTime=t
 return true
}
function play(){
 const id=seq
 audio.play().catch(e=>{if(id===seq && e.name!=='AbortError'){looping=false;note('Playback blocked. Press Play or reload.');render()}})
}
async function openEpisode(){
 stop()
 const id=seq,e=episode
 const timeout=setTimeout(()=>{if(id===seq&&!compatible){stop();note('Audio took too long. Try again.');$('check').disabled=false}},50000)
 $('check').disabled=true
 note('Checking audio…')
 const a=audio=document.createElement('audio')
 $('dial').hidden=true
 a.controls=true;a.preload='metadata';a.src=e.url
 a.onerror=()=>{if(seq===id){stop();note('Audio unavailable. Retry or choose another episode.');$('check').disabled=false}}
 if(!e.sub){clearTimeout(timeout);$('player').append(a);$('check').hidden=true;return note('Audio only · No timed attachment.')}
 try{
 const res=await fetch('/check',{method:'POST',headers:{'X-Local':'phrase'},body:JSON.stringify(e)})
 if(!res.ok)throw Error()
 let cues=await res.json()
 if(seq!==id)return
 for(let i=0;i<180 && !canSeek(cues[0][0]);i++){
 await new Promise(r=>setTimeout(r,100))
 if(id!==seq)return
 }
 if(!Number.isFinite(a.duration)||!canSeek(cues[0][0]))throw Error()
 rows=cues.filter(x=>x[1]<=a.duration && canSeek(x[0]))
 if(!rows.length)throw Error()
 $('player').append(a)
 $('check').hidden=true
 $('practice').hidden=$('actions').hidden=false
 $('info').textContent=rows.length+' of '+cues.length+' cues seekable · '+stamp(a.duration)
 $('jump').max=rows.length
 note('Ready · Choose a cue or play the episode.')
 if(saved?.guid===e.guid&&saved.source===e.source&&saved.version===e.version){
 if(rows[saved.start]?.[0]===saved.a&&rows[saved.end]?.[1]===saved.b){
 start=saved.start;end=saved.end;origin=saved.origin
 seek(saved.looping?saved.a:saved.time)
 note('Phrase restored · Press play or loop to resume.')
 }else note('Cues changed. Starting fresh.')
 }
 clearTimeout(timeout);compatible=true;cycles=0;a.playbackRate=+$('rate').value
 a.ontimeupdate=()=>{if(seq===id){tick();save()}}
 a.onended=()=>{if(seq===id&&looping)repeat(true)}
 a.onplay=()=>{if(seq===id&&!looping)follow()}
 render();save()
 }catch{if(id===seq){stop();note('Timed cues or seeking unavailable. Reload or try another episode.');$('check').disabled=false}}
}
function follow(){
 const idx=Math.max(0,rows.findLastIndex(r=>r[0]<=audio.currentTime))
 if(idx>=0&&idx!==start){start=end=idx;render()}
}
$('rate').onchange=()=>{if(audio)audio.playbackRate=+$('rate').value}
$('rounds').onchange=()=>{cycles=0}
$('blind').onclick=()=>{
 const muted=$('blind').getAttribute('aria-pressed')!=='true'
 $('phrase').hidden=muted
 $('blind').setAttribute('aria-pressed',String(muted))
 $('blind').textContent=muted?'Show text':'Hide text'
}
function repeat(ended){
 cycles++
 if(+$('rounds').value&&cycles>=+$('rounds').value){
    looping=false;audio.pause();seek(rows[start][0]);render();save()
    note('Finished '+cycles+' listen'+(cycles>1?'s':'')+'. Try saying it aloud.')
    return
 }
 if(seek(rows[start][0])){
   if(ended)play()
   note('Repeating · '+cycles+' completed')
 }
}
function tick(){
 if(!compatible||audio.seeking||audio.paused)return
 if(looping){
 if(audio.currentTime>=rows[end][1]||audio.currentTime<rows[start][0]-.05){
 repeat(false)
 }
 }else follow()
}
setInterval(tick,25)
let matches=[]
$('term').oninput=drawIndex
function drawIndex(){
 const normalize=s=>s.normalize('NFKC').replace(/\s/g,'').toLowerCase()
 const q=normalize($('term').value)
 matches=rows.flatMap(([a,b,text],i)=>!q||normalize(text).includes(q)?[i]:[])
 const count=Math.min(9,rows.length)
 const bins=Array.from({length:count},()=>[])
 for(const i of matches)bins[Math.floor(i*count/rows.length)].push(i)
 const peak=Math.max(1,...bins.map(b=>b.length))
 $('wave').replaceChildren(...bins.map((bin,k)=>{
  const b=document.createElement('button')
  b.disabled=!bin.length
  b.style.setProperty('--h',100*bin.length/peak+'%')
  b.style.setProperty('--ink',q?'#ffac72':'#95d4ca')
  b.setAttribute('aria-current',Math.floor(start*count/rows.length)===k)
  b.title='From cue '+(1+Math.ceil(k*rows.length/count))+' · '+bin.length+' matches'
  b.setAttribute('aria-label',b.title)
  b.onclick=()=>{select(bin[0]);$('wave').children[k].focus({preventScroll:true})}
  return b
 }))
 $('hits').textContent=q?matches.length+' matches':'Cue groups'
 $('nextHit').disabled=$('prior').disabled=!matches.length
}
$('prior').onclick=()=>select(matches.findLast(i=>i<start)??matches.at(-1))
$('nextHit').onclick=()=>select(matches.find(i=>i>start)??matches[0])
function render(){
 drawIndex()
 const last=rows.length-1
 $('number').textContent='Cue '+(start+1)+(end!==start?'–'+(end+1):'')+' / '+rows.length
 $('times').textContent=stamp(rows[start][0])+' – '+stamp(rows[end][1])+' · '+(rows[end][1]-rows[start][0]).toFixed(2)+' s'
 const line=rows.slice(start,end+1).map(x=>x[2].replace(/(?<=[ぁ-鿿、。])\s+(?=[ぁ-鿿、。])/gu,'')).join(' ')
 $('phrase').replaceChildren(...(segmenter?Array.from(segmenter.segment(line),x=>{let s=document.createElement('span');s.textContent=x.segment;return s}):[line]))
 $('phrase').scrollTop=0
 $('back').disabled=start===0
 $('forward').disabled=start===last
 $('extend').disabled=end===last||end-start===2
 $('undo').disabled=!history.length
 $('loop').textContent=looping?'Ⅱ Stop loop':'↻ Loop phrase'
 $('resume').disabled=origin===null
 $('resume').textContent=origin===null?'Return':'Return '+stamp(origin)
 if(document.activeElement!==$('jump'))$('jump').value=start+1
 let focus=document.activeElement?.dataset.cue
 $('blocks').replaceChildren()
 const first=Math.max(0,Math.min(last-4,start-2))
 for(let i=first;i<=Math.min(last,first+4);i++){
 let b=document.createElement('button')
 b.dataset.cue=i;b.textContent=i+1;const t=document.createElement('small');t.textContent=stamp(rows[i][0]);b.append(t);b.title=rows[i][2]
 b.setAttribute('aria-label','Cue '+(i+1)+' '+rows[i][2])
 b.setAttribute('aria-pressed',i>=start&&i<=end)
 b.onclick=()=>select(i)
 $('blocks').append(b)
 if(String(i)===focus)b.focus({preventScroll:true})
 }
}
function select(i,j=i,remember=true){
 if(i<0||i>=rows.length||!Number.isInteger(i)||j<i||j>=rows.length)return
 if(remember){history.push([start,end]);if(history.length>100)history.shift()}
 if(!looping)audio.pause()
 start=i;end=j;cycles=0
 if(looping)seek(rows[i][0])
 note(looping?'Repeating selected cues.':'Phrase selected · Loop to hear it.')
 render();save()
}
$('back').onclick=()=>select(start-1)
$('forward').onclick=()=>select(start+1)
$('extend').onclick=()=>select(start,end+1)
$('reset').onclick=()=>select(0)
$('undo').onclick=()=>select(...history.pop(),false)
$('jump').onchange=()=>{select($('jump').valueAsNumber-1);$('jump').value=start+1}
$('loop').onclick=()=>{
 if(looping){audio.pause();looping=false;note('Loop stopped. Return to continue the episode.')}
 else{
 origin??=audio.currentTime
 cycles=0
 if(!seek(rows[start][0]))return
 looping=true;play();note('Repeating selected cues.')
 }
 render();save()
}
$('resume').onclick=()=>{
 looping=false
 if(!seek(origin))return
 origin=null;follow();render();save();play();note('Continuing episode.')
}
$('retry').onclick=library
$('episodes').onchange=choose
for(const [id,step] of [['earlier',-1],['later',1]])$(id).onclick=()=>{
 $('episodes').selectedIndex+=step
 choose()
 if($(id).disabled)$('episodes').focus({preventScroll:true})
}
$('kind').onchange=()=>populate()
$('check').onclick=openEpisode
library()
