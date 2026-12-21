window.pairs=function(list,budget){
 const options=[]
 list.forEach((a,i)=>list.slice(i+1).forEach(b=>{
  const total=a.seconds+b.seconds+30
  if(a.title!==b.title&&total<=budget)options.push({items:[a,b],total})
 }))
 return options.sort((a,b)=>b.total-a.total)
}
