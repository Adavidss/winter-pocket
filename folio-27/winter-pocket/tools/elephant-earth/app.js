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
const saveSlot=selectSaveSlot('earth:view:1',v=>v&&typeof v.s==='string'&&typeof v.c==='string'&&['1990','2000','2010'].includes(v.y))

const $=s=>document.getElementById(s)
const fmt=n=>n.toLocaleString('en-US')
const records=n=>fmt(n)+(n===1?' record':' records')
const defaults={s:'2435350',y:'2010',c:'ZA',off:null}
const key=saveSlot
const colors=['#fff','#d8d88b','#9abd78','#4c9673','#226a60','#0c403c']
const names={'2435350':'Savanna','2435349':'Forest','5219461':'Asian'}
const make=(parent,tag,text='')=>{
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el
}
function link(parent,url,text){
 const a=make(parent,'a',text);a.href=url;a.rel='noreferrer';a.target='_blank';return a
}
function start([data,map]){
 if(!data?.counts?.['2435350']||!map.ZA)throw Error()
 let saved=null
 try{saved=JSON.parse(notebook.getItem(key));if(!map[saved.c]||!data.counts[saved.s]||!['1990','2000','2010'].includes(saved.y))saved=null}catch{saved=null}
 if(saved?.ref&&!map[saved.ref])saved.ref=null
 if(saved?.off&&!data.licenses[saved.off])saved.off=null
 let view={...defaults,...saved},previous=null
 const change=patch=>{
   const sliceChanged=('s' in patch&&patch.s!==view.s)||('y' in patch&&patch.y!==view.y)
   previous=view
   view={...view,off:sliceChanged?null:view.off,...patch}
   render()
 }
 const age=(Date.now()-Date.parse(data.date))/86400000
 $('status').textContent='GBIF · '+data.date+(age>31?' · Stale snapshot':' · Historical snapshot')
 $('atlas').hidden=false
 fieldPuzzles(data,map,change)
 Object.keys(names).sort((a,b)=>a==='2435350'?-1:b==='2435350'?1:0).forEach(s=>{
   const b=make($('species'),'button')
   const photo=data.photos[s]
   if(photo){
    const image=make(b,'img');image.alt='';image.onerror=()=>image.remove();image.src=photo[0]
    const p=make($('credit'),'p',names[s]+' · ')
    link(p,'https://www.inaturalist.org/photos/'+photo[0].split('.')[0],photo[1])
    link(p,'https://creativecommons.org/share-your-work/cclicenses/',' · CC licenses')
   }
   make(make(b,'span',names[s]),'i',data.names[s])
   b.dataset.s=s;b.onclick=()=>{
     const group=data.counts[s][view.y]||{}
     const c=group[view.c]?view.c:Object.keys(group).filter(k=>map[k]).sort((a,b)=>Object.values(group[b]).reduce((n,x)=>n+x,0)-Object.values(group[a]).reduce((n,x)=>n+x,0))[0]||view.c
     change({s,c,ref:null})
   }
 })
 ;['1990','2000','2010'].forEach(y=>{
   const b=make($('years'),'button',y+'–'+(+y+9));b.dataset.y=y;b.onclick=()=>change({y,off:view.off})
 })
 const next=make($('country').parentElement,'button','Next →');next.setAttribute('aria-label','Next country with records')
 next.id='next'
 $('country').after(next)
 const paths={}
 for(const c of Object.keys(map).sort((a,b)=>map[a][0].localeCompare(map[b][0]))){
    const path=paths[c]=document.createElementNS('http://www.w3.org/2000/svg','path')
    path.setAttribute('d',map[c][1]);path.dataset.code=c
    path.append(document.createElementNS(path.namespaceURI,'title'))
    path.onclick=()=>change({c})
    $('land').append(path)
    make($('country'),'option',map[c][0]).value=c
 }
 ;['0','1–9','10–49','50–199','200–999','1k+','No data'].forEach((t,i)=>{
   const span=make($('legend'),'span')
   make(span,'em').style.background=colors[i]||'repeating-linear-gradient(135deg,#bab6a7 0px 1px,#ece8da 1px 4px)'
   span.append(t)
 })
 $('country').onchange=e=>change({c:e.target.value})
 $('undo').onclick=()=>{view=previous;previous=null;render()}
 $('reset').onclick=()=>change({...defaults,ref:null})
 function render(){
   const {s,c,y,off}=view
   const countries=data.counts[s][y]||{}
   const entries=Object.entries(countries[c]||{}).sort((a,b)=>b[1]-a[1])
   const total=entries.reduce((n,[,v])=>n+v,0)
   const shown=total-(countries[c]?.[off]||0)
   const [top,n]=entries[0]||[]
   const label=d=>data.credits?.[d]?.[0]||'Dataset '+d
   $('undo').hidden=!previous
   $('country').value=c
   $('place').textContent=map[c][0]
   for(const b of document.querySelectorAll('[data-s],[data-y]'))b.setAttribute('aria-pressed',String(b.dataset.s===s||b.dataset.y===y))
   for(const [id,path] of Object.entries(paths)){
     const list=countries[id]
     const v=Object.entries(list||{}).reduce((a,[d,b])=>a+(d===off?0:b),0)
     path.setAttribute('fill',list?colors[[1,10,50,200,1000,Infinity].findIndex(t=>v<t)]:'url(#hatch)')
     path.classList.toggle('selected',id===c)
     path.firstChild.textContent=map[id][0]+' · '+(list?fmt(v)+' records':'No data')
     const option=$('country').querySelector('[value="'+id+'"]')
     option.textContent=map[id][0]+(id!==c&&list?' · '+fmt(v):'')
   }
   const available=Object.keys(paths).filter(id=>countries[id])
   next.disabled=!available.length||available.length===1&&available[0]===c
   next.onclick=()=>{
     const ordered=available.filter(id=>id!==view.ref)
     if(ordered.length)change({c:ordered[(ordered.indexOf(c)+1)%ordered.length]})
   }
   if(view.ref)next.disabled=!available.some(id=>id!==view.ref&&id!==c)
   $('restoreMap').hidden=!off
   $('restoreMap').textContent=off?'Hidden on map · '+label(off)+' · Restore':''
   $('restoreMap').onclick=()=>change({off:null})
   for(const b of $('years').children){
     const counts=data.counts[s][b.dataset.y]?.[c]
     const count=counts?fmt(Object.values(counts).reduce((a,b)=>a+b,0)-(counts[off]||0)):'No data'
     const tag=b.querySelector('small')||make(b,'small')
     tag.textContent=count
   }
   $('periodLabel').textContent=map[c][0]+(off?' · records after filtering':' · records before filtering')
   $('land').append(paths[c])
   const photo=data.photos[s]
   $('plateName').textContent=data.names[s]+' · Portrait'
   $('plateName').onclick=()=>{
     $('portraitPhoto').src=photo[0];$('portraitPhoto').alt=names[s]+' elephant'
     $('portraitTitle').textContent=data.names[s]
     $('photoNotes').replaceChildren()
     link($('photoNotes'),'https://www.inaturalist.org/photos/'+photo[0].split('.')[0],photo[1])
     $('portrait').showModal()
   }
   const ref=view.ref,box=$('compare')
   box.replaceChildren()
   $('years').style.display=ref?'none':''
   $('periodLabel').hidden=!!ref
   make(box,'button',ref?'Release '+map[ref][0]:'Pin '+map[c][0]+' to compare').onclick=()=>{
      const other=available.filter(id=>id!==c).sort((a,b)=>sum(countries[b])-sum(countries[a]))[0]
      change({ref:ref?null:c,c:ref?ref:other||c})
   }
   function sum(ds){return Object.values(ds).reduce((a,b)=>a+b,0)}
   if(ref){
     $('land').append(paths[ref],paths[c])
     make(box,'p','Gold bar · '+map[ref][0]+' / Green bar · '+map[c][0]+(off?' · after filtering':' · unfiltered records'))
     const grid=make(box,'div'), periods=Object.entries(data.counts[s])
     const visible=(ds,id)=>sum(ds[id]||{})-(ds[id]?.[off]||0)
     const peak=Math.max(1,...periods.flatMap(([,ds])=>[ref,c].map(id=>visible(ds,id))))
     for(const [year,ds] of periods){
       const b=make(grid,'button',year+'s')
       b.setAttribute('aria-pressed',year===y)
       b.setAttribute('aria-label',year+'s. '+[ref,c].map(id=>map[id][0]+' '+(ds[id]?records(visible(ds,id)):'no data')).join('. '))
       if(year===y)b.className='active'
       for(const id of [ref,c]){
         const count=visible(ds,id)
         const bar=make(b,'i')
         bar.style.cssText='background:'+(id===ref?'#bb7c21':'#226a60')+';width:'+100*count/peak+'%'
         b.append(ds[id]?fmt(count):'No data')
       }
       b.onclick=()=>change({y:year,off})
     }
     const shared=Object.keys(countries[ref]||{}).filter(d=>d!==off&&countries[c]?.[d])
     make(box,'p',ref===c?'Select a second country on the map.':countries[ref]&&countries[c]?shared.length+(shared.length===1?' shared dataset in the ':' shared datasets in the ')+y+'s':'Incomplete coverage in the '+y+'s')
   }
   for(const [id,path] of Object.entries(paths)){
     const pinned=id===ref&&ref!==c
     path.style.stroke=pinned?'#bc7513':''
     path.style.strokeWidth=pinned?'4':''
   }

   const active=Object.values(countries).flatMap(ds=>Object.keys(ds).filter(d=>d!==off))
   const unique=new Set(active).size
   const trek=$('trek')||make($('coverage').parentElement,'details')
   trek.id='trek';$('coverage').after(trek)
   const expanded=trek.open
   trek.replaceChildren()
   make(trek,'summary','Explore '+names[s].toLowerCase()+' records by country')
   make(trek,'p','Record totals reflect reporting effort, not herd size. Select a row to visit it on the map.')
   const scores=available.map(id=>[id,Object.entries(countries[id]).reduce((v,[src,n])=>src===off?v:v+n,0)]).sort((a,b)=>b[1]-a[1])
   for(const [id,v] of scores){
    const b=make(trek,'button',map[id][0]);make(b,'strong',fmt(v))
    b.style.setProperty('--share',100*v/Math.max(1,scores[0][1])+'%')
    b.setAttribute('aria-pressed',id===c)
    b.onclick=()=>{change({c:id,off});$('country').focus({preventScroll:true});$('country').scrollIntoView({block:'center'})}
   }
   const comparison=Object.entries(countries).filter(([id])=>paths[id]).map(([id,ds])=>[id,sum(ds)]).sort((a,b)=>b[1]-a[1])
   const rank=(counts,count)=>counts.filter(([,n])=>n>count).length+1
   const field=$('finding')
   field.replaceChildren()
   if(top){
     const loss=countries[c]?.[off||top]||0,share=Math.round(1000*loss/total)/10
     const place=rank(comparison,total),now=rank(scores,shown)
     make(field,'b',map[c][0]+' · '+y+'s')
     make(field,'p',off?(loss?'Records left · '+fmt(shown)+' of '+fmt(total)+'.':'None of these records came from the hidden dataset.')+' '+(shown?'Rank by records '+place+' → '+now+'.':'No records left to rank.'):share+'% of '+fmt(total)+' records came from one dataset. What changes if you hide it?')
     make(field,'button',off?'Bring it back':'Try hiding it').onclick=()=>{change({off:off?null:top});field.querySelector('button')?.focus({preventScroll:true})}
   }
   if(!top){
     make(field,'b',map[c][0]+' · '+y+'s')
     make(field,'p','No records in this snapshot. That does not mean no elephants lived here.')
     const other=Object.keys(data.counts[s]).reverse().find(decade=>data.counts[s][decade]?.[c])
     if(other)make(field,'button','See '+other+'s records').onclick=()=>change({y:other,off})
     else if(available.length)make(field,'button','Visit '+map[scores[0][0]][0]).onclick=()=>change({c:scores[0][0]})
   }
   field.hidden=false
   trek.open=expanded
   $('coverage').textContent=unique+' distinct datasets on this map · '+Object.values(countries).filter(ds=>Object.keys(ds).some(d=>d!==off)).length+' countries with records'
   $('stat').replaceChildren()
   make($('stat'),'strong',total?fmt(shown):'No data')
   if(total)$('stat').append((shown===1?' record · ':' records · ')+(entries.length-Number(!!countries[c]?.[off]))+(entries.length-Number(!!countries[c]?.[off])===1?' dataset':' datasets'))
   $('stack').replaceChildren();$('rows').replaceChildren()
   for(const [d,v] of entries){
      if(d!==off){
       const seg=make($('stack'),'div')
       seg.style.width=v/total*100+'%';seg.style.background=colors[5-entries.findIndex(x=>x[0]===d)%5]
      }
      const r=make($('rows'),'div');r.className='row'
      const box=make(r,'div')
      const doi=data.credits?.[d]?.[1]
      if(doi)link(box,'https://doi.org/'+doi,label(d));else box.textContent=label(d)
      const l=data.licenses[d]
      link(make(box,'small'),l,l.includes('zero')?'CC0':l.includes('by-nc')?'CC BY-NC':'CC BY')
      make(r,'b',d===off?'Hidden':fmt(v))
   }
   $('impact').textContent=off?records(countries[c]?.[off]||0)+' hidden here. '+label(off)+' is excluded map-wide.':top?label(top)+' contributed '+fmt(n)+' of '+fmt(total)+' records ('+(100*n/total).toFixed(1)+'%).':'No records here for this period. Choose another country or decade.'
   $('toggle').hidden=!top&&!off
   $('toggle').textContent=off?'Restore dataset':'Hide largest dataset'
   $('toggle').className=off?'active':''
   $('toggle').onclick=()=>change({off:off?null:top})
   $('save').onclick=()=>{
      const next={s,c,y,ref:ref||null,off:off||null,total,date:data.date}
      try{notebook.setItem(key,JSON.stringify(next));saved=next;render()}catch{$('saved').textContent='Storage unavailable. View not saved.'}
   }
   $('saved').replaceChildren()
   if(saved){
      const now=Object.values(data.counts[saved.s][saved.y]?.[saved.c]||{}).reduce((a,b)=>a+b,0)
      $('saved').textContent='Saved · '+names[saved.s]+' / '+map[saved.c][0]+' / '+saved.y+'s · '+fmt(saved.total??now)+' unfiltered'+(saved.off?' · one dataset hidden':'')+(Number.isFinite(saved.total)&&now!==saved.total?' → '+fmt(now)+' after revision':'')
      if((ref||null)!==(saved.ref||null)||s!==saved.s||y!==saved.y||c!==saved.c||off!==(saved.off||null))make($('saved'),'button','Recall').onclick=()=>change({ref:null,...saved})
      make($('saved'),'button','Forget').onclick=()=>{try{notebook.removeItem(key);saved=null;render()}catch{$('saved').textContent='This device blocked removal.'}}
   }
   $('paper').replaceChildren()
   link($('paper'),'https://www.gbif.org/species/'+s,data.names[s]+' on GBIF')
   if(data.papers[s]){
    const [title,id]=data.papers[s]
    link(make($('paper'),'p','Species reading · Europe PMC, '+data.literature+' · '),'https://europepmc.org/article/MED/'+id,title.replace(/<[^>]*>/g,''))
   }
 }
 render()
}
function load(){
 $('status').textContent='Loading the atlas…'
 Promise.all(['data','map'].map(async name=>{
   const r=await fetch(name+'.json',{cache:'no-store',signal:AbortSignal.timeout(12000)})
   if(!r.ok)throw Error()
   return r.json()
 })).then(start).catch(()=>{
   $('atlas').hidden=true
   $('status').textContent='Atlas unavailable. Reload to try again. '
   make($('status'),'button','Retry').onclick=load
 })
}
load()

// Small, answerable questions based on actual entries in the loaded snapshot.
// Only the first puzzle of the local day contributes to the visit record.
function fieldPuzzles(data,map,change){
 const dialog=$('fieldBook'),key='earth:puzzle:1'
 let journal={},write=true
 try{
   journal=JSON.parse(notebook.getItem(key)||'{}')
   if(!journal||typeof journal!=='object'||Array.isArray(journal))throw Error()
 }catch{journal={};write=false}
 const cases=[]
 for(const [s,decades] of Object.entries(data.counts)){
   for(const [y,places] of Object.entries(decades)){
     const rows=Object.keys(places).filter(id=>map[id]).sort().map(id=>{
       const sources=places[id]
       return {id,name:map[id][0],total:Object.values(sources).reduce((a,b)=>a+b,0),sources}
     })
     for(const a of rows){
       const source=Object.keys(a.sources).sort((x,z)=>a.sources[z]-a.sources[x]||x.localeCompare(z))[0]
       const left=x=>x.total-(x.sources[source]||0)
       if(!source||a.sources[source]<a.total*.3)continue
       const others=rows.filter(b=>a.total>b.total&&b.total>=3&&left(a)!==left(b))
       for(const reversed of [true,false]){
         const b=others.find(row=>(left(a)<left(row))===reversed)
         if(b)cases.push({id:[s,y,a.id,b.id,source,a.total,b.total,left(a),left(b)].join('-'),s,y,a,b,source,left})
       }
     }
   }
 }
 // Interleave the three species across days.
 const groups=Object.keys(names).map(s=>cases.filter(c=>c.s===s))
 cases.length=0
 for(let i=0;i<Math.max(...groups.map(g=>g.length));i++)for(const group of groups)if(group[i])cases.push(group[i])
 const daily=$('daily')
 if(!cases.length){daily.hidden=true;return}
 let when,idx,initial
 function today(){
   const d=new Date()
   when=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000)
   initial=when%cases.length
   daily.textContent=(journal[when]===cases[initial].id?'✓ Today’s puzzle solved':'Daily field puzzle')+'  →'
 }
 function render(){
   const {s,y,a,b,source,left,id}=cases[idx]
   const winner=left(a)>left(b)?a:b
   const answers=$('answers'),math=$('showMath'),explain=$('explain')
   $('chapter').textContent=names[s]+' elephant · '+y+'s'
   $('clue').textContent='Hide the same dataset in both countries. Subtract the hidden records from each total.'
   $('bookStatus').textContent='Historical GBIF records. One elephant may be recorded many times.'
   $('showMap').hidden=$('another').hidden=true;math.hidden=false
   answers.replaceChildren();explain.textContent=''
   const options=idx%2?[a,b]:[b,a]
   function solve(clicked){
     for(const [i,el] of [...answers.children].entries()){
       el.disabled=true
       el.classList.toggle('winner',options[i]===winner)
       el.lastChild.textContent=fmt(left(options[i]))+' left'
     }
     explain.textContent=winner.name+' has '+records(left(winner))+' left. '+(winner===b?'Removing one source reversed the order.':'Even with one source removed, it stays ahead.')
     math.hidden=true;$('showMap').hidden=$('another').hidden=false
     if(idx===initial){
       if(clicked){
         journal[when]=id
         try{if(write)notebook.setItem(key,JSON.stringify(journal))}catch{write=false}
       }
       daily.textContent='✓ Today’s puzzle solved  →'
       $('bookStatus').textContent=write?'Daily puzzles solved on this device · '+Object.keys(journal).length:'This tab only. Progress could not be saved.'
     }
     if(clicked)$('showMap').focus({preventScroll:true})
   }
   for(const row of options){
     const btn=make(answers,'button')
     make(btn,'strong',row.name)
     make(btn,'span',records(row.total))
     make(btn,'span','− '+fmt(row.sources[source]||0)+' hidden')
     btn.onclick=()=>{
       if(row===winner){solve(true);return}
       explain.textContent=row.name+' has '+fmt(left(row))+' left. Check the other country and try again.'
       btn.classList.add('attempt')
     }
   }
   math.onclick=()=>{
     const row=options[0]
     explain.textContent=row.name+' · '+fmt(row.total)+' − '+fmt(row.sources[source]||0)+' = '+fmt(left(row))+'. How many are left in '+options[1].name+'?'
   }
   $('showMap').onclick=()=>{
     dialog.close();change({s,y,c:a.id,ref:b.id,off:source})
     $('country').focus({preventScroll:true});$('country').scrollIntoView({block:'start'})
   }
   $('another').onclick=()=>{idx=(idx+1)%cases.length;render();answers.firstChild.focus({preventScroll:true})}
   if(idx===initial&&journal[when]===id)solve(false)
 }
 today()
 daily.onclick=()=>{today();idx=initial;render();dialog.showModal()}
 $('leaveBook').onclick=()=>dialog.close()
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dialog.open)today()})
}
