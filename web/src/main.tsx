import {z} from 'zod'
import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {labels,okSchema,queueSchema,queueUrl,readable,request,timestamp,userSchema,type Metrics,type User} from './api'
import {Customer,Conversation} from './chat'
import {useResource} from './resource'
import './style.css'
import {BrandSettings} from './brands'

function Account({done,staff=false}:{done:()=>void;staff?:boolean}){
 const admin=location.pathname==='/admin/login'
 const [create,setCreate]=useState(false)
 const [notice,setNotice]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault()
  setBusy(true)
  try{
   const body=Object.fromEntries(new FormData(event.currentTarget))
   if(create){
    if(body.password!==body.confirm){setError('Passwords must match.');return}
    await request('/api/register',okSchema,{name:body.name,password:body.password})
    setCreate(false)
    setNotice('Account requested. Sign in after an administrator approves it.')
    return
   }
   if(staff)await request('/api/users',okSchema,body)
   else await request('/api/login/'+(admin?'admin':'operator'),userSchema,body)
   done()
  }catch{setError(create?'Check your username and password or choose another username.':staff?'Check the username and password.':'Sign-in failed. Check your credentials.')}
  finally{setBusy(false)}
 }
 return <form onSubmit={submit} className="account" key={String(create)}>
  <b>◆ Dellivery</b><h1>{create?'Create account':staff?'Add staff':admin?'Admin sign in':'Operator sign in'}</h1>
  <label>Username<input required name="name" autoComplete="username"/></label>
  <label>Password<input required name="password" type="password" minLength={staff||create?12:1} autoComplete={staff||create?'new-password':'current-password'}/></label>
  {create&&<><small>Use 2–50 letters, numbers, dots, hyphens or underscores for your username. Choose a password with at least 12 characters.</small>
   <label>Confirm password<input required type="password" name="confirm" autoComplete="new-password"/></label></>}
  <button disabled={busy} className="primary">{staff||create?'Create account':'Sign in'}</button>
  {!staff&&!admin&&<button type="button" disabled={busy} onClick={()=>{setCreate(!create);setError('');setNotice('')}}>{create?'Back to sign in':'Create account'}</button>}
  {!staff&&!create&&<a href={admin?'/operator/login':'/admin/login'}>{admin?'Operator sign in':'Admin sign in'}</a>}
  {notice&&<p role="status">{notice}</p>}
  {error&&<p role="alert">{error}</p>}
 </form>
}

function Overview({metrics:m}:{metrics:Metrics}){
 const values=[['Contacted',m.contacted],['Replied',m.replied],['Resolved',m.resolved],['Rescued',m.rescued],
 ['Rescue rate',m.rescueRate==null?'—':m.rescueRate.toFixed(1)+'%'],
 ['Median resolution',m.medianMinutes==null?'—':m.medianMinutes.toFixed(1)+' min'],
 ['Cost per rescue',m.costPerRescue==null?'—':'₹'+m.costPerRescue.toFixed(2)]]
 return <>
  <div className="metrics">{values.map(([title,value])=><article key={title}>{title}<strong>{value.toLocaleString('en-IN')}</strong></article>)}</div>
  <details><summary>How metrics are calculated</summary>
   <p>Contacted counts chats with an opening message. Replied counts chats with a customer response. Resolved counts verified terminal outcomes. Rescued counts confirmed slot, address or prepaid changes.</p>
   <p>Rescue rate = rescued ÷ contacted × 100. Median resolution measures time from opening to verified outcome. Cost per rescue = model spend ÷ rescued. Delivery success requires a later delivery event.</p>
  </details>
 </>
}

function Requests(){
 const {data,error,reload}=useResource('/api/registrations',z.array(z.string()),true)
 const [notice,setNotice]=useState('')
 async function review(name:string,approve:boolean){
  try{await request('/api/registrations',okSchema,{name,approve});reload()}
  catch{setNotice('Unable to update request. Try again.')}
 }
 return <article><h2>Pending accounts</h2>
 {error&&<button onClick={reload}>Retry</button>}
 {notice&&<p role="alert">{notice}</p>}
 {data?.length===0&&<p>No pending requests.</p>}
 {data?.map(name=><section className="heading" key={name}><b>{name}</b><button onClick={()=>review(name,true)}>Approve</button><button onClick={()=>review(name,false)}>Decline</button></section>)}
 </article>
}
function Desk({user}:{user:User}){
 const [filters,setFilters]=useState({search:'',status:'',brand:'',reason:''})
 const [pages,setPages]=useState([''])
 const [settings,setSettings]=useState(false)
 const [selected,setSelected]=useState('')
 const [staff,setStaff]=useState(false)
 const [notice,setNotice]=useState('')
 const {data,error,reload}=useResource(queueUrl(filters,pages.at(-1)!),queueSchema,true)
 function update(key:string,value:string){
  setFilters({...filters,[key]:value})
  setPages([''])
 }
 async function logout(){
  try{await request('/api/logout',okSchema,{});location.reload()}
  catch{setNotice('Sign-out failed. Try again.')}
 }
 return <>
  <header><b>◆ Dellivery</b><span>{user.name}</span><button onClick={logout}>Sign out</button></header>
  <main>
   <section className="heading"><h1>Rescue overview</h1>
    {user.role==='admin'&&<div className='actions'><button onClick={()=>setSettings(true)}>Brand settings</button><button onClick={()=>setStaff(true)}>Add staff</button></div>}
   </section>

  {notice&&<p role="status">{notice}</p>}
   {error&&<button onClick={reload}>Unable to refresh. Retry</button>}
   {!data&&!error&&<p>Loading shipments…</p>}
   {data&&<Overview metrics={data.metrics}/>}
   <section className="queue">
    <div className="tools">
     <input aria-label="Search" placeholder="Search AWB or city" value={filters.search} onChange={e=>update('search',e.target.value)}/>
     <input aria-label="Brand" placeholder="Brand" value={filters.brand} onChange={e=>update('brand',e.target.value)}/>
     <select aria-label="Status" value={filters.status} onChange={e=>update('status',e.target.value)}>
      <option value="">All statuses</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
     </select>
     <select aria-label="Failure reason" value={filters.reason} onChange={e=>update('reason',e.target.value)}>
      <option value="">All reasons</option>
      {['CUSTOMER_NOT_REACHABLE','ADDRESS_ISSUE','FUTURE_DELIVERY_REQUESTED','CUSTOMER_REFUSED','COD_NOT_READY'].map(reason=><option key={reason} value={reason}>{readable(reason)}</option>)}
     </select>
    </div>
    <div className="row columns"><span>Shipment</span><span>Brand</span><span>Failure reason</span><span>Status</span><span>Opened · IST</span></div>
    {data?.items.map(item=><button className="row" key={item.id} onClick={()=>setSelected(item.id)}>
     <span><b>{item.awb}</b><small>{item.city} {item.language&&'· '+item.language}</small></span>
     <span>{item.brand}</span><span>{readable(item.reason)}</span>
     <span className={'tag '+item.state}>{labels[item.state]}</span><span>{timestamp(item.openedAt)}</span>
    </button>)}
    {data&&!data.items.length&&<p>No matching shipments.</p>}
   </section>
   <section className="heading"><button disabled={pages.length===1} onClick={()=>setPages(pages.slice(0,-1))}>Previous</button>
    <span>Page {pages.length}</span><button disabled={!data?.nextCursor} onClick={()=>setPages([...pages,data!.nextCursor!])}>Next</button>
   </section>
  </main>
  {selected&&<Conversation id={selected} close={()=>{setSelected('');reload()}}/>}
  {settings&&<BrandSettings close={()=>setSettings(false)}/>}
  {staff&&<dialog open><Requests/><button onClick={()=>setStaff(false)}>Close</button><Account staff done={()=>{setStaff(false);setNotice('Staff account created.')}}/></dialog>}
 </>
}

function Staff(){
 const {data,error,reload}=useResource('/api/me',userSchema)
 if(data){
  const path=data.role==='admin'?'/admin/login':'/operator/login'
  if(location.pathname!==path)history.replaceState(null,'',path)
  return <Desk user={data}/>
 }
 if(error)return <div className="login"><Account done={reload}/></div>
 return <p>Checking session…</p>
}
const token=location.pathname.match(/^\/chat\/([^/]+)$/)?.[1]
createRoot(document.getElementById('root')!).render(token?<Customer token={token}/>:<Staff/>)
