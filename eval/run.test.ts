import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
it('scores both partitions without exposing identifying text',()=>{
 const cwd=mkdtempSync(join(tmpdir(),'rescue-eval-'))
 try{
  mkdirSync(join(cwd,'docs'))
  const sample=Array.from({length:10},(_,i)=>JSON.stringify({conversation_id:String(i),language:'en',city:'Test',reason_code:'CUSTOMER_NOT_REACHABLE',customer_turns:['STOP'],gold:{action:'opt_out'}}))
  writeFileSync(join(cwd,'samples.jsonl'),sample.join('\n'))
  execFileSync(process.execPath,['--import',pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,resolve('eval/run.ts'),'samples.jsonl'],{cwd})
  const report=readFileSync(join(cwd,'docs/eval-report.md'),'utf8')
  expect(report).toContain('| All | 7 | 100.0% | 100.0% |')
  expect(report).toContain('| All | 3 | 100.0% | 100.0% |')
  expect(report).not.toContain('STOP')
 }finally{rmSync(cwd,{recursive:true,force:true})}
},15000)
