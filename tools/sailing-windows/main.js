'use strict'
const $=id=>document.getElementById(id), H=3600, now=()=>Date.now()/1000
const date=t=>new Date(t*1000).toUTCString().slice(5,22)
const stamp=t=>date(t).replace(/ \d{4}/,'')
const escapeText=s=>{let d=document.createElement('span');d.textContent=s;return d.innerHTML}
const matches=(r,[g,w])=>!!r&&r[0]<=w&&r[1]<=g
const delta=(a,b)=>(b-a+540)%360-180
function groups(rows,limits){
 const list=[]
 rows.forEach((r,i)=>{
   if(!matches(r,limits))return
   let last=list.at(-1)
   if(last&&last[1]===i-1)last[1]=i
   else list.push([i,i])
 })
 return list
}
let state=JSON.parse(localStorage.getItem('sail3'))||{index:0,waters:[
 ['Newport · Brenton Point',41.43167,-71.37667],['Block Island Sound',41.25,-71.48],['Faxaflói · Iceland',64.21,-22.12]
],limits:[20,20],times:{}}
let data,rows=[],times=[],idx=0,ticket=0,historyStack=[],timer,dragStart
const save=()=>localStorage.setItem('sail3',JSON.stringify(state))
const point=()=>state.waters[state.index].slice(1).join(',')
function options(){
 $('water').replaceChildren(...state.waters.map(([name],i)=>new Option(name,i)))
 $('water').value=state.index
}
function report(msg,warn=false){
 $('status').textContent=msg;$('status').className=warn?'warn':''
}
async function refresh(force=false){
 clearTimeout(timer)
 const id=++ticket, key=point()
 report('Updating forecast…')
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),23000)
 let failed=false
 try{
   const response=await fetch('/forecast?p='+key+(force?'&refresh=1':''),{signal:controller.signal})
   if(!response.ok)throw Error()
   const result=await response.json()
   if(ticket!==id)return
   if(result.location.join(',')!==key)throw Error()
   if(data?.wind.retrieved!==result.wind.retrieved)historyStack=[]
   data=result;failed=result.failed
 }catch{failed=true}
 finally{clearTimeout(timeout)}
 if(ticket!==id)return
 let retry=300
 if(data){
   const start=Math.floor(now()/H)*H
   times=Array.from({length:48},(_,i)=>start+i*H)
   rows=times.map(t=>data.wind.rows[t])
   const age=now()-data.wind.retrieved
   const stale=age>=H||age<0
   const first=rows.findIndex(r=>matches(r,state.limits))
   idx=times.indexOf(state.times[key])
   if(idx<0)idx=Math.max(0,first)
   state.times[key]=times[idx];save()
   report((failed?'Update failed · ':'')+(stale?'Stale · ':'')+'Retrieved '+stamp(data.wind.retrieved)+' UTC · '+data.wind.km+' km grid offset',stale||failed)
   $('view').hidden=false
   render(true)
   if(!failed&&!stale)retry=Math.min(H-age,H-now()%H)+1
 }else report('Forecast unavailable. Check connection or try another point, then Refresh.',true)
 timer=setTimeout(()=>refresh(),retry*1000)
}
$('water').onchange=()=>{
 originalTime=null
 state.index=+$('water').value;save()
 data=null;historyStack=[];$('view').hidden=true;$('scroll').scrollLeft=0
 render();refresh()
}
$('reload').onclick=()=>refresh(true)
$('add').onclick=()=>{$('newplace').hidden=!$('newplace').hidden;if(!$('newplace').hidden)$('place').focus()}
$('newplace').onsubmit=e=>{
 e.preventDefault()
 const a=+$('lat').value,b=+$('lon').value
 let i=state.waters.findIndex(w=>w[1]===a&&w[2]===b)
 if(i<0)i=state.waters.push([$('place').value.trim()||a+', '+b,a,b])-1
 state.index=i;options();$('newplace').hidden=true;e.target.reset();$('water').onchange()
}
function change(limits,pin=state.pin,record=true){
 if(record)historyStack.push([state.limits,state.pin])
 state.limits=limits;state.pin=pin;save();render()
}
$('plus').onclick=()=>change([Math.min(150,+(state.limits[0]+1).toFixed(1)),state.limits[1]])
$('minus').onclick=()=>change([Math.max(0,+(state.limits[0]-1).toFixed(1)),state.limits[1]])
;['limit','speed'].forEach((id,i)=>$(id).onchange=e=>{
 const v=e.target
 if(v.value&&v.validity.valid){let limits=[...state.limits];limits[i]=+v.value;change(limits)}
 else render()
})
$('slide').oninput=e=>{
 change([+e.target.value,state.limits[1]],state.pin,!dragStart);dragStart=true
}
$('slide').onchange=()=>dragStart=false
$('undo').onclick=()=>{let [l,p]=historyStack.pop();change(l,p||null,false)}
$('reset').onclick=()=>change([20,20],null)
$('pin').onclick=()=>change(state.limits,state.pin?null:[...state.limits])
$('shift').onchange=()=>{state.shift=$('shift').checked;save();render()}
function select(i){
 idx=Math.min(47,Math.max(i,0));state.times[point()]=times[idx];save();render(true)
}
$('prev').onclick=()=>select(idx-1)
$('next').onclick=()=>select(idx+1)
$('scroll').onkeydown=e=>{
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(idx+(e.key==='ArrowRight'?1:-1))}
}
$('jump').oninput=e=>select(+e.target.value)
function overview(runs){
 const available=rows.filter(Boolean).length
 const count=runs.reduce((n,[a,b])=>n+b-a+1,0)
 const longest=runs.reduce((best,r)=>!best||r[1]-r[0]>best[1]-best[0]?r:best,null)
 $('overviewTitle').textContent=count+' of '+available+' samples match'
 $('coverage').textContent='48 hours · UTC'+(available<48?' · '+(48-available)+' missing':'')
 const b=$('longest')
 b.disabled=!longest
 b.textContent=longest?'Longest run →':'No matches'
 if(longest&&longest[0]===longest[1])b.textContent='First point →'
 b.title=longest?'Jump to '+span(longest)+' UTC':'Adjust the limits'
 b.onclick=()=>{if(longest)select(longest[0])}
 $('hours').innerHTML=rows.map((r,i)=>'<i class="'+(!r?'gap':matches(r,state.limits)?'pass':'over')+(i===idx?' here':'')+'"></i>').join('')
 $('begin').textContent=stamp(times[0])
 $('end').textContent=stamp(times[47])
 $('jump').value=idx
 $('jump').setAttribute('aria-valuetext',stamp(times[idx])+' UTC · '+(!rows[idx]?'Missing':matches(rows[idx],state.limits)?'Matches':'Over limit'))
}
const W=50
$('plot').onclick=e=>select(Math.floor((e.clientX-$('plot').getBoundingClientRect().left)/W))
function chart(reveal){
 const [g]=state.limits,p=state.pin
 const top=Math.ceil(Math.max(20,g,p?.[0]||0,...rows.flatMap(r=>r?r.slice(0,2):[]))/5)*5
 const y=v=>159-117*v/top, x=i=>i*W+W/2
 let annotations=''
 let svg='<svg width="2400" height="'+(p?254:231)+'" xmlns="http://www.w3.org/2000/svg" font-family="system-ui" font-size="12" text-anchor="middle" fill="#183d5b">'
 svg+='<rect x="'+idx*W+'" y="0" width="50" height="100%" fill="#e3f2ff"/>'
 const line=(a,b,c,d,color,width=1,dash='')=>svg+='<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
 const label=(i,h,text)=>annotations+='<text paint-order="stroke" stroke="white" stroke-width="3" x="'+x(i)+'" y="'+h+'">'+text+'</text>'
 for(let n=0;n<=top;n+=10)line(0,y(n),2400,y(n),'#e0e9eb')
 rows.forEach((r,i)=>{
   const a=x(i),time=stamp(times[i])
   label(i,209,time.slice(-5));if(!i||times[i]%86400===0)label(i,225,time.slice(0,6))
   if(!r){label(i,112,'gap');return}
   const [wind,gust,dir]=r
   if(wind>=1)svg+='<path d="M0 10V-10M-5 -3L0 -10L5 -3" transform="translate('+a+' 17) rotate('+(dir+180)+')" fill="none" stroke="#124976" stroke-width="2"/>'
   else label(i,20,'calm')
   line(a,y(wind),a,y(gust),'#f7cdb5',10)
   line(a,y(wind),a,159,'#377bb2',10)
   if(rows[i-1])line(a-W,y(rows[i-1][1]),a,y(gust),'#cc4d1e',2)
   svg+='<circle cx="'+a+'" cy="'+y(gust)+'" r="4" fill="#bc4218"/>'
   label(i,y(gust)-8,gust)
   ;[state.limits,p].forEach((limits,j)=>{
     if(!limits||!matches(r,limits))return
     let h=j?241:179,c=j?'#7d648f':'#123e60'
     if(matches(rows[i-1],limits))line(a-W,h,a,h,c,5)
     svg+='<circle cx="'+a+'" cy="'+h+'" r="5" fill="'+c+'"/>'
   })
 })
 if(p)line(0,y(p[0]),2400,y(p[0]),'#7d648f',2,'2 5')
 line(0,y(g),2400,y(g),'#aa3511',1.7,'8 4')
 $('tag').style.top=(y(g)-12)+'px';$('tag').textContent=g
 $('plot').style.width='2400px';$('plot').innerHTML=svg+annotations+'</svg>'
 const sc=$('scroll')
 if(reveal&&(idx*W<sc.scrollLeft||(idx+1)*W>sc.scrollLeft+sc.clientWidth))sc.scrollLeft=(idx-2)*W
}
function span([a,b]){
 return stamp(times[a])+(a===b?' · point':' – '+(stamp(times[b]).slice(0,6)===stamp(times[a]).slice(0,6)?stamp(times[b]).slice(-5):stamp(times[b])))
}
let originalTime
$('need').onchange=()=>{state.samples=+$('need').value;save();starts()}
$('returnTime').onclick=()=>{const i=times.indexOf(originalTime);originalTime=null;if(i>=0)select(i)}
function starts(){
 const n=state.samples||3
 $('need').value=n
 const focus=document.activeElement?.dataset.start
 const cells=$('grid')
 cells.replaceChildren()
 const fits=[]
 let count=0,detail
 times.forEach((t,i)=>{
  const slice=rows.slice(i,i+n)
  const complete=slice.length===n&&slice.every(Boolean)
  const ok=complete&&slice.every(r=>matches(r,state.limits))
  if(ok){count++;fits.push(i)}
  const peak=j=>Math.max(...slice.map(r=>r[j]))
  const description=complete?span([i,i+n-1])+' UTC · peak wind '+peak(0)+' / gust '+peak(1)+' kn · '+(ok?'within limits':'over limits'):stamp(t)+' UTC · incomplete'
  if(i===idx)detail=description
  const b=document.createElement('button')
  b.textContent=complete?new Date(t*1000).toISOString().slice(11,13):'–'
  if(!i||!new Date(t*1000).getUTCHours()){
   const day=document.createElement('small')
   day.textContent=stamp(t).slice(0,6)
   b.prepend(day)
  }
  b.dataset.start=i;b.className=ok?'fits':''
  b.setAttribute('aria-label',description);b.title=description
  b.setAttribute('aria-pressed',i===idx)
  b.onclick=()=>{originalTime??=times[idx];select(i)}
  cells.append(b)
  if(focus===String(i))b.focus({preventScroll:true})
 })
 $('fitCount').textContent=count+' matches · '+n+' samples'
 for(const [name,target] of [['firstFit',fits[0]],['nextFit',fits.find(i=>i>idx)]]){
  const button=$(name)
  button.disabled=target===undefined||target===idx
  button.textContent=(name==='firstFit'?'First':'Next')+(target===undefined?' · none':' · '+stamp(times[target]))
  button.onclick=()=>{if(target!==undefined){originalTime??=times[idx];select(target)}}
 }
 $('read').textContent=count+' matching starts in teal · gaps marked –. '+detail
 const back=times.indexOf(originalTime)
 $('returnTime').hidden=back<0||back===idx
 if(back>=0)$('returnTime').textContent='Return to '+stamp(originalTime)
}
function render(reveal=false){
 let [g,w]=state.limits,p=state.pin
 $('limit').value=$('slide').value=g;$('speed').value=w
 $('undo').disabled=!historyStack.length
 $('pin').textContent=p?'Unpin':'Pin limits';$('pin').setAttribute('aria-pressed',!!p)
 $('shift').checked=!!state.shift
 if(!data)return
 chart(reveal)
 const runs=groups(rows,state.limits),r=rows[idx],t=times[idx]
 overview(runs)
 starts()
 const current=runs.find(([a,b])=>a<=idx&&idx<=b)
 $('when').textContent=stamp(t)+' UTC'
 $('nav').dataset.match=!r?'gap':current?'yes':'no'
 $('when').dataset.state=!r?'Missing':current?'Within limits':'Over limit'
 $('prev').disabled=!idx;$('next').disabled=idx===47
 let reason=!r?'Missing sample':current?span(current):[r[1]>g?'Gust above '+g+' kn':'',r[0]>w?'Wind above '+w+' kn':''].filter(Boolean).join(' · ')
 let message='<b>'+reason+'</b>'
 if(r)message+='<p>Wind '+r[0]+' kn '+(r[0]>=1?'from '+r[2]+'°':'(light)')+' · Gust '+r[1]+' kn</p>'
 if(state.shift){
   const last=rows[idx-1]
   const d=current&&idx>current[0]&&r[0]>=1&&last[0]>=1?delta(last[2],r[2]):null
   message+='<p>'+(d===null?'Needs adjacent matches with winds ≥ 1 kn.':'From previous hour '+(d>0?'+':'')+d+'°')+'</p>'
 }
 $('detail').innerHTML=message
 if(p){
   const lost=rows.map((v,i)=>matches(v,p)&&!matches(v,state.limits)?i:-1).filter(i=>i>=0)
   const gained=rows.filter(v=>!matches(v,p)&&matches(v,state.limits)).length
   $('diff').textContent='Bottom row · pinned gust '+p[0]+' / wind '+p[1]+' kn · '+gained+' added · '+lost.length+' lost'
   if(lost.length){const b=document.createElement('button');b.textContent='Why '+stamp(times[lost[0]])+'?';b.onclick=()=>select(lost[0]);$('diff').append(' ',b)}
 }else $('diff').textContent=''
 const box=$('runs'),focus=document.activeElement?.dataset?.run
 box.replaceChildren()
 if(!runs.length)box.textContent=rows.some(Boolean)?'No matching samples in 48 hours. Adjust limits.':'No hourly samples available.'
 runs.forEach(run=>{
  const b=document.createElement('button');b.textContent=span(run);b.dataset.run=run[0]
  b.setAttribute('aria-pressed',run===current)
  b.className=run===current?'active':'';b.onclick=()=>select(run[0]);box.append(b)
  if(focus===String(run[0]))b.focus({preventScroll:true})
 })
 context(t)
}
function context(t){
 const {sea,wind,obs,tide,current,urls,alerts}=data
 let link=state.index<2?['https://www.weather.gov/marine/boxmz','NWS Boston marine forecast']:state.index===2?['https://www.vedur.is/vedur/sjovedur/','Icelandic Met Office']:['https://worldweather.wmo.int/','WMO forecast directory']
 let text='<a target="_blank" rel="noopener" href="'+link[0]+'">'+link[1]+' ↗</a>'
 if(state.index>2&&urls.alerts)text+=' · <a href="https://www.weather.gov/marine/" target="_blank" rel="noopener">NWS Marine (US)</a>'
 if(urls.alerts)text+='<p><strong>'+(now()-wind.retrieved>=H||!alerts?'Check NWS for current alerts':alerts.length?escapeText(alerts.join(' · ')):state.index>2?'No NWS results · confirm US coverage':'No NWS alerts returned at retrieval')+'</strong></p>'
 $('official').innerHTML=text
 const wave=sea?.rows[t]
 let info=wave?'Significant waves '+wave[0]+' m · '+wave[1]+' s · from '+wave[2]+'° · grid '+sea.km+' km away':'No verified wave sample'
 if(urls.tide){
   const event=current?.find(([time])=>time>=t)
   info+='<p>Newport 8452660 · predicted tide '+(tide?.[t]!=null?tide[t]+' m MLLW':'unavailable')+'</p><p>Observed wind '+(obs&&now()-obs[0]<=H?obs[1]+' kn at '+stamp(obs[0])+' UTC':'unavailable or stale')+'</p><p>Brenton ACT2096 · next predicted current event at 7 ft depth · '+(event?stamp(event[0])+' UTC '+event[1]+' '+event[2]+' kn':'unavailable')+'</p>'
 }else info+='<p>No linked tide or current stations.</p>'
 $('sea').innerHTML=info
 $('source').innerHTML='Requested '+point()+' · wind grid '+wind.point.join(', ')+' · '+wind.km+' km away. '+(sea?'Wave grid '+sea.point.join(', ')+' · retrieved '+date(sea.retrieved)+' UTC. ':'')+'Hourly UTC · wind retrieved '+date(wind.retrieved)+' UTC · model issue '+escapeText(wind.issue||'unavailable')+'. Coastal cells may differ from local conditions. Custom points have no water verification.<p>'+Object.entries(urls).map(([k,url])=>'<a target="_blank" rel="noopener" href="'+url+'">'+k+'</a>').join(' · ')+'</p>'
}
options();render();refresh()
