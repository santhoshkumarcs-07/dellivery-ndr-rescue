import {it,expect} from 'vitest'
import {decide,render} from './index.ts'
import {confirms} from '../safety/index.ts'
import type {Context,Locale,Classification} from '../../packages/shared/index.ts'
const locales:Locale[]=[
 {language:'en',script:'latin'},{language:'hi',script:'devanagari'},
 {language:'hinglish',script:'latin'},{language:'ta',script:'tamil'}
]
for(const [i,locale] of locales.entries()){
 const context:Context={state:'AWAITING_REPLY',locale,reason:'CUSTOMER_NOT_REACHABLE',
  policy:{tone:'formal',languages:[locale.language],allowed:['address','reattempt','payment-mode','rto']},
  draft:{},revision:0,failures:0,abuseCount:0,askedReason:false,redirected:false}
 const today='2026-12-21'
 const confirm={locale,intent:'confirm'} as const
 it(locale.language+' confirms each proposed action only after read-back',()=>{
  expect(confirms(['yes, correct','हाँ, सही है','haan sahi hai','ஆம், சரி'][i])).toBe(true)
  const requests:Classification[]=[
   {locale,intent:'schedule',datePhrase:'tomorrow',slot:'morning'},
   {locale,intent:'prepaid'},{locale,intent:'return'},{locale,intent:'address'}
  ]
  for(const [j,input] of requests.entries()){
   const state=structuredClone(context)
   if(input.intent==='address')state.draft={line1:'2 Lane',city:'Pune',landmark:'Park',pincode:'411001'}
   const offer=decide(state,input,today,'411001')
   expect(offer.write).toBeUndefined()
   expect(render(offer)).toHaveLength(2)
   expect(decide(offer.next,confirm,today,'411001').write?.kind).toBe(['reattempt','payment-mode','rto','address'][j])
  }
 })
 it(locale.language+' rejects invalid changes and avoids abuse-triggered returns',()=>{
  for(const datePhrase of ['2026-12-20','2026-12-25','kal']){
   expect(decide(context,{locale,intent:'schedule',datePhrase,slot:'morning'},today).next.proposal).toBeUndefined()
  }
  const address={...context,draft:{line1:'2 Lane',city:'Pune',landmark:'Park',pincode:'411001'}}
  expect(decide(address,{locale,intent:'address'},today).next.proposal).toBeUndefined()
  const first=decide(context,{locale,intent:'abuse'},today)
  const second=decide(first.next,{locale,intent:'abuse'},today)
  expect(second.next.state).toBe('REFUSED')
  expect(second.write).toBeUndefined()
  expect(confirms('yes but change it')).toBe(false)
 })
}
