const statusNames={active:'Agent active',human:'Needs operator',rescued:'Rescued',rto:'Return confirmed',closed:'Closed',stopped:'Opted out',error:'Write pending'}
let pageNumber=0,overview=true
function navigate(home,status='',reason=''){
 overview=home
 pageNumber=0
 $('filter').value=status
 $('reason').value=reason
 $('search').value=''
 $('headingPage').textContent=home?'Rescue overview':'Shipment queue'
 $('queueTitle').textContent=home?'Recent shipments':'All shipments'
 for(const id of ['analytics','metrics','allCases'])$(id).hidden=!home
 $('work').querySelector('.tools').hidden=home
 $('pagination').hidden=home
 $('overview').classList.toggle('selected',home)
 $('queue').classList.toggle('selected',!home)
 renderList()
 window.scrollTo(0,0)
}
function renderList(){
 const query=$('search').value.toLowerCase()
 const matches=rows.filter(({event:e,status})=>
  (!$('filter').value||status===$('filter').value)&&(!$('reason').value||e.reason_code===$('reason').value)&&
  [e.awb,e.brand,e.address?.city].join(' ').toLowerCase().includes(query))
 pageNumber=Math.min(pageNumber,Math.max(0,Math.ceil(matches.length/20)-1))
 const offset=pageNumber*20
 const visible=matches.slice(offset,offset+(overview?5:20))
 $('previous').disabled=!pageNumber
 $('next').disabled=offset+visible.length>=matches.length
 $('list').innerHTML=visible.map(({event:e,status,id,created})=>`<button class="row" data-id="${clean(id)}">
 <span><b>${clean(e.awb)}</b><small>${clean(e.address?.city)}</small></span><span>${clean(e.brand)}</span>
 <span>${clean(label(e.reason_code))}</span><span class="tag ${clean(status)}">${clean(statusNames[status]||status)}</span><span>${time(created)}</span><span class="arrow">›</span></button>`).join('')||'<p style="padding:16px">No matching shipments</p>'
 $('summary').textContent=matches.length?(offset+1)+'–'+(offset+visible.length)+' of '+matches.length+' shipments':'0 shipments'
}
function dashboard(){
 const contacted=rows.filter(r=>r.contacted).length
 const done=rows.filter(r=>r.resolved)
 const rescued=rows.filter(r=>r.status==='rescued').length
 const minutes=done.map(r=>(r.resolved-r.created)/60000).sort((a,b)=>a-b)
 const median=minutes.length?((minutes[Math.floor(minutes.length/2)]+minutes[Math.floor((minutes.length-1)/2)])/2).toFixed(1)+' min':'—'
 $('metrics').innerHTML=[['Contacted',contacted],['Resolved',done.length],['Rescued / contacted',contacted?(100*rescued/contacted).toFixed(1)+'%':'—'],['Median resolution',median]].map(([k,v])=>`<div class="card">${k}<strong>${v}</strong></div>`).join('')
 for(const reason of new Set(rows.map(r=>r.event.reason_code))) if(![...$('reason').options].some(o=>o.value===reason)) $('reason').add(new Option(label(reason),reason))
 breakdown('reasons',rows.map(r=>r.event.reason_code),{})
 breakdown('statuses',rows.map(r=>r.status),statusNames)
 $('updated').textContent=rows.length.toLocaleString('en-IN')+' shipments · Updated '+time(Date.now())
 renderList()
}
function breakdown(id,values,names){
 const counts=new Map()
 for(const value of values)counts.set(value,(counts.get(value)||0)+1)
 const groups=[...counts].sort((a,b)=>b[1]-a[1])
 $(id).innerHTML=groups.map(([value,count])=>'<button class="bar" data-value="'+clean(value)+'"><span>'+clean(names[value]||label(value))+'</span><b>'+count.toLocaleString('en-IN')+'</b><i><em style="width:'+(100*count/values.length)+'%"></em></i></button>').join('')||'No shipments yet'
}
