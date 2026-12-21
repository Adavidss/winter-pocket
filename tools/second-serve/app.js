const $=s=>document.querySelector(s), samples=[...document.querySelectorAll('#samples button')]
const initial={server:1,set:0,second:1,point:null}
let state={...initial},prev,data,token=0,searchId=0,pending
try{state=JSON.parse(localStorage.getItem('secondServe'))||state}catch{}
const save=()=>{try{localStorage.setItem('secondServe',JSON.stringify(state))}catch{}}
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
