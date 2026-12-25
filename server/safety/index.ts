import type {Context} from '../../packages/shared/index.ts'

// Only known delivery vocabulary can cross the provider boundary.
// Unknown words, including names and street names, are withheld.
const vocabulary = new Set(('yes correct hai है जी match phone recommend worst company hell बेकार परेशान मैच மேட்ச் தள்ளுபடி ஆன்லைனில் nahi nhi kiya stop no ok okay confirmed confirm please delivery tomorrow today morning afternoon evening return cancel prepaid online pay payment link order ordered never not did do want change address wrong date slot reschedule retry again later next day after monday tuesday wednesday thursday friday saturday sunday kal parso aaj subah shaam sham dopahar nahi haan sahi karo bhejo wapas chahiye naalaikku kaalai maalai refund discount cricket score idiot useless कल आज परसों सुबह दोपहर शाम हाँ हां नहीं सही भेजो वापस ऑनलाइन भुगतान पता बदलना रद्द चाहिए நாளை இன்று காலை மதியம் மாலை வேண்டாம் ஆம் சரி முகவரி மாற்றம் திருப்பி ரத்து ஆன்லைன்').split(' '))

export function mask(text:string):string {
 if (/@|\p{N}|\d{5,}|\b(?:street|road|lane|flat|house|near|landmark|pincode|apartment|building|nagar|colony|sector)\b|गली|पिनकोड|தெரு|வீட்டு/iu.test(text))return '[REDACTED]'
 const tokens=text.toLowerCase().match(/[\p{L}\p{M}\d]+/gu)??[]
 return tokens.map(token=>vocabulary.has(token)?token:'[REDACTED]').join(' ')
}

export function isStop(text:string):boolean {
 const normalized=text.normalize('NFKC').trim().toLowerCase().replace(/[.!।,]+$/u,'').trim()
 return /^(?:please\s+)?(?:stop (?:bhejna|karna) band karo|stop(?:\s+(?:messaging|texting|contacting)\s+me)?|unsubscribe|opt[ -]?out|do not contact me|don['’]t contact me|band karo|message mat karo|msg mat karo|बंद करो|बन्द करो|मैसेज मत करो|संदेश मत भेजो|நிறுத்து|நிறுத்துங்கள்|செய்தி அனுப்பாதீர்கள்|niruthunga|message anuppadheenga)(?:\s+please)?$/u.test(normalized)
}

export function guard(text:string):string {
 if(/refund|discount|compensat|free delivery|cashback|रिफंड|छूट|मुआवजा|தள்ளுபடி|இழப்பீடு|पैसे वापस|பணம் திருப்பி/iu.test(text))return ''
 return text
}

export function parseAddress(text:string,draft:Context['draft']):Context['draft'] {
 const next={...draft}
 const normalized=text.replace(/[०-९௦-௯]/gu,digit=>String(digit.charCodeAt(0)%16-6))
 const pins=normalized.match(/\b\d{6}\b/g)??[]
 if(pins.length===1)next.pincode=pins[0]
 if(pins.length>1)delete next.pincode
 const parts=normalized.split(/[.!।]/).pop()!.replace(/(?:पिनकोड|பின்கோடு)/gu,'').replace(/\b(?:pin(?:code)?\s*[: -]*)?\d{6}\b/gi,'').split(/[,;\n]/).map(v=>v.trim()).filter(Boolean)
 const addressParts:string[]=[]
 for(const part of parts){
  const suffix=part.match(/^(.+?)\s+(?:के पास|அருகில்)$/u)
  if(suffix){next.landmark=suffix[1];continue}
  const city=part.match(/^(?:city|शहर|நகரம்)\s*[:\-]\s*(.+)$/iu)
  if(city){next.city=city[1];continue}
  const landmark=part.match(/^(?:near|landmark|opposite|behind|ke paas|पास में|அருகே)\s*[:\-]?\s+(.+)$/iu)
  if(landmark){next.landmark=landmark[1];continue}
  const address=part.match(/^(.+?)\s+(?:near|opposite|behind|ke paas|पास में|அருகே)\s+(.+)$/iu)
  if(address && /\d/.test(address[1])){
   next.line1=address[1]
   next.landmark=address[2]
  }else if(/\d/.test(part)&&/\p{L}/u.test(part)&&! /\d{5,}/.test(part)){
   addressParts.push(part.replace(/^(?:address|full address|it is)\s*:?\s*/i,''))
   next.line1=addressParts.join(', ')
  }else if(parts.length>=3&&addressParts.length&&!next.landmark&&/^[\p{L}\p{M} ]+$/u.test(part)){
   addressParts.push(part)
   next.line1=addressParts.join(', ')
  }
 }
 return next
}


export function confirms(text:string){
 const normalized=text.toLowerCase().trim().replace(/[,.!।]+/gu,' ').replace(/\s+/gu,' ').trim()
 return /^(?:yes|confirm|confirmed|ok|okay|haan|han|sahi|हाँ|हां|जी|सही|ஆம்|சரி|aam|seri)(?: (?:correct|confirmed|sahi(?: hai)?|सही(?: है)?|சரி|seri))?$/u.test(normalized)
}
