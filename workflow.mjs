import {DatabaseSync} from 'node:sqlite'
import {randomUUID,createHash,timingSafeEqual,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {opening,turn} from './agent.mjs'
import {page,request} from './tms.mjs'

const {TMS_API_KEY:key,OPS_PASSWORD:password,EVAL_ENABLED,PORT=3000}=process.env
if(!key || !password) throw Error('Configure TMS_API_KEY and OPS_PASSWORD')
const db=new DatabaseSync(process.env.DB_PATH || 'rescue.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY, ref TEXT UNIQUE, data TEXT); CREATE TABLE IF NOT EXISTS optouts(phone TEXT PRIMARY KEY)')
const hash=value=>createHash('sha256').update(value).digest('hex')
const secret=Buffer.from(hash(process.env.DATA_SECRET||password),'hex')
function seal(value){
 const iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',secret,iv)
 const data=Buffer.concat([cipher.update(value),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64')
}
function unseal(value){
 const bytes=Buffer.from(value,'base64')
 const cipher=createDecipheriv('aes-256-gcm',secret,bytes.subarray(0,12))
 cipher.setAuthTag(bytes.subarray(12,28))
 return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString()
}
const save=s=>db.prepare('INSERT OR REPLACE INTO cases VALUES(?,?,?)').run(s.id,s.ref,JSON.stringify(s))
const load=id=>JSON.parse(db.prepare('SELECT data FROM cases WHERE id=?').get(id)?.data || 'null')
const all=()=>db.prepare('SELECT data FROM cases ORDER BY rowid DESC').all().map(r=>JSON.parse(r.data))
const phone=s=>hash(s.event.customer?.phone || s.event.awb)
const blocked=s=>db.prepare('SELECT 1 FROM optouts WHERE phone=?').get(phone(s))
const locks=new Map()
async function serial(id,fn){
 const previous=locks.get(id)||Promise.resolve()
 const job=previous.catch(()=>{}).then(fn)
 locks.set(id,job)
 try{return await job}finally{if(locks.get(id)===job)locks.delete(id)}
}
function log(s,text){s.timeline.push({text,at:Date.now()})}
function say(s,role,text){
 s.history.push({role,text,at:Date.now()})
 log(s,role+' message')
}
function start(event,token,evalMode=false){
 const ref=hash(token+':'+event.ndr_id+':'+evalMode)
 const existing=db.prepare('SELECT id FROM cases WHERE ref=?').get(ref)
 if(existing)return load(existing.id)
 const id=randomUUID()
 const s={id,ref,event,evalMode,link:'/chat/'+id,created:Date.now(),status:'active',history:[],timeline:[]}
 if(evalMode)s.credential=seal(token)
 log(s,'NDR received')
 if(blocked(s))s.status='stopped'
 else say(s,'agent',opening(event))
 save(s)
 return s
}
async function write(s,token){
 const {action,payload,reply,uid}=s.pending
 try{
 await request(token,'/v1/shipments/'+encodeURIComponent(s.event.awb)+'/'+action,payload,uid,s.evalMode)
 }catch(error){
 if(error.status>=400 && error.status<500 && action!=='opt-out'){
 delete s.pending
 s.status='human'
 log(s,'TMS rejected '+action+' ('+error.status+')')
 save(s)
 throw error
 }
 s.status=action==='opt-out'?'stopped':'error'
 log(s,'TMS confirmation pending')
 save(s)
 throw Error('Pending')
 }
 delete s.pending
 s.action=action
 s.resolved=Date.now()
 s.status=action==='opt-out'?'stopped':action==='rto'?'rto':'rescued'
 log(s,'TMS confirmed '+action+ (payload.date?' · '+payload.date+' '+payload.slot:''))
 if(reply && !blocked(s))say(s,'agent',reply)
 save(s)
}
async function respond(s,text,token,staff){
 if(!staff && /^stop[.!\s]*$/i.test(text)){
 db.prepare('INSERT OR IGNORE INTO optouts VALUES(?)').run(phone(s))
 if(s.status==='stopped'&&!s.pending)return
 say(s,'customer','STOP')
 s.status='stopped'
 if(s.pending?.action!=='opt-out')s.pending={action:'opt-out',payload:{},uid:randomUUID()}
 save(s)
 return write(s,token)
 }
 if(blocked(s))return
 if(s.pending)return write(s,token)
 if(staff && s.status!=='human')throw Error('Take over first')
 if(!['active','human'].includes(s.status))return
 say(s,staff?'human':'customer',text)
 if(s.status==='human'){save(s);return}
 let result
 try{
 result=await turn(s,text,async pin=>{
 const data=await request(token,'/v1/pincodes/'+encodeURIComponent(pin),undefined,undefined,s.evalMode)
 log(s,'Pincode checked')
 return data.valid && data.serviceable
 })
 }catch{
 s.status='human'
 log(s,'Desk review required')
 save(s)
 throw Error('Review')
 }
 if(result.action){
 s.pending={action:result.action,payload:result.payload,reply:result.text,uid:randomUUID()}
 log(s,'Requested '+result.action)
 save(s)
 return write(s,token)
 }
 if(result.status)s.status=result.status
 if(result.text && !blocked(s))say(s,'agent',result.text)
 save(s)
}
async function resolveCase(s,body){
 if(s.status!=='human'||s.pending||blocked(s)||!body.confirmed)return false
 const {action}=body
 let payload
 if(action==='reattempt'){
 const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
 const day=Date.parse(body.date)
 if(!/^\d{4}-\d\d-\d\d$/.test(body.date)||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==body.date||day<Date.parse(today)||day>Date.parse(today)+259200000||!new Date(day).getUTCDay()||!['morning','afternoon','evening'].includes(body.slot))return false
 payload={date:body.date,slot:body.slot,note:'Confirmed by operations'}
 }else if(action==='address'){
 const {line1,city,landmark,pincode}=body
 if(![line1,city,landmark].every(v=>typeof v==='string'&&v.trim())||!/^[1-9]\d{5}$/.test(pincode))return false
 const check=await request(key,'/v1/pincodes/'+pincode)
 log(s,'Pincode checked')
 save(s)
 if(!check.valid||!check.serviceable)return false
 payload={line1,city,landmark,pincode}
 }else if(action==='rto')payload={reason:'Customer confirmed return to operations'}
 else if(action==='payment-mode')payload={mode:'prepaid'}
 else return false
 s.pending={action,payload,uid:randomUUID()}
 log(s,'Operator requested '+action)
 save(s)
 await write(s,key)
 return true
}

let syncing=false
async function sync(){
 if(syncing)return
 syncing=true
 try{
 let num=1
 while(num){
 const batch=await page(key,num)
 for(const event of batch.events)start(event,key)
 num=batch.next
 }
 }finally{syncing=false}
}
const reminders={hi:'क्या आप डिलीवरी के लिए मदद चाहते हैं?',ta:'டெலிவரிக்கு உதவி வேண்டுமா?',hinglish:'Delivery ke liye help chahiye?',en:'Can we help with your delivery?'}
setInterval(()=>{
 for(const item of all()){
 if(item.evalMode || (!item.pending && item.status!=='active'))continue
 serial(item.id,async()=>{
 const s=load(item.id)
 if(s.pending)return write(s,key)
 if(s.status!=='active'||s.history.some(m=>m.role==='customer')||blocked(s))return
 const minutes=(Date.now()-s.created)/60000
 if(!s.reminded && minutes>=15){
 say(s,'agent',reminders[s.event.customer?.preferred_language]||reminders.en)
 s.reminded=true
 log(s,'Reminder sent')
 save(s)
 }else if(s.reminded && minutes>=30){
 s.status='human'
 log(s,'No reply, assigned to desk')
 save(s)
 }
 }).catch(()=>{})
 }
},60000)
if(process.env.POLL_ENABLED!=='false'){
 const poll=()=>sync().catch(()=>console.error('Feed sync failed'))
 poll()
 setInterval(poll,300000)
}
export {key,EVAL_ENABLED,PORT,all,load,start,serial,log,save,respond,resolveCase,sync,unseal}
