const options=(name,values)=>'<select aria-label="'+name+'" name="'+name+'">'+values.map(v=>'<option value="'+v+'">'+label(v)+'</option>').join('')+'</select>'
const field=(name,type='text')=>'<input required name="'+name+'" type="'+type+'" aria-label="'+name+'" placeholder="'+name+'">'
function edit(title,fields){
 $('heading').textContent=title
 $('fields').innerHTML=fields
 $('feedback').textContent=''
 $('editor').showModal()
}
$('cancel').onclick=()=>$('editor').close()
if(!customer){
 fetch('/api/me').then(r=>r.json()).then(user=>{
 $('identity').textContent=user.name
 $('newCase').hidden=!user.admin
 })
 $('logout').onclick=async()=>{
 await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 location.reload()
 }
}
$('newCase').onclick=()=>edit('Add staff account',field('name')+field('password','password')+'Use at least 12 characters. Usernames may contain letters, numbers, dots, hyphens and underscores.')
$('resolve').onclick=()=>{
 edit('Resolve '+rows.find(r=>r.id===selected).event.awb,options('action',['reattempt','address','payment-mode','rto'])+'<div id="params" style="display:grid;gap:10px"></div><label><input required type="checkbox" name="confirmed"> Customer confirmed this action</label>')
 const action=$('edit').elements.action
 action.onchange=()=>{
 $('params').innerHTML=({reattempt:field('date','date')+options('slot',['morning','afternoon','evening'])+'Today through three days ahead (IST), excluding Sunday',address:field('line1')+field('landmark')+field('city')+field('pincode'),rto:'Confirm return to origin', 'payment-mode':'Switch to prepaid'})[action.value]
 $('edit').elements.confirmed.checked=false
 }
 action.onchange()
}
$('edit').onsubmit=async e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(e.target))
 const button=e.submitter
 button.disabled=true
 $('feedback').textContent='Waiting for TMS…'
 try{
 const response=await fetch(data.action?api+'/'+selected:'/api/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!response.ok)throw Error()
 const result=await response.json()
 $('editor').close()
 await refresh()
 if(!data.action)alert('Staff account created')
 }catch{
 $('feedback').textContent='Check the details and shipment status before retrying.'
 }finally{button.disabled=false}
}
setInterval(()=>refresh(),4000)
