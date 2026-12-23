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
const saveSlot=selectSaveSlot('observatory1',v=>v&&v.s&&Number.isInteger(v.s.p)&&Array.isArray(v.rows)&&typeof v.checked==='string')

const $=id=>document.getElementById(id), pairs=[['annual',0,1],['annual',0,2],['annual',1,2],['monthly',0,1]]
const num=v=>v==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:4})
const score=v=>v==null?'—':v.toFixed(3),delta=(r,b)=>r==null||b==null?'—':(r>b?'+':'')+score(r-b)
let db,d,s,base,current,cache,focusIndex,anchor=null,historyStack=[],saved,drag
const initial=p=>({p,country:s?.country||"USA",a:pairs[p][1],b:pairs[p][2],lo:0,hi:db[pairs[p][0]].dates.length-1,diff:false,k:0,ranks:false,omit:null})
function snapshot(){
 return {s:{...s},rows:current.rows,r:current.r,vintage:d.vintage,checked:d.checked}
}
function change(patch={},newBase=null){
 if(s)historyStack.push({s,base})
 s={...s,omit:null,...patch}
 base=newBase||base
 anchor=null
 render(true)
}
function render(recalc){
 d=s.p===3?db.monthly:db.countries[s.country||'USA']
 const n=s.p===3?12:5
 if(recalc){
   cache=Array.from({length:2*n+1},(_,i)=>align(d,s,i-n))
 }
 current=cache[n+s.k]
 if(!base)base=snapshot()
 if(!current.rows.some(r=>r.i===focusIndex))focusIndex=current.used.at(-1)?.i??s.lo
 fieldGuide()
 $('pair').value=s.p
 $('method').selectedIndex=+s.ranks
 $('lag').min=-n;$('lag').max=n;$('lag').value=s.k
 $('lagval').textContent=(s.k>0?'+':'')+s.k+(n===5?' yr':' mo')
 for(const key of ['lo','hi','inspect']){
   const options=d.dates.map((t,i)=>key==='inspect'&&(i<s.lo||i>s.hi)?'':`<option value="${i}">${t}</option>`).join('')
   if($(key).innerHTML!==options)$(key).innerHTML=options
   $(key).value=key==='inspect'?focusIndex:s[key]
 }
 $('diff').setAttribute('aria-pressed',s.diff)
 $('level').setAttribute('aria-pressed',!s.diff)
 $('undo').disabled=!historyStack.length
 $('replay').disabled=!saved
 const {r,rows,used,cut}=current
 $('metric').innerHTML=`<small>${s.diff?'Changes':'Levels'}</small> ${s.ranks?'ρ':'r'} <b>${score(r)}</b> · ${used.length} ${used.length===1?'pair':'pairs'} <span>Δ ${s.ranks===base.s.ranks?delta(r,base.r):'— (different method)'} vs pin ${score(base.r)}</span>`+(r==null?'<small style="color:white">Need two pairs with variation in both series.</small>':'')
 const strip=document.createElement('div')
 $('lags').replaceChildren('B earlier ← Lag profile → B later · '+(s.ranks?'ρ':'r')+' from −1 to +1',strip)
 cache.forEach(({r,used},i)=>{
   const k=i-n,b=document.createElement('button'),label=(k>0?'+':'')+k
   b.title='Lag '+label+' · '+score(r)+' · '+used.length+' pairs'
   b.setAttribute('aria-label',b.title)
   b.setAttribute('aria-pressed',k===s.k)
   b.innerHTML='<i><b style="background:'+(r<0?'#db7447':'#32b4a5')+';top:'+50*(1-Math.max(0,r))+'%;height:'+50*Math.abs(r)+'%"></b>'+(r==null?'—':'')+'</i>'+label
   b.setAttribute('aria-label',b.title)
   b.onclick=()=>{change({k,omit:s.omit});$('lags').querySelector('[aria-pressed=true]').focus({preventScroll:true})}
   strip.append(b)
 })
 strip.scrollLeft=(s.k+n+.5)*strip.scrollWidth/cache.length-strip.clientWidth/2
 const other=align(d,{...s,diff:!s.diff},s.k)
 $('contrast').textContent='View '+(s.diff?'Levels':'Changes')+' · '+score(other.r)+' · '+other.used.length+' pairs →'

 const annual=s.p!==3, unit=annual?'year':'month'
 $('leverage').querySelector('summary').textContent='Which '+unit+' changes the result most?'
 const pick=used.length>=3&&r!=null?used.map(row=>({row,test:corr(used.filter(v=>v!==row),s.ranks)}))
   .filter(x=>x.test!=null).sort((a,b)=>Math.abs(b.test-r)-Math.abs(a.test-r))[0]:null
 const excluded=s.omit!=null
 $('drop').hidden=!excluded&&!pick
 $('sensitivity').textContent=excluded?'Leaving out '+d.dates[s.omit]+'. The chart and counts use the remaining pairs.':
  pick?'Without '+d.dates[pick.row.i]+', '+(s.ranks?'ρ':'r')+' moves from '+score(r)+' to '+score(pick.test)+' ('+delta(pick.test,r)+').':'Choose a longer window with at least three varying pairs.'
 $('drop').textContent=excluded?'Restore '+d.dates[s.omit]:pick?'Test without '+d.dates[pick.row.i]:''
 $('drop').onclick=()=>{if(excluded)change({omit:null});else if(pick){focusIndex=pick.row.i;change({omit:focusIndex})}}
 const pin=base.s
 $('summary').textContent=`Pinned ${s.p===3?'World':pin.country||'USA'} · ${d.dates[pin.lo]} – ${d.dates[pin.hi]} · ${pin.diff?'changes':'levels'} · lag ${pin.k} · ${pin.ranks?'Spearman':'Pearson'}${pin.omit==null?'':' · omitted '+d.dates[pin.omit]} · vintage ${base.vintage}. Reserved from ${d.dates[cut]}. `+['Missing','Start','Reserved','Omitted'].map(k=>[k,rows.filter(r=>r.reason===k).map(r=>d.dates[r.i])]).filter(([,a])=>a.length).map(([k,a])=>k+' '+(a.length>7?a.length+' periods':a.join(', '))).join(' · ')
 document.querySelector('tbody').innerHTML=rows.map(t=>`<tr><td><button data-i="${t.i}">${d.dates[t.i]}</button></td><td>${num(t.a)}</td><td>${d.dates[t.i+s.k]||'—'}</td><td>${num(t.b)}</td><td>${t.reason}</td></tr>`).join('')
 const stale=Date.now()-Date.parse(d.checked)>(n===5?7:30)*86400000
 document.querySelector('footer').innerHTML=`The World Bank · ${n===5?'World Development Indicators':'Pink Sheet · ICCO / ICO'} · vintage ${d.vintage} · checked ${d.checked.slice(0,10)} ${stale?'· Refresh overdue':''}<br>`+d.urls.map((u,i)=>`<a href="${u}" target="_blank" rel="noopener">${n===5?d.ids[i]:['Commodity Markets','Monthly workbook'][i]}</a>`).join(' · ')+' · <a href="https://www.worldbank.org/ext/en/legal/terms-conditions/datasets">Dataset terms</a>'
 draw()
}
const teal='#00786d',rust='#bc4b23',ink='#163943',gray='#a6abad'
const text=(x,y,v,color=ink,a='start')=>`<text x="${x}" y="${y}" fill="${color}" text-anchor="${a}">${v}</text>`
const line=(x,y,X,Y,c='#dde1db')=>`<path d="M${x},${y}L${X},${Y}" stroke="${c}"/>`
const circle=(x,y,r,c,hollow=false)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${hollow?'#fffef9':c}" stroke="${c}" stroke-width="1.4"/>`
const scale=(a,b,c,e)=>v=>a===b?(c+e)/2:c+(v-a)*(e-c)/(b-a)
const short=v=>v.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2})
function draw(){
 if(!current)return
 const {rows,used}=current, small=innerWidth<=800
 const w=$('lines').clientWidth,h=small?220:322
 $('lines').setAttribute('height',h)
 const x=scale(s.lo,s.hi,52,w-10)
 let out=''
 const selected=rows[focusIndex-s.lo]
 if(anchor!=null){
   const start=x(anchor),end=x(focusIndex)
   out+='<rect x="'+(Math.min(start,end)-2)+'" width="'+(Math.abs(end-start)+4)+'" height="'+(h-20)+'" fill="#ffdc90"/>'
 }
 $('cancel').hidden=anchor==null
 const held=rows.find(r=>r.reason==='Reserved')
 if(held)out+=`<rect x="${x(held.i)}" width="${w-x(held.i)}" height="${h-20}" fill="#f3f2ec"/>`
 for(const [j,key] of ['a','b'].entries()){
   const color=j?rust:teal,top=j*(h-20)/2,bottom=top+(h-20)/2-10
   const pin=base.rows.filter(r=>r.i>=s.lo&&r.i<=s.hi)
   const vals=rows.map(t=>t[key]).filter(Number.isFinite)
   const domain=vs=>scale(Math.min(...vs),Math.max(...vs),bottom,top+30)
   const y=domain(s.diff===base.s.diff ? vals.concat(pin.map(t=>t[key]).filter(Number.isFinite)) : vals)

   out+=text(3,top+15,key.toUpperCase()+'  '+(s.diff?'Δ ':'')+d.names[s[key]]+' · '+d.units[s[key]],color)
   if(!vals.length){out+=text(60,bottom,'No observations');continue}
   for(const v of new Set([Math.min(...vals),Math.max(...vals)]))out+=line(52,y(v),w-8,y(v))+text(49,y(v)+3,short(v),ink,'end')
   function trace(rr,map,c){
     let cmd='M',path=''
     for(const t of rr){
       if(t[key]==null){cmd='M';continue}
       path+=cmd+x(t.i)+','+map(t[key]);cmd='L'
     }
     return `<path d="${path}" stroke="${c}" stroke-width="2" fill="none"/>`
   }
   out+=trace(pin,s.diff===base.s.diff?y:domain(pin.map(t=>t[key]).filter(Number.isFinite)),gray)
   out+=trace(rows,y,color)
   for(const t of rows)if(t[key]!=null&&(rows.length<80||t.reason==='Reserved'||t.i===focusIndex))out+=circle(x(t.i),y(t[key]),t.i===focusIndex?5:rows.length>80?1.6:2.6,color,t.reason!=='Used')
 }
 const ticks=Math.max(1,Math.min(rows.length,Math.floor((w-52)/(s.p===3?66:42)),small?4:7))
 for(let j=0;j<ticks;j++){
   const i=s.lo+Math.round(j*(s.hi-s.lo)/Math.max(1,ticks-1))
   out+=text(x(i),h-4,d.dates[i],ink,j===ticks-1?'end':'middle')
 }
 if(anchor!=null)out+=line(x(anchor),18,x(anchor),h-18,'#975600')
 out+=line(x(focusIndex),19,x(focusIndex),h-18,ink)
 $('lines').innerHTML=out
 $('readout').textContent=`${d.dates[focusIndex]} A ${num(selected.a)} · ${d.dates[focusIndex+s.k]||'—'} B ${num(selected.b)} · ${selected.reason}`
 $('hint').textContent=anchor!=null?'Start '+d.dates[anchor]+' · Tap the other date': 'Tap two dates or drag · ○ Excluded · Gray = pin'+(s.diff!==base.s.diff?' (own scale)':'')
 const sw=$('scatter').clientWidth,sh=small?163:244
 $('scatter').setAttribute('height',sh)
 let dots=text(4,35,'B ↑',rust)+text(sw-4,sh-4,'A →',teal,'end')
 $('scatter').points=[]
 const pairs=rows.filter(r=>r.a!=null&&r.b!=null)
 if(pairs.length){
   const axes=['a','b'].map((key,j)=>{
     const v=pairs.map(t=>t[key]),mn=Math.min(...v),mx=Math.max(...v)
     const f=j?scale(mn,mx,sh-34,15):scale(mn,mx,61,sw-33)
     for(const t of new Set([mn,mx]))dots+=j?text(52,f(t)+4,short(t),rust,'end'):text(f(t),sh-15,short(t),teal,'middle')
     return f
   })
   dots+=line(55,10,55,sh-26)+line(55,sh-26,sw-10,sh-26)
   for(const t of pairs){
     let X=axes[0](t.a),Y=axes[1](t.b)
     $('scatter').points.push({X,Y,i:t.i})
     dots+=circle(X,Y,pairs.length>80?2:3.7,ink,t.reason!=='Used')
     if(t.i===focusIndex)dots+=circle(X,Y,8,rust,true)+circle(X,Y,3,ink,t.reason!=='Used')
   }
 }else dots+=text(60,sh/2,'No overlap')
 $('scatter').innerHTML=dots
 $('omit').disabled=s.omit==null&&selected.reason!=='Used'
 $('omit').textContent=s.omit==null?'Omit pair':'Restore pair'
 $('effect').textContent=s.omit==null?'':`Without ${d.dates[s.omit]} · Δ ${delta(current.r,align(d,{...s,omit:null},s.k).r)} vs all pairs`
}
function inspect(i){
 focusIndex=i;$('inspect').value=i;draw()
}
$('inspect').onchange=e=>inspect(+e.target.value)
document.querySelector('tbody').onclick=e=>{if(e.target.dataset.i)inspect(+e.target.dataset.i)}
$('scatter').onclick=e=>{
 const box=$('scatter').getBoundingClientRect()
 const dist=t=>Math.hypot(t.X-e.clientX+box.left,t.Y-e.clientY+box.top)
 const hit=$('scatter').points.sort((a,b)=>dist(a)-dist(b))[0]
 if(hit)inspect(hit.i)
}
function index(e){
 const box=$('lines').getBoundingClientRect()
 return Math.min(s.hi,Math.max(s.lo,Math.round(scale(52,box.width-10,s.lo,s.hi)(e.clientX-box.left))))
}
$('lines').onpointerdown=e=>{
 $('lines').setPointerCapture(e.pointerId)
 drag=index(e);inspect(drag)
}
$('lines').onpointermove=e=>{if(drag!=null)inspect(index(e))}
$('lines').onpointercancel=()=>drag=null
$('lines').onpointerup=e=>{
 const end=index(e)
 if(anchor==null&&drag===end){anchor=end;draw()}
 else{const start=anchor??drag;change({lo:Math.min(start,end),hi:Math.max(start,end)})}
 drag=null
}
$('pair').onchange=e=>{let next=initial(+e.target.value); historyStack.push({s,base});s=next;base=null;anchor=null;render(true)}
$('cancel').onclick=()=>{anchor=null;draw();$('inspect').focus({preventScroll:true})}
$('contrast').onclick=()=>change({diff:!s.diff,omit:s.omit})
$('level').onclick=()=>change({diff:false})
$('diff').onclick=()=>change({diff:true})
$('method').onchange=e=>change({ranks:!!e.target.selectedIndex})
let sliding=false
for(const event of ['change','blur','pointercancel','pointerdown'])
 $('lag').addEventListener(event,()=>sliding=false)
$('lag').oninput=e=>{
 if(!sliding){historyStack.push({s,base});sliding=true}
 const recalc=s.omit!=null; s={...s,k:+e.target.value,omit:null};anchor=null;render(recalc)
}
$('lo').onchange=e=>change({lo:+e.target.value,hi:Math.max(s.hi,+e.target.value)})
$('hi').onchange=e=>change({hi:+e.target.value,lo:Math.min(s.lo,+e.target.value)})
$('pin').onclick=()=>change(s,snapshot())
if(location.search==='?basic') $('omit').hidden=true
else $('omit').onclick=()=>change({omit:s.omit==null?focusIndex:null})
$('undo').onclick=()=>{({s,base}=historyStack.pop());anchor=null;render(true)}
$('reset').onclick=()=>{historyStack.push({s,base});s=initial(s.p);base=null;anchor=null;render(true)}
$('save').onclick=()=>{
 try{
   const value=snapshot()
   notebook.setItem(saveSlot,JSON.stringify(value));saved=value
   $('replay').disabled=false;$('note').textContent='Saved here. Replay to compare with this pin.'
 }catch{$('note').textContent='Browser storage unavailable.'}
}
$('replay').onclick=()=>{change(saved.s,saved);$('note').textContent='Recomputed against saved window from '+saved.checked.slice(0,10)}
window.onresize=()=>{if(current)draw()}
// Each country shares a year axis. A pin is a snapshot, even after a refresh.
const locations={USA:'United States',ISL:'Iceland',BRA:'Brazil',GHA:'Ghana',JPN:'Japan'}
let survey=0
function choosePlace(code){
 if(!db.countries[code]||s.p===3)return
 survey++
 $('renew').disabled=false
 $('bankStatus').textContent=''
 change({country:code,omit:s.omit})
}
function indexLocations(){
 $('location').replaceChildren(...Object.keys(db.countries).map(k=>new Option(locations[k],k)))
 $('location').onchange=e=>choosePlace(e.target.value)
}
function fieldGuide(){
 $('stations').hidden=s.p===3
 if(s.p===3)return
 const name=s.country||'USA'
 $('location').value=name
 $('countries').replaceChildren()
 for(const code of Object.keys(db.countries)){
  const obs=align(db.countries[code],s,s.k)
  const b=document.createElement('button'),label=document.createElement('span'),sign=document.createElement('i'),n=document.createElement('strong')
  b.setAttribute('aria-pressed',code===name)
  label.textContent=locations[code]
  n.textContent=score(obs.r)+' · '+obs.used.length
  if(obs.r!=null){
    const m=document.createElement('b')
    m.style.left=(50+Math.min(0,50*obs.r))+'%'
    m.style.width=Math.abs(50*obs.r)+'%'
    m.style.background=obs.r<0?'#bd572e':'#117468'
    sign.append(m)
  }
  b.append(label,sign,n);b.onclick=()=>{choosePlace(code);$('countries').querySelector('[aria-pressed=true]')?.focus({preventScroll:true})}
  $('countries').append(b)
 }
 $('comparisonMode').textContent=(s.ranks?'Spearman':'Pearson')+' · '+(s.diff?'annual changes':'levels')+' · lag '+s.k+' · '+d.dates[s.lo]+'–'+d.dates[s.hi]
 $('surveyTitle').textContent=name===(base.s.country||'USA')?'Compare countries':'Compare · pin '+(base.s.country||'USA')
 $('renew').textContent='Refresh '+name+' from World Bank'
 $('countryDate').textContent='1990–2025 · '+d.vintage+' release · checked '+d.checked.slice(0,10)
}
$('renew').onclick=async()=>{
 const id=++survey,code=s.country||'USA',data=db.countries[code]
 $('renew').disabled=true
 $('bankStatus').textContent='Checking three indicators…'
 try{
  const fetches=await Promise.all(data.urls.map(async(url,j)=>{
   const res=await fetch(url,{referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000),cache:'no-store'})
   if(!res.ok)throw Error()
   const [meta,source]=await res.json()
   if(!/^\d{4}-\d{2}-\d{2}$/.test(meta.lastupdated)||meta.lastupdated<data.vintage||meta.pages!==1||!Array.isArray(source)||source.length!==data.dates.length)throw Error()
   const vals=new Map()
   for(const row of source){
     if(row.countryiso3code!==code||row.indicator.id!==data.ids[j]||!(row.value===null||Number.isFinite(row.value)))throw Error()
     vals.set(row.date,row.value)
   }
   if(!data.dates.every(v=>vals.has(v))||![...vals.values()].some(Number.isFinite))throw Error()
   return {vintage:meta.lastupdated,values:data.dates.map(t=>vals.get(t))}
  }))
  if(id!==survey)return
  const vintage=fetches[0].vintage
  if(!fetches.every(x=>x.vintage===vintage))throw Error()
  db.countries[code]={...data,vintage,series:fetches.map(x=>x.values),checked:new Date().toISOString()}
  if(s.p!==3&&(s.country||'USA')===code)render(true)
  $('bankStatus').textContent=code+' checked for this visit. Your pin stayed fixed.'
 }catch{if(id===survey)$('bankStatus').textContent='Could not verify a complete release for '+code+'. Kept the previous records.'}
 finally{if(id===survey)$('renew').disabled=false}
}

async function load(){
 $('retry').hidden=true
 try{
   const res=await fetch('data.json',{cache:'no-store',signal:AbortSignal.timeout(8000)})
   if(!res.ok)throw Error()
   db=await res.json();db.countries={USA:db.annual,...db.countries};indexLocations()
   if(!db.annual?.dates?.length||!db.monthly?.dates?.length)throw Error()
   try{
    const value=JSON.parse(notebook.getItem(saveSlot)),v=value?.s,p=pairs[v?.p]
    if(p&&Number.isInteger(v.p)&&Object.hasOwn(db.countries,v.country||'USA')&&Array.isArray(value.rows)&&value.rows.every(t=>Number.isInteger(t?.i))&&p[1]===v.a&&p[2]===v.b&&Number.isInteger(v.lo)&&Number.isInteger(v.hi)&&v.lo>=0&&v.hi>=v.lo&&v.hi<db[p[0]].dates.length&&Number.isInteger(v.k)&&Math.abs(v.k)<=(v.p===3?12:5)&&typeof value.checked==='string'&&(value.r==null||Number.isFinite(value.r)))saved=value
   }catch{}
   $('pair').innerHTML=pairs.map(([group,a,b],i)=>{
     const v=db[group]
     return `<option value="${i}">${v.names[a]} × ${v.names[b]}</option>`
   }).join('')
   $('note').textContent=''
   document.querySelector('main').hidden=false
   s=initial(0);render(true);document.querySelector('header').inert=false
 }catch(err){
   $('note').textContent='Records unavailable. Reload to try again.'
   $('retry').hidden=false
 }
}
$('retry').onclick=load
load()
