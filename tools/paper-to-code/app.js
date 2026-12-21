const $=id=>document.getElementById(id), enc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const get=(k,d)=>JSON.parse(localStorage.getItem(k)||'null')??d,set=(k,v)=>localStorage.setItem(k,JSON.stringify(v))
let data=[],state=get('view',{}),saved=get('saved',[]),watch=get('watch',{}),epoch=0,offline=false
const date=x=>x?.slice(0,10)||'unavailable', stale=x=>Date.now()-Date.parse(x)>86400000
const active=()=>data.find(p=>p.id===state.id)||data.find(p=>p.id==='PMC13250752'&&p.links.length)||data.find(p=>p.links.length)||data[0]
const confirmed=a=>!!a.meta?.data
const diff=p=>watch[p.id]?p.links.filter(a=>!watch[p.id].includes(a.repo)):[]
function persist(){
 set('view',state);set('saved',saved);set('watch',watch)
 history.replaceState({...state,y:scrollY},'')
}
history.scrollRestoration='manual'
function move(next,y=0){
 persist()
 state={hold:next.id===state.id?state.hold:null,depth:(state.depth||0)+1,...next}
 history.pushState(state,'')
 render()
 scrollTo(0,y)
}
window.onpopstate=e=>{if(e.state){state=e.state;render();scrollTo(0,state.y)}}
$('back').onclick=()=>history.back()
$('reset').onclick=()=>move({})
$('choose').onchange=e=>move({id:e.target.value})
function render(){
 epoch++
 $('msg').textContent=offline?'Offline · showing the last local copy. Refresh to retry.':''
 let p=active()
 if(!p){$('count').textContent='No articles indexed. Load a PMC ID below.';return}
 state.id=p.id
 $('back').disabled=!state.depth
 $('choose').innerHTML=data.map(d=>`<option value="${d.id}" ${d===p?'selected':''}>${diff(d).length?'★ ':''}${d.id} · ${enc(d.title)}</option>`).join('')
 $('title').innerHTML=`<h1 tabindex="0">${enc(p.title)}</h1><div class=bar><a target="_blank" rel=noopener href="https://pmc.ncbi.nlm.nih.gov/articles/${p.id}/">${p.id} ↗</a><small>${enc(p.credit)}</small><button class=push id=watch aria-pressed="${!!watch[p.id]}">${watch[p.id]?'Watching ✓':'Watch links'}</button></div>`
 $('watch').onclick=()=>{if(watch[p.id])delete watch[p.id];else watch[p.id]=p.links.map(a=>a.repo);render();$('watch').focus()}
 const links=p.links.filter(a=>state.all||confirmed(a)),hidden=p.links.filter(a=>!confirmed(a)).length
 const a=links.find(a=>a.repo===state.repo)||links[0]
 const missing=state.repo&&state.repo!==a?.repo
 if(missing)$('msg').textContent+=' Previous link unavailable in this view.'
 state.repo=a?.repo
 $('count').textContent=links.length+' repository links · '+p.links.filter(confirmed).length+' resolved'
 $('graph').innerHTML=links.map((b,i)=>`<button class=node aria-pressed="${a===b}">${a===b?'✓ ':''}${state.hold?.repo===b.repo?'Held · ':''}${enc(b.repo.split('/')[1])}<span>${enc((a===b&&b.passages.find(r=>r.text===state.text)||b.passages[0]).role)}${confirmed(b)?'':' · Unconfirmed'}${diff(p).includes(b)?' · NEW':''}</span></button>`).join('')
 document.querySelectorAll('.node').forEach((el,i)=>el.onclick=()=>{let t=$('graph').scrollTop;move({id:p.id,all:state.all,repo:links[i].repo},scrollY);$('graph').scrollTop=t;document.querySelectorAll('.node')[i].focus({preventScroll:true})})
 draw()
 $('filters').innerHTML=(hidden?`<label><input type=checkbox id=all ${state.all?'checked':''}>Show ${hidden} unconfirmed</label>`:'')+`<small>${enc(p.source)} ${p.capture?'capture':'index'} · ${date(p.date)} ${p.error?' · Refresh failed':''}${stale(p.date)?' · Stale':''} · ${enc(p.license)}</small>`+(diff(p).length?`<p><button id=seen>Mark ${diff(p).length} new links seen</button></p>`:'')
 if($('seen'))$('seen').onclick=()=>{watch[p.id]=p.links.map(a=>a.repo);render()}
 if($('all'))$('all').onchange=e=>move({id:p.id,all:e.target.checked},scrollY)
 if(!a)$('detail').textContent=!p.date?'Full text unavailable. Retry with Refresh current.':hidden?'No resolved links. Inspect unconfirmed references above.':'No explicit GitHub links in this text. Name matches are excluded.'
 else {
  evidence(p,a)
  const nav=document.createElement('nav'),i=links.indexOf(a)
  nav.setAttribute('aria-label','Linked repositories')
  nav.innerHTML=`<button id="priorRepo">‹ Prev</button><strong>Link ${i+1} of ${links.length}</strong><button id="nextRepo">Next ›</button>`
  $('detail').prepend(nav)
  for(const [id,step] of [['priorRepo',-1],['nextRepo',1]]){
   $(id).disabled=!links[i+step]
   $(id).onclick=()=>{
    const pos=$('graph').scrollTop
    move({id:p.id,all:state.all,repo:links[i+step].repo},scrollY)
    const graph=$('graph'),node=graph.querySelector('[aria-pressed=true]')
    graph.scrollTop=pos
    if(node.offsetTop<graph.scrollTop||node.offsetTop+node.offsetHeight>graph.scrollTop+graph.clientHeight)graph.scrollTop=node.offsetTop
    $($(id).disabled?(step===1?'priorRepo':'nextRepo'):id).focus({preventScroll:true})
   }
  }
 }
 library()
 persist()
}
function draw(){
 const g=$('graph'),buttons=[...g.querySelectorAll('button')]
 g.querySelector('svg')?.remove()
 if(!buttons.length)return
 const h=g.scrollHeight,y=h/2
 g.insertAdjacentHTML('afterbegin',`<svg aria-hidden=true viewBox="0 0 70 ${h}" preserveAspectRatio="none" style="height:${h}px">${buttons.map(b=>{let end=b.offsetTop+b.offsetHeight/2;return `<path d="M19 ${y} C48 ${y} 32 ${end} 70 ${end}" stroke="${b.ariaPressed==='true'?'#194aca':'#95a5bd'}" stroke-width="3" fill="none"/>`}).join('')}<rect x="1" y="${y-21}" width="35" height="42" rx="5" fill="#162441"/><path d="M9 ${y-9}h19m-19 8h19m-19 8h12" stroke="#ffdb62" stroke-width="3"/></svg>`)
}
window.onresize=draw
function evidence(p,a){
 const r=a.passages.find(r=>r.text===state.text)||a.passages[0],m=a.meta?.data
 if(state.text&&state.text!==r.text)$('msg').textContent+=' Passage changed. Check the current excerpt.'
 state.text=r.text;state.role=r.role
 const key=JSON.stringify([p.id,a.repo,r.text])
 const has=saved.some(s=>s.key===key)
 $('detail').innerHTML=`<h2>${enc(a.repo)}</h2><div class=tag><strong>${enc(r.role)}</strong> · ${enc(r.section)} · ${p.source==='BioC'?'offset':'paragraph'} ${r.n}</div><blockquote>${enc(r.text.replace(/^…[^ ]+ /,'… ').replace(/ [^ ]+…$/,' …')).replace(enc(r.raw),'<mark>'+enc(r.raw)+'</mark>')}</blockquote>
 <div class=bar>${m?`<a class=go target="_blank" rel=noopener href="https://github.com/${enc(a.repo)}">Open repository ↗</a>`:'Unconfirmed root'}<button id=save aria-pressed="${has}">${has?'Saved ✓':'Save passage'}</button><button id=excerpt aria-expanded=false aria-controls=citation>Quote with source</button></div>
 <textarea id=citation aria-label="Passage with source, ready to copy" readonly hidden rows=6></textarea>
 <hr><small>${m?`GitHub #${m.id} · ${enc(m.license==='NOASSERTION'?'License unclear':m.license||'License unknown')} · ${m.fork?'Fork':'Non-fork'}${m.archived?' · Archived':''} · ${date(a.meta.date)}${a.meta.error||stale(a.meta.date)?' · Stale':''}`: 'Metadata unavailable'} · <a target="_blank" rel=noopener href="${enc(p.url)}">Source text ↗</a></small><div id=extra></div>`
 const excerpt=$('excerpt'),citation=$('citation')
 citation.value=[r.text,'',p.title,p.id+' · '+r.section+' · '+(p.source==='BioC'?'offset ':'paragraph ')+r.n,p.url].join('\n')
 excerpt.onclick=()=>{
   citation.hidden=!citation.hidden
   excerpt.setAttribute('aria-expanded',!citation.hidden)
   if(!citation.hidden){citation.focus();citation.select()}
 }
 citation.onkeydown=e=>{if(e.key==='Escape'){excerpt.click();excerpt.focus()}}
 const old=p.links.find(x=>x.repo===state.hold?.repo)
 const quote=old?.passages.find(x=>x.text===state.hold.text)
 const same=old===a&&quote===r
 const panel=document.createElement('div')
 panel.id='held'
 panel.innerHTML=state.hold?`<button id="release">Release</button>${quote?`<strong>Held · ${enc(old.repo)}</strong>
 <small>${enc(quote.role)} · ${enc(quote.section)} · ${confirmed(old)?'Resolved':'Unconfirmed'}</small>
 ${same?'Choose another link or passage to compare.':`<p>${enc(quote.text).replace(enc(quote.raw),'<mark>'+enc(quote.raw)+'</mark>')}</p><button id="revisit">Return to held passage</button>`}`:'Held passage unavailable'}`:'<button id="hold">Hold for comparison +</button>'
 $('detail').prepend(panel)
 if($('hold'))$('hold').onclick=()=>{state.hold={repo:a.repo,text:r.text};render();$('nextRepo').focus({preventScroll:true})}
 if($('release'))$('release').onclick=()=>{state.hold=null;render();$('hold').focus({preventScroll:true})}
 if($('revisit'))$('revisit').onclick=()=>move({id:p.id,all:state.all||!confirmed(old),repo:old.repo,text:quote.text},scrollY)
 if(m){
 const toggle=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div')
 summary.textContent='Stable releases'
 toggle.append(summary,body)
 $('extra').append(toggle)
 toggle.ontoggle=async()=>{
  if(!toggle.open)return
  const token=epoch
  body.textContent='Checking GitHub…'
  try{
   const d=await post(a.repo)
   if(token!==epoch)return
   body.textContent=d.data?.length?d.data.map(r=>r.join(' · ')).join(' / '):d.error?'Release data unavailable.':'No stable releases on this page. Activity unknown.'
   if(d.date)body.textContent+=' — '+(d.error?'Cached ':'Checked ')+date(d.date)
  }catch{body.textContent='Release data unavailable. The passage remains available.'}
 }
}
 if(a.passages.length>1){
 let b=document.createElement('button');b.textContent='Next passage · '+(a.passages.indexOf(r)+1)+'/'+a.passages.length
 b.onclick=()=>move({id:p.id,repo:a.repo,all:state.all,text:a.passages[(a.passages.indexOf(r)+1)%a.passages.length].text},scrollY)
 $('detail').querySelector('blockquote').after(b)}
 $('save').onclick=()=>{if(has)saved=saved.filter(s=>s.key!==key);else saved.push({key,id:p.id,repo:a.repo,text:r.text,role:r.role,all:state.all});render();$('save').focus()}
}
function library(){
 $('summary').textContent=`Saved passages (${saved.length}) · Watching ${Object.keys(watch).length} papers`
 $('items').innerHTML=''
 for(let s of [...saved,...Object.keys(watch).map(id=>({id}))]){
 let b=document.createElement('button');b.textContent=s.id+' · '+(s.repo?s.repo+' / '+s.role+' — '+s.text:'Watching · '+diff(data.find(p=>p.id===s.id)||{links:[]}).length+' new')
 b.onclick=()=>move({...s});$('items').append(b)
 }
}
async function post(key){
 let res=await fetch('/'+key,{method:'POST',headers:{'X-Local':'1'}})
 if(!res.ok)throw Error()
 return res.json()
}
async function load(id){
 let token=++epoch
 $('msg').textContent='Checking '+id+'…'
 try{
 let d=await post(id)
 if(token!==epoch)return
 data=[...data.filter(p=>p.id!==id),d].sort((a,b)=>a.id==='PMC13250752'?-1:b.id==='PMC13250752'?1:a.id.localeCompare(b.id))
 set('papers',data);offline=false
 if(state.id===id)render();else move({id})
 $('msg').textContent+=(d.error?' Refresh failed. Last successful records retained.':' Index refreshed.')
 }catch{if(token===epoch)$('msg').textContent='Offline or refresh failed. Try again.'}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();load('PMC'+e.target.querySelector('input').value.replace(/^pmc/i,''))}
$('refresh').onclick=()=>state.id&&load(state.id)
async function init(){
 try{data=await (await fetch('/papers')).json();set('papers',data)}
 catch{offline=true;data=get('papers',[])}
 state.depth=0;render()
}
init()
