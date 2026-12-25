let conversation
async function loadConversation(id){
 try{
 const response=await fetch(api+'/'+id)
 if(!response.ok)throw Error()
 const data=await response.json()
 if(id===selected)detail(data)
 }catch{ $('notice').textContent='Could not load conversation. Try again.' }
}
function detail(r=conversation){
 conversation=r
 if(!r)return
 const e=r.event
 $('title').textContent=customer?'Dellivery · '+e.brand:e.awb+' · '+e.brand
 $('info').textContent=customer?e.awb+' · '+r.status:[label(e.reason_code),e.courier_remark,r.status,r.action].filter(Boolean).join(' · ')
 $('link').href=r.link||'/chat/'+encodeURIComponent(r.id)
 $('actions').hidden=false
 $('resolve').hidden=r.status!=='human'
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

$('copy').onclick=async()=>{
 try{
 await navigator.clipboard.writeText($('link').href)
 $('copy').textContent='Copied'
 setTimeout(()=>$('copy').textContent='Copy link',2000)
 }catch{$('notice').textContent='Copy the customer chat link manually.'}
}
