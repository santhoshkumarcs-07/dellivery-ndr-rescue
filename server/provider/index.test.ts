import {afterEach,expect,it,vi} from 'vitest'
import {createClassifier} from './index.ts'
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()})
it('rejects paid models and other providers before calling the network',()=>{
 vi.stubEnv('OPENROUTER_API_KEY','test')
 vi.stubEnv('LLM_MODEL','paid/model')
 expect(createClassifier).toThrow()
 vi.stubEnv('LLM_MODEL','openrouter/free')
 vi.stubEnv('LLM_PROVIDER','other')
 expect(createClassifier).toThrow()
})
it('sends only the free router with zero price caps and validates the reply',async()=>{
 vi.stubEnv('OPENROUTER_API_KEY','test')
 vi.stubEnv('LLM_MODEL','openrouter/free')
 vi.stubEnv('LLM_PROVIDER','openrouter')
 const locale={language:'en',script:'latin'} as const
 const fetcher=vi.fn(async(_url:string,opts:RequestInit)=>Response.json({
 choices:[{message:{content:JSON.stringify({locale,intent:'schedule'})}}],
 usage:{prompt_tokens:10,completion_tokens:5,cost:0}
 }))
 vi.stubGlobal('fetch',fetcher)
 const result=await createClassifier().classify('tomorrow',locale)
 expect(result.inputTokens).toBe(10)
 expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toMatchObject({model:'openrouter/free',provider:{max_price:{prompt:0,completion:0},allow_fallbacks:false}})
})
