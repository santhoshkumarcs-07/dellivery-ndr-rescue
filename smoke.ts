import Fastify from 'fastify'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import type {Pool} from 'pg'
import {createService} from './server/service.ts'
import {registerApi} from './server/api/index.ts'
import {createTms} from './server/tms/index.ts'
import {z} from 'zod'
const key=z.string().min(1).parse(process.env.TMS_API_KEY)
const db=new PGlite()
const pool={query:db.query.bind(db),connect:async()=>({query:db.query.bind(db),release(){}})} as unknown as Pool
const app=Fastify()
try{
 await db.exec(readFileSync('db/schema.sql','utf8'))
 const service=createService(pool,randomUUID(),key,{async classify(){
  return {result:{locale:{language:'en',script:'latin'},intent:'schedule',datePhrase:new Date(Date.now()+19800000).getUTCDay()?'today':'tomorrow',slot:'morning'},inputTokens:0,outputTokens:0}
 }})
 process.env.ENABLE_EVAL_HOOKS='true'
 await registerApi(app,service)
 const post=async(url:string,payload:object)=>{
  const r=await app.inject({method:'POST',url,payload})
  if(r.statusCode!==200)throw Error('HTTP '+r.statusCode)
  return r.json()
 }
 const event=await fetch('https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/ndr',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({reason_code:'CUSTOMER_NOT_REACHABLE',language:'en',customer_name:'Integration Test'})})
 const {awb}=z.object({awb:z.string()}).parse(await event.json())
 const path='/api/eval/conversations'
 const start=await post(path,{awb,tms_api_key:key})
 const message=(text:string)=>post(path+'/'+start.conversation_id+'/messages',{text})
 const date=new Date(Date.now()+19800000)
 const day=date.getUTCDay()?'today':'tomorrow'
 const proposal=await message(day+' morning')
 console.log('Opening',start.messages.length,'Proposal',proposal.messages.length)
 console.log('Confirmation',await message('yes'))
 console.log('Duplicate',await message('yes'))
 const shipment=await createTms(async()=>key).shipment('',awb)
 console.log(shipment.status,shipment.next_attempt,shipment.timeline.length)
 if(shipment.status!=='REATTEMPT_SCHEDULED'||shipment.timeline.length!==2)throw Error('Unexpected TMS state')
}finally{await app.close();await db.close()}
