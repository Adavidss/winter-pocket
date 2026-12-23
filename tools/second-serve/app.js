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

const $=s=>document.querySelector(s), samples=[...document.querySelectorAll('#samples button')]
const initial={server:1,set:0,second:1,point:null}
let state={...initial},prev,data,token=0,searchId=0,pending

function openSession(){
 const key='secondServe'
 const fallback={...initial}
 let raw=null,alt=key+'.recovered'
 try{
   raw=notebook.getItem(key)
   if(raw===null)return [key,fallback]
   const data=JSON.parse(raw)
   if(accept(data))return [key,data]
 }catch{}
 function accept(t){return t&&([1,2].includes(t.server)&&[0,1].includes(t.second)&&Number.isInteger(t.set)&&t.set>=0)}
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
state=restored
const save=()=>{if(storageAddress===null)return;try{notebook.setItem(storageAddress,JSON.stringify(state))}catch{$('#notice').textContent='Could not save. Match selection is temporary.'}}
function button(text,fn,pressed){
 const b=document.createElement('button')
 b.textContent=text;b.onclick=fn
 if(pressed!==undefined)b.setAttribute('aria-pressed',pressed)
 return b
}
function change(next){
 token++;$('#notice').textContent='';$('#retry').hidden=true
 prev=state;state={...state,point:null,...next};render()
}
function group(id,labels,field,start){
 const box=$(id),i=[...box.children].indexOf(document.activeElement)
 box.replaceChildren(...labels.map((label,k)=>button(label,()=>change({[field]:start+k}),state[field]===start+k)))
 box.children[i]?.focus({preventScroll:true})
}
function render(){
 const {title,points,id,checked,sha,credit,count,missing}=data
 const [names,event,year]=title.split(' · ')
 $('#event').textContent=event+' / '+year
 $('#names').textContent=names
 $('#undo').disabled=!prev
 group('#servers',names.split(' vs ').map(n=>n.split(' ').slice(1).join(' ')||n),'server',1)
 const hasSets=points.every(p=>Number.isInteger(p[3])&&p[3]>0&&p[3]<=5)
 $('#sets').parentElement.hidden=!hasSets
 $('#sets').parentElement.style.display=hasSets?'':'none'
 const max=hasSets?Math.max(...points.map(p=>p[3])):0
 if(state.set>max)state.set=0
 group('#sets',['All sets',...Array.from({length:max},(_,i)=>'S'+(i+1))],'set',0)
 const all=points.filter(p=>p[1]===state.server&&(!state.set||p[3]===state.set))
 const cohorts=[all,all.filter(p=>p[7])]
 const labels=['All service points','Second serves']
 const wins=list=>list.filter(p=>p[1]===p[2]).length
 samples.forEach((b,i)=>{
   const list=cohorts[i],n=list.length,w=wins(list)
   b.innerHTML=labels[i]+'<strong>'+(n?(100*w/n).toFixed(1)+'%':'—')+'</strong>'+(n?w+' won / '+n+' points':'No points')
   b.setAttribute('aria-pressed',i===state.second)
   b.onclick=()=>{
     if(i!==state.second)change({second:i})
     $('#listName').focus({preventScroll:true})
     if(matchMedia('(max-width:820px)').matches)$('#ledger').scrollIntoView()
   }
 })
 const chart=$('#setsChart')
 const focused=[...chart.children].indexOf(document.activeElement)
 chart.replaceChildren()
 if(hasSets){
   chart.append(state.second?'Second serves by set · won / played':'All service points by set · won / played')
   for(let i=0;i<=max;i++){
     const pts=points.filter(p=>p[1]===state.server&&(!i||p[3]===i)&&(!state.second||p[7]))
     const w=wins(pts), n=pts.length
     const row=button(i?'Set '+i:'Match',()=>change({set:i}),i===state.set)
     const track=document.createElement('span'), score=document.createElement('b')
     track.style.setProperty('--rate',n?100*w/n+'%':'0%')
     score.textContent=n?w+' / '+n+' · '+(100*w/n).toFixed(1)+'%':'—'
     row.append(track,score)
     chart.append(row)
   }
   chart.children[focused]?.focus({preventScroll:true})
 }
 const list=cohorts[state.second]
 const streaks=$('#streaks')||document.createElement('div')
 streaks.id='streaks';$('#court').after(streaks)
 streaks.replaceChildren()
 for(const win of [true,false]){
   let run=0,record=0,end=0
   list.forEach((point,i)=>{
    if(i&&point[3]!==list[i-1][3])run=0
    run=(point[1]===point[2])===win?run+1:0
    if(run>record){record=run;end=i}
   })
   const start=end-record+1
   const jump=button((win?'Won':'Lost')+' in a row · '+record,()=>{
     const el=$('#points').children[start]
     if(!el)return
     el.click();el.focus({preventScroll:true});el.scrollIntoView({block:'center'})
   })
   jump.disabled=!record
   jump.title='Jump to the beginning of the longest run within a set'
   streaks.append(jump)
 }
 const note=document.createElement('small')
 note.textContent='Longest runs within a set · only the selected service points count. Tap to inspect.'
 streaks.append(note)

 $('#take').textContent=(state.second?'On second serve':'On all service points')+' · '+wins(list)+' won / '+(list.length-wins(list))+' lost'
 const split=document.createElement('div')
 split.className='split'
 split.setAttribute('aria-hidden','true')
 split.style.setProperty('--share',100*wins(list)/list.length+'%')
 if(list.length)$('#take').append(split)
 let context=$('#context')
 if(!context){
   context=document.createElement('div');context.id='context'
   const back=button('↑ Court',()=>{
    samples[state.second].focus({preventScroll:true})
    $('#court').scrollIntoView({block:'center'})
   })
   context.append(document.createElement('span'),back)
   $('#ledger').prepend(context)
 }
 context.firstChild.textContent=names.split(' vs ')[state.server-1]+' · '+(state.set?'Set '+state.set:'All sets')
 $('#listName').textContent=labels[state.second]
 $('#listName').tabIndex=-1
 $('#tally').textContent=wins(list)+' / '+list.length+' won'
 const box=$('#points'),detail=$('#detail')
 const prior=$('#priorPoint'),next=$('#nextPoint')
 prior.disabled=next.disabled=true
 function select(p,b){
   const index=list.indexOf(p)
   prior.disabled=index===0
   next.disabled=index===list.length-1
   const step=(i,control,other)=>{
     const row=box.children[i]
     select(list[i],row)
     box.scrollTop=row.offsetTop-box.firstChild.offsetTop
     if(control.disabled)other.focus({preventScroll:true})
   }
   prior.onclick=()=>step(index-1,prior,next)
   next.onclick=()=>step(index+1,next,prior)
   box.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed',false)
   b.setAttribute('aria-pressed',true);state.point=p[0];save()
   detail.replaceChildren('Point '+p[0]+(hasSets?' · Set '+p[3]:'')+' · '+(p[1]===p[2]?'Server won':'Server lost'))
   detail.append(document.createElement('div'))
   detail.lastChild.style.flexBasis='100%'
   for(let i=6;i<8;i++){
     const c=document.createElement('code');c.textContent=p[i]||(i===6?'Unknown':'—')
     const serve=document.createElement('span')
     serve.append(i===6?'First serve  ':'Second serve  ',c)
     detail.append(serve)
   }
 }
 box.replaceChildren(...list.map(p=>{
   const b=button('',()=>select(p,b),false)
   const won=p[1]===p[2]
   for(const t of ['#'+p[0],p[4],p[5],p[7]?'2nd':'1st',won?'Won':'Lost']){
     const span=document.createElement('span');span.textContent=t;b.append(span)
   }
   b.lastChild.className=won?'win':'loss'
   return b
 }))
 const index=Math.max(0,list.findIndex(p=>p[0]===state.point))
 if(list.length){
   const selected=box.children[index];select(list[index],selected)
   box.scrollTop=selected.offsetTop-box.firstChild.offsetTop
 }else{detail.textContent='No recorded points for this selection.';state.point=null}
 $('#fresh').textContent=(data.failed||Date.now()/1000-checked>=604800?'Stale · ':'')+'Checked '+new Date(checked*1000).toISOString().slice(0,10)+' UTC · '+count.toLocaleString()+' matches · '+missing+' unavailable'
 $('#source').textContent=id+' · Charted by '+(credit||'unknown')+' · Revision '+sha
 save()
}
async function load(next,remember=true){
 const id=++token;pending=[next,remember]
 $('#notice').textContent='Loading match…';$('#retry').hidden=true
 try{
   const r=await fetch('/match?id='+encodeURIComponent(next.id||''))
   if(!r.ok)throw Error()
   const match=await r.json()
   if(id!==token)return
   if(remember)prev=state
   data=match;state={...next,id:match.id}
   $('article').hidden=false;$('#notice').textContent='';render()
 }catch{
   if(id!==token)return
   $('#notice').textContent='Match unavailable. '+(data?'Previous match retained.':'Check the local catalog or try another match.')
   $('#retry').hidden=false
 }
}
$('#retry').onclick=()=>load(...pending)
$('#reset').onclick=()=>change({...initial,server:state.server})
$('#undo').onclick=()=>{if(prev.id===state.id)change(prev);else load(prev)}
async function search(){
 const seq=++searchId,res=$('#results')
 res.textContent='Searching…'
 try{
   const r=await fetch('/find?q='+encodeURIComponent($('input').value))
   const matches=await r.json()
   if(seq!==searchId)return
   res.replaceChildren(...matches.map(([id,title])=>button(title,()=>{$('dialog').close();load({...initial,id},!!data)})))
   if(!matches.length)res.textContent='No matching charts. Try a surname or year.'
 }catch{if(seq===searchId)res.textContent='Search unavailable. Reopen to retry.'}
}
$('#find').onclick=()=>{$('dialog').showModal();search()}
$('#close').onclick=()=>$('dialog').close()
$('input').oninput=search
load(state,false)
