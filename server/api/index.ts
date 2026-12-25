import type { FastifyInstance, FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import type { Pool } from 'pg'
import { z } from 'zod'
import { BrandPolicySchema, EvalReplySchema, EvalStartSchema, EvalTurnSchema, LoginSchema,
 QueueSchema, ReplySchema, RevisionSchema, StateSchema, TurnSchema,
 type Reply, type State, type Turn } from '../../packages/shared/index.ts'
import { createUser, hash, identify, login, NewUser } from './auth.ts'
import { detail, queue } from './queries.ts'
export { createUser } from './auth.ts'

export interface Service {
 pool:Pool
 tenant:string
 decrypt<T>(value:Buffer):T
 chatToken(id:string):string
 start(awb:string,key:string):Promise<{conversation_id:string,messages:{text:string}[]}>
 turn(id:string,input:Turn):Promise<Reply>
 sync():Promise<void>
 takeover(id:string,revision:number,operator:string,release:boolean):Promise<{state:State,revision:number}>
 operator(id:string,input:Turn,operator:string):Promise<Reply>
}
const idOf=(req:FastifyRequest)=>z.object({id:z.uuid()}).parse(req.params).id
const tokenOf=(req:FastifyRequest)=>z.object({token:z.string().min(1).max(256)}).parse(req.params).token
const brandOf=(req:FastifyRequest)=>z.object({brand:z.string().trim().min(1).max(200)}).parse(req.params).brand
const empty=z.strictObject({})
const revisionResult=RevisionSchema.extend({state:StateSchema})
const fail=(statusCode:number)=>{throw Object.assign(new Error('Request failed'),{statusCode})}

export async function registerApi(app:FastifyInstance,service:Service){
 const {pool,tenant}=service
 await app.register(cookie)
 app.setErrorHandler((err,req,res)=>{
  const status=err instanceof z.ZodError?400:(err as {statusCode?:number}).statusCode??503
  res.code(status>=400&&status<500?status:503).send({error:status===400?'invalid_request':'request_failed'})
 })
 app.addHook('onRequest',async(req,res)=>{
  res.header('Cache-Control','no-store').header('Referrer-Policy','no-referrer')
  if(req.method!=='GET'&&req.headers.origin){
   const expected=process.env.PUBLIC_URL??req.protocol+'://'+req.headers.host
   if(req.headers.origin!==expected.replace(/\/$/,''))fail(403)
  }
 })
 const staff=async(req:FastifyRequest,admin=false)=>{
  const user=await identify(pool,tenant,req.cookies.desk)
  if(!user)return fail(401)
  if(admin&&user.role!=='admin')return fail(403)
  return user
 }
 const conversation=async(req:FastifyRequest,mode:'ops'|'eval',chat=false)=>{
  const query=chat?'chat_token_hash':'id'
  const value=chat?hash(tokenOf(req)):idOf(req)
  const {rows:[row]}=await pool.query(
   'SELECT id,state FROM conversations WHERE '+query+'=$1 AND mode=$2 AND ($2=\'eval\' OR tenant=$3)',
   [value,mode,tenant])
  if(!row)return fail(404)
  return {id:z.uuid().parse(row.id),state:StateSchema.parse(row.state)}
 }
 app.get('/health',async()=>{
  await pool.query('SELECT 1')
  return {ok:true}
 })
 for(const role of ['admin','operator'] as const){
 app.post('/api/login/'+role,async(req,res)=>{
  const {name,password}=LoginSchema.parse(req.body)
  if(name.length>50||password.length>256)return fail(400)
  const result=await login(pool,tenant,name,password,role)
  if(!result)return fail(401)
  res.setCookie('desk',result.token,{httpOnly:true,path:'/',sameSite:'strict',secure:process.env.COOKIE_SECURE==='true',maxAge:28800})
  return result.user
 })
 }
 app.get('/api/me',req=>staff(req))
 app.post('/api/logout',async(req,res)=>{
  empty.parse(req.body??{})
  if(req.cookies.desk)await pool.query('DELETE FROM sessions WHERE token_hash=$1',[hash(req.cookies.desk)])
  res.clearCookie('desk',{path:'/'})
  return {ok:true}
 })
 app.post('/api/register',async req=>{
  const {name,password}=NewUser.parse(req.body)
  if(!await createUser(pool,tenant,name,password,'operator',false))return fail(409)
  return {ok:true}
 })
 app.get('/api/registrations',async req=>{
  await staff(req,true)
  const {rows}=await pool.query("SELECT username FROM staff WHERE tenant=$1 AND NOT approved ORDER BY username",[tenant])
  return rows.map(row=>row.username)
 })
 app.post('/api/registrations',async req=>{
  await staff(req,true)
  const {name,approve}=NewUser.pick({name:true}).extend({approve:z.boolean()}).parse(req.body)
  const sql=approve?'UPDATE staff SET approved=true':'DELETE FROM staff'
  const result=await pool.query(sql+" WHERE tenant=$1 AND username=$2 AND NOT approved AND role='operator'",[tenant,name])
  if(!result.rowCount)return fail(404)
  return {ok:true}
 })
 app.post('/api/users',async req=>{
  await staff(req,true)
  const {name,password}=NewUser.parse(req.body)
  if(!await createUser(pool,tenant,name,password,'operator'))return fail(409)
  return {ok:true}
 })
 if(process.env.ENABLE_EVAL_HOOKS==='true'){
  app.post('/api/eval/conversations',async req=>{
   const {awb,tms_api_key}=EvalStartSchema.parse(req.body)
   return EvalReplySchema.parse(await service.start(awb,tms_api_key))
  })
  app.post('/api/eval/conversations/:id/messages',async req=>{
   const input=EvalTurnSchema.parse(req.body)
   const {id}=await conversation(req,'eval')
   return ReplySchema.parse(await service.turn(id,input))
  })
 }
 app.get('/api/chat/:token',async req=>{
  const {id}=await conversation(req,'ops',true)
  return detail(service,id,false)
 })
 app.post('/api/chat/:token/messages',async req=>{
  const {id}=await conversation(req,'ops',true)
  return ReplySchema.parse(await service.turn(id,TurnSchema.parse(req.body)))
 })
 app.get('/api/ops',async req=>{
  await staff(req)
  return queue(service,QueueSchema.parse(req.query))
 })
 app.get('/api/ops/:id',async req=>{
  await staff(req)
  const result=await detail(service,idOf(req),true)
  if(!result)return fail(404)
  return result
 })
 for(const operation of ['takeover','release']){
  app.post('/api/ops/:id/'+operation,async req=>{
   const user=await staff(req)
   const {id}=await conversation(req,'ops')
   const {revision}=RevisionSchema.parse(req.body)
   return revisionResult.parse(await service.takeover(id,revision,user.name,operation==='release'))
  })
 }
 app.post('/api/ops/:id/messages',async req=>{
  const user=await staff(req)
  const {id,state}=await conversation(req,'ops')
  if(state!=='HUMAN')return fail(409)
  return ReplySchema.parse(await service.operator(id,TurnSchema.parse(req.body),user.name))
 })
 app.post('/api/sync',async req=>{
  await staff(req)
  empty.parse(req.body??{})
  await service.sync()
  return {ok:true}
 })
 app.get('/api/brands/:brand',async req=>{
  await staff(req)
  const {rows:[row]}=await pool.query('SELECT policy FROM brands WHERE tenant=$1 AND brand=$2',[tenant,brandOf(req)])
  if(!row)return fail(404)
  return BrandPolicySchema.parse(row.policy)
 })
 app.put('/api/brands/:brand',async req=>{
  await staff(req,true)
  const policy=BrandPolicySchema.parse(req.body)
  await pool.query('INSERT INTO brands(tenant,brand,policy) VALUES($1,$2,$3) ON CONFLICT(tenant,brand) DO UPDATE SET policy=EXCLUDED.policy,revision=brands.revision+1',[tenant,brandOf(req),policy])
  return policy
 })
 app.post('/api/webhooks/:token',async(req,res)=>{
  const secret=process.env.WEBHOOK_TOKEN
  if(!secret||hash(tokenOf(req))!==hash(secret))return fail(404)
  void service.sync().catch(()=>{})
  return res.code(202).send({ok:true})
 })
 app.get('/api/ops/events',async(req,res)=>{
  await staff(req)
  const initial=await pool.query('SELECT coalesce(max(sequence),0) AS sequence FROM timeline')
  res.hijack()
  res.raw.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','X-Accel-Buffering':'no'})
  let last=initial.rows[0].sequence,running=false
  res.raw.write(': connected\n\n')
  const timer=setInterval(async()=>{
   if(running)return
   running=true
   try{
    await staff(req)
    const {rows}=await pool.query(
     "SELECT t.sequence,t.conversation_id AS id,c.revision FROM timeline t JOIN conversations c ON c.id=t.conversation_id WHERE c.tenant=$1 AND c.mode='ops' AND t.sequence>$2 ORDER BY t.sequence LIMIT 100",
     [tenant,last])
    for(const row of rows){
     last=row.sequence
     res.raw.write('data: '+JSON.stringify({id:row.id,revision:row.revision})+'\n\n')
    }
    if(!rows.length)res.raw.write(': heartbeat\n\n')
   }catch{res.raw.end()}finally{running=false}
  },4000)
  res.raw.on('close',()=>clearInterval(timer))
 })
}
