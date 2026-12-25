import React,{useState,useRef,useEffect} from 'react'
import {chatSchema,detailSchema,labels,request,revisionSchema,send,timestamp,type Chat,type Detail} from './api'
import {useResource} from './resource'

function Thread({chat,operator}:{chat:Chat;operator:boolean}){
 const container=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const node=container.current
  if(node)node.scrollTop=node.scrollHeight
 },[chat.messages.length])
 return <div className="thread" ref={container} aria-live="polite">
 {chat.messages.map((message,index)=>{
  const mine=(message.role==='customer')!==operator
  return <div className={mine?'bubble mine':'bubble'} key={index}>
   <small>{message.role||'Dellivery'} {message.at&&timestamp(message.at)}</small>
   {message.text}
  </div>
 })}
 {!chat.messages.length&&<p>No messages yet.</p>}
 </div>
}

function Composer({path,reload}:{path:string;reload:()=>void}){
 const [text,setText]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const pending=useRef<{text:string;key:string}|null>(null)
 async function submit(event:React.FormEvent){
  event.preventDefault()
  if(!text.trim()||busy)return
  setBusy(true)
  if(pending.current?.text!==text)pending.current={text,key:crypto.randomUUID()}
  try{
   await send(path,text.trim(),pending.current.key)
   pending.current=null
   setText('')
   setError('')
   reload()
  }catch{setError('Could not confirm delivery. Check the conversation before retrying.')}
  finally{setBusy(false)}
 }
 return <form onSubmit={submit} className="composer">
  <input aria-label="Message" placeholder="Type a message" maxLength={4000} value={text} disabled={busy} onChange={event=>setText(event.target.value)}/>
  <button className="primary" disabled={busy||!text.trim()}>{busy?'Sending…':'Send'}</button>
  {error&&<p role="alert">{error}</p>}
 </form>
}

export function Customer({token}:{token:string}){
 const path='/api/chat/'+encodeURIComponent(token)
 const {data,error,reload}=useResource(path,chatSchema,true)
 const active=data&&['OPENED','AWAITING_REPLY','COLLECTING','AWAITING_CONFIRMATION','HUMAN','NO_RESPONSE'].includes(data.state)
 return <main className="customer">
  <header><b>Dellivery</b>{data&&<span>{data.brand} · {data.awb}</span>}</header>
  {error&&<button onClick={reload}>Unable to load chat. Retry</button>}
  {!data&&!error&&<p>Opening chat…</p>}
  {data&&<>
   <Thread chat={data} operator={false}/>
   {active?<Composer path={path} reload={reload}/>:<p className="notice">{labels[data.state]}</p>}
  </>}
 </main>
}

export function Conversation({id,close}:{id:string;close:()=>void}){
 const path='/api/ops/'+encodeURIComponent(id)
 const {data,error,reload}=useResource(path,detailSchema,true)
 const [timeline,setTimeline]=useState(false)
 const [feedback,setFeedback]=useState('')
 const [busy,setBusy]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{dialog.current?.showModal()},[])
 async function change(item:Detail){
  setBusy(true)
  try{
   await request(path+(item.state==='HUMAN'?'/release':'/takeover'),revisionSchema,{revision:item.revision})
   setFeedback('')
  }catch{setFeedback('Unable to change ownership. Check the latest status.')}
  finally{reload();setBusy(false)}
 }
 return <dialog ref={dialog} onCancel={close}>
  <section className="heading"><h2>{data?data.awb+' · '+data.brand:'Conversation'}</h2><button onClick={close}>Close</button></section>
  {error&&<button onClick={reload}>Unable to load conversation. Retry</button>}
  {!data&&!error&&<p>Loading conversation…</p>}
  {data&&<>
   <section className="tools">
    <button aria-pressed={!timeline} onClick={()=>setTimeline(false)}>Conversation</button>
    <button aria-pressed={timeline} onClick={()=>setTimeline(true)}>Timeline</button>
    <span>{labels[data.state]} {data.owner&&'· '+data.owner}</span>
   </section>
   {timeline?<div className="thread">{data.timeline.map((entry,index)=>
    <article key={index}><small>{timestamp(entry.at)} · {entry.actor}</small><p>{entry.event}</p></article>
   )}</div>:<Thread chat={data} operator/>}
   <section className="tools">
    {data.chatLink.startsWith('/chat/')&&<a href={data.chatLink} target="_blank" rel="noreferrer">Open customer chat ↗</a>}
    {['OPENED','AWAITING_REPLY','COLLECTING','AWAITING_CONFIRMATION','NO_RESPONSE','HUMAN'].includes(data.state)&&
     <button className="primary" disabled={busy} onClick={()=>change(data)}>{data.state==='HUMAN'?'Release':'Take over'}</button>}
   </section>
   {feedback&&<p role="alert">{feedback}</p>}
   {data.state==='HUMAN'&&!timeline&&<Composer path={path} reload={reload}/>}
  </>}
 </dialog>
}
