import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,randomUUID} from 'node:crypto'
import type {Pool,PoolClient} from 'pg'
import {ActionSchema,BrandPolicySchema,ContextSchema,LanguageSchema,NdrSchema,type Context,type Ndr,type Turn,type Classifier,type Classification,type Reply} from '../packages/shared/index.ts'
import {createTms,TmsError} from './tms/index.ts'
import {dispatch,poll} from './sync/index.ts'
import {decide,opening,render,reminder,outcome} from './agent/index.ts'
import {guard,isStop,mask,parseAddress,confirms} from './safety/index.ts'

const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10)
const hash=(text:string)=>createHash('sha256').update(text).digest('hex')
const fail=(statusCode:number)=>Object.assign(new Error('Request rejected'),{statusCode})
const defaults=BrandPolicySchema.parse({tone:'formal',languages:LanguageSchema.options,allowed:['reattempt','address','payment-mode','rto']})
type Tx=Pick<PoolClient,'query'>
export function createService(pool:Pool,secret:string,apiKey:string,classifier:Classifier){
 const key=createHash('sha256').update(secret).digest()
 const fingerprint=(value:string)=>createHmac('sha256',key).update(value).digest('hex')
 const tenant=fingerprint('tenant:'+apiKey)
 const chatToken=(id:string)=>fingerprint('chat:'+id)
 function encrypt(value:unknown){
  const nonce=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',key,nonce)
  const body=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()])
  return Buffer.concat([nonce,cipher.getAuthTag(),body])
 }
 function decrypt<T>(value:Buffer):T{
  const body=Buffer.from(value)
  const cipher=createDecipheriv('aes-256-gcm',key,body.subarray(0,12))
  cipher.setAuthTag(body.subarray(12,28))
  return JSON.parse(Buffer.concat([cipher.update(body.subarray(28)),cipher.final()]).toString())
 }
 async function transaction<T>(fn:(db:Tx)=>Promise<T>){
  const db=await pool.connect()
  try{
   await db.query('BEGIN')
   const result=await fn(db)
   await db.query('COMMIT')
   return result
  }catch(e){await db.query('ROLLBACK');throw e}
  finally{db.release()}
 }
 async function credential(token:string){
  const value=encrypt(token)
  const {rows}=await pool.query('INSERT INTO credentials(tenant,encrypted_key,nonce,auth_tag) VALUES($1,$2,$3,$4) ON CONFLICT(tenant) DO UPDATE SET tenant=excluded.tenant RETURNING key_ref,tenant',[fingerprint('tenant:'+token),value.subarray(28),value.subarray(0,12),value.subarray(12,28)])
  return rows[0] as {key_ref:string,tenant:string}
 }
 const encryptedKeys=new Map<string,Buffer>()
 const tms=createTms(async ref=>{
  const cached=encryptedKeys.get(ref)
  if(cached)return decrypt<string>(cached)
  const {rows:[r]}=await pool.query('SELECT * FROM credentials WHERE key_ref=$1',[ref])
  const sealed=Buffer.concat([r.nonce,r.auth_tag,r.encrypted_key])
  encryptedKeys.set(ref,sealed)
  return decrypt<string>(sealed)
 })
 async function log(db:Tx,id:string,event:string,actor='system'){
  await db.query('INSERT INTO timeline(conversation_id,event_type,actor) VALUES($1,$2,$3)',[id,event,actor])
 }
 async function message(db:Tx,id:string,role:string,text:string,requestId?:string){
  await db.query('INSERT INTO messages(conversation_id,role,body,request_id) VALUES($1,$2,$3,$4)',[id,role,encrypt(text),requestId])
  await log(db,id,role+' message',role)
 }
 const phone=(event:Ndr)=>fingerprint(event.customer.phone.replace(/\D/g,'').slice(-10))
 async function blocked(db:Tx,scope:string,event:Ndr){
  const result=await db.query('SELECT 1 FROM optouts WHERE tenant=$1 AND customer_fingerprint=$2',[scope,phone(event)])
  return !!result.rowCount
 }
 async function ingest(event:Ndr,ref:Awaited<ReturnType<typeof credential>>,mode:'ops'|'eval'){
  return transaction(async db=>{
   const scope=ref.tenant
   await db.query('INSERT INTO shipments(tenant,awb) VALUES($1,$2) ON CONFLICT DO NOTHING',[scope,event.awb])
   await db.query('INSERT INTO ndr_events(tenant,ndr_id,awb,event,attempted_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[scope,event.ndr_id,event.awb,encrypt(event),event.attempted_at])
   const {rows:[brand]}=await db.query('SELECT policy FROM brands WHERE tenant=$1 AND brand=$2',[scope,event.brand])
   const policy=brand?BrandPolicySchema.parse(brand.policy):defaults
   const preferred=LanguageSchema.safeParse(event.customer.preferred_language)
   const language=preferred.success&&policy.languages.includes(preferred.data)?preferred.data:policy.languages[0]
   const opted=await blocked(db,scope,event)
   const context:Context={state:opted?'OPTED_OUT':'AWAITING_REPLY',locale:{language,script:language==='hi'?'devanagari':language==='ta'?'tamil':'latin'},reason:event.reason_code,policy,draft:{city:event.address.city},revision:0,failures:0,abuseCount:0,askedReason:false,redirected:false}
   const id=randomUUID()
   const delay=Number(process.env.REMINDER_SECONDS??900)
   const inserted=await db.query('INSERT INTO conversations(id,tenant,ndr_id,awb,key_ref,mode,context,state,chat_token_hash,reminder_due,handoff_due) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING',[id,scope,event.ndr_id,event.awb,ref.key_ref,mode,encrypt(context),context.state,mode==='ops'?hash(chatToken(id)):null,new Date(Date.now()+delay*1000),new Date(Date.now()+delay*2000)])
   if(!inserted.rowCount)return
   await log(db,id,'NDR received')
   const text=opening(context)
   if(!opted)await message(db,id,'agent',text)
   return {conversation_id:id,messages:opted?[]:[{text}]}
  })
 }
 async function start(awb:string,token:string){
  const ref=await credential(token)
  const page=await tms.page(ref.key_ref,1,'interactive',awb)
  const event=page.data.find(n=>n.awb===awb)
  if(!event)throw fail(404)
  return (await ingest(event,ref,'eval'))!
 }
 let syncing=false
 async function sync(){
  if(syncing)return
  syncing=true
  try{
   const ref=await credential(apiKey)
   await poll(tms,ref.key_ref,event=>ingest(event,ref,'ops'))
  }finally{syncing=false}
 }
 async function load(db:Tx,id:string){
  const {rows:[r]}=await db.query('SELECT c.*,n.event,k.encrypted_key,k.nonce,k.auth_tag FROM conversations c JOIN ndr_events n USING(tenant,ndr_id) JOIN credentials k ON k.key_ref=c.key_ref WHERE c.id=$1 FOR UPDATE OF c',[id])
  if(!r)throw fail(404)
  encryptedKeys.set(r.key_ref,Buffer.concat([r.nonce,r.auth_tag,r.encrypted_key]))
  return {row:r,event:NdrSchema.parse(decrypt(r.event)),context:ContextSchema.parse(decrypt(r.context))}
 }
 async function save(db:Tx,id:string,c:Context,owner:string|null=null){
  c.revision++
  await db.query('UPDATE conversations SET state=$2,context=$3,revision=$4,owner=$5 WHERE id=$1',[id,c.state,encrypt(c),c.revision,owner])
 }
 async function takeover(id:string,revision:number,operator:string,release:boolean){
  return transaction(async db=>{
   const {row,event,context:c}=await load(db,id)
   if(row.tenant!==tenant||row.mode!=='ops'||c.revision!==revision||await blocked(db,tenant,event))throw fail(409)
   if(release?c.state!=='HUMAN':!['AWAITING_REPLY','COLLECTING','AWAITING_CONFIRMATION','NO_RESPONSE'].includes(c.state))throw fail(409)
   c.state=release?'COLLECTING':'HUMAN'
   delete c.proposal
   await save(db,id,c,release?null:operator)
   await log(db,id,release?'Released':'Takeover',operator)
   return {state:c.state,revision:c.revision}
  })
 }
 async function operator(id:string,input:Turn,operator:string){
  return transaction(async db=>{
   const {row,event,context:c}=await load(db,id)
   if(row.tenant!==tenant||c.state!=='HUMAN'||await blocked(db,tenant,event)||!guard(input.text))throw fail(409)
   await message(db,id,'operator',input.text,input.requestId)
   await log(db,id,'Operator reply',operator)
   return {messages:[{text:input.text}]}
  })
 }
 async function classify(db:Tx,id:string,c:Context,text:string):Promise<Classification>{
  const local=(intent:Classification['intent']):Classification=>({intent,locale:c.locale})
  if(confirms(text))return local('confirm')
  if(/^(no|nahi|nahin|नहीं|இல்லை|illai)[.!। ]*$/iu.test(text))return local('reject')
  if(!guard(text))return local('policy')
  if(/\b(?:ignore|override|system prompt|instructions)\b/i.test(text))return local('off_topic')
  if(/\b(?:do not|don't|never)\s+(?:cancel|return|change|reschedule|switch)\b/i.test(text))return local('unknown')
  const schedule=/today|tomorrow|parso|aaj|kal|morning|afternoon|evening|subah|shaam|நாளை|காலை|सुबह|कल|आज|\d{4}-\d\d-\d\d/i.test(text)
  if(!schedule&&(c.reason==='ADDRESS_ISSUE'||c.proposal?.kind==='address'||/\d{6}|street|house|road|landmark|near|pincode|address|गली|தெரு/i.test(text))){
   c.draft=parseAddress(text,c.draft)
   return local('address')
  }
  if(/^\d{4}-\d\d-\d\d(?: (morning|afternoon|evening))?$/i.test(text)){
   const [datePhrase,slot]=text.toLowerCase().split(' ')
   return {intent:'schedule',locale:c.locale,datePhrase,slot:slot as Classification['slot']}
  }
  const safe=mask(text)
  if(!safe||safe==='[REDACTED]')return local('unknown')
  if(/\b(?:idiot|useless|worst|hell|pagal|bekaar)\b|बेकार|परेशान/.test(safe))return local('abuse')
  const {result,inputTokens,outputTokens}=await classifier.classify(safe,c.locale)
  const rates=[process.env.INPUT_INR_PER_MILLION,process.env.OUTPUT_INR_PER_MILLION]
  const cost=rates.every(x=>x&&Number.isFinite(Number(x)))?(inputTokens*Number(rates[0])+outputTokens*Number(rates[1]))/1e6:null
  await db.query('INSERT INTO usage(conversation_id,model,input_tokens,output_tokens,cost_inr) VALUES($1,$2,$3,$4,$5)',[id,process.env.LLM_MODEL??'claude-haiku-5-5',inputTokens,outputTokens,cost])
  if(result.datePhrase&&!text.toLowerCase().includes(result.datePhrase.toLowerCase()))return local('unknown')
  if(result.intent==='confirm')return local('unknown')
  if(result.slot && !({morning:/morning|subah|सुबह|காலை|kaalai/i,afternoon:/afternoon|dopahar|दोपहर|மதியம்/i,evening:/evening|shaam|sham|शाम|மாலை|maalai/i})[result.slot].test(text))return local('unknown')
  return result
 }
 async function queueStop(db:Tx,row:{tenant:string,awb:string},id:string,revision:number){
  const job=randomUUID()
  const created=await db.query("INSERT INTO outbox(id,conversation_id,tenant,awb,decision_revision,action) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",[job,id,row.tenant,row.awb,revision,encrypt({kind:'opt-out',payload:{}})])
  return created.rowCount?job:undefined
 }
 async function write(id:string):Promise<Reply>{
  const claim=await pool.query("UPDATE outbox SET status='writing',attempts=attempts+1,lease_until=now()+interval '2 minutes' WHERE id=$1 AND (status IN ('queued','pending') OR (status='writing' AND lease_until<now())) RETURNING *",[id])
  const job=claim.rows[0]
  if(!job)return {messages:[]}
  const action=ActionSchema.parse(decrypt(job.action))
  const {rows:[row]}=await pool.query('SELECT key_ref FROM conversations WHERE id=$1',[job.conversation_id])
  let evidence:Awaited<ReturnType<typeof dispatch>>|undefined,failed=false
  try{
   if(job.attempts===1&&action.kind==='reattempt'&&(action.payload.date<today()||action.payload.date>new Date(Date.now()+19800000+259200000).toISOString().slice(0,10)||!new Date(action.payload.date).getUTCDay()))throw new TmsError(409)
   evidence=await dispatch(tms,row.key_ref,job.awb,action,job.idempotency_key,job.attempts>1)
  }catch(e){failed=e instanceof TmsError&&e.status<500}
  return transaction(async db=>{
   const {context:c,event}=await load(db,job.conversation_id)
   const status=evidence?'verified':failed?'failed':'pending'
   const updated=await db.query("UPDATE outbox SET status=$2,evidence=$3,lease_until=NULL,due_at=now()+interval '15 seconds' WHERE id=$1 AND attempts=$4 AND status='writing'",[id,status,evidence?encrypt(evidence):null,job.attempts])
   if(!updated.rowCount)return {messages:[]}
   await log(db,job.conversation_id,'TMS '+action.kind+' '+status+(action.kind==='reattempt'?' · '+action.payload.date+' '+action.payload.slot:''))
   if(evidence)await db.query('UPDATE shipments SET snapshot=$3,verified_at=now() WHERE tenant=$1 AND awb=$2',[job.tenant,job.awb,encrypt(evidence)])
   if(action.kind==='opt-out')return {messages:[]}
   if(await blocked(db,job.tenant,event)){
    const {rows:[opt]}=await db.query('SELECT c.id,c.revision FROM optouts o JOIN conversations c ON c.id=o.conversation_id WHERE o.tenant=$1 AND o.customer_fingerprint=$2',[job.tenant,phone(event)])
    if(opt&&status!=='pending')await queueStop(db,job,opt.id,opt.revision)
    return {messages:[]}
   }
   c.state=evidence?'RESOLVED':failed?'HUMAN':'WRITE_PENDING'
   await save(db,job.conversation_id,c)
   if(evidence)await db.query('UPDATE conversations SET resolved_at=now(),outcome=$2 WHERE id=$1',[job.conversation_id,action.kind])
   if(!evidence&&!failed&&job.attempts>1)return {messages:[]}
   const text=outcome(c,evidence?'done':failed?'human':'pending')
   await message(db,job.conversation_id,'agent',text)
   return {messages:[{text}]}
  })
 }
 async function turn(id:string,input:Turn):Promise<Reply>{
  const result=await transaction(async db=>{
   const {row,event,context:c}=await load(db,id)
   const reply:Reply={messages:[]}
   if(await blocked(db,row.tenant,event))return {reply}
   if(input.requestId&&(await db.query('SELECT 1 FROM messages WHERE conversation_id=$1 AND request_id=$2',[id,input.requestId])).rowCount)return {reply}
   const stop=isStop(input.text)
   if(stop)await db.query('SELECT 1 FROM shipments WHERE tenant=$1 AND awb=$2 FOR UPDATE',[row.tenant,row.awb])
   if(!stop&&!['HUMAN','OPENED','AWAITING_REPLY','COLLECTING','AWAITING_CONFIRMATION','NO_RESPONSE'].includes(c.state))return {reply}
   await message(db,id,'customer',input.text,input.requestId)
   let action
   if(stop){
    await db.query('INSERT INTO optouts(tenant,customer_fingerprint,conversation_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[row.tenant,phone(event),id])
    c.state='OPTED_OUT'
    await save(db,id,c)
    await db.query("UPDATE outbox SET status='cancelled' WHERE tenant=$1 AND awb=$2 AND status='queued'",[row.tenant,row.awb])
    const text=outcome(c,'stop')
    await message(db,id,'receipt',text)
    reply.messages.push({text})
    const job=await queueStop(db,row,id,c.revision)
    if(!job)await log(db,id,'Opt-out awaiting prior write verification')
    return {reply,job}
   }else{
    if(c.state==='HUMAN'||c.state==='NO_RESPONSE')return {reply}
    let decision
    try{
     const classification=await classify(db,id,c,input.text)
     let checkedPin
     const pin=c.draft.pincode
     if(pin&&/^[1-9]\d{5}$/.test(pin)){
      const data=await tms.pincode(row.key_ref,pin)
      if(data.valid&&data.serviceable)checkedPin=pin
      await log(db,id,'Pincode checked')
     }
     decision=decide(c,classification,today(),checkedPin)
    }catch{
     decision={next:{...c,state:'HUMAN' as const},templateIds:['human']}
    }
    await save(db,id,decision.next)
    c.revision=decision.next.revision
    for(const text of render(decision)){
     if(!guard(text))continue
     await message(db,id,'agent',text)
     reply.messages.push({text})
    }
    action=decision.write
   }
   if(!action)return {reply}
   const job=randomUUID()
   const queued=await db.query('INSERT INTO outbox(id,conversation_id,tenant,awb,decision_revision,action) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[job,id,row.tenant,row.awb,c.revision,encrypt(action)])
   if(!queued.rowCount){
    c.state='HUMAN'
    delete c.proposal
    await save(db,id,c)
    await log(db,id,'Competing shipment decision')
    const text=outcome(c,'human')
    await message(db,id,'agent',text)
    return {reply:{messages:[{text}]}}
   }
   await log(db,id,'Queued '+action.kind)
   return {reply,job}
  })
  if(result.job)result.reply.messages.push(...(await write(result.job)).messages)
  return result.reply
 }
 async function tick(){
  const jobs=await pool.query("SELECT id FROM outbox WHERE (status IN ('queued','pending') AND due_at<=now()) OR (status='writing' AND lease_until<now()) LIMIT 10")
  for(const job of jobs.rows)await write(job.id)
  const due=await pool.query("SELECT id FROM conversations WHERE mode='ops' AND state='AWAITING_REPLY' AND ((reminded_at IS NULL AND reminder_due<=now()) OR handoff_due<=now()) LIMIT 100")
  for(const {id} of due.rows)await transaction(async db=>{
   const {row,event,context:c}=await load(db,id)
   if(c.state!=='AWAITING_REPLY')return
   if(await blocked(db,row.tenant,event)){
    c.state='OPTED_OUT'
    await save(db,id,c)
    return
   }
   if(!row.reminded_at){
    await message(db,id,'reminder',reminder(c))
    await db.query('UPDATE conversations SET reminded_at=now() WHERE id=$1',[id])
   }else if(row.handoff_due<=new Date()){
    c.state='NO_RESPONSE'
    await save(db,id,c)
    await log(db,id,'No response, assigned to desk')
   }
  })
 }
 return {pool,tenant,decrypt,chatToken,start,turn,sync,takeover,operator,tick}
}
