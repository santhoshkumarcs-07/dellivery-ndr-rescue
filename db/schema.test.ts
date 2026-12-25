import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {it,expect} from 'vitest'
it('applies the migration twice and prevents competing writers',async()=>{
 const db=new PGlite()
 try{
  const sql=readFileSync('db/schema.sql','utf8')
  await db.exec(sql)
  await db.exec(sql)
  await db.exec(`
   INSERT INTO credentials(tenant,encrypted_key,nonce,auth_tag) VALUES('t','','','');
   INSERT INTO shipments(tenant,awb) VALUES('t','a');
   INSERT INTO ndr_events(tenant,ndr_id,awb,event,attempted_at) VALUES('t','n','a','',now());
   INSERT INTO conversations(tenant,ndr_id,awb,key_ref,mode,context,state)
   SELECT 't','n','a',key_ref,'eval','','WRITING' FROM credentials CROSS JOIN generate_series(1,2);
  `)
  const write="INSERT INTO outbox(conversation_id,tenant,awb,decision_revision,action) SELECT id,tenant,awb,1,'' FROM conversations ORDER BY id LIMIT 1 OFFSET "
  await db.exec(write+'0')
  await expect(db.exec(write+'1')).rejects.toMatchObject({code:'23505'})
  await db.exec("UPDATE outbox SET status='verified'")
  await db.exec(write+'1')
 }finally{await db.close()}
},20000)
