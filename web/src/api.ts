import {z} from 'zod'
import {StateSchema,ReplySchema} from '../../packages/shared/index.ts'

export const userSchema=z.object({name:z.string(),role:z.enum(['admin','operator'])})
const item=z.object({
 id:z.string(),awb:z.string(),brand:z.string(),reason:z.string(),state:StateSchema,
 openedAt:z.string(),city:z.string().nullish(),language:z.string().nullish()
})
const metrics=z.object({
 contacted:z.number(),replied:z.number(),resolved:z.number(),rescued:z.number(),
 rescueRate:z.number().nullable(),medianMinutes:z.number().nullable(),costPerRescue:z.number().nullish()
})
export const queueSchema=z.object({items:z.array(item),nextCursor:z.string().nullish(),metrics})
export const chatSchema=z.object({
 state:StateSchema,brand:z.string(),awb:z.string(),
 messages:z.array(z.object({text:z.string(),role:z.string().optional(),at:z.string().optional()}))
})
export const detailSchema=chatSchema.extend({
 owner:z.string().nullish(),revision:z.number(),chatLink:z.string(),
 timeline:z.array(z.object({at:z.string(),event:z.string(),actor:z.string()}))
})
export const okSchema=z.object({ok:z.boolean()})
export const revisionSchema=z.object({state:StateSchema,revision:z.number()})
export type User=z.infer<typeof userSchema>
export type Metrics=z.infer<typeof metrics>
export type Chat=z.infer<typeof chatSchema>
export type Detail=z.infer<typeof detailSchema>
export type Item=z.infer<typeof item>
export const labels:Record<z.infer<typeof StateSchema>,string>={
 OPENED:'Opened',AWAITING_REPLY:'Awaiting reply',COLLECTING:'Collecting details',
 AWAITING_CONFIRMATION:'Confirming',WRITING:'Writing to TMS',RESOLVED:'Resolved',
 REFUSED:'Declined',OPTED_OUT:'Opted out',HUMAN:'Human support',NO_RESPONSE:'No response',
 WRITE_PENDING:'Write pending'
}
export const readable=(s:string)=>s.replaceAll('_',' ').toLowerCase()
export const timestamp=(date:string)=>new Date(date).toLocaleString('en-IN',{
 timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'
})
export function queueUrl(filters:Record<string,string>,cursor:string){
 const query=new URLSearchParams({limit:'20'})
 for(const [key,value] of Object.entries({...filters,cursor}))if(value.trim())query.set(key,value.trim())
 return '/api/ops?'+query
}
export async function request<T>(path:string,schema:z.ZodType<T>,body?:unknown,signal?:AbortSignal){
 const response=await fetch(path,{cache:'no-store',signal,credentials:'same-origin',
  ...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
 if(!response.ok)throw new Error(response.status===401?'Sign in again.':response.status===409?'The conversation changed. Review the latest messages.':'Request failed. Please retry.')
 return schema.parse(await response.json())
}
export const send=(path:string,text:string,requestId:string)=>request(path+'/messages',ReplySchema,{text,requestId})
