# Dellivery NDR Rescue architecture proposal

**Approval gate.** This document proposes the replacement for the existing Node and SQLite application. Implementation starts after discovery and architecture approval. Business decisions are in [assumptions](assumptions.md). The [observed sandbox shapes](tms-shapes.md) define external fields.

## Runtime and ownership

One Node 24 TypeScript service runs Fastify, serves Vite-built React assets and starts the worker. PostgreSQL persists all decisions and timers. Docker runs one continuously available replica behind HTTPS. A separate database keeps the existing demo intact during migration. Vitest exercises modules and a fault-injecting TMS. The shared package exports strict Zod schemas and inferred types. API, worker, agent and web import the same contracts.

Polling and webhook signals feed the same NDR importer. It creates a private customer chat and records an opening message. A customer turn enters a deterministic state machine. A confirmed action enters a durable outbox. The worker verifies the TMS result before the console and chat announce success.

## Shared contracts

The following TypeScript signatures describe the proposed interfaces. All IDs are opaque strings, timestamps are UTC ISO strings and dates are IST calendar dates. Validate incoming bodies, query parameters, environment, database JSON, TMS responses and model output with Zod. Reject invalid required fields. Project external responses onto known fields.

```ts
type State = 'OPENED' | 'AWAITING_REPLY' | 'COLLECTING' |
  'AWAITING_CONFIRMATION' | 'WRITING' | 'RESOLVED' | 'REFUSED' |
  'OPTED_OUT' | 'HUMAN' | 'NO_RESPONSE' | 'WRITE_PENDING'
type Language = 'en' | 'hi' | 'hinglish' | 'ta'
type Locale = { language: Language; script: 'latin' | 'devanagari' | 'tamil' }
type Slot = 'morning' | 'afternoon' | 'evening'
type Address = { line1: string; city: string; landmark: string; pincode: string }
type Action =
  | { kind: 'reattempt'; payload: { date: string; slot: Slot; note: string } }
  | { kind: 'address'; payload: Address }
  | { kind: 'payment-mode'; payload: { mode: 'prepaid' } }
  | { kind: 'rto'; payload: { reason: string } }
  | { kind: 'opt-out'; payload: Record<string, never> }
type BrandPolicy = {
  tone: 'formal' | 'friendly'; languages: Language[]
  allowed: Exclude<Action['kind'], 'opt-out'>[]
}
type Ndr = {
  ndr_id: string; awb: string; brand: string; reason_code: string
  attempted_at: string; attempt_no: number; courier_remark: string
  payment_mode: string; cod_amount: number
  customer: { name: string; phone: string; preferred_language: string | null }
  address: Omit<Address, 'landmark'>
  items: { sku: string; name: string; qty: number }[]
}
type Page = { data: Ndr[]; page: number; per_page: number; total: number; next_page: number | null }
type Shipment = {
  awb: string; status: string; payment_mode: string; opted_out: boolean
  address: Omit<Address, 'landmark'> & { landmark?: string }
  next_attempt: { date: string; slot: Slot } | null
  timeline: { at: string; event: string; detail: string }[]
}
type Classification = {
  locale: Locale
  intent: 'schedule' | 'address' | 'prepaid' | 'return' | 'not_ordered' |
    'confirm' | 'reject' | 'correct' | 'abuse' | 'off_topic' | 'unknown'
  datePhrase?: string; slot?: Slot
}
type Context = {
  state: State; locale: Locale; reason: string; policy: BrandPolicy
  draft: Partial<Address> & { date?: string; slot?: Slot }
  proposal?: Action; failures: number; abuseCount: number
  askedReason: boolean; redirected: boolean; revision: number
}
type Decision = { next: Context; templateIds: string[]; write?: Action }
type Reply = { messages: { text: string }[] }
interface Classifier {
  classify(masked: string, locale: Locale): Promise<{
    result: Classification; inputTokens: number; outputTokens: number
  }>
}
interface Tms {
  page(keyRef: string, page: number, priority: 'interactive' | 'background',
       awb?: string): Promise<Page>
  shipment(keyRef: string, awb: string): Promise<Shipment>
  pincode(keyRef: string, pin: string): Promise<{ pincode: string; valid: boolean; serviceable: boolean }>
  write(keyRef: string, awb: string, action: Action, idempotencyKey: string):
    Promise<Omit<Shipment, 'timeline'> & { payment_link: string | null }>
}
type Turn = { text: string; requestId?: string }
type HandleTurn = (conversationId: string, input: Turn) => Promise<Reply>
type Decide = (context: Context, input: Classification, todayIST: string,
               checkedPin?: string) => Decision
```

The address parser runs locally before classification and updates the draft. A checked pin must match the exact draft. Only six-digit pins with positive validity and serviceability pass. The model receives masked text and locale only. Code validates date phrases against the original turn and checks slot, script and policy. The model never chooses an action or customer copy.

## State transitions

| Current state | Event | Next state and effect |
|---|---|---|
| OPENED | New NDR | AWAITING_REPLY with one localized opening and reminder deadline |
| AWAITING_REPLY or COLLECTING | Valid partial details | COLLECTING, ask only for missing fields |
| AWAITING_REPLY or COLLECTING | Complete permitted action | AWAITING_CONFIRMATION, read back exact details and request explicit confirmation |
| AWAITING_CONFIRMATION | Correction or rejection | Invalidate prior proposal, collect or read back revised details |
| AWAITING_CONFIRMATION | Explicit approval of current proposal | WRITING, persist one outbox row before network I/O |
| WRITING or WRITE_PENDING | Verified outcome | RESOLVED, store action and send reviewed acknowledgement |
| WRITING | Uncertain result | WRITE_PENDING, state that confirmation is pending and retry verification |
| Any active state | Two failed interpretations or operator takeover | HUMAN, cancel reminders and suspend automatic replies |
| HUMAN | Operator releases | COLLECTING, clear stale proposals and resume from saved details |
| AWAITING_REPLY | No reply at deadline | One reminder, then NO_RESPONSE and operator handoff at second deadline |
| Active chat | Repeated abuse or clear refusal of assistance | REFUSED, close politely without RTO |
| Any state | Explicit opt-out | OPTED_OUT, suppress messaging immediately and enqueue opt-out once |

Ask for a slot on unreachable or future delivery cases. Collect address, landmark and pin on address issues. For COD readiness offer prepaid when allowed. Ask once about refusal. Verify household ordering before proposing a return. Unknown reasons get an open question. A vague answer to multiple choices never authorizes a write. Resolve relative dates and weekdays in IST, clarify ambiguity once and offer today through day three excluding Sunday. Revalidate at confirmation and before first dispatch. One short redirect handles unrelated messages.

Opt-out checks precede language classification and takeover. A local receipt acknowledges the request. An in-flight write is reconciled without further customer messages. An operator cannot override opt-out. Timers use persisted due times and conditional updates. A unique reminder record prevents duplicates across restarts.

## PostgreSQL model

| Table | Keys and important fields |
|---|---|
| credentials | key_ref UUID primary key, tenant fingerprint, encrypted key, nonce, authentication tag, key version |
| shipments | primary key (tenant, awb), current TMS snapshot, last verified timestamp |
| ndr_events | unique (tenant, ndr_id), awb, encrypted event, attempted_at, imported_at |
| conversations | UUID, tenant, ndr_id, awb, key_ref, mode, encrypted context, state, revision, owner, chat token hash, reminder_due, reminded_at, handoff_due, opened_at, resolved_at, outcome |
| messages | UUID, conversation_id, sequence, role, encrypted body, created_at, request_id, response reference |
| timeline | conversation_id, sequence, timestamp, event type, actor, redacted metadata |
| outbox | UUID, conversation_id, tenant, awb, decision_revision, encrypted action, unique idempotency_key, status, attempts, due_at, lease_until, verification evidence |
| optouts | unique (tenant, customer_fingerprint), recorded_at, source conversation |
| brands | unique (tenant, brand), validated policy, revision |
| staff and sessions | unique username, password hash, role, tenant, hashed session ID, expiry |
| usage | conversation_id, model, input and output tokens, configured rates, cost in INR |

Use a partial unique index for one operational conversation per tenant and NDR. Evaluation runs have separate conversation IDs and credentials. One active writer per tenant and AWB spans both modes. Restrict outbox rows to one per conversation and decision revision. Index due timers, pending writes, tenant and state, and message sequence. Encrypt customer content and TMS keys with authenticated encryption. Use keyed hashes of normalized phone numbers for opt-outs. Keep raw addresses out of logs and model prompts.

## Write and recovery protocol

1. Serialize each turn by shipment. Lock the current conversation, validate its revision, append the customer message and decision, and commit the outbox row with a new UUID key. Repeated request IDs return the recorded response. Concurrent confirmations see the consumed proposal.
2. Claim due work with a bounded lease and row locking. A partial unique index on active outbox rows prevents competing shipment writers. Recheck opt-out before dispatch. Use the same key and immutable payload for every retry.
3. Verify the returned shipment fields. On a timeout, lost reply, restart during dispatch or ambiguous response, read the shipment first. Match slot and date, corrected address including landmark, prepaid mode, confirmed return status or opted_out. Compare against the pre-write snapshot and timeline when necessary.
4. Retry only after a read establishes that the change is absent. An inconclusive read stays pending. A terminal rejection goes to human review. Never report success from a timeout or an unverified state.
5. Persist verified evidence, status, timeline and final message atomically. The synchronous API waits for completion or a bounded pending response. A durable worker resumes pending checks after restart.

The TMS limiter uses one shared per-key bucket at 28 requests per minute with a rolling ceiling and interactive priority. Background sync yields between pages. Honor Retry-After for the entire key. Apply exponential backoff with jitter to transient failures. Other 4xx terminate the attempt. Poll until next_page is null, upsert by NDR ID and re-read webhook signals using the configured tenant key. Webhooks cannot authorize actions.

## HTTP contract

All JSON endpoints validate input and response. Staff routes use tenant-scoped HttpOnly sessions and same-origin checks. Private customer links use unguessable tokens. Public evaluation routes exist only when ENABLE_EVAL_HOOKS=true.

| Method and path | Request and response |
|---|---|
| POST /api/eval/conversations | {awb,tms_api_key} → {conversation_id,messages:[{text}]} |
| POST /api/eval/conversations/{id}/messages | {text} → {messages:[{text}]} |
| GET /api/chat/{token} | {state,brand,awb,messages} |
| POST /api/chat/{token}/messages | {text,requestId} → Reply |
| POST /api/login | {name,password} → {name,role} and session cookie |
| POST /api/logout | Empty body → {ok:true} |
| GET /api/ops | status, reason, brand, search, cursor and limit → {items,nextCursor,metrics} |
| GET /api/ops/{id} | {state,awb,brand,owner,revision,messages,timeline,chatLink} |
| POST /api/ops/{id}/takeover or /release | {revision} → {state,revision} |
| POST /api/ops/{id}/messages | {text,requestId} → Reply |
| GET and PUT /api/brands/{brand} | BrandPolicy, admin-only writes |
| GET /api/ops/events | Authenticated server-sent invalidations with conversation ID and revision |
| POST /api/webhooks/{token} | Signal only → 202, schedule authenticated TMS refresh |
| GET /health | Readiness for database and worker, no credentials |

The evaluation start route reads the requested AWB using the supplied key. Later turns resolve the encrypted key reference from the conversation. Both chat channels call the same handler. Unknown resources return 404, malformed requests 400, unauthorized requests 401 or 403, stale revisions 409 and unavailable dependencies 503. Error bodies expose only stable codes.

## Metrics and verification

Use distinct operational conversations within the selected cohort. Contacted counts opening messages, replied counts customer responses, resolved counts verified terminal outcomes, rescued percentage divides verified corrective actions by contacted, and median resolution time measures opening to verified outcome. Show zero-denominator rates as unavailable. Track delivery and return separately when supported. Model cost per rescue divides total cohort model spend in INR by verified rescues.

1. Approve discovery and architecture. Freeze shared schemas and database migrations.
2. Build TMS, conversation, safety and web modules in parallel. Verify each against shared contracts.
3. Integrate Fastify and run an English unreachable case against the sandbox. Check timeline and write evidence.
4. Run multilingual and hostile tests, concurrent confirmations, restart recovery, lost responses for every action, invalid dates and pins, reminders, STOP and takeover. Resolve high-severity findings.
5. Split the 300 samples before tuning. Report both sets, confusion cases and costs. Deploy with persistent Postgres, verify live hooks and document the walkthrough.
6. Add bonuses only after mandatory checks. Obtain approval before paid voice services.

**Open verification items.** Confirm exact status and timeline values for return reconciliation, webhook payload shape and callback reachability, model credentials and pricing, and hosting access. The observed shape document records types only. No deployment or test result is claimed by this proposal.
