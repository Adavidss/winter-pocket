window.breakdown=(node,results)=>{
 const table=document.createElement('table')
 table.innerHTML='<tr><th>Starters</th><th>Original</th><th>Revised</th></tr>'
 for(const [key,label] of [['none','None'],['one','One'],['many','Two or more']]){
  const row=table.insertRow()
  row.insertCell().textContent=label
  for(const r of results){
   const cell=row.insertCell()
   cell.textContent=(100*Number(r[key])/Number(r.total)).toFixed(4)+'%'
   cell.title=r[key]+' of '+r.total
  }
 }
 node.append(table,'Rounded independently. Counts always cover all hands.')
}
