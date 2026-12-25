import {randomUUID} from 'node:crypto'
import {request} from './tms.mjs'
const key=process.env.TMS_API_KEY
const event=await request(key,'/v1/sandbox/ndr',{reason_code:'CUSTOMER_NOT_REACHABLE',language:'en',customer_name:'Pilot Test'},randomUUID())
const awb=event.awb||event.ndr?.awb
if(!awb)throw Error(Object.keys(event))
const post=async(path,data)=>{
 const r=await fetch('http://localhost:3000/api/eval/conversations'+path,{method:'POST',body:JSON.stringify(data)})
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
const start=await post('',{awb,tms_api_key:key})
const message=text=>post('/'+start.conversation_id+'/messages',{text})
console.log(await message('tomorrow morning'))
console.log(await message('yes'))
console.log(await message('yes'))
const shipment=await request(key,'/v1/shipments/'+awb)
console.log(shipment.status,shipment.next_attempt,shipment.timeline.length)


