function plan(data,state,visited){
 const {seconds,shops}=data, {start,end,day,dwell,parking}=state
 // Pins last across days. A date-specific skip pauses that requirement
 // for this itinerary without losing the pin when the day changes.
 const pins=state.pins.filter(id=>!state.skip?.includes(id))
 const dow=new Date(day+'T12:00:00').getDay()
 const windows=shops.map((s,i)=>[s.opens[dow],s.close[dow]])
 const choices=[]
 function walk(order,remaining,time,drive,fresh,last){
   if(order.length && pins.every(id=>order.some(o=>shops[o.i].id===id))){
     const back=seconds[last][0]
     choices.push({order,drive:drive+back,finish:Math.ceil((time+back)/60),fresh})
   }
   for(const i of remaining){
     const [open,close]=windows[i], leg=seconds[last][i+1]
     const arrival=time+leg+parking*60, browse=Math.max(open*60,arrival)
     const depart=browse+dwell*60
     if(depart<=close*60) walk([...order,{i,browse,wait:browse-arrival,leg}],remaining.filter(x=>x!==i),depart,drive+leg,fresh+!visited[shops[i].id],i+1)
   }
 }
 walk([],shops.map((_,i)=>i).filter(i=>!state.skip?.includes(shops[i].id)),start*60,0,0,0)
 choices.sort((a,b)=>b.order.length-a.order.length||a.drive-b.drive||b.fresh-a.fresh||a.finish-b.finish)
 const fit=choices.find(c=>c.finish<=end)
 const fastest=arr=>arr.reduce((a,b)=>!a||a.finish>b.finish?b:a,null)
 const best=fit||fastest(choices)
 const extra=fit&&fastest(choices.filter(c=>c.order.length===fit.order.length+1 && fit.order.every(x=>c.order.some(y=>y.i===x.i))))
 return {best,extra,windows}
}
if(typeof module!=='undefined')module.exports=plan
