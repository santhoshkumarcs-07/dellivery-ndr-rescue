import Fastify from 'fastify'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import type {Pool} from 'pg'
import {it,expect,vi} from 'vitest'
import {registerApi,createUser,type Service} from './index.ts'
import {hash} from './auth.ts'

it('isolates evaluation and staff access, waits for a reply and gates takeover',async()=>{
 const db=new PGlite()
 const app=Fastify()
 const tenant='desk'
 const id='12345678-1234-4234-9234-123456789abc'
 const evalId='12345678-1234-4234-9234-123456789abd'
 const pool=db as unknown as Pool
 const turn=vi.fn(async()=>({messages:[{text:'Confirmed'}]}))
 const service:Service={
  pool,tenant,turn,chatToken:()=> 'private',decrypt:<T>(value:Buffer)=>JSON.parse(value.toString()) as T,
  start:async()=>({conversation_id:evalId,messages:[{text:'Hello'}]}),
  sync:async()=>{},takeover:async()=>({state:'HUMAN',revision:1}),operator:async()=>({messages:[]})
 }
 try{
  await db.exec(readFileSync('db/schema.sql','utf8'))
  await db.exec(`
   INSERT INTO credentials(tenant,encrypted_key,nonce,auth_tag) VALUES('desk','','','');
   INSERT INTO shipments(tenant,awb) VALUES('desk','a');
   INSERT INTO ndr_events(tenant,ndr_id,awb,event,attempted_at) VALUES('desk','n','a','',now());
   INSERT INTO conversations(id,tenant,ndr_id,awb,key_ref,mode,context,state,chat_token_hash)
   SELECT '${id}','desk','n','a',key_ref,'ops','','AWAITING_REPLY','${hash('private')}' FROM credentials;
   INSERT INTO conversations(id,tenant,ndr_id,awb,key_ref,mode,context,state)
   SELECT '${evalId}','desk','n','a',key_ref,'eval','','AWAITING_REPLY' FROM credentials;
  `)
  await createUser(pool,tenant,'admin','test-password-123','admin')
  vi.stubEnv('ENABLE_EVAL_HOOKS','true')
  await registerApi(app,service)
  const post=(url:string,payload:object,cookie='')=>app.inject({method:'POST',url,payload,headers:{cookie}})
  expect((await app.inject('/api/ops')).statusCode).toBe(401)
  const login=await post('/api/login/admin',{name:'admin',password:'test-password-123'})
  expect(login.statusCode).toBe(200)
  expect((await post('/api/login/operator',{name:'admin',password:'test-password-123'})).statusCode).toBe(401)
  const cookie=login.cookies[0].name+'='+login.cookies[0].value
  const credentials={name:'new-user',password:'long-password-123'}
  expect((await post('/api/register',credentials)).statusCode).toBe(200)
  expect((await post('/api/login/operator',credentials)).statusCode).toBe(401)
  expect((await post('/api/registrations',{name:credentials.name,approve:true})).statusCode).toBe(401)
  expect((await post('/api/registrations',{name:credentials.name,approve:true},cookie)).statusCode).toBe(200)
  expect((await post('/api/login/operator',credentials)).json()).toEqual({role:'operator',name:credentials.name})
  expect((await post('/api/login/admin',credentials)).statusCode).toBe(401)
  const path='/api/eval/conversations'
  expect((await post(path,{awb:'a',tms_api_key:'test'})).json()).toEqual({conversation_id:evalId,messages:[{text:'Hello'}]})
  expect((await post(path+'/'+id+'/messages',{text:'yes'})).statusCode).toBe(404)
  expect((await post(path+'/'+evalId+'/messages',{text:'yes'})).json()).toEqual({messages:[{text:'Confirmed'}]})
  expect((await post('/api/chat/private/messages',{text:'yes'})).statusCode).toBe(200)
  expect((await post('/api/ops/'+id+'/messages',{text:'hello'},cookie)).statusCode).toBe(409)
  expect((await post('/api/ops/'+id+'/takeover',{revision:0},cookie)).json()).toEqual({state:'HUMAN',revision:1})
  expect((await post('/api/logout',{},cookie)).statusCode).toBe(200)
  expect((await app.inject({url:'/api/me',headers:{cookie}})).statusCode).toBe(401)
 }finally{vi.unstubAllEnvs();await app.close();await db.close()}
},20000)
