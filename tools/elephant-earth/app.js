const $=s=>document.getElementById(s)
const fmt=n=>n.toLocaleString('en-US')
const defaults={s:'2435350',y:'2010',c:'ZA',off:null}
const key='earth:view:1'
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
 try{saved=JSON.parse(localStorage.getItem(key));if(!map[saved.c]||!data.counts[saved.s]||!['1990','2000','2010'].includes(saved.y))saved=null}catch{saved=null}
 if(saved?.ref&&!map[saved.ref])saved.ref=null
 let view={...defaults,...saved},previous=null
 const change=patch=>{previous=view;view={...view,off:null,...patch};render()}
 const age=(Date.now()-Date.parse(data.date))/86400000
 $('status').textContent='GBIF · '+data.date+(age>31?' · Stale snapshot':' · Historical snapshot')
 $('atlas').hidden=false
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
   b.dataset.s=s;b.onclick=()=>change({s})
 })
 ;['1990','2000','2010'].forEach(y=>{
   const b=make($('years'),'button',y+'–'+(+y+9));b.dataset.y=y;b.onclick=()=>change({y})
 })
 const next=make($('country').parentElement,'button','Next country with records →')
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
   next.onclick=()=>change({c:available[(available.indexOf(c)+1)%available.length]})
   for(const b of $('years').children){
     const counts=data.counts[s][b.dataset.y]?.[c]
     const count=counts?fmt(Object.values(counts).reduce((a,b)=>a+b,0)):'No data'
     const tag=b.querySelector('small')||make(b,'small')
     tag.textContent=count
   }
   $('periodLabel').textContent=map[c][0]+' · records before filtering'
   $('land').append(paths[c])
   const ref=view.ref,box=$('compare')
   box.replaceChildren()
   $('years').style.display=ref?'none':''
   $('periodLabel').hidden=!!ref
   make(box,'button',ref?'Release '+map[ref][0]:'Compare '+map[c][0]+' across countries').onclick=()=>{
      const other=available.filter(id=>id!==c).sort((a,b)=>sum(countries[b])-sum(countries[a]))[0]
      change({ref:ref?null:c,c:ref?ref:other||c})
   }
   function sum(ds){return Object.values(ds).reduce((a,b)=>a+b,0)}
   if(ref){
     $('land').append(paths[ref],paths[c])
     make(box,'p','Gold · '+map[ref][0]+' / Green · '+map[c][0]+' · unfiltered records')
     const grid=make(box,'div'), periods=Object.entries(data.counts[s])
     const peak=Math.max(1,...periods.flatMap(([,ds])=>[ref,c].map(id=>sum(ds[id]||{}))))
     for(const [year,ds] of periods){
       const b=make(grid,'button',year+'s')
       if(year===y)b.className='active'
       for(const id of [ref,c]){
         const count=sum(ds[id]||{})
         const bar=make(b,'i')
         bar.style.cssText='background:'+(id===ref?'#bb7c21':'#226a60')+';width:'+100*count/peak+'%'
         b.append(ds[id]?fmt(count):'No data')
       }
       b.onclick=()=>change({y:year})
     }
     const shared=Object.keys(countries[ref]||{}).filter(d=>countries[c]?.[d])
     make(box,'p',ref===c?'Select a second country on the map.':countries[ref]&&countries[c]?shared.length+' shared datasets in the '+y+'s':'Incomplete coverage in the '+y+'s')
   }
   for(const [id,path] of Object.entries(paths))path.style.stroke=id===ref&&ref!==c?'#bc7513':''

   const active=Object.values(countries).flatMap(ds=>Object.keys(ds).filter(d=>d!==off))
   const unique=new Set(active).size
   $('coverage').textContent=unique+' distinct datasets on this map · '+Object.values(countries).filter(ds=>Object.keys(ds).some(d=>d!==off)).length+' countries with records'
   $('stat').replaceChildren()
   make($('stat'),'strong',total?fmt(shown):'No data')
   if(total)$('stat').append(' records · '+(entries.length-Number(!!off))+(entries.length-Number(!!off)===1?' dataset':' datasets'))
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
   $('impact').textContent=off?fmt(n)+' records hidden here. '+label(off)+' is excluded map-wide.':top?label(top)+' contributed '+fmt(n)+' of '+fmt(total)+' records ('+(100*n/total).toFixed(1)+'%).':'No records here for this period. Choose another country or decade.'
   $('toggle').hidden=!top
   $('toggle').textContent=off?'Restore dataset':'Hide largest dataset'
   $('toggle').className=off?'active':''
   $('toggle').onclick=()=>change({off:off?null:top})
   $('save').onclick=()=>{
      const next={s,c,y,ref:ref||null,total,date:data.date}
      try{localStorage.setItem(key,JSON.stringify(next));saved=next;render()}catch{$('saved').textContent='Storage unavailable. View not saved.'}
   }
   $('saved').replaceChildren()
   if(saved){
      const now=Object.values(data.counts[saved.s][saved.y]?.[saved.c]||{}).reduce((a,b)=>a+b,0)
      $('saved').textContent='Saved · '+names[saved.s]+' / '+map[saved.c][0]+' / '+saved.y+'s · '+fmt(saved.total)+' unfiltered'+(now!==saved.total?' → '+fmt(now)+' after revision':'')
      if(ref!==saved.ref||s!==saved.s||y!==saved.y||c!==saved.c||off)make($('saved'),'button','Recall').onclick=()=>change({ref:null,...saved})
      make($('saved'),'button','Forget').onclick=()=>{localStorage.removeItem(key);saved=null;render()}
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
