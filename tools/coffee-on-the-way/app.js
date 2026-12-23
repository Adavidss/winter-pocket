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

const $=s=>document.querySelector(s),key='coffee-trip:1',seed={keep:null,a:0,b:1,max:300,id:null,only:false},names=['Dan Allen Dr','Brookside Dr','Fayetteville St']
// Keep typed drink orders usable during a storage failure. A temporary
// order can be cleared just like a stored one. Photos are never queued.
const temporaryEdits=new Map()
function tripRead(k){
 if(temporaryEdits.has(k))return temporaryEdits.get(k)
 try{return notebook.getItem(k)}catch{return null}
}


function openSession(){
 const key='coffee-trip:1'
 const fallback=seed
 let raw=null,alt=key+'.recovered'
 try{
   raw=notebook.getItem(key)
   if(raw===null)return [key,fallback]
   const data=JSON.parse(raw)
   if(accept(data))return [key,data]
 }catch{}
 function accept(t){return t&&(Number.isInteger(t.a)&&Number.isInteger(t.b)&&names[t.a]&&names[t.b]&&t.a!==t.b&&Number.isFinite(t.max)&&t.max>=0&&t.max<=900)}
 function notice(msg){
   const p=document.createElement('p')
   p.setAttribute('role','status');p.textContent=msg
   p.style.cssText='padding:12px;margin:8px 0;background:#fff1cb;color:#442912;font:15px/1.4 system-ui'
   document.querySelector('header').after(p)
 }
 if(raw===null){notice('Storage blocked. Changes last for this visit.');return [key,fallback]}
 try{
   const alternate=notebook.getItem(alt)
   if(alternate===null){
     notice('An older save could not be read. It has been left untouched. New changes use a separate save.')
     return [alt,fallback]
   }
   const v=JSON.parse(alternate)
   if(accept(v))return [alt,v]
 }catch{}
 notice('Both saves are unreadable. Neither was replaced. Keep this tab open to retain your selection.')
 return [null,fallback]
}
const [storageAddress,restored]=openSession()
let s=restored,prev,d,current,token=0,mapStops=[],leaders=[]
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function save(k,v){
 try{notebook.setItem(k,v);temporaryEdits.delete(k)}
 catch{temporaryEdits.set(k,v)}
 const note=temporaryEdits.size?'Unsaved edits are only available in this tab.':''
 if($('#saveStatus').textContent!==note)$('#saveStatus').textContent=note
}
function change(o,record=true){
 if(record)prev=s
 s={...s,...o}
 render()
}
function secs(n){if(!Number.isFinite(n))return 'Unknown';n=Math.round(n*10)/10;return (n>=60?Math.floor(n/60)+'m ':'')+(Math.round(n*10)%600)/10+'s'}
function delta(i,a=s.a,b=s.b){const m=d.duration;if([m[a][i],m[i][b],m[a][b]].some(v=>!Number.isFinite(v)))return Infinity;return (Math.round(m[a][i]*10)+Math.round(m[i][b]*10)-Math.round(m[a][b]*10))/10}
function classify(x){
 const hints=[x.name,...x.sites,JSON.stringify(x.brand)].join(' ')
 if(/starbucks|dunkin/i.test(hints))return 'Chain'
 if(x.name==='Lucky Tree'&&x.address==='3801 Hillsborough St'&&x.id.startsWith('acc8bb87')&&d.release==='2026-12-16.0')return 'Verified independent'
 return 'Ownership unknown'
}
function status(x){
 if(x.name==='Benelux Coffee')return 'Pin conflict · '+(x.snap||'unnamed road')
 if(x.snap==='Capital Boulevard')return 'Chain · divided road · access unknown'
 return x.status+(x.multi?' · multiple pins':'')
}
function render(){
 for(let [k,id] of [['a','#from'],['b','#to']])$(id).value=s[k]
 $('#undo').disabled=!prev
 $('#only').checked=s.only
 $('#limit').value=s.max
 $('#budget').textContent=secs(s.max)+' · '+s.max+'s'
 const list=d.shops.map(x=>({...x,extra:delta(x.i)})).sort((x,y)=>x.extra-y.extra)
 const orders=$('#myOrders')||document.createElement('button')
 orders.id='myOrders'
 const familiar=list.filter(x=>tripRead('coffee:'+x.id)?.trim())
 orders.textContent='My orders ('+familiar.length+')'
 orders.hidden=!familiar.length;orders.setAttribute('aria-pressed',!!s.familiar)
 if(!familiar.length)s.familiar=false
 $('#count').after(orders)
 orders.onclick=()=>change({familiar:!s.familiar})
 const matches=(s.familiar?familiar:list).filter(x=>x.extra<=s.max&&(!s.only||x.status.startsWith('Verified')))
 // Resize events redraw the map between interactions. Keep the exact
 // ranked selection in sync with the cards, including the My orders filter.
 mapStops=matches
 leaders=matches.slice(0,3)
 current=list.find(x=>x.id===s.id)
 if(!current)s={...s,id:null}
 if(storageAddress!==null)save(storageAddress,JSON.stringify(s))
 $('#count').textContent=matches.length+' of '+list.length+' within limit & filters · drive only'
 for(const [id,max] of [['#five',300],['#forty',40]])$(id).setAttribute('aria-pressed',s.max===max)
 const next=(s.familiar?familiar:list).find(x=>x.extra>s.max&&x.extra<=900&&(!s.only||x.status.startsWith('Verified')))
 const extend=$('#extend')
 extend.hidden=!next
 if(next){
   const max=Math.ceil(next.extra)
   extend.textContent='Raise to '+secs(max)+' for '+next.name
   extend.onclick=()=>{change({max});$('#limit').focus()}
 }
 $('#direct').textContent='━ Direct '+secs(d.duration[s.a][s.b])
 $('#via').textContent=current?'┄ Via +'+secs(current.extra):leaders.length?'Fastest '+leaders.length+' numbered':'No matches'
 const card=x=>'<button aria-pressed="'+(current?.id===x.id)+'" data-id="'+x.id+'">'+(leaders.includes(x)?'<i>'+(leaders.indexOf(x)+1)+'</i>':'')+'<span class="drive" style="--amount:'+Math.min(100,Math.max(0,100*x.extra/Math.max(s.max,1)))+'%"><strong>'+esc(x.name)+'</strong><small>'+esc(x.address)+'</small><small>'+esc(status(x))+'</small></span><b class=rust>+'+secs(x.extra)+'</b></button>'
 $('#stops').innerHTML=(matches.length?matches.map(card).join(''):'<b>No matches. Raise the limit or clear the filter.</b>')+'<details><summary>Outside filters ('+(16-matches.length)+')</summary><div style="display:grid;gap:6px">'+list.filter(x=>!matches.includes(x)).map(card).join('')+'</div></details>'
 const baseline=list.find(x=>x.id===s.keep)
 const compare=$('#compare')
 const pair=[baseline,current].filter((x,i)=>x&&(!i||x!==baseline))
 const scale=Math.max(1,...pair.map(x=>x.extra).filter(Number.isFinite))
 const rows=pair.map(x=>'<button data-stop="'+x.id+'" aria-pressed="'+(current===x)+'"><span>'+esc(x.name)+'<small>'+esc(x.address)+'</small><i style="width:'+(Number.isFinite(x.extra)?100*x.extra/scale:0)+'%"></i></span><b>'+(Number.isFinite(x.extra)?'+'+secs(x.extra):'Unknown')+(!matches.includes(x)?'<small>Outside filters</small>':'')+'</b></button>').join('')
 compare.innerHTML=baseline?'<button id=drop>Release</button><strong>Extra drive · '+(pair.length===2&&pair.every(x=>Number.isFinite(x.extra))?secs(Math.abs(pair[0].extra-pair[1].extra))+' apart':'Choose another stop')+'</strong>'+rows:current?'<button id=keep>Compare with another café +</button>':''
 compare.onclick=e=>{
   const id=e.target.closest('button')?.dataset.stop
   if(id&&id!==current?.id)change({id,keep:id===s.keep&&current?current.id:s.keep})
   if(e.target.id==='keep'){change({keep:current.id});$('#stops button')?.focus()}
   if(e.target.id==='drop')change({keep:null})
 }
 const x=current,box=$('#detail')
 if(box.dataset.id!==(x?.id||'')){
  box.dataset.id=x?.id||''
  box.innerHTML=''
  token++
  if(x)openShop(x)
 }
 if(x){
  $('#math').textContent=(matches.includes(x)?'':'Outside filters · ')+d.duration[s.a][x.i]+' + '+d.duration[x.i][s.b]+' − '+d.duration[s.a][s.b]+' = +'+x.extra+'s'
  const reverse=delta(x.i,s.b,s.a);$('#return').textContent=Number.isFinite(reverse)?'Reverse trip +'+secs(reverse):'Reverse time unavailable'
 }
 draw()
}
function openShop(x){
 const [street,pt,dist]=d.snap[x.i],lucky=x.status.startsWith('Verified'),jub=x.name==='Jubala Coffee'&&/^(2100|301) Hillsborough St$/.test(x.address)
 let url=lucky?'https://www.luckytreeraleigh.com/':jub?'https://www.jubalacoffee.com/locations':''
 const link=(url,name)=>'<a target="_blank" rel="noreferrer" href="'+url+'">'+name+' ↗</a>'
 const evidence=lucky?'Sisters Amanda and Ashley run this café. '+link(url+'about','Shop history')+' · '+link('https://cityofraleigh0drupal.blob.core.usgovcloudapi.net/drupal-prod/COR13/managers-update-2025-13.pdf#page=2','City record')+' · checked Dec 21, 2026':jub?'Shop lists this address · Dec 21, 2026. '+link('https://www.jubalacoffee.com/menu','Menu'):x.name==='Benelux Coffee'?'Two pins share a Wake Forest address. Website redirected away. Treat this as a timing check only.':'No independent ownership confirmation.'
 $('#detail').innerHTML='<div class=row><h2>'+esc(x.name)+'</h2><button id=clear>Clear</button></div><p>'+esc(x.address)+' · '+x.status+'</p><b id=math></b><small id=return></small><small>'+esc(street||'Unnamed road')+' · '+Math.round(dist)+' m from pin · entrance unknown</small><p>'+evidence+'</p><small id=hours>Confirm hours before leaving</small>'+(url?link(url,'Shop hours')+'':'')+'<details><summary>Branch evidence</summary><small style="overflow-wrap:anywhere">GERS '+x.id+'<br>'+esc(x.sites.join(', ')||'Website unknown')+' · Brand '+esc(x.brand.names?.primary||'unknown')+'<br>'+esc(status(x))+' · OSRM '+pt.join(', ')+'</small></details><label>My order here<input id=order placeholder="Drink & preferences"></label><label>Drink photo · stored in this browser<input id=photo type=file accept="image/*"></label><div id=preview></div>'
 $('#clear').onclick=()=>{change({id:null});$('#limit').focus()}
 const k='coffee:'+x.id
 $('#order').value=tripRead(k)||''
 $('#order').oninput=e=>save(k,e.target.value)
 $('#order').onchange=()=>{const n=d.shops.filter(z=>tripRead('coffee:'+z.id)?.trim()).length
  $('#myOrders').textContent='My orders ('+n+')';$('#myOrders').hidden=!n
  if(s.familiar)render()
 }
 function show(){
  const pic=tripRead(k+'img')
  if(current?.id!==x.id)return
  $('#preview').innerHTML=''
  if(pic){
   const img=new Image();img.src=pic;img.alt='Saved drink'
   const remove=document.createElement('button');remove.textContent='Remove photo'
   remove.onclick=()=>{try{notebook.removeItem(k+'img');$('#error').textContent='';show()}catch{$('#error').textContent='Photo could not be removed.'}}
   $('#preview').append(img,remove)
  }
 }
 show()
 $('#photo').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const img=new Image();img.src=URL.createObjectURL(file)
  try{
   await img.decode()
   const c=document.createElement('canvas'),scale=Math.min(1,520/Math.max(img.width,img.height))
   c.width=img.width*scale;c.height=img.height*scale
   c.getContext('2d').drawImage(img,0,0,c.width,c.height)
   const photo=c.toDataURL('image/jpeg',.76)
   try{notebook.setItem(k+'img',photo)}
   catch{$('#error').textContent='Photo not saved. Keep the original and try again later.';return}
   $('#error').textContent=''
   show()
  }catch{$('#error').textContent='Could not read that image.'}finally{URL.revokeObjectURL(img.src)}
 }
}
function draw(){
 const c=$('canvas'),w=c.clientWidth,h=c.clientHeight,r=devicePixelRatio,g=c.getContext('2d')
 c.width=w*r;c.height=h*r;g.scale(r,r)
 const {a,b}=s,line=(a,b)=>d.lines[a+'-'+b],direct=line(a,b),i=current?.i,alt=i?[...line(a,i),...line(i,b)]:[]
 c.setAttribute('aria-label',current
  ?'Raleigh route via '+current.name+' · '+current.address
  :'Raleigh route · '+mapStops.length+(mapStops.length===1?' matching stop':' matching stops')+(leaders.length?' · '+leaders.map((x,n)=>(n+1)+' '+x.name).join(', '):''))
 const points=[...direct,...alt,...(i?[]:mapStops.map(x=>d.snap[x.i][1]))],xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),min=Math.min(...xs),max=Math.max(...xs),lo=Math.min(...ys),hi=Math.max(...ys)
 const k=Math.min((w-78)/(max-min),(h-80)*.81/(hi-lo)),xy=([x,y])=>[w/2+k*(x-(max+min)/2),h/2-k*(y-(lo+hi)/2)/.81]
 g.lineCap='round';g.lineJoin='round'
 function trace(path){
  g.moveTo(...xy(path[0]))
  for(let n=1;n<path.length;n++)g.lineTo(...xy(path[n]))
 }
 function stroke(color,width){g.strokeStyle=color;g.lineWidth=width;g.stroke()}
 for(let level of [0,1]){
  g.beginPath()
  for(const [l,path] of d.streets)if(l===level)trace(path)
  stroke('#fffdf3',level?Math.max(3,k/2200):Math.max(1,k/5400))
 }
 g.font='bold 12px system-ui';g.textAlign='center';g.textBaseline='middle'
 for(let [name,x,y] of [['NC STATE',-78.674,35.783],['DOWNTOWN',-78.639,35.777],['OAKWOOD',-78.63,35.788],['Wade Ave',-78.657,35.798],['Oberlin Rd',-78.663,35.793],['Pullen Park',-78.662,35.78],['Capital Blvd',-78.64,35.795]]){
  g.fillStyle='#62786c';g.fillText(name,...xy([x,y]))
 }
 if(!i){
  for(const x of mapStops){
   const [px,py]=xy(d.snap[x.i][1])
   g.beginPath();g.arc(px,py,5,0,Math.PI*2);g.fillStyle='#a23e22';g.fill();stroke('white',1.5)
  }
 }
 if(i){g.beginPath();trace(alt);stroke('#fff6ee',11);stroke('#bc4923',8)}
 g.beginPath();trace(direct);stroke('#fcfffa',6);stroke('#104e45',4)
 function tag(pos,name,color,offset=0){
  let [x,y]=xy(pos),width=g.measureText(name).width+16
  const cx=Math.max(width/2+2,Math.min(w-width/2-2,x)),cy=y+offset
  g.beginPath();g.moveTo(x,y);g.lineTo(cx,cy);stroke(color,2)
  g.fillStyle=color;g.beginPath();g.roundRect(cx-width/2,cy-12,width,24,9);g.fill()
  g.fillStyle='white';g.fillText(name,cx,cy)
 }
 tag(direct[0],'A','#104e45');tag(direct.at(-1),'B','#104e45')
 if(!i){
  const taken=[direct[0],direct.at(-1)].map(xy)
  leaders.forEach((shop,n)=>{
   const [x,y]=xy(d.snap[shop.i][1])
   for(const radius of [23,42,64,86]){
    for(let j=0;j<8;j++){
     const a=j*Math.PI/4,tx=x+radius*Math.sin(a),ty=y-radius*Math.cos(a)
     if(tx<14||ty<14||tx>w-14||ty>h-14||taken.some(([u,v])=>Math.hypot(tx-u,ty-v)<30))continue
     taken.push([tx,ty])
     g.beginPath();g.moveTo(x,y);g.lineTo(tx,ty);stroke('#983517',1.8)
     g.beginPath();g.arc(tx,ty,12,0,7);g.fillStyle='#983517';g.fill();stroke('white',2)
     g.fillStyle='white';g.fillText(n+1,tx,ty)
     return
    }
   }
  })
 }
 if(i){
  const p=d.snap[i][1]
  tag(p,'+'+secs(current.extra),'#a33918',xy(p)[1]>h/2?30:-30)
  g.beginPath();g.arc(...xy(p),5,0,7);g.fillStyle='#a33918';g.fill()
 }
}
async function init(){
 // Keep the distance budget in the same place while the roads load.
 const root=$('main')
 root.inert=true
 root.setAttribute('aria-busy','true')
 if(innerWidth<=850)$('#dock').prepend($('#slider'))
 $('#budget').textContent='…'
 d=JSON.parse(await loadArchive())
 d.shops.forEach((x,n)=>{
  x.i=n+3;x.snap=d.snap[x.i][0];x.status=classify(x)
  x.multi=d.shops.some(y=>y.id!==x.id&&(x.name===y.name||y.sites.some(u=>u&&x.sites.includes(u))))
 })
 $('#date').textContent=(Date.now()-Date.parse(d.time)>30*86400000?'Stale · ':'')+'Routes '+d.time.slice(0,10)+' · Overture '+d.release
 for(const [k,id] of [['a','#from'],['b','#to']]){
  const el=$(id)
  el.innerHTML=names.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')
  el.onchange=()=>+el.value===s[k==='a'?'b':'a']?$('#swap').click():change({[k]:+el.value})
 }
 $('#swap').onclick=()=>change({a:s.b,b:s.a})
 $('#reset').onclick=()=>change(seed)
 $('#undo').onclick=()=>change(prev)
 $('#only').onchange=e=>change({only:e.target.checked})
 const adjust=max=>change({max:Math.min(900,Math.max(0,max))})
 $('#forty').onclick=()=>adjust(40)
 $('#five').onclick=()=>adjust(300)
 $('#plus').onclick=()=>adjust(s.max+1)
 $('#minus').onclick=()=>adjust(s.max-1)
 let dragging=false
 $('#limit').oninput=e=>{change({max:+e.target.value},!dragging);dragging=true}
 $('#limit').onchange=()=>dragging=false
 $('#stops').onclick=e=>{
  const id=e.target.closest('button')?.dataset.id
  if(id){change({id});$('#clear').focus({preventScroll:true});if(innerWidth<=850)$('#compare').scrollIntoView({block:'start'});else $('aside').scrollTop=0}
 }
 render()
 function layout(){(innerWidth<=850?$('#dock'):$('article')).prepend($('#slider'));draw()}
 layout();root.inert=false;root.removeAttribute('aria-busy');window.addEventListener('resize',layout);new ResizeObserver(draw).observe($('#map'))
}
init().catch(()=>{
 const root=$('main')
 root.inert=false;root.removeAttribute('aria-busy')
 root.querySelectorAll('select,input,button').forEach(el=>el.disabled=true)
 $('#direct').textContent='Routes unavailable.'
 const retry=document.createElement('button')
 retry.textContent='Retry routes';retry.onclick=()=>location.reload()
 $('#error').replaceChildren(retry)
})

async function loadArchive(){
 async function payload(name){
  const res=await fetch(name+'?v=30e9383059c3',{signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('Missing data')
  return res
 }
 if(typeof DecompressionStream==='function'){
  try{
   const res=await payload('fast.bin')
   const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   if(bytes.byteLength===949501)return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  }catch{}
 }
 return (await payload('data.json')).text()
}
