import React,{useState} from 'react'
import {BrandPolicySchema,LanguageSchema,type BrandPolicy} from '../../packages/shared/index.ts'

const defaults:BrandPolicy={tone:'formal',languages:LanguageSchema.options,allowed:['reattempt','address','payment-mode','rto']}
export function BrandSettings({close}:{close:()=>void}){
 const [name,setName]=useState('')
 const [policy,setPolicy]=useState<BrandPolicy>()
 const [notice,setNotice]=useState('')
 const [busy,setBusy]=useState(false)
 async function change(save:boolean){
  setBusy(true)
  setNotice('')
  try{
   const response=await fetch('/api/brands/'+encodeURIComponent(name.trim()),save?{
    method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(BrandPolicySchema.parse(policy))
   }:{})
   if(!save&&response.status===404)setPolicy(defaults)
   else if(response.ok)setPolicy(BrandPolicySchema.parse(await response.json()))
   else throw Error()
   if(save)setNotice('Saved for new conversations.')
  }catch{setNotice('Check the brand name and select at least one language.')}
  finally{setBusy(false)}
 }
 return <dialog open className="settings">
  <section className="heading"><h2>Brand settings</h2><button onClick={close}>Close</button></section>
  <label>Brand <input value={name} onChange={e=>{setName(e.target.value);setPolicy(undefined);setNotice('')}}/></label>
  <button disabled={busy||!name.trim()} onClick={()=>change(false)}>Load policy</button>
  {policy&&<>
   <label>Tone <select value={policy.tone} onChange={e=>setPolicy({...policy,tone:e.target.value as BrandPolicy['tone']})}><option value="formal">Formal</option><option value="friendly">Friendly</option></select></label>
   <fieldset><legend>Languages</legend>{defaults.languages.map(lang=><label key={lang}><input type="checkbox" checked={policy.languages.includes(lang)} onChange={e=>setPolicy({...policy,languages:e.target.checked?[...policy.languages,lang]:policy.languages.filter(x=>x!==lang)})}/>{lang}</label>)}</fieldset>
   <fieldset><legend>Allowed actions</legend>{defaults.allowed.map(action=><label key={action}><input type="checkbox" checked={policy.allowed.includes(action)} onChange={e=>setPolicy({...policy,allowed:e.target.checked?[...policy.allowed,action]:policy.allowed.filter(x=>x!==action)})}/>{action}</label>)}</fieldset>
   <button className="primary" disabled={busy||!policy.languages.length} onClick={()=>change(true)}>Save policy</button>
  </>}
  <p role="status">{notice}</p>
 </dialog>
}
