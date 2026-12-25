import {it,expect} from 'vitest'
import {decide} from './index'
import type {Context} from '../../packages/shared/index.js'
it('requires approval and rejects Sunday',()=>{
 const locale={language:'en',script:'latin'} as const
 const c:Context={locale,state:'AWAITING_REPLY',reason:'CUSTOMER_NOT_REACHABLE',policy:{tone:'formal',languages:['en'],allowed:['reattempt']},draft:{},revision:0,failures:0,abuseCount:0,askedReason:false,redirected:false}
 const request={locale,intent:'schedule',datePhrase:'tomorrow',slot:'morning'} as const
 expect(decide(c,request,'2026-12-26').next.proposal).toBeUndefined()
 const offer=decide(c,request,'2026-12-21')
 expect(offer.write).toBeUndefined()
 expect(decide(offer.next,{locale,intent:'confirm'},'2026-12-21').write?.kind).toBe('reattempt')
})
