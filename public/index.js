const $=id=>document.getElementById(id)
const customer=location.pathname.startsWith('/chat/')
const api=customer?'/api'+location.pathname:'/api/ops'
const clean=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const label=value=>String(value??'').replaceAll('_',' ').toLowerCase()
const time=ms=>new Date(ms).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})
let rows=[],selected='',showTimeline=false,busy=false
if(customer){document.body.classList.add('customer');$('panel').show()}
for(const status of ['active','human','rescued','rto','closed','stopped','error']) $('filter').add(new Option(statusNames[status],status))
async function refresh(body,path=api){
 if(busy)return
 busy=true
 for(const id of ['sync','take'])$(id).disabled=true
 $('composer').querySelector('button').disabled=true
 try{
  if(body){
   const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
   if(!response.ok)throw Error()
   if(body.text)$('message').value=''
  }
  const response=await fetch(customer?api:api+'?summary=1',{cache:'no-store'})
  if(response.status===401)return location.reload()
  if(!response.ok)throw Error()
  const data=await response.json()
  rows=customer?[data]:data
  if(!customer)dashboard()
  if(customer)detail(data)
  else if(selected&&$('panel').open)await loadConversation(selected)
  $('notice').textContent=''
 }catch{
  const target=customer||$('panel').open?$('notice'):$('summary')
  target.textContent=body?'Request failed. Check the conversation before retrying.':'Could not refresh. Check your connection and reload.'
 }finally{
  busy=false
  for(const id of ['sync','take'])$(id).disabled=false
  $('composer').querySelector('button').disabled=false
 }
}
$('list').onclick=e=>{
 const row=e.target.closest('[data-id]')
 if(!row)return
 selected=row.dataset.id
 showTimeline=false
 $('message').value=''
 $('thread').textContent='Loading conversation…'
 $('thread').dataset.content=''
 $('title').textContent=''
 $('info').textContent=''
 $('composer').style.display='none'
 $('actions').hidden=true
 loadConversation(selected)
 $('panel').showModal()
}
$('close').onclick=()=>$('panel').close()
$('chat').onclick=()=>{showTimeline=false;detail()}
$('timeline').onclick=()=>{showTimeline=true;detail()}
$('search').oninput=$('reason').onchange=$('filter').onchange=()=>{pageNumber=0;renderList()}
$('sync').onclick=()=>refresh({},'/api/sync')
$('take').onclick=()=>refresh({takeover:true},api+'/'+selected)
$('composer').onsubmit=e=>{
 e.preventDefault()
 const text=$('message').value.trim()
 if(text)refresh({text},customer?api:api+'/'+selected)
}
refresh()

if(!customer){
 $('overview').onclick=()=>navigate(true)
 $('queue').onclick=$('allCases').onclick=()=>navigate(false)
 $('previous').onclick=()=>{pageNumber--;renderList()}
 $('next').onclick=()=>{pageNumber++;renderList()}
 $('statuses').onclick=e=>{const b=e.target.closest('button');if(b)navigate(false,b.dataset.value)}
 $('reasons').onclick=e=>{const b=e.target.closest('button');if(b)navigate(false,'',b.dataset.value)}
 navigate(true)
}
