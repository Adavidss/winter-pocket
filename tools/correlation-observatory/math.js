function rank(a){
 const order=a.map((v,i)=>i).sort((i,j)=>a[i]-a[j]), r=[]
 for(let i=0,j;i<a.length;i=j){
   j=i+1
   while(j<a.length && a[order[j]]===a[order[i]])j++
   for(let k=i;k<j;k++)r[order[k]]=(i+j+1)/2
 }
 return r
}
function corr(rows,ranks){
 if(rows.length<2)return null
 function center(k){
   let a=rows.map(r=>r[k])
   if(a.every(v=>v===a[0]))return null
   if(ranks)a=rank(a)
   const m=a.reduce((s,v)=>s+v,0)/a.length
   return a.map(v=>v-m)
 }
 const x=center('a'),y=center('b')
 if(!x||!y)return null
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 return Math.max(-1,Math.min(1,dot(x,y)/Math.sqrt(dot(x,x)*dot(y,y))))
}
function align(d,s,k){
 let end=d.dates.length-1
 while(end>=0 && (d.series[s.a][end]==null||d.series[s.b][end]==null))end--
 const cut=Math.floor((end+1)*.8)
 function value(n,i,lo){
   const v=d.series[n]
   if(v[i]==null)return null
   if(!s.diff)return v[i]
   return i<=lo||v[i-1]==null?null:Number((v[i]-v[i-1]).toPrecision(12))
 }
 const rows=[]
 for(let i=s.lo;i<=s.hi;i++){
   let a=value(s.a,i,s.lo),b=value(s.b,i+k,s.lo+k)
   let reason=a==null||b==null?'Missing':i>=cut||i+k>=cut?'Reserved':'Used'
   if(s.diff&&i===s.lo)reason='Start'
   if(reason==='Used'&&s.omit===i)reason='Omitted'
   rows.push({i,a,b,reason})
 }
 const used=rows.filter(r=>r.reason==='Used')
 return {rows,used,r:corr(used,s.ranks),cut}
}
if(typeof module!=='undefined')module.exports={align,corr}
