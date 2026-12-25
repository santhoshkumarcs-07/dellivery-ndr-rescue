function renderList(){
 const query=$('search').value.toLowerCase()
 const matches=rows.filter(({event:e,status})=>
  (!$('filter').value||status===$('filter').value)&&(!$('reason').value||e.reason_code===$('reason').value)&&
  [e.awb,e.brand,e.address?.city].join(' ').toLowerCase().includes(query))
 $('list').innerHTML=matches.map(({event:e,status,id,created})=>`<button class="row" data-id="${clean(id)}">
 <span><b>${clean(e.awb)}</b><small>${clean(e.address?.city)}</small></span><span>${clean(e.brand)}</span>
 <span>${clean(label(e.reason_code))}</span><span class="tag ${clean(status)}">${clean(status)}</span><span>${time(created)}</span><span class="arrow">›</span></button>`).join('')||'<p style="padding:16px">No matching shipments</p>'
 $('summary').textContent=matches.length+' of '+rows.length+' shipments'
}
function dashboard(){
 const contacted=rows.filter(r=>r.history.length).length
 const done=rows.filter(r=>r.resolved)
 const rescued=rows.filter(r=>r.status==='rescued').length
 const minutes=done.map(r=>(r.resolved-r.created)/60000).sort((a,b)=>a-b)
 const median=minutes.length?((minutes[Math.floor(minutes.length/2)]+minutes[Math.floor((minutes.length-1)/2)])/2).toFixed(1)+' min':'—'
 $('metrics').innerHTML=[['Contacted',contacted],['Resolved',done.length],['Rescued / contacted',contacted?(100*rescued/contacted).toFixed(1)+'%':'—'],['Median resolution',median]].map(([k,v])=>`<div class="card">${k}<strong>${v}</strong></div>`).join('')
 for(const reason of new Set(rows.map(r=>r.event.reason_code))) if(![...$('reason').options].some(o=>o.value===reason)) $('reason').add(new Option(label(reason),reason))
 renderList()
}
