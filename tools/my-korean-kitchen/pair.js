// Compare distinct unchecked ingredient names. Retain each amount independently.
let second=''
function showPair(r,open){
 const pair=$('pair')
 if(s.recipes.length<2)return
 pair.hidden=false
 const base=new Set(missing(r).map(i=>i.key))
 const others=s.recipes.filter(x=>x!==r).map(x=>({
  r:x,extra:[...new Set(missing(x).map(i=>i.key))].filter(k=>!base.has(k))
 })).sort((a,b)=>a.extra.length-b.extra.length)
 const chosen=others.find(o=>o.r.id===second)||others[0]
 $('pairBody').innerHTML='<label>Fewest extra names first<select id=other>'+others.map(o=>'<option value="'+o.r.id+'" '+(chosen===o?'selected':'')+'>'+esc(o.r.name)+' · +'+o.extra.length+'</option>').join('')+'</select></label>'+
 '<p>Extra unchecked names · '+(chosen.extra.map(esc).join(', ')||'None')+'</p><b>Shopping list for both</b>'+
 [r,chosen.r].map(x=>'<p>'+esc(x.name)+' — '+(missing(x).map(i=>esc(i.name)+' ('+esc(i.amount||'amount unknown')+')').join(', ')||'All checked')+'</p>').join('')+
 '<button id=endPair>Back to one dish</button>'
 pair.open=!!open
 $('other').onchange=e=>{second=e.target.value;showPair(r,true);$('other').focus()}
 $('endPair').onclick=()=>{second='';pair.open=false;pair.querySelector('summary').focus()}
}
