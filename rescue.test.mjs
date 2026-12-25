import test from 'node:test'
import assert from 'node:assert/strict'
import {turn} from './agent.mjs'
import {request,page} from './tms.mjs'

function shipment(){
  return {event:{reason_code:'CUSTOMER_NOT_REACHABLE',language:'en'},history:[]}
}

test('only a confirmed valid slot produces a write',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-01-02T20:00:00Z')})
  const state=shipment()
  assert.equal((await turn(state,'tomorrow morning')).action,undefined)
  assert.equal((await turn(state,'yes')).action,undefined)
  assert.equal((await turn(state,'2026-01-07 morning')).action,undefined)
  assert.equal((await turn(state,'yes')).action,undefined)
  assert.equal((await turn(state,'2026-01-06 evening')).action,undefined)
  const confirmed=await turn(state,'yes')
  assert.equal(confirmed.action,'reattempt')
  assert.equal(confirmed.payload.date,'2026-01-06')
  assert.equal(confirmed.payload.slot,'evening')
  assert.equal((await turn(state,'yes')).action,undefined)
})

test('declining a proposal prevents a later yes from scheduling it',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-01-05T08:00:00Z')})
  const state=shipment()
  await turn(state,'tomorrow morning')
  await turn(state,'no')
  assert.equal((await turn(state,'yes')).action,undefined)
})

test('lost response and 500 reuse the same write key and body',async t=>{
  const calls=[]
  const accepted=new Set()
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const key=options.headers['Idempotency-Key']
    calls.push([key,options.body])
    if(calls.length===1)return new Response(null,{status:500})
    accepted.add(key)
    if(calls.length===2)throw Error('response lost')
    return Response.json({ok:true})
  })
  const result=await request('test','/v1/shipments/A/reattempt',{slot:'morning'},'write-1')
  assert.equal(result.ok,true)
  assert.equal(calls.length,3)
  assert.equal(accepted.size,1)
  for(const call of calls)assert.deepEqual(call,['write-1','{"slot":"morning"}'])
})

test('permanent rejection does not retry and writes require a key',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:400}))
  await assert.rejects(request('test','/v1/shipments/A/rto',{}))
  await assert.rejects(request('test','/v1/shipments/A/rto',{},'id'),{status:400})
  assert.equal(mock.mock.callCount(),1)
})

test('feed preserves pagination and encodes shipment filters',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    const query=new URL(url).searchParams
    assert.equal(query.get('awb'),'A+B')
    assert.equal(query.get('page'),'2')
    return Response.json({data:[{awb:'A+B'}],next_page:3})
  })
  assert.deepEqual(await page('test',2,'A+B'),{events:[{awb:'A+B'}],next:3})
})
