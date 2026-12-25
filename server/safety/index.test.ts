import {expect,it} from 'vitest'
import {mask,guard,isStop,parseAddress} from './index.ts'
it('withholds seeded PII',()=>{
 for(const text of ['Alexandra Rao','alex@example.org','+91 9999988888','12 Orchid Road, Chennai','Orchid Park']){
  expect(mask(text)).not.toMatch(/alex|rao|999|orchid|chennai/i)
 }
 expect(mask('tomorrow morning')).toBe('tomorrow morning')
})
it('recognizes opt out but not delivery negation',()=>{
 for(const text of ['STOP!','band karo','बंद करो','நிறுத்துங்கள்'])expect(isStop(text)).toBe(true)
 expect(isStop("don't stop my delivery")).toBe(false)
})
it('blocks promises',()=>expect(guard('I promise a refund')).toBe(''))
it('parses address fields and native digits locally',()=>{
 expect(parseAddress('12 Oak Road, near Park, city: Chennai, ६००००१',{})).toEqual({line1:'12 Oak Road',landmark:'Park',city:'Chennai',pincode:'600001'})
})
