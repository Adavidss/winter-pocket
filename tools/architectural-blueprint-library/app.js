const $=s=>document.querySelector(s), stage=$('#canvas'), nav=$('nav'), key='measured.v1', copy=o=>JSON.parse(JSON.stringify(o))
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
 try{localStorage.setItem(key,JSON.stringify({state,saved}));return true}
 catch{tell('Storage unavailable. Keep this tab open.')}
}
function valid(s){
 return s?.pair?.length && s.pair.every(c=>sheet(c.id)?.rev===c.rev)
}
async function init(){
 try{
 const response=await fetch('data/index.json')
 if(!response.ok)throw Error()
 const data=await response.json()
 if(!data.sheets?.length)throw Error()
 sheets=data.sheets
 $('#date').textContent=(Date.now()-Date.parse(data.updated)>604800000?'Stale · ':'Updated ')+data.updated.slice(0,10)
 let previous={}
 try{previous=JSON.parse(localStorage.getItem(key))||{}}catch{tell('Storage unavailable')}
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
 const thumb=new Image();thumb.src='data/s'+r.file;thumb.alt=''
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
 render()
 }catch{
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
function render(){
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
 next.dataset.id=r.id;next.alt=r.name+' · '+r.view
 $('#error').hidden=true;$('#loading').hidden=false
 $('#fallback').href=r.url
 next.onload=next.onerror=async()=>{
 if(next.naturalWidth)try{await next.decode()}catch{}
 if(next!==image)return
 $('#loading').hidden=true;$('#error').hidden=!!next.naturalWidth
 next.hidden=!next.naturalWidth
 }
 $('#paper').replaceChildren(next);next.src='data/'+r.file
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
 $('#minus').disabled=c.z<=1;$('#plus').disabled=c.z>=16
 const dx=(swap?stage.clientHeight:stage.clientWidth)/(2*k*w),dy=(swap?stage.clientWidth:stage.clientHeight)/(2*k*h)
 c.bounds=[Math.max(0,c.x-dx),Math.max(0,c.y-dy),Math.min(1,c.x+dx),Math.min(1,c.y+dy)]
 const locator=$('#locator'),thumb=$('#locator img')
 locator.hidden=c.z<=1||peek
 if(!locator.hidden){
   const src='data/s'+record().file
   if(thumb.getAttribute('src')!==src)thumb.src=src
   const [left,top,right,bottom]=c.bounds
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
$('#retry').onclick=()=>{image=null;render()}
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
new ResizeObserver(()=>{if(image){draw();store()}}).observe(stage)
init()
