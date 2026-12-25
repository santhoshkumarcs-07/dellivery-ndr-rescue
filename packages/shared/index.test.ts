import { describe, expect, it } from 'vitest'
import { ActionSchema, ClassificationSchema, EvalStartSchema, EvalTurnSchema, PageSchema } from './index.js'

describe('shared boundaries', () => {
  it('rejects unrecognized hook fields', () => {
    expect(EvalStartSchema.safeParse({ awb: 'a', tms_api_key: 'k' }).success).toBe(true)
    expect(EvalTurnSchema.safeParse({ text: 'yes', requestId: 'x' }).success).toBe(false)
  })
  it('rejects incomplete write payloads and invalid dates', () => {
    expect(ActionSchema.safeParse({ kind: 'address', payload: { pincode: '123456' } }).success).toBe(false)
    expect(ActionSchema.safeParse({ kind: 'reattempt', payload: {
      date: '2026-02-30', slot: 'morning', note: 'confirmed'
    } }).success).toBe(false)
  })
  it('rejects a model-supplied write', () => {
    expect(ClassificationSchema.safeParse({
      locale: { language: 'en', script: 'latin' }, intent: 'confirm', write: 'rto'
    }).success).toBe(false)
  })
  it('accepts terminal pagination', () => {
    expect(PageSchema.parse({ data: [], page: 1, per_page: 50, total: 0, next_page: null }).next_page).toBeNull()
  })
})
