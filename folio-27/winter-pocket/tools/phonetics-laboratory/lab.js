'use strict'
const $=id=>document.getElementById(id)
const words=new Map(),variants=new Map(),indexes=new Map()
const base=id=>id.replace(/\(\d+\)$/,'')
const sound=x=>x.replace(/\d/,'')
const stress=x=>x.match(/\d/)?.[0]
const mask=(p,i)=>p.map((x,j)=>i===j?'*':x).join(' ')
function add(map,key,value){
  if(!map.has(key)) map.set(key,[])
  map.get(key).push(value)
}
function candidates(a,i){
  const p=words.get(a),n=p.length
  if(!indexes.has(n)){
    const index=new Map()
    for(const [id,list] of words) if(list.length===n)
      list.forEach((_,j)=>add(index,mask(list,j),id))
    if(indexes.size>=2) indexes.delete(indexes.keys().next().value)
    indexes.set(n,index)
  }
  return indexes.get(n).get(mask(p,i)).filter(id=>base(id)!==base(a))
    .sort((x,y)=>Number(words.get(y)[i]===p[i])-Number(words.get(x)[i]===p[i])||x.length-y.length||x.localeCompare(y))
}
let state,initial,historyStack=[]
function selection(a,i,b,trail=[]){
  const list=candidates(a,i)
  return {a,i,b:list.includes(b)?b:list[0],trail}
}
function choose(a,trail=[]){
  const p=words.get(a)
  let i=p.findIndex(x=>stress(x))
  if(i<0||!candidates(a,i).length)i=Math.max(0,p.findIndex((_,j)=>candidates(a,j).length))
  return selection(a,i,undefined,trail)
}
function change(next,focus){
  if(state)historyStack.push(state)
  state=next
  $('status').textContent=''
  render()
  if(focus)document.querySelector(focus)?.focus({preventScroll:true})
}
function btn(parent,label,active,action){
  const b=document.createElement('button')
  b.textContent=label
  b.setAttribute('aria-pressed',active)
  b.onclick=action
  parent.append(b)
  return b
}
const cues={AA:'odd',AE:'cat',AH:'cup',AO:'caught',AW:'cow',AY:'my',EH:'bed',ER:'her',EY:'day',IH:'sit',IY:'bee',OW:'go',OY:'toy',UH:'book',UW:'two',B:'bat',CH:'chin',D:'dog',DH:'this',F:'fan',G:'go',HH:'hat',JH:'jump',K:'key',L:'lip',M:'map',N:'net',NG:'sing',P:'pen',R:'red',S:'sun',SH:'she',T:'tea',TH:'thin',V:'van',W:'we',Y:'yes',Z:'zoo',ZH:'vision'}
// Broad US readings of individual CMUdict sound slots. Keep the source
// codes in the dictionary and save format, including the stress digits.
const chart={AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',EH:'ɛ',ER:'ɝ',EY:'eɪ',IH:'ɪ',IY:'i',OW:'oʊ',OY:'ɔɪ',UH:'ʊ',UW:'u',CH:'tʃ',DH:'ð',HH:'h',JH:'dʒ',NG:'ŋ',R:'ɹ',SH:'ʃ',TH:'θ',Y:'j',ZH:'ʒ',G:'ɡ'}
function ipa(sym){return sym==='AH0'?'ə':sym==='ER0'?'ɚ':chart[sound(sym)]||sound(sym).toLowerCase()}
let ipaMode=false
try{ipaMode=localStorage.getItem('pairs.ipa')==='yes'}catch{}
$('phonetic').onclick=()=>{
  ipaMode=!ipaMode
  try{localStorage.setItem('pairs.ipa',ipaMode?'yes':'no')}catch{}
  render()
}
function cue(sym){
  const example=sym==='AH0'?'about':sym==='ER0'?'butter':cues[sound(sym)]
  return (ipaMode?'/'+ipa(sym)+'/':sound(sym))+(example?' as in “'+example+'”':'')
}
function render(){
  const {a,i,b,trail}=state,p=words.get(a),q=words.get(b)
  $('word').value=base(a)
  $('phonetic').setAttribute('aria-pressed',ipaMode)
  $('practiceHint').textContent=''
  for(const item of $('studies').children)item.setAttribute('aria-pressed',item.dataset.pair===a+' '+b)
  $('undo').disabled=!historyStack.length
  $('pron').textContent=variants.get(base(a)).length>1?'Choose a pronunciation of “'+base(a)+'”':'Pronunciation'
  $('variants').replaceChildren()
  variants.get(base(a)).forEach((id,k)=>{
    btn($('variants'),(k+1)+' · '+words.get(id).join(' '),id===a,()=>{
      if(id!==a)change(choose(id,trail),'#variants [aria-pressed=true]')
    })
  })
  const score=$('score')
  score.replaceChildren()
  score.style.setProperty('--name',Math.max(6,Math.min(13,Math.max(a.length,b?.length||0)))+'ch')
  for(const id of [a,b].filter(Boolean)){
    const row=document.createElement('div'),name=document.createElement('b')
    row.className='row'
    name.textContent=id
    row.append(name)
    words.get(id).forEach((sym,j)=>{
      btn(row,ipaMode?ipa(sym):sym,j===i,()=>{
        if(i!==j)change(selection(a,j,b,trail),'.row [aria-pressed=true]')
      }).setAttribute('aria-label',id+' sound '+(j+1)+' '+sym+(ipaMode?' /'+ipa(sym)+'/':''))
    })
    score.append(row)
  }
  const selected=score.querySelector('[aria-pressed=true]')
  const center=selected.getBoundingClientRect().left-score.getBoundingClientRect().left+score.scrollLeft+selected.offsetWidth/2
  score.scrollLeft=center+selected.offsetWidth/2<=score.clientWidth?0:center-score.clientWidth/2
  const x=p[i],y=q?.[i]
  $('result').textContent=!q?'No match here. Try another sound or word.':
    x===y?'Homophones · identical sounds and stress':
    sound(x)===sound(y)?'Stress only · '+x+' → '+y:
    'One '+(stress(x)&&stress(y)?'vowel':!stress(x)&&!stress(y)?'consonant':'sound')+' · '+x+' → '+y+
    (stress(x)!==stress(y)?' · stress differs':'')
  const list=candidates(a,i),options=$('options'),top=options.scrollTop
  $('sounds').textContent=[...new Set([x,y].filter(Boolean).map(cue))].join('  →  ')
  $('jumpTakes').textContent=b?'Record this pair ↓':'Record this word ↓'
  $('options').hidden=$('groups').hidden=!list.length
  $('suggest').hidden=!!list.length
  if(!list.length){
    const other=p.findIndex((_,j)=>j!==i&&candidates(a,j).length)
    $('suggest').textContent=other>=0?'Compare slot '+(other+1)+' · '+cue(p[other]):'Practice with ship / sheep'
    $('suggest').onclick=()=>change(other>=0?selection(a,other,null,trail):selection('ship',1,'sheep'),'#score [aria-pressed=true]')
  }
  const study=$('studies').querySelector('[aria-pressed=true]')
  if(study){
    const hint=document.createElement('span')
    hint.className='cueHint'
    hint.textContent=study.dataset.note
    $('sounds').append(hint)
  }
  const alternatives=list.filter(id=>sound(words.get(id)[i])!==sound(x))
  const next=alternatives.slice(alternatives.indexOf(b)+1).concat(alternatives).find(id=>!q||sound(words.get(id)[i])!==sound(y))
  $('contrast').hidden=!next
  if(next){
    $('contrast').textContent='Try '+next+' · '+cue(words.get(next)[i])+' →'
    $('contrast').onclick=()=>change({...state,filter:null,b:next},'#options [aria-pressed=true]')
  }
  $('choices').textContent=list.length+ (list.length===1?' match':' matches')+' · slot '+(i+1)
  const groups=$('groups'),bins=new Map()
  groups.replaceChildren()
  for(const id of list){
    const sym=words.get(id)[i]
    if(!bins.has(sym))bins.set(sym,[])
    bins.get(sym).push(id)
  }
  const filter=state.filter
  if(list.length){
    btn(groups,'All · '+list.length,!filter,()=>change({...state,filter:null},'#groups [aria-pressed=true]'))
    const max=Math.max(...Array.from(bins.values(),v=>v.length))
    for(const [sym,ids] of bins){
      const el=btn(groups,sym+' · '+ids.length,sym===filter,()=>change({...state,filter:sym,b:ids.includes(b)?b:ids[0]},'#groups [aria-pressed=true]'))
      el.title=cue(sym)
      const sample=document.createElement('span')
      sample.textContent=sym==='AH0'?'about':cues[sound(sym)]||''
      el.append(sample)
      const bar=document.createElement('i')
      bar.style.width=100*ids.length/max+'%'
      el.append(bar)
    }
    const selected=groups.querySelector('[aria-pressed=true]')
    if(selected)groups.scrollLeft=selected.offsetLeft-groups.offsetLeft-groups.clientWidth/2+32
  }
  options.replaceChildren()
  for(const id of bins.get(filter)||list){
    const sym=words.get(id)[i]
    const el=btn(options,id+' ',id===b,()=>{if(id!==b)change({...state,b:id},'#options [aria-pressed=true]')})
    const tag=document.createElement('small')
    tag.textContent=sym===x?'=':sym
    el.append(tag)
  }
  options.scrollTop=top
  const active=options.querySelector('[aria-pressed=true]')
  if(active){
    let dy=active.getBoundingClientRect().top-options.getBoundingClientRect().top
    if(dy<0||dy+44>options.clientHeight)options.scrollTop+=dy-5
  }else options.scrollTop=0
  $('save').disabled=$('step').disabled=!b
  $('step').textContent=b?'Step to '+b+' →':'Step →'
  $('trail').textContent=trail.length?[...trail,a].join(' → '):''
  updateLanes()
}
$('undo').onclick=()=>{if(historyStack.length){state=historyStack.pop();render()}}
$('reset').onclick=()=>change(initial)
$('step').onclick=()=>change(choose(state.b,[...state.trail,state.a]))
document.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const id=$('word').value.trim().toLowerCase()
  if(!words.has(id)){$('status').textContent='No entry. Check the spelling or try “read”.';return}
  change(choose(id))
}
async function load(){
  $('retry').hidden=true
  $('word').disabled=document.querySelector('form button').disabled=true
  $('status').textContent='Opening dictionary…'
  try{
    const lines=(await loadArchive()).trim().split('\n')
    const [date,hash,count]=lines.shift().split(' ')
    if(lines.length!==Number(count)||lines.length<135000)throw Error()
    let block=performance.now()
    for(const line of lines){
      if(words.size%1024===0&&performance.now()-block>20){
        $('status').textContent='Opening dictionary… '+Math.floor(words.size*100/lines.length)+'%'
        await new Promise(resolve=>setTimeout(resolve,0))
        block=performance.now()
      }
      const [id,...p]=line.split(' ')
      words.set(id,p);add(variants,base(id),id)
    }
    if(words.size!==lines.length)throw Error()
    $('revision').textContent=(Date.now()-Date.parse(date)>31*86400000?'Refresh due · ':'')+'Checked '+date.slice(0,10)+' UTC · '+count+' entries · '+hash.slice(0,8)+' · '
    initial=selection('read',1,'red')
    const studies=[['ship','sheep','Vowel length and quality'],['thin','sin','Tongue placement'],['fan','van','Voicing'],['rice','lice','R and L'],['bat','bad','Final consonant'],['write','right','Same sounds, different spelling'],['sip','zip','Voicing'],['pin','bin','First consonant'],['cap','cab','Final consonant'],['bat','bet','Vowel height'],['fool','full','Vowel quality'],['sing','sin','Nasal consonants'],['cheap','sheep','Affricate or fricative'],['seat','seed','Final consonant'],['pat','pet','Vowel height'],['cot','coat','Vowel glide'],['see','she','Tongue placement'],['pair','pear','Same sounds, different spelling']]
    $('studies').replaceChildren()
    for(const [a,b,note] of studies){
     const p=words.get(a),q=words.get(b)
     if(!p||!q||p.length!==q.length)continue
     const i=Math.max(0,p.findIndex((s,j)=>s!==q[j]))
     if(!candidates(a,i).includes(b))continue
     const chip=btn($('studies'),a+' / '+b,false,()=>{
       $('ear').open=false
       change(selection(a,i,b),'#score [aria-pressed=true]')
       $('score').scrollIntoView({block:'center'})
     })
     chip.dataset.pair=a+' '+b;chip.dataset.note=note
    }
    $('lab').hidden=false
    change(initial)
    $('word').disabled=document.querySelector('form button').disabled=false
  }catch(e){
    words.clear();variants.clear();indexes.clear()
    $('status').textContent='Dictionary unavailable. Reload to try again.'
    $('retry').hidden=false
  }
}
$('retry').onclick=load

async function loadArchive(){
 async function payload(name){
  const res=await fetch(name+'?v=aa7f9ea1fb41',{signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('Missing data')
  return res
 }
 if(typeof DecompressionStream==='function'){
  try{
   const res=await payload('fast.bin')
   const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   if(bytes.byteLength===3618290)return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  }catch{}
 }
 return (await payload('dictionary.txt')).text()
}
