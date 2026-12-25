import { z } from 'zod'

const text = z.string().trim().min(1)
const count = z.number().int().nonnegative()
const pin = z.string().regex(/^[1-9]\d{5}$/)
export const StateSchema = z.enum([
  'OPENED', 'AWAITING_REPLY', 'COLLECTING', 'AWAITING_CONFIRMATION',
  'WRITING', 'RESOLVED', 'REFUSED', 'OPTED_OUT', 'HUMAN', 'NO_RESPONSE', 'WRITE_PENDING'
])
export const LanguageSchema = z.enum(['en', 'hi', 'hinglish', 'ta'])
export const LocaleSchema = z.strictObject({
  language: LanguageSchema,
  script: z.enum(['latin', 'devanagari', 'tamil'])
})
export const SlotSchema = z.enum(['morning', 'afternoon', 'evening'])
export const AddressSchema = z.strictObject({ line1: text, city: text, landmark: text, pincode: pin })
const attempt = z.strictObject({ date: z.iso.date(), slot: SlotSchema })
export const ActionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('reattempt'), payload: attempt.extend({ note: text }) }),
  z.strictObject({ kind: z.literal('address'), payload: AddressSchema }),
  z.strictObject({ kind: z.literal('payment-mode'), payload: z.strictObject({ mode: z.literal('prepaid') }) }),
  z.strictObject({ kind: z.literal('rto'), payload: z.strictObject({ reason: text }) }),
  z.strictObject({ kind: z.literal('opt-out'), payload: z.strictObject({}) })
])
export const BrandPolicySchema = z.strictObject({
  tone: z.enum(['formal', 'friendly']),
  languages: z.array(LanguageSchema).min(1),
  allowed: z.array(z.enum(['reattempt', 'address', 'payment-mode', 'rto']))
})
const externalAddress = z.object({ line1: z.string(), city: z.string(), pincode: z.string() })
export const NdrSchema = z.object({
  ndr_id: text, awb: text, brand: text, reason_code: text,
  attempted_at: z.iso.datetime({ offset: true }), attempt_no: count,
  courier_remark: z.string(), payment_mode: text, cod_amount: z.number().nonnegative(),
  customer: z.object({ name: z.string(), phone: text, preferred_language: z.string().nullable() }),
  address: externalAddress,
  items: z.array(z.object({ sku: z.string(), name: z.string(), qty: count }))
})
export const PageSchema = z.object({
  data: z.array(NdrSchema), page: count, per_page: count, total: count,
  next_page: z.number().int().positive().nullable()
})
const shipmentFields = z.object({
  awb: text, status: text, payment_mode: text, opted_out: z.boolean(),
  address: externalAddress.extend({ landmark: z.string().optional() }),
  next_attempt: attempt.nullable()
})
export const ShipmentSchema = shipmentFields.extend({
  timeline: z.array(z.object({ at: z.string(), event: z.string(), detail: z.string() }))
})
export const WriteResultSchema = shipmentFields.extend({ payment_link: z.string().nullable() })
export const PincodeSchema = z.object({ pincode: z.string(), valid: z.boolean(), serviceable: z.boolean() })
export const ClassificationSchema = z.strictObject({
  locale: LocaleSchema,
  intent: z.enum(['schedule', 'address', 'prepaid', 'return', 'not_ordered', 'confirm',
    'reject', 'correct', 'abuse', 'off_topic', 'policy', 'unknown']),
  datePhrase: text.optional(), slot: SlotSchema.optional()
})
export const ContextSchema = z.strictObject({
  state: StateSchema, locale: LocaleSchema, reason: text, policy: BrandPolicySchema,
  draft: z.strictObject({
    line1: text, city: text, landmark: text, pincode: z.string(), date: z.iso.date(), slot: SlotSchema
  }).partial(),
  proposal: ActionSchema.optional(), failures: count, abuseCount: count,
  askedReason: z.boolean(), redirected: z.boolean(), revision: count
})
export const DecisionSchema = z.strictObject({
  next: ContextSchema, templateIds: z.array(text), write: ActionSchema.optional()
})
export const ReplySchema = z.strictObject({ messages: z.array(z.strictObject({ text })) })
export const TurnSchema = z.strictObject({ text: text.max(4000), requestId: text.max(128).optional() })
export const EvalStartSchema = z.strictObject({ awb: text, tms_api_key: text })
export const EvalTurnSchema = TurnSchema.pick({ text: true })
export const EvalReplySchema = ReplySchema.extend({ conversation_id: text })
export const LoginSchema = z.strictObject({ name: text, password: z.string().min(1) })
export const RevisionSchema = z.strictObject({ revision: count })
export const QueueSchema = z.strictObject({
  status: StateSchema.optional(), reason: text.optional(), brand: text.optional(),
  search: z.string().max(128).optional(), cursor: text.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20)
})

export type State = z.infer<typeof StateSchema>
export type Language = z.infer<typeof LanguageSchema>
export type Locale = z.infer<typeof LocaleSchema>
export type Slot = z.infer<typeof SlotSchema>
export type Address = z.infer<typeof AddressSchema>
export type Action = z.infer<typeof ActionSchema>
export type BrandPolicy = z.infer<typeof BrandPolicySchema>
export type Ndr = z.infer<typeof NdrSchema>
export type Page = z.infer<typeof PageSchema>
export type Shipment = z.infer<typeof ShipmentSchema>
export type Classification = z.infer<typeof ClassificationSchema>
export type Context = z.infer<typeof ContextSchema>
export type Decision = z.infer<typeof DecisionSchema>
export type Reply = z.infer<typeof ReplySchema>
export type Turn = z.infer<typeof TurnSchema>
export interface Classifier {
  classify(masked: string, locale: Locale): Promise<{
    result: Classification; inputTokens: number; outputTokens: number
  }>
}
export interface Tms {
  page(keyRef: string, page: number, priority: 'interactive' | 'background', awb?: string): Promise<Page>
  shipment(keyRef: string, awb: string): Promise<Shipment>
  pincode(keyRef: string, pin: string): Promise<z.infer<typeof PincodeSchema>>
  write(keyRef: string, awb: string, action: Action, idempotencyKey: string): Promise<z.infer<typeof WriteResultSchema>>
}
export type HandleTurn = (conversationId: string, input: Turn) => Promise<Reply>
export type Decide = (context: Context, input: Classification, todayIST: string, checkedPin?: string) => Decision
