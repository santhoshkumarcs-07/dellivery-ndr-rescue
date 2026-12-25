import {type Action,type Ndr,type Shipment,type Tms} from '../../packages/shared/index.js'
import {TmsError,verify} from '../tms/index.js'
export async function poll(tms:Tms,ref:string,importNdr:(event:Ndr)=>Promise<unknown>,awb?:string){
  let page=1
  for(;;){
    const result=await tms.page(ref,page,awb?'interactive':'background',awb)
    for(const event of result.data)await importNdr(event)
    if(result.next_page===null)return
    if(result.next_page<=page)throw new TmsError()
    page=result.next_page
  }
}
export async function dispatch(tms:Tms,ref:string,awb:string,action:Action,key:string,recovery=false):Promise<Shipment>{
  for(let attempt=0;attempt<3;attempt++){
    if(recovery || attempt){
      const current=await tms.shipment(ref,awb).catch(()=>{throw new TmsError()})
      if(verify(current,action))return current
      if(current.opted_out || current.status==='RTO_CONFIRMED' ||
        (action.kind==='reattempt' && current.next_attempt))throw new TmsError(409)
    }
    try{
      const result=await tms.write(ref,awb,action,key)
      if(verify(result,action)){
        const {payment_link,...fields}=result
        return {...fields,timeline:[]}
      }
    }catch(error){
      if(error instanceof TmsError && error.status<500)throw error
    }
  }
  const current=await tms.shipment(ref,awb).catch(()=>{throw new TmsError()})
  if(verify(current,action))return current
  throw new TmsError()
}
