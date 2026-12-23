'use strict'
const $=id=>document.getElementById(id), esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const lines=t=>t.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
function parse(t){
 return lines(t).map(line=>{
  let f=line.includes('|')?line.split('|'):line.split(/\s+(?=[0-9½¼¾])/u)
  if(!line.includes('|')) f=[f[0],f.slice(1).join(' ')]
  const [name,amount='',translation='']=f.map(x=>x.trim())
  if(!name||f.length>3)throw Error('Use name | amount | translation on each line.')
  return {name,amount,translation,key:name.normalize('NFC')}
 })
}
let onlyMissing=false
let db,s={recipes:[],pantry:[],id:null,revision:0,step:{},saved:0},editing=null,historyStack=[],message='',busy=false
const current=()=>s.recipes.find(x=>x.id===s.id)
const missing=r=>parse(r.parts).filter(i=>!s.pantry.includes(i.key))
const picture=r=>'<img alt="" src="'+(r.photo||'bowl.svg')+'" onerror="this.onerror=null;this.src=\'bowl.svg\'">'
const tell=e=>{$('error').textContent=e.message||String(e);$('error').scrollIntoView()}
// Only text belongs in a tab draft. Files never enter session storage.
const draftKey='my-korean-kitchen:draft:1'
const draftFields=['title','parts','steps','url']
const draftHint=document.createElement('p')
draftHint.setAttribute('role','status')
draftHint.hidden=true
$('heading').after(draftHint)
function dirty(){
 return !$('editor').hidden&&(
  draftFields.some(k=>$(k).value!==(editing?.[k==='title'?'name':k]||''))||
  !!$('photo').files.length||$('clearPhoto').checked)
}
function clearDraft(){
 try{sessionStorage.removeItem(draftKey)}catch{}
 draftHint.hidden=true
}
function rememberDraft(){
 if($('editor').hidden)return
 $('cancel').hidden=!current()&&!dirty()
 if(!dirty()){clearDraft();return}
 draftHint.hidden=false
 try{
  sessionStorage.setItem(draftKey,JSON.stringify({
   id:editing?.id,saved:s.saved,
   fields:draftFields.map(k=>$(k).value),
   photo:!!$('photo').files.length||$('clearPhoto').checked
  }))
  draftHint.textContent='Text draft kept in this tab. Photo changes need Save dish.'
 }catch{
  clearDraft()
  draftHint.hidden=false
  draftHint.textContent='Draft storage unavailable. Save before leaving.'
 }
}
function resumeDraft(){
 let d
 try{d=JSON.parse(sessionStorage.getItem(draftKey))}catch{}
 if(!d||!Array.isArray(d.fields)||d.fields.length!==4||!d.fields.every(t=>typeof t==='string')){
  if(!current())edit()
  return
 }
 // A newer recipe box may contain edits from another tab. Never overwrite them.
 const original=d.saved===s.saved&&s.recipes.find(r=>r.id===d.id)
 edit(original||null)
 draftFields.forEach((k,n)=>$(k).value=d.fields[n])
 $('extras').open=!!(d.fields[2]||d.fields[3]||d.photo)
 preview()
 $('cancel').hidden=false
 draftHint.hidden=false
 draftHint.textContent=(d.id&&!original?'Box changed. Restored as a new dish.':'Text draft restored in this tab.')+
   (d.photo?' Check photo changes again before saving.':'')
}
function leaveDraft(){
 return !dirty()||confirm('Discard the unsaved dish edits?')
}
$('editor').addEventListener('input',rememberDraft)
function temporary(){
 db=null
 const note=document.createElement('p')
 note.setAttribute('role','status');note.id='temporary'
 note.textContent='Recipe storage unavailable. Use Backup to keep a copy before you leave. This session is temporary.'
 $('error').before(note)
 $('kitchen').hidden=false
 render();resumeDraft()
}
function openBox(){
try{
const openDB=indexedDB.open('my-korean-kitchen-v1',1)
openDB.onupgradeneeded=()=>openDB.result.createObjectStore('local')
openDB.onerror=temporary
openDB.onsuccess=()=>{
 db=openDB.result
 const req=db.transaction('local').objectStore('local').get('box')
 req.onerror=temporary
 req.onsuccess=()=>{
   const box=req.result
   try{
    if(box){
     if(!Array.isArray(box.recipes)||!Array.isArray(box.pantry)||!box.step)throw Error()
     box.recipes.forEach(validate)
     s=box
    }
   }catch{return temporary()}
   render();$('kitchen').hidden=false;resumeDraft()
 }
}
}catch{temporary()}
}
async function change(fn,note,undoable=true,close=false){
 if(busy)return
 busy=true
 const before=structuredClone(s)
 $('error').textContent=''
 try{
  fn()
  s.saved=Date.now()
  if(db)await new Promise((ok,no)=>{
   const tx=db.transaction('local','readwrite'),store=tx.objectStore('local')
   const read=store.get('box')
   read.onsuccess=()=>{if((read.result?.saved||0)!==before.saved)tx.abort();else store.put(s,'box')}
   tx.oncomplete=ok;tx.onabort=()=>no(Error('Save failed. Check storage or reload if another tab made changes.'))
  })
  if(undoable){historyStack.push(before);if(historyStack.length>15)historyStack.shift()}
  if(close){clearDraft();$('editor').hidden=true;editing=null;$('editor').reset()}
  // Pantry edits in this tab advance the box timestamp as well. Keep the
  // draft tied to its original dish only after that transaction succeeds.
  if(!close&&dirty())rememberDraft()
  message=db?note:'Updated for this visit.';render();if(close)$('dish').scrollIntoView({block:'nearest'})
 }catch(e){s=before;render();tell(e)}
 finally{busy=false}
}
function undo(){
 let prev=historyStack.at(-1)
 if(!prev||busy)return
 change(()=>{const steps=s.step,id=s.id,rev=s.revision;s=structuredClone(prev)
  if(s.recipes.some(r=>r.id===id))s.id=id
  for(const r of s.recipes)if(steps[r.id]<lines(r.steps).length)s.step[r.id]=steps[r.id]
  s.revision=rev+1
 },'Restored previous choice.',false).then(()=>{if(!$('error').textContent)historyStack.pop();if(!current())edit();else render()})
}
function row(i,id){
 return '<label class="line"><input type=checkbox id="'+id+'" data-key="'+esc(i.key)+'" '+(s.pantry.includes(i.key)?'checked':'')+'><span><b lang=ko>'+esc(i.name)+'</b><small>'+esc(i.translation)+'</small></span><em>'+esc(i.amount||'Amount unknown')+'</em></label>'
}
let candidate
function impact(sorted){
 const map=new Map()
 for(const dish of sorted){
  const unmet=missing(dish)
  for(const key of new Set(unmet.map(i=>i.key))){
   if(!map.has(key))map.set(key,[])
   map.get(key).push({dish,unmet})
  }
 }
 const ranked=[...map.keys()].sort((a,b)=>map.get(b).length-map.get(a).length)
 if(!ranked.length){$('lift').textContent='No unchecked names. Check quantities before cooking.';return}
 if(!map.has(candidate))candidate=ranked[0]
 $('lift').innerHTML='<section>'+ranked.map((key,i)=>'<button id="pick'+i+'" aria-pressed="'+(key===candidate)+'">'+esc(key)+' × '+map.get(key).length+'</button>').join('')+'</section>'+
 '<small>By dishes helped · green in pantry, orange preview</small>'+
 map.get(candidate).map(({dish,unmet})=>{
  const total=parse(dish.parts).length,lines=unmet.filter(i=>i.key===candidate)
  return '<figure>'+picture(dish)+'<figcaption><b>'+esc(dish.name)+'</b> · '+unmet.length+' → '+(unmet.length-lines.length)+' missing<i><b style="width:'+100*(total-unmet.length)/total+'%"></b><em style="width:'+100*lines.length/total+'%"></em></i>'+lines.map(i=>esc([i.name,i.amount||'Amount unknown',i.translation].join(' '))).join(' · ')+'</figcaption></figure>'
 }).join('')+'<button class=red id=have>Have '+esc(candidate)+' · check all</button> <button id=reverse '+(historyStack.length?'':'disabled')+'>Undo</button>'
 ranked.forEach((key,i)=>$('pick'+i).onclick=()=>{candidate=key;impact(sorted);$('pick'+i).focus()})
 $('pick'+ranked.indexOf(candidate)).parentNode.scrollLeft=$('pick'+ranked.indexOf(candidate)).offsetLeft-$('pick0').offsetLeft
 $('have').onclick=()=>change(()=>{s.pantry.push(candidate);s.revision++},candidate+' added.')
 $('reverse').onclick=undo
}
function render(){
 const focus=document.activeElement.id,r=current(),sorted=[...s.recipes].sort((a,b)=>missing(a).length-missing(b).length)
 $('stamp').textContent=!db?'Temporary box':s.saved?'Saved '+new Date(s.saved).toLocaleString():'Empty box'
 $('collection').hidden=!r
 $('cards').classList.toggle('empty',!r)
 $('cards').innerHTML=sorted.map(x=>'<button class=card id="'+x.id+'" aria-pressed="'+(r===x)+'">'+picture(x)+'<span>'+esc(x.name)+'<small>'+(r===x?'✓ ':'')+missing(x).length+' missing</small></span></button>').join('')
 for(const x of sorted)$(x.id).onclick=()=>{if(leaveDraft())change(()=>s.id=x.id,'',false,true)}
 $('inventory').innerHTML=s.pantry.map((key,n)=>row({key,name:key,amount:'In pantry',translation:''},'stock'+n)).join('')||'<p>Check items in a dish to add them here.</p>'
 $('impact').hidden=!r||!$('editor').hidden
 if(!$('impact').hidden)impact(sorted)
 $('stock').hidden=!r;$('dish').hidden=!$('editor').hidden
 $('add').hidden=!$('editor').hidden
 $('backup').disabled=!r
 if(!r){
  $('dish').innerHTML='<img src="bowl.svg" alt=""><h2>What’s cooking?</h2><p>Check off pantry staples to bring the dishes you’re closest to making to the top.</p>'
  $('cards').innerHTML=$('dish').innerHTML
  $('dish').hidden=true
  return
 }
 const items=parse(r.parts),steps=lines(r.steps),left=missing(r).length
 const pairOpen=$('pair')?.open
 $('dish').innerHTML=picture(r).replace('<img','<img class=hero')+
 '<div class=row><h2>'+esc(r.name)+'</h2><button id=edit>Edit dish</button></div>'+
 (r.url?'<a rel="noreferrer" target="_blank" href="'+esc(r.url)+'">Original recipe ↗</a>':'')+
 '<div class="row actions"><h3>'+missing(r).length+' of '+items.length+' missing</h3><button id=undo '+(historyStack.length?'':'disabled')+'>Undo</button><button id=reset '+(s.pantry.length?'':'disabled')+'>Reset pantry</button></div>'+
 '<progress aria-label="Ingredient lines in pantry" value="'+(items.length-left)+'" max="'+items.length+'"></progress>'+
 '<div class="row filter"><output aria-live=polite>'+esc(message)+'</output><button id=shop aria-pressed="'+onlyMissing+'">'+(onlyMissing?'Show all':'Only missing')+'</button></div>'+
 '<p>Check items you have. Repeats count separately. Verify quantities.</p>'+
 (onlyMissing&&!left?'<p class=ready>All lines checked. Verify your quantities before cooking.</p>':'')+
 items.map((i,n)=>row(i,'item'+n)).join('')+
 (steps.length?'<h3>Step '+((s.step[r.id]||0)+1)+' of '+steps.length+'</h3><ol>'+steps.map((t,n)=>'<li><button id="step'+n+'" aria-pressed="'+((s.step[r.id]||0)===n)+'">'+esc(t)+'</button></li>').join('')+'</ol>':'')+
 '<details id=pair hidden><summary>Make two dishes</summary><div id=pairBody></div></details>'
 $('dish').classList.toggle('shopping',onlyMissing)
 if(left){
   const shopping=document.createElement('button')
   shopping.id='basket'
   shopping.textContent='Take shopping list · '+left
   $('shop').parentElement.after(shopping)
   shopping.onclick=()=>{
      const lines=[r.name,...missing(r).map(q=>'□ '+[q.name,q.amount,q.translation].filter(Boolean).join(' · '))]
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}))
      a.download='market-list.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
   }
 }
 $('shop').onclick=()=>{onlyMissing=!onlyMissing;render()}
 $('edit').onclick=()=>edit(r)
 $('undo').onclick=undo
 $('reset').onclick=()=>change(()=>{s.pantry=[];s.revision++},'Pantry cleared.')
 steps.forEach((_,n)=>$('step'+n).onclick=()=>change(()=>s.step[r.id]=n,'',false))
 document.querySelectorAll('[data-key]').forEach(box=>box.onchange=()=>{
  const k=box.dataset.key,checked=box.checked
  change(()=>{s.pantry=checked?[...s.pantry,k]:s.pantry.filter(x=>x!==k);s.revision++},k+(checked?' added.':' removed.'))
 })
 if(window.showPair)showPair(r,pairOpen)
 const target=$(focus)
 if(onlyMissing&&target?.closest('#dish .line')&&target.checked){
  const boxes=[...document.querySelectorAll('#dish .line input')]
  const next=boxes.slice(boxes.indexOf(target)+1).find(b=>!b.checked)||boxes.find(b=>!b.checked)
  ;(next||$('shop')).focus({preventScroll:true})
 }else target?.focus({preventScroll:true})
}
function edit(r){
 $('impact').hidden=true
 editing=r||null;$('editor').reset();$('extras').open=!!r
 $('heading').textContent=r?'Edit dish':current()?'Add a dish':'Add your first dish'
 $('remove').hidden=!r?.photo
 $('example').parentElement.hidden=!!r
 for(const key of ['parts','steps','url'])$(key).value=r?.[key]||''
 $('title').value=r?.name||''
 $('editor').hidden=false;$('cancel').hidden=!current();render()
 preview()
 if(current())$('title').focus()
}
function preview(){
 const box=$('preview')
 box.replaceChildren()
 try{
  const ingredients=parse($('parts').value)
  if(!ingredients.length)return
  const checked=ingredients.filter(i=>s.pantry.includes(i.key)).length
  box.innerHTML='<strong>'+ingredients.length+' lines · '+checked+' in pantry</strong>'+ingredients.slice(0,3).map(i=>'<div><span lang=ko>'+esc(i.name)+'</span> '+esc(i.translation)+'<b>'+esc(i.amount||'Amount unknown')+'</b></div>').join('')+(ingredients.length>3?'<small>+ '+(ingredients.length-3)+' more</small>':'')
 }catch(e){box.textContent=e.message}
}
$('parts').oninput=preview
for(const [id,text] of [['separator',' | '],['newLine','\n']]){
 $(id).onclick=()=>{
  const area=$('parts')
  area.focus()
  area.setRangeText(text,area.selectionEnd,area.selectionEnd,'end');rememberDraft()
  preview()
 }
}
$('example').onclick=()=>{
 if(['title','parts','steps','url','photo'].some(key=>$(key).value)&&!confirm('Replace this draft with the egg rice example?'))return
 $('editor').reset()
 $('title').value='간장계란밥'
 $('parts').value='밥 | 1공기 | cooked rice\n달걀 | 1개 | egg\n간장 | 1작은술 | soy sauce\n참기름 | 조금 | sesame oil'
 $('steps').value='Fry the egg.\nTop the rice with the egg, soy sauce and sesame oil.'
 $('extras').open=true
 preview();rememberDraft()
 $('save').focus()
}
$('add').onclick=()=>edit()
$('cancel').onclick=()=>{
 if(!leaveDraft())return
 clearDraft()
 $('editor').reset()
 editing=null
 if(!current()){edit();$('title').focus();return}
 $('editor').hidden=true;render()
}
async function photo(file){
 const img=await createImageBitmap(file),canvas=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(img.width,img.height))
 canvas.width=Math.max(1,img.width*scale);canvas.height=Math.max(1,img.height*scale)
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close()
 return canvas.toDataURL('image/jpeg',.85)
}
function validate(r){
 if(!/^personal-[a-f0-9-]{36}$/.test(r.id)||!['name','parts','steps','url','photo'].every(k=>typeof r[k]==='string')||!r.name.trim()||!parse(r.parts).length)throw Error('Check dish name and ingredient lines.')
 if(r.url&&(!/^https?:\/\//.test(r.url)||!new URL(r.url).hostname))throw Error('Use an http or https recipe link.')
 if(r.photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(r.photo))throw Error('Invalid photo.')
}
$('editor').onsubmit=async e=>{
 e.preventDefault()
 try{
  const r={id:editing?.id||'personal-'+crypto.randomUUID(),name:$('title').value.trim(),parts:$('parts').value.trim(),steps:$('steps').value.trim(),url:$('url').value.trim(),photo:$('clearPhoto').checked?'':editing?.photo||''}
  validate(r)
  if(!editing&&s.recipes.some(x=>x.name===r.name&&x.parts===r.parts))throw Error('This dish is already saved. Edit it in the recipe box.')
  if($('photo').files.length){$('kitchen').inert=true;r.photo=await photo($('photo').files[0])}
  await change(()=>{
   if(editing)s.recipes[s.recipes.findIndex(x=>x.id===editing.id)]=r
   else s.recipes.push(r)
   s.id=r.id
   if(!(s.step[r.id]<lines(r.steps).length))s.step[r.id]=0
  },'Dish saved.',true,true)
 }catch(e){tell(e)}finally{$('kitchen').inert=false}
}
$('backup').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}))
 a.download='kitchen.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('restore').onchange=async e=>{
 try{
  const b=JSON.parse(await e.target.files[0].text())
  b.recipes.forEach(validate)
  if(!b.recipes.find(r=>r.id===b.id)||new Set(b.recipes.map(r=>r.id)).size!==b.recipes.length||!Array.isArray(b.pantry)||!b.pantry.every(x=>typeof x==='string'))throw Error()
  const step={}
  for(const r of b.recipes){const n=b.step?.[r.id];step[r.id]=Number.isInteger(n)&&n>=0&&n<lines(r.steps).length?n:0}
  if(leaveDraft()&&confirm('Replace the current box and pantry with this backup?'))await change(()=>s={recipes:b.recipes,id:b.id,pantry:[...new Set(b.pantry)],step,revision:s.revision+1},'Backup restored.',true,true)
 }catch{tell('Choose a valid kitchen backup. Your box is unchanged.')}finally{e.target.value=''}
}

openBox()
