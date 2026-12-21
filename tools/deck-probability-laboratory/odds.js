function choose(n,k){
 let x=1n
 for(let i=1;i<=k;i++) x=x*BigInt(n+1-i)/BigInt(i)
 return x
}
function odds(deck,k,rule){
 if(!['a','aa','ab'].includes(rule)||!Number.isInteger(k)||k<1||k>deck.length||k>10||deck.some(m=>![0,1,2,3].includes(m)))throw Error('Unsupported rule or hand')
 const g=[0,0,0,0]
 deck.forEach(m=>g[m]++)
 let total=choose(deck.length,k),none=choose(g[0]+g[2],k),one=BigInt(g[1]+g[3])*choose(g[0]+g[2],k-1),many=total-none-one
 let hit=rule==='a'?total-none:rule==='aa'?many:0n
 if(rule==='ab'){
  for(let a=0;a<=Math.min(k,g[1]);a++)
   for(let b=0;b<=Math.min(k-a,g[2]);b++)
    for(let d=0;d<=Math.min(k-a-b,g[3]);d++)
     if(a+d&&b+d&&a+b+d>=2) hit+=choose(g[1],a)*choose(g[2],b)*choose(g[3],d)*choose(g[0],k-a-b-d)
 }
 return {total,hit,none,one,many,p:100*Number(hit)/Number(total)}
}
if(typeof module!=='undefined')module.exports=odds
else onmessage=({data:{rev,sets,k,rule}})=>{
 try{postMessage({rev,results:sets.map(s=>odds(s,k,rule))})}catch(e){postMessage({rev,error:e.message})}
}
