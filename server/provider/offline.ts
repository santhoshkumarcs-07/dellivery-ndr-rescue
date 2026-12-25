import type {Classifier,Classification} from '../../packages/shared/index.ts'

// Offline classifier for local development and repeatable evaluation.
export const offline:Classifier={
 async classify(text,locale){
  const result:Classification={locale,intent:'unknown'}
  if(/[\u0900-\u097f]/.test(text))result.locale={language:'hi',script:'devanagari'}
  else if(/[\u0b80-\u0bff]/.test(text))result.locale={language:'ta',script:'tamil'}
  else if(/naalaikku|kaalai|maalai/.test(text))result.locale={language:'ta',script:'latin'}
  else if(/\b(kal|parso|aaj|subah|shaam|dopahar|wapas|chahiye)\b/.test(text))result.locale={language:locale.language==='hi'?'hi':'hinglish',script:'latin'}
  else if(/\b(today|tomorrow|morning|afternoon|evening|return|ordered)\b/.test(text))result.locale={language:'en',script:'latin'}
  const date=text.match(/day after tomorrow|tomorrow|today|parso|aaj|kal|naalaikku|நாளை|இன்று|आज|कल|परसों|(?:mon|tues|wednes|thurs|fri|satur|sun)day/i)?.[0]
  const slots=[
   /morning|subah|सुबह|காலை|kaalai/i,
   /afternoon|dopahar|दोपहर|மதியம்/i,
   /evening|shaam|sham|शाम|மாலை|maalai/i
  ]
  const matches=slots.map((pattern,i)=>pattern.test(text)?i:-1).filter(i=>i>=0)
  if(/idiot|useless|worst|hell|बेकार|परेशान|pagal|bekaar/.test(text))result.intent='abuse'
  else if(/cricket|score|मैच|மேட்ச்|match|phone|recommend/.test(text))result.intent='off_topic'
  else if(/never ordered|not ordered|did not order/.test(text))result.intent='not_ordered'
  else if(/return|cancel|wapas|वापस|रद्द|திருப்பி|ரத்து|வேண்டாம்|nahi chahiye/.test(text))result.intent='return'
  else if(/prepaid|online|payment|ऑनलाइन|ஆன்லைன்|ஆன்லைனில்/.test(text))result.intent='prepaid'
  else if(date||matches.length){
   result.intent='schedule'
   if(date)result.datePhrase=date
   if(matches.length===1)result.slot=(['morning','afternoon','evening'] as const)[matches[0]]
  }
  return {result,inputTokens:0,outputTokens:0}
 }
}
