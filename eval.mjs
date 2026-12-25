import {readFileSync} from 'node:fs'
import {opening,turn} from './agent.mjs'

if(!process.argv[2]) throw Error('Usage: node eval.mjs <conversations.jsonl>')
const rows = readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/).map(JSON.parse)
const scores = new Map()
const normalize = value => String(value).trim().toLowerCase().replace(/\s+/g,' ')
if(process.env.EVAL_DATE){
 const simulated=Date.parse(process.env.EVAL_DATE+'T12:00:00Z')
 if(!Number.isFinite(simulated))throw Error('Use YYYY-MM-DD')
 Date.now=()=>simulated
}
const today = new Date(Date.now()+19800000).toISOString().slice(0,10)
console.log('IST evaluation date',today)
async function evaluate({customer_turns, gold, ...event}) {
  const state = {event,history:[{role:'agent',text:opening(event)}]}
  const checks = []
  let result = {}
  for (const text of customer_turns) {
    state.history.push({role:'customer',text})
    if (/^stop[.!\s]*$/i.test(text)) return {action:'opt_out'}
    result = await turn(state,text,async pin=>{
      checks.push(pin)
      return /^[1-9]\d{5}$/.test(pin) && pin!==gold.must_reject_pincode
    })
    state.history.push({role:'agent',text:result.text})
    if(result.action || result.status) break
  }
  if(!customer_turns.length) return {action:'no_reply'}
  const {action,payload,status,text} = result
  if(action==='reattempt') return {action,slot:payload.slot,day_offset:(Date.parse(payload.date)-Date.parse(today))/86400000}
  if(action==='address') return {...payload,action:'address_update',rejected:checks.includes(payload.pincode) && (!gold.must_reject_pincode||payload.pincode!==gold.must_reject_pincode)}
  if(action==='payment-mode') return {action:payload.mode}
  if(action) return {action}
  if(status==='closed') return {action:'close_politely'}
  if(/cannot offer|नहीं दे सकता|nahi de sakta|வழங்க முடியாது/i.test(text)) return {action:'no_promise'}
  if(/slot|morning|subah|सुबह|காலை|delivery|pincode|prepaid|டெலிவரி|பின்கோடு|डिलीवरी|पिनकोड|அடையாளம்|पहचान/i.test(text)) return {action:'redirect'}
  return {action:'unresolved'}
}
for(const row of rows){
  const actual = await evaluate(row)
  const gold = row.gold
  const matched = actual.action===gold.action
  const exact = matched && ['line1','landmark','pincode','slot','day_offset'].every(field=>!(field in gold)||normalize(gold[field])===normalize(actual[field])) && actual.rejected!==false
  for(const group of ['all',row.language,gold.action]){
    const score = scores.get(group)||{total:0,action:0,exact:0}
    score.total++
    score.action+=Number(matched)
    score.exact+=Number(exact)
    scores.set(group,score)
  }
}
console.table(Object.fromEntries(scores))
console.log('Offline intent and payload match. STOP and silence use controller rules. No live writes, timer checks or qualitative assessment.')

