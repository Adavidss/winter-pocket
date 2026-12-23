const $=id=>document.getElementById(id)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
// Keep older installations intact. Never adopt another tool's shared-origin data.
const prefix='winter.v2.pilot-night.'
function storageNote(){
 if(document.getElementById('noStore'))return
 const note=document.createElement('p')
 note.id='noStore';note.role='status'
 note.textContent='Device storage unavailable. Changes may last only for this visit.'
 note.style='background:#fff1ca;color:#42270f;padding:12px;margin:6px 0;font:15px/1.4 system-ui'
 document.querySelector('header').after(note)
}
/* bindings: tab guard */
// Keep stale tabs from replacing a newer saved version. Read the actual
// bytes again before writing, even when storage events have been delayed.
const deviceSave=(()=>{
 const baseline=new Map()
 let blocked=false
 function read(id){
  const raw=localStorage.getItem(id)
  baseline.set(id,raw)
  return raw
 }
 function current(){
  if(blocked)return false
  for(const [id,raw] of baseline){
   if(localStorage.getItem(id)===raw)continue
   blocked=true
   const bar=document.createElement('section')
   bar.id='otherDeviceSave'
   bar.setAttribute('role','status')
   bar.setAttribute('aria-label','Save conflict')
   bar.style.cssText='position:sticky;top:0;z-index:50;display:flex;flex-flow:row nowrap;align-items:center;gap:10px;padding:10px;background:#fff1ce;color:#352218;border-bottom:2px solid #a26935;font:15px/1.35 system-ui;letter-spacing:normal;grid-column:1/-1'
   const message=document.createElement('span')
   message.textContent='Another tab saved changes. Edits here are temporary. Copy what you need before reloading.'
   const restore=document.createElement('button')
   restore.type='button'
   restore.style.cssText='min-height:44px;border:none;background:#492f24;color:#fff4dc;font:600 15px/1.25 system-ui;padding:8px 12px;border-radius:5px;flex:0 0 90px'
   restore.textContent='Load latest'
   restore.onclick=()=>location.reload()
   bar.append(message,restore)
   document.body.prepend(bar)
   const status=document.getElementById('save')
   if(status?.tagName==='SPAN')status.textContent='This tab only'
   const info=document.getElementById('status')
   if(info?.textContent.includes('Saved on this device'))info.textContent=info.textContent.replace('Saved on this device','This tab only')
   return false
  }
  return true
 }
 function write(id,value){
  if(!baseline.has(id))throw Error('Storage unavailable')
  if(!current())return false
  if(value!==baseline.get(id))localStorage.setItem(id,value)
  baseline.set(id,value)
  return true
 }
 function check(event){
  if(event.key&&!baseline.has(event.key))return
  try{current()}catch{} // Each app already handles denied storage.
 }
 addEventListener('storage',check)
 addEventListener('pageshow',check)
 return {read,write,get blocked(){return blocked}}
})()

const trackedKeys=['view', 'undo']
/* end bindings: tab guard */
// Keep an unreadable save intact. Edits use a separate slot with the same cross-tab checks.
const recoveryKeys=new Map()
function saveAddress(key){
 const id=recoveryKeys.get(key)
 if(id===false)throw Error('Recovery unavailable')
 return id||key
}
function readLocal(key,get,legacy){
 const raw=get(key)
 if(raw===null)return JSON.parse(legacy())
 try{return JSON.parse(raw)}catch{}
 const alt=key+'.recovered'
 recoveryKeys.set(key,false)
 let el=document.getElementById('saveRecovery')
 if(!el){
  el=document.createElement('p')
  el.id='saveRecovery';el.setAttribute('role','status')
  el.style.cssText='padding:10px 14px;background:#fff3d5;color:#442812;font:15px/1.45 system-ui'
  document.querySelector('header').after(el)
 }
 el.textContent='An older save could not be read. It is untouched. New edits use a separate save.'
 try{
  const value=JSON.parse(get(alt))
  recoveryKeys.set(key,alt)
  return value
 }catch{
  el.textContent='Both saves are unreadable. Neither was replaced. Keep this tab open to retain edits.'
  throw Error('Recovery unavailable')
 }
}
function restoreItem(k,d){
 try{
  const v=trackedKeys.includes(k)?readLocal(prefix+k,deviceSave.read,()=>localStorage.getItem(k)):
   JSON.parse(localStorage.getItem(prefix+k)??localStorage.getItem(k))
  if(v==null)return d
  const valid=k==='view'?Array.isArray(v.tried)&&Array.isArray(v.genres)&&Number.isFinite(v.minutes)&&(v.ids===null||Array.isArray(v.ids)):
   k==='undo'?Array.isArray(v.state?.tried)&&Array.isArray(v.state?.genres):
   k==='known'?Array.isArray(v)&&v.every(Number.isFinite):
   k==='lengths'?typeof v==='object'&&Object.values(v).every(Number.isFinite):Number.isInteger(v)
  return valid?v:d
 }catch{storageNote();return d}
}
function recordItem(k,v){
 try{if(trackedKeys.includes(k))return deviceSave.write(saveAddress(prefix+k),JSON.stringify(v));localStorage.setItem(prefix+k,JSON.stringify(v));return true}
 catch{storageNote();return false}
}
const read=restoreItem,write=recordItem
const initial={minutes:60,genres:[],tried:[],active:null,history:false,ids:null,term:'',all:false}
let state=read('view',structuredClone(initial)), rows=[], prior=read('undo',null), ticket=0
const previous=read('lengths',{})
let seen=read('known',null), dragging=false, loading=false
const year=r=>r.premiered?.slice(0,4)||'Undated'
/* bindings: cinema */
// Work from the top of the current page. Discard any jobs from replaced
// shelf rows before painting. Existing encoded impressions are reused.
const jacketPrint=(()=>{
 const queue=new Map()
 let sequence=0,scheduled=false,rendered=new Map()
 function drain(){
   const start=performance.now()
   for(const [job,entry] of queue){
    const slot=document.querySelector('img[data-jacket="'+job+'"]')
    queue.delete(job)
    if(!slot)continue
    slot.outerHTML=impression(entry)
    if(performance.now()-start>8)break
   }
   scheduled=queue.size>0
   if(scheduled)requestAnimationFrame(drain)
 }
 function impression({key,r,e}){
   if(!rendered.has(key)){
     if(rendered.size>=240)rendered.delete(rendered.keys().next().value)
     rendered.set(key,cutJacket(r,e))
   }
   return rendered.get(key)
 }
 return (r,e=r)=>{
   const key=JSON.stringify([r.id,r.name,r.title,r.genres,r.premiered,e.id,e.title,e.year,e.lang])
   if(rendered.has(key))return rendered.get(key)
   if(!scheduled){scheduled=true;requestAnimationFrame(drain)}
   const id=++sequence
   queue.set(id,{key,r,e})
   return '<img class="woodcut" aria-hidden="true" alt="" data-jacket="'+id+'">'
 }
})()

const cutJacket=(()=>{
 const cache=new Map(),ctx=document.createElement('canvas').getContext('2d')
 const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
 const rect=(x,y,w,h,c,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>'
 const disk=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
 const path=(d,c,s='none',w=1)=>'<path fill="'+c+'" stroke="'+s+'" stroke-width="'+w+'" d="'+d+'"/>'
 const pen=(d,c,w=1)=>path(d,'none',c,w)
 const at=(x,y,angle,art)=>'<g transform="translate('+x+' '+y+') rotate('+angle+')">'+art+'</g>'
 const star=(x,y,s,c)=>at(x,y,0,path('M0-'+s+'Q0 0 '+s+' 0Q0 0 0 '+s+'Q0 0 -'+s+' 0Q0 0 0 -'+s,c))
 const xml=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const font=(text,x,y,size,c,family='serif',weight='bold',spacing=0)=>'<text text-anchor="middle" x="'+x+'" y="'+y+'" font-family="'+family+'" font-weight="'+weight+'" letter-spacing="'+spacing+'" font-size="'+size+'" fill="'+c+'">'+xml(text)+'</text>'
 function titleLines(text,x,y,width,height,max,ink,family,weight='bold'){
   // Fit words, including unbroken titles, with the same generic face as the print.
   const words=String(text).trim().split(/\s+/)
   let lines=[],size=max
   const fits=str=>ctx?ctx.measureText(str).width<=width*.96:str.length*size*.62<=width
   for(;size>=14;size--){
     if(ctx)ctx.font=weight+' '+size+'px '+family
     lines=[]
     for(const word of words){
       const last=lines.at(-1)
       if(last&&fits(last+' '+word))lines[lines.length-1]+=' '+word
       else lines.push(word)
     }
     if(lines.every(fits)&&lines.length*size*1.05<=height)break
   }
   if(size<14){
     size=14
     const count=Math.floor(height/15)
     if(lines.length>count)lines[count-1]+='…'
     lines=lines.slice(0,count).map(line=>{
       if(fits(line))return line
       while(line.length&&!fits(line+'…'))line=line.slice(0,-1)
       return line+'…'
     })
   }
   return lines.map((line,i)=>font(line,x,+(y+(i-(lines.length-1)/2)*size*1.05+size*.33).toFixed(1),size,ink,family,weight)).join('')
 }
 return (r,e=r)=>{
   const title=e.title||r.name||r.title||'—'
   let seed=Array.from(String(r.id)+'/'+(e.id||'')).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261)
   const key=JSON.stringify([seed,title,r.genres,e.year])
   if(cache.has(key))return cache.get(key)
   const n=seed, rand=k=>Math.floor(((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)*k)

   const height=295
   const match=(re)=>re.test([title,...(r.genres||[])].join(' '))
   const palettes=[
    '101d30 ed6042 f5c05b fff0d7','152a2e f4824e 7dccad fff0c3','331829 db514f f6ba63 ffead1',
    '141a38 7d98ed f47987 fffcdb','1c1b29 eb5541 e6af6f fff1d6','102842 eca02c 6ad0d0 fff6d1',
    '382123 dc7254 adc5a5 fff1d0','291735 e76e55 eab35e fff1dd','202b25 e59346 bfce77 fff2d2',
    '092537 e44339 81b8b7 fff6e0','142531 cb435c f2a671 fcebc6'
   ]
   const motifs=[
    [/food|burgers/i,'dining'],[/community/i,'paper'],[/fargo|bridge/i,'road'],[/under the dome/i,'dome'],
    [/silo/i,'well'],[/person of interest|stalker|scorpion/i,'lens'],[/arrow|revenge/i,'target'],
    [/home(lan|front)|madam secretary|judge|law & order/i,'columns'],[/true detective|criminal minds|bones/i,'prints'],
    [/ship|hawaii|sail|vikings/i,'sail'],[/flash|storm/i,'bolt'],[/orphan black|helix|the big bang/i,'helix'],
    [/glee|voice|nashville/i,'stage'],[/the 100|falling skies/i,'comet'],[/the strain|walking dead/i,'well'],
    [/the last of us/i,'overgrowth'],[/elementary|school/i,'school']
   ]
   const type=motifs.find(([test])=>match(test))?.[1]||(match(/sports/i)?'pitch':match(/school|elementary|community/i)?'school':match(/music/i)?'vinyl':match(/romance/i)?'romance':match(/horror|dark/i)?'pines':match(/science.fiction/i)?['orbit','stairs','planet'][n%3]:match(/crime|espionage/i)?['night','lens','street'][n%3]:match(/fantasy|supernatural/i)?'castle':match(/comedy/i)?['awning','vinyl','street'][n%3]:match(/thriller|mystery/i)?'lens':match(/adventure|western/i)?'pines':['night','planet','awning','stairs','street'][n%5])
   const [ink,red,gold,cream]=palettes[(n>>>6)%palettes.length].split(' ').map(x=>'#'+x)
   const sky=()=>seq(18,i=>star(7+rand(195),6+rand(92),2+rand(5),cream))
   const skyline=(y,color,lit)=>seq(13,i=>{
     const h=20+rand(55)
     return rect(i*17-5,y-h,16,h,color)+(lit?seq(5,j=>rect(17*i+rand(3)*4-3,y-h+4+rand(Math.floor((h-6)/5))*5,2,3,rand(5)?gold:cream)):'')
   })
   const pine=(x,y,h,c)=>at(x,y,0,'<g transform="scale('+h/100+')">'+path('M-4 0v-12h-24l13-23h-7l12-22h-5L0-100l15 43h-5l12 22h-7l13 23H4V0Z',c)+'</g>')
   const rays=(x,y,c,angle=0)=>at(x,y,angle,seq(18,i=>at(0,0,i*20,path('M0 0L-16 -225H16Z',c))))
   let art=''
   switch(type){
    case 'paper':
      art=rect(0,0,210,166,gold)+seq(14,i=>rect(0,i*13,210,1,cream))+rect(34,0,2,169,red)
      art+=path('M19 77L185 19L119 139L80 104L61 129L54 88Z',ink)+path('M22 76L184 19L57 88ZM68 98L185 19L118 134Z',cream)+path('M61 91L177 25L66 100L61 120Z',red)
      break
    case 'dome':
      art=sky()+disk(105,106,89,cream)+disk(105,106,85,red)+disk(86,79,44,gold)+skyline(143,ink,true)
      art+=pen('M19 105a86 86 0 0 1 172 0M32 64Q109 99 178 64M21 92Q110 125 189 92M106 21Q18 61 61 145M106 21Q189 63 145 143M106 21V146',cream,1.8)+rect(0,140,210,23,ink)
      break
    case 'road':
      art=rect(0,0,210,166,gold)+disk(64,60,41,cream)+seq(20,i=>pine(i*12,110,37+rand(54),ink))+path('M0 107Q130 89 210 102V165H0Z',cream)+path('M84 97H97L194 164H70Z',ink)+path('M95 108H98L103 115H97ZM102 122H108L119 140H108Z',cream)
      art+=at(145,128,-3,rect(-22,-12,44,17,red,3)+rect(-16,-23,32,14,red,4)+rect(-13,-21,26,8,ink,3)+rect(-17,-6,9,4,cream)+rect(8,-6,9,4,cream)+rect(-18,5,8,5,ink)+rect(11,5,8,5,ink))
      break
    case 'well':
      art=rect(0,0,210,168,red)+seq(11,i=>disk(98,80,117-i*10,ink)+disk(98,80,114-i*10,i%2?gold:red))
      art+=disk(98,80,21,ink)+seq(20,i=>at(98,80,18*i,pen('M0 22V120',ink,2)))+path('M88 80L49 165H147L110 80Z',ink)+seq(8,i=>rect(88-i*5,83+i*10,22+i*10,2,cream))+rect(93,70,11,16,cream)
      break
    case 'target':
      art=rect(0,0,210,170,gold)+seq(7,i=>disk(90,90,78-i*11,[ink,cream,red][i%3]))+pen('M90 90L181 15',ink,6)+path('M142 45l6-22 24-20-3 19 22 1-28 23Z',red)
      break
    case 'columns':
      art=rect(0,0,210,170,red)+rays(112,114,gold)+path('M10 66L105 17L200 66Z',ink)+path('M45 57L105 27L167 57Z',cream)+rect(0,70,210,85,ink)+seq(7,i=>rect(17+i*26,70,16,66,cream)+rect(28+i*26,74,3,58,gold))+rect(10,140,190,5,cream)+rect(3,149,204,4,cream)
      break
    case 'prints':
      art=rect(0,0,210,167,red)+at(99,83,22,disk(0,0,78,ink)+seq(10,i=>at(0,0,i%3*13,'<ellipse rx="'+(65-i*6)+'" ry="'+(71-i*6)+'" fill="none" stroke="'+cream+'" stroke-dasharray="56 8" stroke-width="3"/>')))+path('M0 128L210 72V84L0 143Z',gold)
      break
    case 'sail':
      art=rect(0,0,210,165,red)+disk(111,73,57,gold)+path('M102 17V112H37ZM109 31L176 112H109Z',cream)+path('M25 116H192L164 142H54Z',ink)+rect(0,135,210,35,ink)+seq(4,i=>at(-20,i*8+133,0,pen('M0 0q14-13 28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0',cream,2)))
      break
    case 'bolt':
      art=rect(0,0,210,167,red)+rays(101,90,gold)+disk(103,78,66,ink)+path('M160 7L53 92H99L62 156L153 64H120Z',cream)
      break
    case 'helix':
      art=rect(0,0,210,166,red)+seq(18,i=>{const x=Math.round(66*Math.sin(i*.52));return rect(105-Math.abs(x),i*10,2*Math.abs(x),4,cream)+disk(105-x,i*10,8,ink)+disk(105+x,i*10,8,gold)})
      break
    case 'stage':
      art=rect(0,0,210,166,red)+rays(105,94,gold)+rect(69,20,72,99,ink,34)+rect(97,129,16,39,ink)+pen('M55 83Q55 132 105 132Q155 132 155 83',ink,8)+seq(7,i=>rect(77,43+i*9,56,4,cream,2))+rect(100,26,10,88,ink)
      break
    case 'comet':
      art=sky()+path('M0 108L210 9V105L0 148Z',red)+path('M0 148L210 42V95Z',gold)+disk(70,119,36,cream)+disk(58,120,26,red)+disk(54,128,22,ink)
      break
    case 'overgrowth':
      art=rect(0,0,210,168,red)+disk(105,86,62,gold)+skyline(139,ink,true)+rect(0,134,210,35,ink)
      art+=seq(6,i=>at(30+i*27,161,-25+rand(50),pen('M0 0v-64',gold,2)+seq(4,j=>at(0,-18-j*14,j%2?0:-65,path('M0 0Q-6-23-20-21Q-22-6 0 0',cream)))))
      break
    case 'dining':
      art=rect(0,0,210,166,red)+rays(105,109,gold)+disk(105,99,19,ink)+disk(105,99,11,cream)+rect(0,140,210,29,ink)
      art+=path('M27 131 Q105 26 183 131Z',ink)+path('M45 126 Q64 78 102 82Q70 95 62 126Z',cream)+rect(16,133,178,6,cream,3)
      art+=seq(3,i=>at(75+i*30,68-(i%2)*13,0,pen('M0 0C17-16-15-20 1-40',cream,5)))
      break
    case 'pitch':
      art=rect(0,0,210,165,gold)+rays(105,147,cream)+rect(0,90,210,72,ink)
      art+=seq(11,i=>path('M'+(i*20)+' 90l-65 70h20l57-70Z',gold))
      art+=disk(105,80,59,ink)+disk(105,80,55,cream)+seq(5,i=>at(105,80,i*72,path('M0-55l19 8-7 17h-24l-7-17Z',ink)+pen('M0-31V-18',ink,3)))+path('M105 57l22 16-9 26H92l-9-26Z',ink)
      break
    case 'school':
      art=rect(0,0,210,165,gold)+rays(112,85,cream)+rect(0,126,210,42,ink)
      art+=seq(5,i=>at(35+i*33,160,i===4?12:-4,path('M-14 0V-87L0-127L14-87V0Z',ink)+path('M-11 -87L0-116L11-87Z',cream)+path('M-4-106L0-119L4-106Z',ink)+rect(-11,-86,22,85,[red,gold,cream,red,gold][i])+rect(3,-86,5,85,ink)))
      break
    case 'vinyl':
      art=rect(0,0,210,169,red)+seq(14,i=>rect(i*16,0,6,166,gold))+disk(98,89,78,ink)+seq(7,i=>disk(98,89,69-i*5,gold)+disk(98,89,68-i*5,ink))+disk(98,89,30,red)+disk(98,89,20,cream)+disk(98,89,6,ink)
      art+=pen('M190 21L171 107L140 124',cream,8)+disk(190,21,12,ink)+at(142,125,-20,rect(-14,-7,28,14,cream))
      break
    case 'pines':
      art=rect(0,0,210,170,red)+disk(64+rand(82),65,49,cream)+seq(20,i=>pine(i*12,146,32+rand(52),gold))+seq(14,i=>pine(i*17,166,55+rand(99),ink))+rect(0,147,210,24,ink)+path('M78 141l27-23 26 23v17H78Z',ink)+rect(100,135,10,12,cream)
      break
    case 'orbit':case 'planet':
      art=sky()+disk(105,88,60,red)+disk(88,95,47,gold)+seq(9,i=>rect(31,97+i*7,145,1+i*.65,ink))
      art+=at(105,88,type==='orbit'?-23:28,pen('M-59-10C-144 2-87 27 0 20S141-3 58-11',cream,6)+disk(86,6,8,cream))
      break
    case 'lens':
      art=rect(0,0,210,167,red)+rays(105,88,gold)+path('M0 88Q108-21 210 88Q108 197 0 88Z',ink)+path('M13 88Q108 1 197 88Q108 175 13 88Z',cream)
      art+=disk(105,88,43,red)+seq(22,i=>at(105,88,i*16.36,pen('M0 -39V-27',ink,2)))+disk(105,88,23,ink)+disk(116,78,7,cream)
      break
    case 'stairs':
      art=rect(0,0,210,173,red)+seq(12,i=>rect(i*18,0,5,170,gold))+rect(125,18,47,100,ink)+path('M129 23l30 17v60h-30Z',cream)+disk(152,66,3,ink)
      art+=seq(8,i=>rect(116-i*15,79+11*i,95+i*15,96,ink)+rect(116-i*15,79+11*i,95+i*15,3,cream))
      break
    case 'castle':
      art=sky()+disk(100,87,69,gold)+disk(118,80,56,red)+seq(5,i=>at(51+i*27,150,0,rect(-13,-79+(i%2)*33,26,90,ink)+path('M-17 '+(-78+i%2*33)+'l17-39 17 39Z',ink)+rect(-3,-66+(i%2)*33,6,15,cream)))+path('M0 170Q105 74 210 170Z',ink)
      break
    case 'awning':
      art=rect(0,0,210,172,gold)+rect(19,41,172,125,ink)+rect(27,69,155,85,red)+seq(3,i=>rect(30+i*51,67,47,85,ink)+pen('M'+(33+i*51)+' 107l31-31m-30 42 39-39',gold,3))
      art+=seq(9,i=>path('M'+(i*24-3)+' 0h24v43a12 12 0 0 1-24 0Z',i%2?red:cream))
      art+=rect(54,128,102,6,cream)+rect(100,130,10,40,cream)+path('M76 101h45q0 25-20 25t-25-25Z',cream)+disk(121,110,10,cream)+disk(121,110,5,ink)
      break
    case 'romance':
      art=rect(0,0,210,171,gold)+rays(105,94,cream)+path('M105 148C-63 52 66-24 105 52C144-24 273 52 105 148Z',red)+pen('M45 79Q33 54 56 44',cream,5)
      break
    default:
      art=rect(0,0,210,165,red)+disk(71+rand(68),69,54,cream)+skyline(115,gold,false)+skyline(151,ink,true)+rect(0,150,210,20,ink)
      if(type==='street')art+=path('M22 0H42L193 153H86Z',cream)+'<g opacity=".7">'+path('M0 122l210-89v23L0 143Z',ink)+'</g>'
   }
   const serif=['romance','castle','dining','pines','night'].includes(type)
   const letters=titleLines(serif?title:title.toUpperCase(),105,204,189,69,serif?42:38,cream,serif?'serif':'sans-serif')
   const screen='<pattern id="film" width="4" height="4" patternUnits="userSpaceOnUse">'+disk(2,2,.85,'#100f1842')+'</pattern>'
   const print=rect(0,0,210,height,ink)+art+screen+rect(0,0,210,163,'url(#film)')+rect(0,163,210,132,ink)+rect(10,244,190,1,gold)+letters+font('P I L O T',43,267,13,gold,'sans-serif')+seq(7,i=>rect(15+i*9,275,5,5,red,1))

   const image='<img class="woodcut" alt="" aria-hidden="true" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 '+height+'" stroke-linejoin="round" stroke-linecap="round">'+print+'</svg>')+'">'
   if(cache.size>=240)cache.delete(cache.keys().next().value)
   cache.set(key,image)
   return image
 }
})()
/* end bindings: cinema */
const cover=r=>`<span class="cover">${jacketPrint(r)}${r.pic?`<img loading="lazy" alt="" src="${esc(r.pic)}" onerror="this.remove()">`:''}<b>${r.ep.runtime} min</b>${seen&&(!seen.includes(r.ep.id)||(previous[r.ep.id]>state.minutes&&r.ep.runtime<=state.minutes))?'<span class="new">New</span>':''}</span>`
let comparing=null
const pairs={}
function comparison(r){
 if(comparing!==r.id)return '<button id="pair">Room for episode 2? +</button>'
 const ep=pairs[r.id]
 const total=r.ep.runtime+(ep?.runtime||0)
 const detail=ep===undefined?'Checking episode 2…':!ep?'Episode 2 length unavailable':`E2 · ${esc(ep.name)} · ${ep.runtime} min<br>${total} min total · ${total<=state.minutes?'Fits tonight':(total-state.minutes)+' min over budget'}`
 return `<button id="pair">Pilot only −</button><div id="comparison" aria-live="polite">${detail}</div>`
}
let shelf=[]
// TVmaze results live outside the bundled catalogue. Keep the few rows a
// returning viewer needs alongside the view and its existing undo snapshot.
let bundled=new Set()
function retainedPilots(s){
 const wanted=new Set([...s.tried,...(s.ids||[]),s.active?.show,s.first,s.secondPilot])
 return rows.filter(r=>!bundled.has(r.id)&&wanted.has(r.id)).map(({id,name,premiered,genres,pic,ep,checked})=>({
  id,name,premiered,genres,pic,checked,
  ep:{id:ep.id,name:ep.name,runtime:ep.runtime,url:ep.url,summary:ep.summary?.slice(0,2400)}
 }))
}
function mergePilots(catalog){
 const merged=new Map(catalog.map(r=>[r.id,r]))
 for(const view of [state,prior?.state]){
  if(!Array.isArray(view?.pilots))continue
  for(const r of view.pilots){
   if(!Number.isSafeInteger(r?.id)||merged.has(r.id)||typeof r.name!=='string'||
      !Number.isSafeInteger(r.ep?.id)||!Number.isFinite(r.ep.runtime)||r.ep.runtime<=0||
      !Number.isFinite(r.checked)||!Array.isArray(r.genres)||!r.genres.every(x=>typeof x==='string')||
      (r.premiered!=null&&typeof r.premiered!=='string')||
      (r.ep.summary!=null&&typeof r.ep.summary!=='string'))continue
   merged.set(r.id,{...r,pic:/^https:\/\/[a-z0-9.-]+\.tvmaze\.com\//i.test(r.pic)?r.pic:null,
    ep:{...r.ep,url:/^https:\/\/(?:www\.)?tvmaze\.com\//i.test(r.ep.url)?r.ep.url:'https://www.tvmaze.com/episodes/'+r.ep.id}})
  }
 }
 return [...merged.values()]
}
const active=()=>rows.find(r=>r.id===state.active?.show)
function render(){
 const focus=document.activeElement.id
 if(active()?.id!==comparing)comparing=null
 const s=state
 if(s.first&&active()&&active().id!==s.first)s.secondPilot=active().id
 if(bundled.size)s.pilots=retainedPilots(s)
 write('view',s)
 $('undo').disabled=!prior
 $('query').value=s.term
 for(const b of $('presets').children){
  const mins=Number(b.textContent)
  b.setAttribute('aria-label',mins+' minutes')
  b.setAttribute('aria-pressed',s.minutes===mins)
  b.onclick=()=>{if(state.minutes!==mins)change(()=>state.minutes=mins)}
 }
 $('time').value=s.minutes
 $('value').textContent=s.minutes+' min'
 $('time').setAttribute('aria-valuetext',s.minutes+' minutes')
 $('more').textContent=s.all?'Fewer genres ▴':'All genres ▾'
 const genres=[...new Set(['Any','Comedy','Drama','Crime','Mystery','Action',...s.genres,...(s.all?rows.flatMap(r=>r.genres).sort():[])])]
 $('chips').innerHTML=genres.map((g,i)=>`<button id="genre${i}" data-g="${esc(g)}" aria-pressed="${i?s.genres.includes(g):!s.genres.length}">${esc(g)}</button>`).join('')
 const filtered=rows.filter(r=>(s.ids===null||s.ids.includes(r.id))&&s.tried.includes(r.id)===s.history&&r.ep.runtime<=s.minutes&&(!s.genres.length||r.genres.some(g=>s.genres.includes(g))))
 if(s.ids)filtered.sort((a,b)=>s.ids.indexOf(a.id)-s.ids.indexOf(b.id))
 shelf=filtered
 const shuffle=$('shuffle')||document.createElement('button')
 shuffle.id='shuffle';shuffle.textContent='Pick for me'
 shuffle.disabled=!filtered.length
 $('count').after(shuffle)
 shuffle.onclick=()=>{
   const other=filtered.filter(x=>x!==active())
   const pilot=other.length?other[Math.floor(Math.random()*other.length)]:filtered[0]
   if(!pilot)return
   change(()=>state.active={show:pilot.id,episode:pilot.ep.id},true)
   $('pin').scrollIntoView({block:'start'})
   $('mark')?.focus({preventScroll:true})
 }

 const r=active()
 $('pin').innerHTML=r?`${cover(r)}<div><button id="close" aria-label="Dismiss selection">×</button>
 ${filtered.includes(r)?'<small class="fit">Pilot '+(s.minutes===r.ep.runtime?'fits exactly':'leaves '+(s.minutes-r.ep.runtime)+' min')+'</small>':`<b class="warn">Excluded · ${r.ep.runtime>s.minutes?r.ep.runtime-s.minutes+' min over budget':'outside filters'}</b>`}
 <h2>${esc(r.name)} (${year(r)})</h2>
 S1 E1 · ${esc(r.ep.name)} · ${r.ep.runtime} min
 ${r.ep.summary?'<details class="synopsis"><summary>Episode synopsis</summary><p>'+esc(r.ep.summary.replace(/<[^>]*>/g,''))+'</p></details>':''}
 <small>${esc(r.genres.join(' / '))}</small>
 <button class="mark" id="mark">${s.tried.includes(r.id)?'Unmark tried':'Mark tried'}</button>
 <a target="_blank" rel="noopener" href="${esc(r.ep.url)}">TVmaze ↗</a>${comparison(r)}
 ${s.first===r.id?'':'<button id="first">Keep for double bill +</button>'}
 ${filtered.length>1&&filtered.includes(r)?`<nav aria-label="Browse filtered pilots"><button id="prevPilot">‹ Prev</button><span>${filtered.indexOf(r)+1} / ${filtered.length}</span><button id="nextPilot">Next ›</button></nav>`:''}</div>`:''
 const first=rows.find(x=>x.id===s.first)
 const other=rows.find(x=>x.id===s.secondPilot&&x!==first)
 const total=(first?.ep.runtime||0)+(other?.ep.runtime||0)
 $('bill').innerHTML=first?`<button id="release">Clear bill</button><strong>Double bill · ${total} / ${s.minutes} min</strong>
 <div class="running">${[first,other].filter(Boolean).map(x=>`<button aria-pressed="${r===x}" data-show="${x.id}">${cover(x)}<span>${esc(x.name)} · ${x.ep.runtime} min${s.tried.includes(x.id)?' · tried':''}</span></button>`).join('')}</div>
 <div class="meter" style="--a:${first.ep.runtime*100/Math.max(total,s.minutes)}%;--b:${total*100/Math.max(total,s.minutes)}%"></div>
 ${total>s.minutes?(total-s.minutes)+' min over budget':(s.minutes-total)+' min left'} · ${other?'Tap a title to revisit it':'Pick another pilot below'}`:''
 suggestPair(first,filtered)
 $('count').textContent=filtered.length+(s.history?' tried':filtered.length===1?' pilot':' pilots')+(s.term?' for “'+s.term+'”':'')
 $('grid').innerHTML=filtered.map(r=>`<button class="tile" id="show${r.id}" data-id="${r.id}" aria-pressed="${s.active?.show===r.id}">${cover(r)}${esc(r.name)}<small>${year(r)} · ${esc(r.genres[0]||'Series')}</small></button>`).join('')||'<p>No matches. Try more time or reset the filters.</p>'
 $('tried').textContent=s.history?'Back to pilots':'Tried ('+s.tried.length+')'
 if(focus&&$(focus)&&$(focus)!==document.activeElement)$(focus).focus({preventScroll:true})
}
// One candidate per runtime is sufficient for a fixed leading title.
function suggestPair(kept,filtered){
 const button=$('suggest')
 button.hidden=true
 if(!filtered.length)return
 let best=0,a,b
 const minutes=new Map()
 for(const item of filtered){
  if(item===kept)continue
  const remaining=state.minutes-item.ep.runtime
  const consider=first=>{
   if(!first||first.ep.runtime>remaining)return
   const sum=first.ep.runtime+item.ep.runtime
   if(sum>best){best=sum;a=first;b=item}
  }
  if(kept)consider(kept)
  else{
   for(const prior of minutes.values())consider(prior)
   if(!minutes.has(item.ep.runtime))minutes.set(item.ep.runtime,item)
  }
 }
 if(!best||kept&&state.secondPilot===b.id)return
 button.hidden=false
 button.innerHTML='<span class="duo">'+cover(a)+cover(b)+'</span><span><b>'+(kept?'Pair with your pick':'Double bill')+' · '+best+' min</b><span>'+esc(a.name)+' + '+esc(b.name)+'</span></span><span class="take">Try pair →</span>'
 button.onclick=()=>{
   change(()=>{state.first=a.id;state.secondPilot=b.id;state.active={show:b.id,episode:b.ep.id}},true)
   $('release').focus({preventScroll:true})
 }
}
function snapshot(){
 prior={state:structuredClone(state),y:scrollY}
 write('undo',prior)
}
function cancel(){
 ticket++
 $('status').textContent=''
}
function change(fn,top=false){
 snapshot();cancel();fn();render()
 if(top)scrollTo(0,0)
}
function toggle(arr,x){return arr.includes(x)?arr.filter(i=>i!==x):arr.concat(x)}
$('grid').onclick=e=>{
 const id=Number(e.target.closest('button')?.dataset.id)
 if(!id)return
 change(()=>state.active={show:id,episode:rows.find(r=>r.id===id).ep.id},true)
 $('close').focus({preventScroll:true})
}
$('bill').onclick=e=>{
 const id=+e.target.closest('button')?.dataset.show
 if(e.target.id==='release')change(()=>{state.first=null;state.secondPilot=null})
 if(id)change(()=>state.active={show:id,episode:rows.find(x=>x.id===id).ep.id})
}
$('pin').onclick=async e=>{
 if(e.target.id==='first'){change(()=>{state.secondPilot=state.first;state.first=active().id});($('nextPilot')||$('release')).focus();return}
 if(['prevPilot','nextPilot'].includes(e.target.id)){
  const r=shelf[(shelf.indexOf(active())+(e.target.id==='nextPilot'?1:-1)+shelf.length)%shelf.length]
  change(()=>state.active={show:r.id,episode:r.ep.id})
  return
 }
 if(e.target.id==='pair'){
  const id=active().id
  comparing=comparing===id?null:id
  render()
  if(comparing&&!pairs[id]){
   try{pairs[id]=(await get('/second?id='+id)).ep}
   catch{pairs[id]=null}
   if(comparing===id&&active()?.id===id)render()
  }
  return
 }
 if(e.target.id==='close')change(()=>state.active=null)
 if(e.target.id==='mark')change(()=>{
  state.tried=toggle(state.tried,state.active.show)
  state.active=null
 })
 if(!state.active)comparing=null
 if(!state.active)$('undo').focus({preventScroll:true})
}
$('chips').onclick=e=>{
 const g=e.target.dataset.g
 if(g)change(()=>state.genres=g==='Any'?[]:toggle(state.genres,g))
}
$('more').onclick=()=>change(()=>state.all=!state.all)
$('reset').onclick=()=>change(()=>state={...structuredClone(initial),tried:state.tried},true)
$('tried').onclick=()=>change(()=>state={...structuredClone(initial),history:!state.history,tried:state.tried,minutes:180},true)
$('undo').onclick=()=>{
 const p=prior
 snapshot();cancel();state=p.state;render();scrollTo(0,p.y)
}
$('time').oninput=e=>{
 if(!dragging)snapshot()
 dragging=true;cancel();state.minutes=+e.target.value;render()
}
$('time').onchange=()=>dragging=false
$('minus').onclick=()=>change(()=>state.minutes=Math.max(5,state.minutes-1))
$('plus').onclick=()=>change(()=>state.minutes=Math.min(180,state.minutes+1))
async function get(url){
 const res=await fetch(url)
 if(!res.ok)throw Error()
 return res.json()
}
async function reload(){
 if(loading)return
 loading=true
 try{
  const d=await get('/catalog')
  if(!bundled.size)bundled=new Set(d.rows.map(r=>r.id))
  rows=mergePilots(d.rows)
  const times=rows.map(r=>r.checked)
  const stale=times.filter(t=>Date.now()/1000-t>604800).length
  $('date').textContent=(rows.length?rows.length+' openers · Latest check '+new Date(Math.max(...times)*1000).toLocaleDateString():'No local records')+(stale?' · '+stale+' stale':'')+(d.busy?' · Updating…':'')
  if(d.busy)setTimeout(reload,4500)
  if(rows.length){
   seen??=rows.map(r=>r.ep.id)
   write('known',rows.map(r=>r.ep.id))
   write('lengths',Object.fromEntries(rows.map(r=>[r.ep.id,r.ep.runtime])))
  }
  if(active())state.active.episode=active().ep.id
  const text=$('query').value
  render()
  $('query').value=text
 }catch{$('date').textContent='Server unavailable · Reload shelf to retry'}
 finally{loading=false}
}
async function discover(term){
 const key=++ticket, offset=read('offset',113)
 $('status').textContent='Checking listed runtimes on TVmaze…'
 try{
  const d=await get('/discover?'+new URLSearchParams(term?{q:term}:{offset}))
  if(key!==ticket)return
  await reload()
  if(key!==ticket)return
  if(!term&&!d.failed)write('offset',d.advance)
  if(!d.failed||d.ids.length)change(()=>{state.ids=d.ids;state.term=term;state.history=false},true)
  $('status').textContent=d.ids.length+' resolved · '+d.missing+' missing openers or lengths · '+d.failed+' unavailable. Reset to see the full shelf.'
 }catch{if(key===ticket)$('status').textContent='TVmaze unavailable. Saved pilots are still here. Try again later.'}
}
$('retry').onclick=reload
$('search').onsubmit=e=>{e.preventDefault();if($('query').value.trim())discover($('query').value.trim())}
$('next').onclick=()=>{scrollTo(0,0);discover('')}
reload()
