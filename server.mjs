import {session,login,logout,add} from './accounts.mjs'
import http from 'node:http'
import {readFileSync} from 'node:fs'
import {page} from './tms.mjs'
import {key,EVAL_ENABLED,PORT,all,load,start,serial,log,save,respond,resolveCase,sync,unseal} from './workflow.mjs'
const html=()=>readFileSync('public/index.html')

http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Type','application/json; charset=utf-8')
 const send=(data,status=200)=>{res.statusCode=status;res.end(JSON.stringify(data))}
 try{
 const path=req.url.split('?')[0]
 if(req.method==='GET' && /^\/(index|login|dashboard|conversation|staff)\.(js|css)$/.test(path)){
 res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript')
 return res.end(readFileSync('public'+path))
 }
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
  if(path==='/api/ops'){
 const cases=all().filter(s=>!s.evalMode)
 if(req.url.endsWith('?summary=1'))return send(cases.map(({id,event:e,status,created,resolved,history})=>({
 id,status,created,resolved,contacted:history.length>0,replied:history.some(m=>m.role==='customer'),
 event:{awb:e.awb,brand:e.brand,reason_code:e.reason_code,address:{city:e.address?.city},language:e.customer?.preferred_language}
 })))
 return send(cases)
 }
 if(/^\/api\/ops\/[a-f0-9-]+$/.test(path)){
 const s=load(path.split('/').pop())
 return s&&!s.evalMode?send(s):send({},404)
 }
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




