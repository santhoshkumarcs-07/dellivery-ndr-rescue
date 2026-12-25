function detail(){
 const r=customer?rows[0]:rows.find(x=>x.id===selected)
 if(!r)return
 const e=r.event
 $('title').textContent=customer?'Dellivery · '+e.brand:e.awb+' · '+e.brand
 $('info').textContent=customer?e.awb+' · '+r.status:[label(e.reason_code),e.courier_remark,r.status,r.action].filter(Boolean).join(' · ')
 $('link').href=r.link||'/chat/'+encodeURIComponent(r.id)
 $('take').hidden=r.status!=='active'
 $('take').textContent='Take over'
 $('composer').style.display=(r.status==='human'||customer&&r.status==='active')?'flex':'none'
 $('chat').classList.toggle('primary',!showTimeline)
 $('timeline').classList.toggle('primary',showTimeline)
 const thread=$('thread')
 const content=(showTimeline?r.timeline:r.history).map(({text,role,at})=>{
 const mine=role&&(role==='customer'||role==='user')===customer
 return `<div class="bubble ${mine?'mine':''}"><small>${clean(role)} ${time(at)}</small>${clean(text)}</div>`
 }).join('')
 if(thread.dataset.content!==content){
  thread.innerHTML=content
  thread.dataset.content=content
  thread.scrollTop=thread.scrollHeight
 }
}
