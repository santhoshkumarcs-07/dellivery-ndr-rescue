import {session,login,logout,add} from './accounts.mjs'
import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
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
const html=()=>readFileSync('public/index.html')

http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Type','application/json; charset=utf-8')
 const send=(data,status=200)=>{res.statusCode=status;res.end(JSON.stringify(data))}
 try{
 const path=req.url.split('?')[0]
 const evaluation=path.startsWith('/api/eval/conversations')
 const customer=/^\/(api\/)?chat\/[a-f0-9-]+$/.test(path)
 if(evaluation && EVAL_ENABLED!=='true')return send({},404)
 const user=session(req.headers.cookie)
 if(!evaluation&&!customer){
 if(req.method==='POST'&&req.headers['content-type']?.split(';')[0]!=='application/json')return send({},415)
 if(!user.name&&path!=='/api/login'&&path!=='/')return send({},401)
 if(path==='/'&&!user.name){
 res.setHeader('Content-Type','text/html; charset=utf-8')
 return res.end(readFileSync('public/login.html'))
 }
 if(path==='/api/me'&&user.name)return send({name:user.name,admin:user.name==='admin'})
 }
 if(req.method==='GET'){
 if(path==='/'||path.startsWith('/chat/')){
 res.setHeader('Content-Type','text/html; charset=utf-8')
 return res.end(html())
 }
 if(path==='/api/ops')return send(all().filter(s=>!s.evalMode))
 if(customer){
 const s=load(path.split('/').pop())
 if(!s||s.evalMode)return send({},404)
 return send({id:s.id,status:s.status,history:s.history,event:{brand:s.event.brand,awb:s.event.awb}})
 }
 }
 if(req.method!=='POST')return send({},404)
 let raw=''
 req.setEncoding('utf8')
 for await(const chunk of req){
 raw+=chunk
 if(raw.length>10000)return send({},413)
 }
 const body=JSON.parse(raw||'{}')
 const cookie='; Path=/; HttpOnly; SameSite=Strict'+(process.env.COOKIE_SECURE==='true'?'; Secure':'')
 if(path==='/api/login'){
 const token=login(body.name,body.password)
 if(!token)return send({},401)
 res.setHeader('Set-Cookie','desk='+token+cookie+'; Max-Age=28800')
 return send({ok:true})
 }
 if(path==='/api/logout'){
 logout(user.token)
 res.setHeader('Set-Cookie','desk='+cookie+'; Max-Age=0')
 return send({ok:true})
 }
 if(path==='/api/users'){
 if(user.name!=='admin')return send({},403)
 return add(body.name,body.password)?send({ok:true}):send({},422)
 }
 if(path==='/api/sync'){await sync();return send({ok:true})}
 if(path==='/api/eval/conversations'){
 const {awb,tms_api_key}=body
 if(!awb||!tms_api_key)return send({},400)
 const {events}=await page(tms_api_key,1,awb,true)
 const event=events.find(e=>e.awb===awb)
 if(!event)return send({},404)
 const s=start(event,tms_api_key,true)
 return send({conversation_id:s.id,messages:s.history.slice(0,1).map(({text})=>({text}))})
 }
 const match=path.match(/^\/api\/(ops|chat|eval\/conversations)\/([a-f0-9-]+)(\/messages)?$/)
 if(!match||Boolean(match[3])!==evaluation)return send({},404)
 const [,channel,id]=match
 await serial(id,async()=>{
 const s=load(id)
 if(!s||s.evalMode!==evaluation)return send({},404)
 const staff=channel==='ops'
 if(staff&&body.action){log(s,'Operator · '+user.name);return await resolveCase(s,body)?send(s):send({},422)}
 if(staff&&body.takeover&&s.status==='active'){
 s.status='human'
 log(s,'Human takeover · '+user.name)
 save(s)
 return send(s)
 }
 if(typeof body.text!=='string'||!body.text.trim())return send({},400)
 const count=s.history.length
 if(staff)log(s,'Operator · '+user.name)
 await respond(s,body.text.trim(),evaluation?unseal(s.credential):key,staff)
 if(evaluation)return send({messages:s.history.slice(count).filter(m=>m.role==='agent').map(({text})=>({text}))})
 return send(staff?s:{id,status:s.status,history:s.history,event:{brand:s.event.brand,awb:s.event.awb}})
 })
 }catch{send({error:'Request could not be completed'},503)}
}).listen(Number(PORT),()=>console.log('Listening on '+PORT))



