import {it,expect,vi} from 'vitest'
import {createTms} from '../tms/index.js'
import {dispatch} from './index.js'

it('reads the committed slot after a dropped write response and restart',async()=>{
  const shipment={awb:'A',status:'scheduled',payment_mode:'COD',opted_out:false,
    address:{line1:'1 Main',city:'Pune',pincode:'411001'},timeline:[],next_attempt:null as null|object}
  const writes=new Set<string>()
  const fake=vi.fn(async (_url:string,options:RequestInit)=>{
    if(options.method==='POST'){
      writes.add(new Headers(options.headers).get('Idempotency-Key')!)
      const {date,slot}=JSON.parse(String(options.body))
      shipment.next_attempt={date,slot}
      throw new Error('lost response')
    }
    return Response.json(shipment)
  })
  vi.stubGlobal('fetch',fake)
  try{
    const tms=createTms(async()=>'test')
    const action={kind:'reattempt',payload:{date:'2026-12-26',slot:'morning',note:'confirmed'}} as const
    await dispatch(tms,'ref','A',action,'key')
    await dispatch(tms,'ref','A',action,'key',true)
    expect(writes).toEqual(new Set(['key']))
    expect(fake.mock.calls.map(call=>call[1].method)).toEqual(['POST','GET','GET'])
  }finally{vi.unstubAllGlobals()}
})
