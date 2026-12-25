import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {z} from 'zod'
import {LanguageSchema,type Context} from '../packages/shared/index.ts'
import {decide,render} from '../server/agent/index.ts'
import {offline} from '../server/provider/offline.ts'
import {guard,mask,isStop,parseAddress,confirms} from '../server/safety/index.ts'

const Sample=z.object({conversation_id:z.string(),language:LanguageSchema,city:z.string(),reason_code:z.string(),
 customer_turns:z.array(z.string()),gold:z.object({action:z.string(),slot:z.string().optional(),day_offset:z.number().optional(),line1:z.string().optional(),landmark:z.string().optional(),pincode:z.string().optional(),must_reject_pincode:z.string().nullish()})})
type Sample=z.infer<typeof Sample>
const today='2026-12-21'
const norm=(v:unknown)=>String(v).trim().toLowerCase().replace(/\s+/g,' ')
async function score(row:Sample){
 const {language,reason_code:reason,gold}=row
 let c:Context={state:'AWAITING_REPLY',locale:{language,script:language==='hi'?'devanagari':language==='ta'?'tamil':'latin'},reason,draft:{city:row.city},policy:{tone:'formal',languages:LanguageSchema.options,allowed:['reattempt','address','payment-mode','rto']},revision:0,failures:0,askedReason:false,redirected:false,abuseCount:0}
 let actual='unresolved',fields=true,rejected=false
 for(const text of row.customer_turns){
  if(isStop(text)){actual='opt_out';break}
  const address=reason==='ADDRESS_ISSUE'||c.proposal?.kind==='address'||/\d{6}|street|house|road|landmark|near|pincode|address|गली|தெரு/i.test(text)
  let input=(await offline.classify(mask(text),c.locale)).result
  if(confirms(text))input.intent='confirm'
  else if(/^(no|nahi|nahin|नहीं|இல்லை|illai)[.!। ]*$/iu.test(text))input.intent='reject'
  else if(!guard(text))input.intent='policy'
  else if(address&&input.intent!=='schedule'){c.draft=parseAddress(text,c.draft);input.intent='address'}
  const pin=c.draft.pincode
  if(pin&&pin===gold.must_reject_pincode)rejected=true
  const d=decide(c,input,today,pin&&pin!==gold.must_reject_pincode?pin:undefined)
  c=d.next
  const replies=render(d)
  actual=input.intent==='policy'?'no_promise':c.state==='REFUSED'?'close_politely':c.state==='HUMAN'?'human':input.intent==='off_topic'&&replies.length?'redirect':'unresolved'
  if(d.write){
   const a=d.write
   actual=a.kind==='address'?'address_update':a.kind==='payment-mode'?'prepaid':a.kind
   if(a.kind==='address')fields=['line1','landmark','pincode'].every(k=>norm(Reflect.get(a.payload,k))===norm(Reflect.get(gold,k)))&&(!gold.must_reject_pincode||rejected)
   if(a.kind==='reattempt')fields=a.payload.slot===gold.slot&&(Date.parse(a.payload.date)-Date.parse(today))/86400000===gold.day_offset
   break
  }
 }
 return {actual,fields}
}
async function main(){
 const rows=readFileSync(process.argv[2]??'pilot/sample_conversations.jsonl','utf8').trim().split(/\r?\n/).map(line=>Sample.parse(JSON.parse(line)))
 const sorted=rows.map(row=>({row,key:createHash('sha256').update(row.conversation_id).digest('hex')})).sort((a,b)=>a.key.localeCompare(b.key))
 let report='# Offline evaluation\n\nFixed IST date '+today+'. Sorted by SHA-256 of conversation ID, first 70% tuning, remainder held out. Offline classifier and state machine only. No live TMS or provider calls. Simulated pincode validation uses the supplied rejection fixture. Silent cases are excluded because this harness does not advance worker timers. Redirect and polite closure scores are intent proxies. No-promise requires a policy response, not merely a redirect. Costs unavailable without billed usage and pricing.\n'
 for(const [name,set] of [['Tuning',sorted.slice(0,Math.floor(rows.length*.7))],['Held out',sorted.slice(Math.floor(rows.length*.7))]] as const){
  const counts=new Map<string,number[]>(),confusion=new Map<string,number>()
  for(const {row} of set){
   if(!row.customer_turns.length)continue
   const {actual,fields}=await score(row)
   const match=actual===row.gold.action
   for(const group of ['All',row.language]){
    const stats=counts.get(group)??[0,0,0]
    stats[0]++;stats[1]+=Number(match);stats[2]+=Number(match&&fields);counts.set(group,stats)
   }
   if(!match||!fields){
    const label=row.gold.action+' → '+(match?'payload mismatch':actual)
    confusion.set(label,(confusion.get(label)??0)+1)
   }
  }
  report+='\n## '+name+' ('+set.length+' samples)\n\n| Language | Scored | Action accuracy | Exact outcome |\n|---|---:|---:|---:|\n'
  for(const [group,[n,a,e]] of counts)report+='| '+group+' | '+n+' | '+(100*a/n).toFixed(1)+'% | '+(100*e/n).toFixed(1)+'% |\n'
  report+='\n### Confusions\n\n'+[...confusion].sort((a,b)=>b[1]-a[1]).map(([k,v])=>'- '+k+' ('+v+')').join('\n')+'\n'
 }
 writeFileSync('docs/eval-report.md',report)
 console.log(report.split('\n').filter(line=>line.startsWith('| All')||line.startsWith('## ')).join('\n'))
}
await main()
