'use strict'
// Keep tabs and the in-world player from replacing one another's saved work.
// Accesses only keys read by this product. Never enumerates the host's storage.
const notebook=(()=>{
 const seen=new Map()
 let prompt
 function getItem(k){if(!k)return null
   const raw=localStorage.getItem(k)
   if(!seen.has(k))seen.set(k,raw)
   return raw
 }
 function write(k,value){
   if(!k)throw Error('No safe save slot')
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
function validCrop(c){
 return c&&typeof c.id==='string'&&c.id.length>0&&c.rev!=null&&
  [c.x,c.y,c.z].every(Number.isFinite)&&c.x>=0&&c.x<=1&&c.y>=0&&c.y<=1&&
  c.z>=1&&c.z<=16&&[0,90,180,270].includes(c.r)
}
function validShape(view){
 if(!Array.isArray(view?.pair)||![1,2].includes(view.pair.length)||!view.pair.every(validCrop))return false
 if(!Number.isInteger(view.active)||!view.pair[view.active])return false
 // Leaving a comparison restores the first crop exactly as it was pinned.
 if(view.pair.length===2&&(!validCrop(view.original)||view.original.id!==view.pair[0].id||view.original.rev!==view.pair[0].rev))return false
 return view.crops&&typeof view.crops==='object'&&!Array.isArray(view.crops)&&
  Object.entries(view.crops).every(([id,c])=>validCrop(c)&&c.id===id)
}
// Keep the unreadable original intact. Read and write one scoped slot
// throughout this visit, including conflict checks and explicit removal.
function selectSaveSlot(primary,valid){
 for(let n=0;n<4;n++){
  const name=n?primary+'.recovered'+(n===1?'':n):primary
  let raw
  try{raw=notebook.getItem(name)}catch{return primary}
  if(raw!==null){
   try{if(!valid(JSON.parse(raw)))continue}catch{continue}
  }
  if(n){
   const note=document.createElement('p')
   note.setAttribute('role','status')
   note.style.cssText='margin:0;padding:5px 12px;font-size:14px;line-height:1.3;text-align:center'
   note.textContent='Unreadable save preserved. Using a separate save.'
   document.querySelector('header').after(note)
  }
  return name
 }
 // Four damaged versions are unusual. Stop rather than overwriting one.
 return null
}
const saveSlot=selectSaveSlot('measured.v1',v=>v&&validShape(v.state)&&(!v.saved||validShape(v.saved)))

const $=s=>document.querySelector(s), stage=$('#canvas'), nav=$('nav'), key=saveSlot, copy=o=>JSON.parse(JSON.stringify(o))
const desktop=matchMedia('(min-width:1000px)')
let sheets=[], state, saved, undo=[], image, peek=false, start, timer
const sheet=id=>sheets.find(r=>r.id===id), side=()=>peek?1-state.active:state.active
const current=()=>state.pair[side()], record=()=>sheet(current().id)
const fresh=(r,z=1)=>({id:r.id,rev:r.rev,x:.5,y:.5,z,r:0})
function tell(msg){$('#message').hidden=!msg;$('#message').textContent=msg}
function remember(){
 undo.push(copy(state)); if(undo.length>30)undo.shift()
 $('#undo').disabled=false;tell('')
}
function store(){
 try{notebook.setItem(key,JSON.stringify({state,saved}));return true}
 catch{tell('Storage unavailable. Keep this tab open.')}
}
function valid(s){
 return validShape(s) && s.pair.every(c=>sheet(c.id)?.rev===c.rev)
}
async function init(){
 // Do not let a tap capture an undo entry before the index and saved crop exist.
 const controls=document.querySelectorAll('button,select')
 const lock=busy=>{
   controls.forEach(el=>el.disabled=busy)
   stage.inert=busy
   $('main').setAttribute('aria-busy',String(busy))
 }
 lock(true)
 try{
 const response=await fetch('data/index.json',{signal:AbortSignal.timeout(10000)})
 if(!response.ok)throw Error()
 const data=await response.json()
 if(!data.sheets?.length)throw Error()
 sheets=data.sheets
 $('#date').textContent=(Date.now()-Date.parse(data.updated)>604800000?'Stale · ':'Updated ')+data.updated.slice(0,10)
 let previous={}
 try{previous=JSON.parse(notebook.getItem(key))||{}}catch{tell('Storage unavailable')}
 state={pair:[fresh(sheets[0],stage.clientWidth<600?2:1)],active:0,crops:{}}
 saved=previous.saved
 if(valid(previous.state))state=previous.state
 if((previous.state&&!valid(previous.state))||(saved&&!valid(saved)))tell('Scan replaced or removed. Affected views were not restored.')
 const jump=$('#jump')
 for(const r of sheets){
 if(r.number===1||!jump.lastChild){
   const group=document.createElement('optgroup')
   group.label=r.name
   jump.append(group)
 }
 jump.lastChild.append(new Option(r.name.split(' ')[0]+' · '+r.number+' / '+r.view,r.id))
 const btn=document.createElement('button')
 btn.title=r.name+' · '+r.view
 btn.setAttribute('aria-label',r.survey+' sheet '+r.number+' '+r.view)
 const thumb=new Image();thumb.fetchPriority='low';thumb.src='data/s'+r.file;thumb.alt=''
 const label=document.createElement('span')
 label.textContent=String(r.number).padStart(2,'0')+' '+r.view
 if(r.number===1){
 const heading=document.createElement('strong')
 heading.textContent=r.name.split(' ')[0]
 btn.append(heading)
 }
 btn.append(thumb,label,document.createElement('b'))
 btn.onclick=()=>select(r);nav.append(btn)
 }
 lock(false)
 render()
 }catch{
 lock(true)
 $('main').setAttribute('aria-busy','false')
 $('#name').textContent='Library unavailable';$('#loading').hidden=true
 tell('No drawing records available. Reload to try again.')
 $('#message').append(Object.assign(document.createElement('button'),{textContent:'Retry',onclick:()=>location.reload()}))
 document.querySelectorAll('button:not(#message button)').forEach(b=>b.disabled=true)
 }
}
$('#jump').onchange=e=>select(sheet(e.target.value))
function select(r){
 if(peek)return
 remember()
 const i=state.pair.length-1
 if(i&&r.id===state.pair[0].id){state.active=0;return render()}
 state.active=i
 state.crops[current().id]=copy(current())
 const old=state.crops[r.id]
 if(old&&old.rev!==r.rev)tell('New scan · showing full sheet')
 state.pair[i]=old?.rev===r.rev?copy(old):fresh(r)
 render()
}
function render(retrying=false){
 const r=record(), pair=state.pair, comparing=pair.length===2
 $('#name').textContent=r.name
 $('#survey').textContent=r.survey+' / '+r.number+' · '+r.view
 $('#pin').textContent=comparing?'Exit pair':'Pin & compare'
 $('#pair').hidden=$('#save').hidden=!comparing
 $('#open').disabled=!valid(saved);$('#undo').disabled=!undo.length
 pair.forEach((c,i)=>{
 const b=$(i?'#b':'#a'),s=sheet(c.id)
 b.textContent=(i?'B · ':'A · ')+(s.name.split(' ')[0])+' '+s.number
 b.setAttribute('aria-pressed',i===side())
 })
 sheets.forEach((s,i)=>{
 const btn=nav.children[i],tag=btn.lastChild,j=pair.findIndex(c=>c.id===s.id)
 btn.setAttribute('aria-current',r.id===s.id)
 tag.hidden=!comparing||j<0;tag.textContent=j?'B':'A'
 })
 const index=sheets.indexOf(r)
 $('#jump').value=r.id
 for(const [id,offset] of [['#prior',-1],['#following',1]]){
   const target=sheets[index+offset]
   $(id).disabled=!target
   $(id).onclick=()=>select(target)
 }
 const other=$('#other')
 other.hidden=!desktop.matches||!comparing||peek
 if(!other.hidden){
 const c=pair[1-side()],o=sheet(c.id),img=$('#other img')
 other.style.order=side()?'-1':'1'
 $('#other span').textContent=(side()?'A':'B')+' · '+o.survey+' / '+o.number+' · Select'
 img.onerror=()=>{$('#other span').textContent='Preview unavailable · Select'}
 if(img.getAttribute('src')!=='data/'+o.file)img.src='data/'+o.file
 }
 const btn=nav.children[sheets.indexOf(r)]
 if(!peek)btn.scrollIntoView({block:'nearest',inline:'nearest'})
 if(image?.dataset.id!==r.id){
 if(image)image.removeAttribute('src')
 const next=image=new Image()
 const preview=new Image()
 preview.fetchPriority='high';preview.alt='';preview.setAttribute('aria-hidden','true')
 preview.id='quickPlate';preview.src='data/s'+r.file
 next.fetchPriority='high'
 next.style.visibility='hidden'
 next.dataset.id=r.id;next.alt=r.name+' · '+r.view
 $('#error').hidden=true;$('#loading').hidden=false
 $('#fallback').href=r.url
 // Keep the preview and offer Retry even when the scan never responds.
 // A late completion may replace its own preview, never a newer sheet.
 const pending=setTimeout(()=>{
   if(next!==image)return
   $('#loading').hidden=true
   $('#error').hidden=false
 },12000)
 next.onload=next.onerror=async()=>{
 if(next.naturalWidth)try{await next.decode()}catch{}
 clearTimeout(pending)
 if(next!==image)return
 $('#loading').hidden=true;$('#error').hidden=!!next.naturalWidth
 next.hidden=!next.naturalWidth
 if(next.naturalWidth){next.style.visibility='';preview.remove()}
 }
 $('#paper').replaceChildren(next,preview);next.src='data/'+r.file+(retrying?'?retry='+Date.now():'')
 }
 draw()
 if(!peek)store()
}
$('#other').onclick=()=>{state.active=1-state.active;render()}
desktop.onchange=()=>{if(image)render()}
function draw(){
 if(!image)return
 const other=$('#other')
 if(!other.hidden){
 const p=state.pair[1-side()], [u,v]=sheet(p.id).size
 const scale=p.z*Math.min((other.clientWidth-12)/(p.r%180?v:u),(other.clientHeight-12)/(p.r%180?u:v))
 const img=$('#other img')
 img.width=u;img.height=v
 img.style.transform='rotate('+p.r+'deg) scale('+scale+') translate('+(-u*p.x)+'px,'+(-v*p.y)+'px)'
 }
 const c=current(),[w,h]=record().size,swap=c.r%180!==0
 const fit=Math.min((stage.clientWidth-12)/(swap?h:w),(stage.clientHeight-12)/(swap?w:h))
 const k=Math.max(.001,fit*c.z)
 image.width=w;image.height=h
 image.style.transform='rotate('+c.r+'deg) scale('+k+') translate('+(-w*c.x)+'px,'+(-h*c.y)+'px)'
 $('output').value=Math.round(c.z*100)+'%'
 $('#detail').disabled=c.z===4
 $('#detail').setAttribute('aria-label',$('output').value+' of fit. Zoom to 400%')
 const preview=$('#quickPlate')
 if(preview){preview.width=w;preview.height=h;preview.style.transform=image.style.transform}
 $('#minus').disabled=c.z<=1;$('#plus').disabled=c.z>=16
 const dx=(swap?stage.clientHeight:stage.clientWidth)/(2*k*w),dy=(swap?stage.clientWidth:stage.clientHeight)/(2*k*h)
 const bounds=[Math.max(0,c.x-dx),Math.max(0,c.y-dy),Math.min(1,c.x+dx),Math.min(1,c.y+dy)]
 const locator=$('#locator'),thumb=$('#locator img')
 locator.hidden=c.z<=1||peek
 if(!locator.hidden){
   const src='data/s'+record().file
   if(thumb.getAttribute('src')!==src)thumb.src=src
   const [left,top,right,bottom]=bounds
   $('#locator i').style.cssText='left:'+100*left+'%;top:'+100*top+'%;width:'+100*(right-left)+'%;height:'+100*(bottom-top)+'%'
 }
 return [w*k,h*k]
}
$('#locator').onclick=e=>{
 remember()
 const rect=$('#locator img').getBoundingClientRect()
 const point=n=>e.detail?Math.max(0,Math.min(1,n)):.5
 Object.assign(current(),{x:point((e.clientX-rect.left)/rect.width),y:point((e.clientY-rect.top)/rect.height)})
 draw();store()
}
function pan(dx,dy,origin=current()){
 const [w,h]=draw(),c=current(),t=c.r*Math.PI/180
 c.x=Math.min(1,Math.max(0,origin.x-(dx*Math.cos(t)+dy*Math.sin(t))/w))
 c.y=Math.min(1,Math.max(0,origin.y-(dy*Math.cos(t)-dx*Math.sin(t))/h))
 draw()
}
function zoom(factor,dx=0,dy=0){
 if(peek||!image)return
 remember()
 const c=current(),before=c.z
 c.z=Math.max(1,Math.min(16,c.z*factor))
 const shift=1-c.z/before
 pan(dx*shift,dy*shift);store()
}
$('#detail').onclick=()=>zoom(4/current().z)
$('#plus').onclick=()=>zoom(1.5)
$('#minus').onclick=()=>zoom(1/1.5)
$('#fit').onclick=()=>{remember();Object.assign(current(),fresh(record()));render()}
$('#rotate').onclick=()=>{remember();current().r=(current().r+90)%360;render()}
$('#retry').onclick=()=>{image?.removeAttribute('src');image=null;render(true);stage.focus({preventScroll:true})}
$('#undo').onclick=()=>{state=undo.pop();tell('');render()}
$('#pin').onclick=()=>{
 remember()
 if(state.pair.length===2){
 state.crops[state.pair[1].id]=state.pair[1]
 state.pair=[state.original];state.active=0;delete state.original
 }else{
 state.original=copy(current())
 const other=sheets.find(s=>s.item!==record().item)
 const old=state.crops[other.id]
 state.pair.push(old?.rev===other.rev?copy(old):fresh(other))
 state.active=1;tell('A pinned. Choose a thumbnail for B or move between A and B.')
 }
 render()
}
$('#a').onclick=()=>{state.active=0;render()}
$('#b').onclick=()=>{state.active=1;render()}
$('#save').onclick=()=>{saved=copy(state);render();if(store())tell('Pair saved in this browser.')}
$('#open').onclick=()=>{remember();state=copy(saved);render()}
const hold=$('#peek')
function showPeek(){if(!peek){peek=true;render()}}
function release(){if(peek){peek=false;render()}}
hold.onpointerdown=e=>{hold.setPointerCapture(e.pointerId);showPeek()}
hold.onlostpointercapture=hold.onpointerup=hold.onblur=window.onblur=release
hold.onkeydown=e=>{if([' ','Enter'].includes(e.key))showPeek()}
hold.onkeyup=release
$('#guides').onclick=()=>{
 const active=stage.classList.toggle('registration')
 $('#guides').setAttribute('aria-pressed',String(active))
}
stage.onpointerdown=e=>{
 if(!image||peek||e.button||e.target.closest('button,a')||start)return
 stage.setPointerCapture(e.pointerId);start={x:e.clientX,y:e.clientY,c:copy(current()),id:e.pointerId};remember()
}
stage.onpointermove=e=>{
 if(start?.id===e.pointerId)pan(e.clientX-start.x,e.clientY-start.y,start.c)
}
stage.onpointerup=e=>{
 if(start?.id!==e.pointerId)return
 if(Math.hypot(e.clientX-start.x,e.clientY-start.y)<5){
 const rect=stage.getBoundingClientRect()
 pan(rect.left+rect.width/2-e.clientX,rect.top+rect.height/2-e.clientY,start.c)
 }
 start=null;store()
}
stage.onpointercancel=()=>{start=null;store()}
stage.onwheel=e=>{
 if(e.ctrlKey)return
 e.preventDefault()
 const rect=stage.getBoundingClientRect()
 zoom(e.deltaY>0?.84:1/.84,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)
}
stage.onkeydown=e=>{
 if(peek||!image)return
 const move={ArrowUp:[0,65],ArrowDown:[0,-65],ArrowLeft:[65,0],ArrowRight:[-65,0]}[e.key]
 if(move){e.preventDefault();remember();pan(...move);store()}
 if('=+-'.includes(e.key))zoom(e.key==='-'?1/1.5:1.5)
}
$('#about').onclick=()=>{
 const r=record()
 $('h2').textContent=r.name+' · '+r.view
 $('#credit').textContent=r.view+' · Library of Congress, Prints & Photographs Division · National Park Service · '+r.survey+' · sheet '+r.number+' · '+r.pixels.join(' × ')+' px original · '+r.size.join(' × ')+' px local'
 $('#rights').textContent=r.rights.split('http')[0]
 $('#item').href=r.source;$('#original').href=r.url;$('dialog').showModal()
}
new ResizeObserver(()=>{if(image)draw()}).observe(stage)
init()

// A comparison print preserves visible drawing extents, including rotation.
// It never implies matching architectural scales.
let printURL='',plateRequest=0
const plateDialog=$('#plateDialog')
plateDialog.addEventListener('close',()=>{
 plateRequest++
 if(printURL)URL.revokeObjectURL(printURL)
 printURL='';$('#plateImage').removeAttribute('src');$('#plateDownload').removeAttribute('href')
})
$('#plate').onclick=async()=>{
 if(!image||!state)return
 // Freeze both crops before opening the dialog or decoding the first scan.
 const width=stage.clientWidth,heightAtTap=stage.clientHeight
 const request=++plateRequest
 $('#plateDownload').hidden=$('#plateImage').hidden=true
 $('#plateStatus').textContent='Preparing your drawing…'
 plateDialog.showModal()
 const pair=copy(state.pair)
 const canvas=document.createElement('canvas')
 canvas.width=1600;canvas.height=pair.length===2?2160:1370
 const ctx=canvas.getContext('2d')
 function paint(x,y,w,h,ink){ctx.fillStyle=ink;ctx.fillRect(x,y,w,h)}
 function type(label,x,y,font,ink,w=1456){
   ctx.fillStyle=ink;ctx.font=font;ctx.fillText(label,x,y,w)
 }
 try{
  const navy='#123759',amber='#ffcc87',paper='#fffbef'
  paint(0,0,canvas.width,canvas.height,navy)
  for(let x=21;x<1600;x+=20){
   const h=(x-21)%100?10:24
   paint(x,0,2,h,amber);paint(x,canvas.height-h,2,h,amber)
  }
  type('M E A S U R E D   W O R K S',60,78,'bold 32px monospace',amber)
  type(pair.length===2?'STUDY   /   02':'STUDY   /   01',1250,78,'bold 32px monospace',paper)
  const height=pair.length===2?838:1055
  for(const [i,c] of pair.entries()){
   const r=sheet(c.id),img=new Image()
   // A missing high-resolution scan must not leave the print sheet spinning.
   let timeout
   try{
    img.src='data/'+r.file
    await Promise.race([img.decode(),new Promise((_,reject)=>{
     timeout=setTimeout(()=>{img.removeAttribute('src');reject(Error('Scan timed out'))},12000)
    })])
   }finally{clearTimeout(timeout)}
   if(request!==plateRequest)return
   const top=115+i*(height+144)
   paint(55,top,1490,height,paper)
   const [w,h]=r.size,swap=c.r%180!==0
   // Fit the same crop in the plate without exposing adjacent details.
   const m=c.z*Math.min((width-12)/(swap?h:w),(heightAtTap-12)/(swap?w:h))
   const dx=width/m,dy=heightAtTap/m
   const k=Math.min(1490/dx,height/dy)
   ctx.save()
   ctx.translate(800,top+height/2)
   ctx.beginPath();ctx.rect(-dx*k/2,-dy*k/2,dx*k,dy*k);ctx.clip()
   ctx.rotate(c.r*Math.PI/180);ctx.scale(k,k)
   ctx.imageSmoothingQuality='high';ctx.drawImage(img,-c.x*w,-c.y*h,w,h)
   ctx.restore()
   const floor=top+height
   type((i?'B':'A')+'   /   '+r.name,60,floor+50,'bold 39px Georgia',paper,1050)
   type(r.survey+'   /   '+r.number,1130,floor+50,'bold 30px monospace',amber,415)
   type(r.view,60,floor+95,'31px Georgia',paper)
  }
  type('Library of Congress   /   National Park Service     •     Detail views, not to scale',60,canvas.height-44,'26px monospace',amber)
  const blob=await new Promise(r=>canvas.toBlob(r,'image/png'))
  if(!blob)throw Error()
  if(request!==plateRequest)return
  printURL=URL.createObjectURL(blob)
  $('#plateImage').src=$('#plateDownload').href=printURL
  $('#plateImage').alt=pair.map(c=>sheet(c.id).name+' · '+sheet(c.id).view).join(' compared with ')
  $('#plateDownload').download='study-'+pair.map(s=>s.id).join('-')+'.png'
  $('#plateDownload').hidden=$('#plateImage').hidden=false
  $('#plateStatus').textContent='Press and hold the image or save a PNG. Check source notes before sharing.'
 }catch{if(request===plateRequest)$('#plateStatus').textContent='A scan could not be prepared. Close and choose Make print to retry. Your view is unchanged.'}
}
