import { z } from 'zod'
import type { Service } from './index.ts'
import { ContextSchema, NdrSchema, QueueSchema, StateSchema } from '../../packages/shared/index.ts'

const time=z.coerce.date().transform(date=>date.toISOString())
const item=z.object({
 id:z.uuid(),awb:z.string(),brand:z.string(),reason:z.string(),state:StateSchema,
 openedAt:time,city:z.string(),language:z.string()
})
const message=z.object({role:z.string(),text:z.string(),at:time})
const timeline=z.object({at:time,event:z.string(),actor:z.string()})
export async function detail(service:Service, id:string, staff:boolean){
 const {pool,tenant,decrypt}=service
 const {rows:[row]}=await pool.query(
  "SELECT c.*,n.event FROM conversations c JOIN ndr_events n USING(tenant,ndr_id) WHERE c.id=$1 AND c.tenant=$2 AND mode='ops'",
  [id,tenant])
 if(!row)return
 const event=NdrSchema.parse(decrypt(row.event))
 const messages=await pool.query('SELECT body,role,created_at AS at FROM messages WHERE conversation_id=$1 ORDER BY sequence',[id])
 const chat={state:StateSchema.parse(row.state),awb:event.awb,brand:event.brand,
  messages:messages.rows.map(m=>message.parse({...m,text:decrypt(m.body)}))}
 if(!staff)return chat
 const events=await pool.query('SELECT at,event_type AS event,actor FROM timeline WHERE conversation_id=$1 ORDER BY sequence',[id])
 return {...chat,owner:row.owner,revision:row.revision,chatLink:'/chat/'+service.chatToken(id),
  timeline:events.rows.map(t=>timeline.parse(t))}
}

export async function queue(service:Service,query:z.infer<typeof QueueSchema>){
 const {pool,tenant,decrypt}=service
 const {rows}=await pool.query(`
  SELECT c.id,c.state,c.context,c.opened_at,c.resolved_at,c.outcome,n.event,
   EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.role='agent') AS contacted,
   EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.role='customer') AS replied,
   (SELECT CASE WHEN count(*)=count(cost_inr) THEN sum(cost_inr) END FROM usage u WHERE u.conversation_id=c.id) AS cost
  FROM conversations c JOIN ndr_events n USING(tenant,ndr_id)
  WHERE c.tenant=$1 AND c.mode='ops' AND ($2::text IS NULL OR c.state=$2)
  ORDER BY c.opened_at DESC,c.id DESC`,[tenant,query.status??null])
 const list=[]
 let contacted=0,replied=0,rescued=0,cost=0,knownCost=true
 const minutes:number[]=[]
 for(const row of rows){
  const event=NdrSchema.parse(decrypt(row.event))
  if(query.reason&&event.reason_code!==query.reason)continue
  if(query.brand&&event.brand!==query.brand)continue
  if(query.search&&![event.awb,event.brand,event.address.city].some(s=>s.toLowerCase().includes(query.search!.toLowerCase())))continue
  const context=ContextSchema.parse(decrypt(row.context))
  list.push(item.parse({id:row.id,awb:event.awb,brand:event.brand,reason:event.reason_code,state:row.state,
   openedAt:row.opened_at,city:event.address.city,language:context.locale.language}))
  if(row.contacted)contacted++
  if(row.replied)replied++
  if(row.resolved_at)minutes.push((+new Date(row.resolved_at)-+new Date(row.opened_at))/60000)
  if(row.state==='RESOLVED'&&['reattempt','address','payment-mode'].includes(row.outcome))rescued++
  if(row.cost===null&&row.replied)knownCost=false
  cost+=Number(row.cost)
 }
 minutes.sort((a,b)=>a-b)
 const medianMinutes=minutes.length?(minutes[Math.floor(minutes.length/2)]+minutes[Math.floor((minutes.length-1)/2)])/2:null
 const offset=query.cursor?list.findIndex(entry=>entry.id===query.cursor)+1:0
 const items=list.slice(offset,offset+query.limit)
 return {items,nextCursor:offset+items.length<list.length?items.at(-1)?.id:null,
  metrics:{contacted,replied,rescued,resolved:minutes.length,rescueRate:contacted?100*rescued/contacted:null,
   medianMinutes,costPerRescue:knownCost&&rescued?cost/rescued:null}}
}
