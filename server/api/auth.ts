import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Pool } from 'pg'
import { z } from 'zod'

const derive = promisify(scrypt)
export const hash = (token: string) => createHash('sha256').update(token).digest('hex')
export const User = z.object({name:z.string(), role:z.enum(['admin','operator'])})
export const NewUser = z.strictObject({
 name:z.string().regex(/^[a-zA-Z0-9._-]{2,50}$/),
 password:z.string().min(12).max(256)
})
export async function createUser(pool:Pool,tenant:string,name:string,password:string,role:'admin'|'operator',approved=true){
 const valid=NewUser.parse({name,password})
 const salt=randomBytes(16).toString('hex')
 const digest=await derive(valid.password,salt,64) as Buffer
 const result=await pool.query(
  'INSERT INTO staff(username,tenant,password_hash,role,approved) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
  [name,tenant,salt+':'+digest.toString('hex'),role,approved])
 return result.rowCount===1
}
export async function login(pool:Pool,tenant:string,name:string,password:string,role?:z.infer<typeof User>["role"]){
 const {rows}=await pool.query('SELECT username AS name,role,password_hash FROM staff WHERE tenant=$1 AND username=$2 AND approved',[tenant,name])
 const user=rows[0]
 const [salt,stored]=(user?.password_hash??'missing').split(':')
 const digest=await derive(password,salt,64) as Buffer
 if((role&&user?.role!==role)||!stored||!/^([a-f0-9]{128})$/.test(stored)||!timingSafeEqual(digest,Buffer.from(stored,'hex')))return
 const token=randomBytes(32).toString('hex')
 await pool.query("INSERT INTO sessions(token_hash,username,expires_at) VALUES($1,$2,now()+interval '8 hours')",[hash(token),name])
 return {token,user:User.parse(user)}
}
export async function identify(pool:Pool,tenant:string,token:string|undefined){
 if(!token)return
 const {rows}=await pool.query(
  'SELECT username AS name,role FROM staff JOIN sessions USING(username) WHERE token_hash=$1 AND tenant=$2 AND approved AND expires_at>now()',
  [hash(token),tenant])
 return rows[0]&&User.parse(rows[0])
}
