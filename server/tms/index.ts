import {setTimeout as sleep} from 'node:timers/promises'
import {PageSchema, ShipmentSchema, WriteResultSchema, PincodeSchema, ActionSchema, type Action, type Shipment, type Tms} from '../../packages/shared/index.js'
export type {Tms}
export class TmsError extends Error {
  constructor(public status=503){super('TMS request failed')}
}
const limits = new Map<string,{times:number[],until:number,waiting:number}>()
async function reserve(key:string, background:boolean){
  const bucket=limits.get(key) ?? {times:[],until:0,waiting:0}
  limits.set(key,bucket)
  if(!background) bucket.waiting++
  for(;;){
    const now=performance.now()
    while(bucket.times.length && bucket.times[0]<=now-60100) bucket.times.shift()
    const wait=Math.max(bucket.until-now,bucket.times.length>=28 ? bucket.times[0]+60100-now : 0)
    if(wait<=0 && (!background || !bucket.waiting)){
      bucket.times.push(now)
      if(!background) bucket.waiting--
      return bucket
    }
    await sleep(background ? 200 : wait)
  }
}
export function verify(s:Omit<Shipment,'timeline'>,a:Action){
  switch(a.kind){
    case 'opt-out': return s.opted_out
    case 'rto': return s.status==='RTO_CONFIRMED'
    case 'payment-mode': return s.payment_mode.toLowerCase()==='prepaid'
    case 'reattempt': return s.next_attempt?.date===a.payload.date && s.next_attempt.slot===a.payload.slot
    case 'address': return Object.entries(a.payload).every(([k,v])=>s.address[k as keyof typeof s.address]===v)
  }
}
export function createTms(resolveKey:(ref:string)=>Promise<string>):Tms{
  async function call(ref:string,path:string,background=false,body?:string,id?:string){
    const key=await resolveKey(ref)
    for(let i=0;i<4;i++){
      const bucket=await reserve(key,background)
      try{
        const response=await fetch('https://d2fx6o52qv8n2b.cloudfront.net/v1/'+path,{
          method:body?'POST':'GET',body,redirect:'error',signal:AbortSignal.timeout(10000),
          headers:{Authorization:'Bearer '+key,...(id?{'Idempotency-Key':id,'Content-Type':'application/json'}:{})}
        })
        if(response.ok)return await response.json()
        const retry=response.headers.get('Retry-After')
        if(response.status===429){
          const ms=Number(retry)*1000 || Date.parse(retry??'')-Date.now() || 1000
          bucket.until=Math.max(bucket.until,performance.now()+ms)
        }
        await response.body?.cancel()
        if(response.status<500 && ![408,429].includes(response.status))throw new TmsError(response.status)
      }catch(e){if(e instanceof TmsError)throw e}
      if(body || i===3)break
      await sleep(300*2**i+Math.random()*200)
    }
    throw new TmsError()
  }
  return {
    async page(ref,page,priority,awb){
      const query=new URLSearchParams({status:'open',page:String(page),per_page:'50'})
      if(awb)query.set('awb',awb)
      const result=PageSchema.parse(await call(ref,'ndr?'+query,priority==='background'))
      if(result.page!==page || (awb && result.data.some(n=>n.awb!==awb)))throw new TmsError()
      return result
    },
    async shipment(ref,awb){
      const result=ShipmentSchema.parse(await call(ref,'shipments/'+encodeURIComponent(awb)))
      if(result.awb!==awb)throw new TmsError()
      return result
    },
    async pincode(ref,pin){
      const result=PincodeSchema.parse(await call(ref,'pincodes/'+encodeURIComponent(pin)))
      if(result.pincode!==pin)throw new TmsError()
      return result
    },
    async write(ref,awb,action,id){
      if(!id)throw new TmsError(400)
      const {kind,payload}=ActionSchema.parse(action)
      const result=WriteResultSchema.parse(await call(ref,'shipments/'+encodeURIComponent(awb)+'/'+kind,false,JSON.stringify(payload),id))
      if(result.awb!==awb)throw new TmsError()
      return result
    }
  }
}
