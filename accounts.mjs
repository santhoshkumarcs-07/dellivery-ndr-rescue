import {scryptSync,randomBytes,timingSafeEqual} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
const db=new DatabaseSync(process.env.DB_PATH||'rescue.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,digest BLOB); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT,expires INTEGER)')
const random=()=>randomBytes(32).toString('hex')
const derive=(password,salt)=>scryptSync(password,salt,64)
export function add(name,password){
 if(!/^[a-zA-Z0-9._-]{2,50}$/.test(name)||typeof password!=='string'||password.length<12)return false
 const salt=random()
 return !!db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?)').run(name,salt,derive(password,salt)).changes
}
export function login(name,password){
 if(typeof name!=='string'||typeof password!=='string')return
 const user=db.prepare('SELECT * FROM users WHERE name=?').get(name)
 const digest=derive(password,user?.salt||random())
 if(!user||!timingSafeEqual(user.digest,digest))return
 const token=random()
 db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now())
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,name,Date.now()+28800000)
 return token
}
export function session(cookie=''){
 const token=cookie.match(/(?:^|; )desk=([a-f0-9]{64})/)?.[1]
 if(!token)return {}
 const user=db.prepare('SELECT name FROM sessions WHERE token=? AND expires>?').get(token,Date.now())
 return {token,name:user?.name}
}
export function logout(token){
 if(token)db.prepare('DELETE FROM sessions WHERE token=?').run(token)
}
if(process.argv[1]?.endsWith('accounts.mjs')){
 const name=process.argv[2]
 const password=randomBytes(18).toString('base64url')
 if(!add(name,password))throw Error('Invalid or existing username')
 console.log('Temporary account password',password)
}
