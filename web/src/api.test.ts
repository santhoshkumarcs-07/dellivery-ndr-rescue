import {describe,expect,it} from 'vitest'
import {chatSchema,queueSchema,queueUrl} from './api'

describe('web boundaries',()=>{
 it('escapes queue filters and skips blanks',()=>{
  expect(queueUrl({brand:'A & B',status:'',search:'  123  '},'next')).toBe('/api/ops?limit=20&brand=A+%26+B&search=123&cursor=next')
 })
 it('accepts an empty queue with unavailable metrics',()=>{
  expect(queueSchema.safeParse({items:[],nextCursor:null,metrics:{contacted:0,replied:0,resolved:0,rescued:0,rescueRate:null,medianMinutes:null,costPerRescue:null}}).success).toBe(true)
 })
 it('rejects unknown conversation states',()=>{
  expect(chatSchema.safeParse({state:'INVALID',brand:'A',awb:'1',messages:[]}).success).toBe(false)
 })
})
