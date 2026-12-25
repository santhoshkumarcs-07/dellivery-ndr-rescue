import Fastify from 'fastify'
import staticFiles from '@fastify/static'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {Pool} from 'pg'
import {z} from 'zod'
import {createService} from './service.ts'
import {registerApi,createUser} from './api/index.ts'
import {createClassifier} from './provider/index.ts'
import {offline} from './provider/offline.ts'
const config=z.object({
 TMS_API_KEY:z.string().min(1),DATA_SECRET:z.string().min(32),
 DATABASE_URL:z.string().optional(),PORT:z.coerce.number().int().default(3000),
 ADMIN_PASSWORD:z.string().min(12).optional(),REMINDER_SECONDS:z.coerce.number().int().positive().optional()
}).parse(process.env)
const local=process.env.LOCAL_DEMO==='true'
const app=Fastify({logger:false,bodyLimit:16384})
const migration=readFileSync('db/schema.sql','utf8')
async function database(){
 if(!local){
  const pool=new Pool({connectionString:z.string().min(1).parse(config.DATABASE_URL)})
  await pool.query(migration)
  return pool
 }
 const {PGlite}=await import('@electric-sql/pglite')
 const db=new PGlite('./.local-pg')
 await db.exec(migration)
 let pending=Promise.resolve()
 async function connect(){
  const previous=pending
  let release!:()=>void
  pending=new Promise<void>(resolve=>{release=resolve})
  await previous
  return {query:db.query.bind(db),release}
 }
 const query=async(sql:string,params?:unknown[])=>{
  const client=await connect()
  try{return await db.query(sql,params)}
  finally{client.release()}
 }
 return {connect,query,end:()=>db.close()} as unknown as Pool
}
const classifier=local&&!process.env.OPENROUTER_API_KEY?offline:createClassifier()
const pool=await database()
const service=createService(pool,config.DATA_SECRET,config.TMS_API_KEY,classifier)
if(config.ADMIN_PASSWORD)await createUser(pool,service.tenant,'admin',config.ADMIN_PASSWORD,'admin')
await registerApi(app,service)
await app.register(staticFiles,{root:resolve('dist/web'),prefix:'/assets/',wildcard:false,serve:false})
app.get('/assets/:file',async(req,res)=>{
 const {file}=z.object({file:z.string().regex(/^[\w.-]+\.(js|css)$/)}).parse(req.params)
 return res.sendFile('assets/'+file)
})
app.get('/',async(_,res)=>res.sendFile('index.html'))
app.get('/admin/login',async(_,res)=>res.sendFile('index.html'))
app.get('/operator/login',async(_,res)=>res.sendFile('index.html'))
app.get('/chat/:token',async(_,res)=>res.sendFile('index.html'))
const run=()=>service.tick().catch(()=>console.error('Worker failed'))
const sync=()=>service.sync().catch(()=>console.error('Sync failed'))
let ticking=false
const worker=setInterval(async()=>{
 if(ticking)return
 ticking=true
 try{await run()}finally{ticking=false}
},5000)
const polling=setInterval(sync,300000)
app.addHook('onClose',async()=>{clearInterval(worker);clearInterval(polling);await pool.end()})
await app.listen({host:local?'127.0.0.1':'0.0.0.0',port:config.PORT})
console.log('Rescue service listening on '+config.PORT)
void run()
void sync()
