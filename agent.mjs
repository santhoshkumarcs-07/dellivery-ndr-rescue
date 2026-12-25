const phrases = {
  intro: ['Your delivery could not be completed.', 'आपकी डिलीवरी पूरी नहीं हुई।', 'Aapki delivery nahi ho paayi.', 'உங்கள் டெலிவரி முடியவில்லை.'],
  slot: ['Which date and slot work for you? Choose today through the next three days, excluding Sunday, morning, afternoon or evening.', 'आज से अगले तीन दिनों में (रविवार छोड़कर) किस दिन सुबह, दोपहर या शाम को भेजें?', 'Aaj se agle teen din mein (Sunday chhodkar) kis din subah, dopahar ya shaam ko bhejein?', 'இன்று முதல் அடுத்த மூன்று நாட்களில் ஞாயிறு தவிர எந்த நாள் காலை, மதியம் அல்லது மாலை வரலாம்?'],
  address: ['Please share your house number, street, nearby landmark and six-digit pincode.', 'घर नंबर, गली, पास की पहचान और छह अंकों का पिनकोड बताएं।', 'House number, street, landmark aur 6 digit pincode batayein.', 'வீட்டு எண், தெரு, அருகிலுள்ள அடையாளம் மற்றும் ஆறு இலக்க பின்கோடு சொல்லுங்கள்.'],
  pin: ['Please provide a valid, serviceable six-digit pincode.', 'कृपया सही छह अंकों का पिनकोड दें जहाँ डिलीवरी हो सके।', 'Sahi 6 digit ka serviceable pincode dein.', 'டெலிவரி செய்யக்கூடிய ஆறு இலக்க பின்கோடு தரவும்.'],
  prepaid: ['Switch to prepaid and receive a payment link?', 'प्रीपेड करें और भुगतान लिंक भेजें?', 'Prepaid karein aur payment link bhejein?', 'முன்பணம் செலுத்த இணைப்பு அனுப்பலாமா?'],
  choice: ['Would you like another delivery attempt or a return?', 'दोबारा डिलीवरी चाहिए या वापस भेजें?', 'Dobara delivery chahiye ya wapas bhejein?', 'மீண்டும் டெலிவரி வேண்டுமா அல்லது திருப்பி அனுப்பவா?'],
  confirm: ['Please confirm with yes or no.', 'हाँ या नहीं में पुष्टि करें।', 'Haan ya nahi mein confirm karein.', 'ஆம் அல்லது இல்லை என்று உறுதி செய்யுங்கள்.'],
  rto: ['Return to sender?', 'पार्सल वापस भेजें?', 'Parcel wapas bhejein?', 'பார்சலை திருப்பி அனுப்பவா?'],
  close: ['Understood. We will end this chat. Thank you.', 'समझ गए। बातचीत यहीं समाप्त करते हैं। धन्यवाद।', 'Samajh gaye. Chat yahin band karte hain. Dhanyavaad.', 'புரிந்தது. உரையாடலை இங்கே முடிக்கிறோம். நன்றி.'],
  policy: ['I cannot offer discounts, refunds or free delivery.', 'मैं छूट, रिफंड या मुफ्त डिलीवरी नहीं दे सकता।', 'Main discount, refund ya free delivery nahi de sakta.', 'தள்ளுபடி, பணத்தைத் திரும்ப வழங்குதல் அல்லது இலவச டெலிவரி வழங்க முடியாது.'],
  done: ['Confirmed.', 'पुष्टि हो गई।', 'Confirm ho gaya.', 'உறுதி செய்யப்பட்டது.'],
  morning: ['morning','सुबह','subah','காலை'],
  afternoon: ['afternoon','दोपहर','dopahar','மதியம்'],
  evening: ['evening','शाम','shaam','மாலை']
}
const languages = ['en','hi','hinglish','ta']
function language(event) {
  return event.language || event.customer?.preferred_language || 'en'
}
function say(lang, key) {
  return phrases[key][Math.max(0, languages.indexOf(lang))]
}
function prompt(event) {
  return ({ADDRESS_ISSUE:'address', COD_NOT_READY:'prepaid', CUSTOMER_REFUSED:'choice'})[event.reason_code] || 'slot'
}
export function opening(event) {
  const lang = language(event)
  return 'Dellivery · ' + event.brand + ' · ' + say(lang,'intro') + ' ' + say(lang,prompt(event))
}

function dateFor(text) {
  const today = new Date(Date.now() + 19800000)
  today.setUTCHours(0,0,0,0)
  const offset = /day after tomorrow|parso|परसों|परसो|நாளை மறுநாள்/.test(text) ? 2 :
    /tomorrow|\bkal\b|कल|நாளை/.test(text) ? 1 :
    /today|\baaj\b|आज|இன்று/.test(text) ? 0 : null
  const explicit = text.match(/\b\d{4}-\d\d-\d\d\b/)?.[0]
  const weekday = text.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/)?.[0]
  for (let day=0; day<=3; day++) {
    const date = new Date(today.getTime()+day*86400000)
    const iso = date.toISOString().slice(0,10)
    if (date.getUTCDay() && (explicit ? iso===explicit : weekday ? date.toUTCString().toLowerCase().startsWith(weekday.slice(0,3)) : day===offset)) return iso
  }
}

function collectAddress(state, text) {
  const address = state.address ||= {city:state.event.address?.city || state.event.city}
  const pin = text.match(/\b\d{5,}\b/)?.[0]
  if (pin) address.pincode = pin
  const cleaned = text.replace(/[.!।]+$/,'').split(/[।.!]\s*/).pop()
    .replace(/^(?:full address|address|house no)\s*:\s*/i,'')
    .replace(/^(?:it is|my address is|address is)\s+/i,'')
    .replace(/(?:pin\s*code|pin|पिनकोड|பின்கோடு)?\s*\d{5,}.*$/i,'')
    .replace(/(?:के पास|ke paas|அருகில்)/i,'').replace(/[,\s]+$/,'').trim()
  if (!cleaned || (pin && address.line1 && !/\d/.test(cleaned))) return address
  const parts = cleaned.split(/\s*(?:,?\s*\b(?:near|landmark|opposite|behind)\b|पास में|அருகே)\s*:?\s*/i)
  if (parts.length>1) {
    if (parts[0]) address.line1 = parts[0].replace(/,$/,'').trim()
    address.landmark = parts[1].trim()
  } else if (/\d/.test(cleaned)) {
    const segments = cleaned.split(/,\s*/)
    if (segments.length>=3 && !/\d/.test(segments.at(-1))) address.landmark = segments.pop()
    address.line1 = segments.join(', ')
  } else if (address.line1 && !pin) address.landmark = cleaned
  return address
}

export async function turn(state, input, check) {
  input = input.trim().replace(/[०-९௦-௯]/g, digit => String(digit.charCodeAt(0) % 16 - 6))
  const text = input.toLowerCase()
  if (/[\u0b80-\u0bff]/.test(text)) state.lang='ta'
  else if (/[\u0900-\u097f]/.test(text)) state.lang='hi'
  else if (/\b(haan|nahi|kal|parso|chahiye|galat|sahi|karo|bhej|bhaiya|subah|shaam|dopahar|paas|pagal|bekaar|wapas|aaj)\b/.test(text)) state.lang='hinglish'
  else if (/\b(tomorrow|today|please|return|cancel|ordered|yes|morning|evening|afternoon)\b/.test(text)) state.lang='en'
  const t = key => say(state.lang || language(state.event),key)
  const reply = key => ({text:t(key)})
  const pending = state.proposal
  delete state.proposal
  if (/idiot|useless|go to hell|fuck|shit|pagal|bekaar|bakwas|chutiya|बेकार|परेशान मत|பயனற்ற|தொல்லை/.test(text)) return {...reply('close'),status:'closed'}
  if (/discount|refund|free delivery|छूट|रिफंड|தள்ளுபடி/.test(text)) return {text:t('policy')+' '+t('choice')}
  if (/cricket|match|score|recommend|मैच|மேட்ச்|phone batao/.test(text)) return reply(prompt(state.event))
  const yes = /^(yes|yeah|y|yup|confirmed|please confirm|go ahead|yep|ok(?:ay)?|confirm|correct|sure|haan|han|ha|sahi|हाँ|हां|जी|सही|ஆம்|சரி)(?:\b|[\s,.!।]|$)/.test(text)
  const no = /^(no|nahi|nahin|नहीं|இல்லை)(?:\b|[\s,.!।]|$)/.test(text)
  const slots = ['morning','afternoon','evening'].filter(key => phrases[key].some(word=>text.includes(word)))
  const slot = slots[0] || (/\b(?:sham|shyaam|eve)\b/.test(text)?'evening':/dupehar|dophar|dopaher|மதியம்/.test(text)?'afternoon':undefined)
  const date = dateFor(text)
  const dateRequested = /tomorrow|parso|परसों|परसो|நாளை|कल|\bkal\b|today|आज|இன்று|\baaj\b|\d{4}-\d\d-\d\d|day\b/.test(text)
  const returning = /cancel|return|never ordered|did not order|did not place|wrong order|not my order|didn.t order|not ordered|don.t want|do not want|no longer want|refuse|nahi chahiye|nhi chahiye|nahin chahiye|nahi kiya|wapas|वापस|रद्द|नहीं चाहिए|नहीं किया|வேண்டாம்|திருப்பி|ரத்து|செய்யவில்லை/.test(text)
  const prepaid = /prepaid|online|upi|pay now|payment link|ऑनलाइन|ஆன்லை/.test(text)
  if (/\b(?:do not|don.t|never|please don.t|no)\s+(?:cancel|return|reschedule|change|switch)\b|मत करो|मत करना/.test(text)) {
    state.schedule = undefined
    return reply('choice')
  }
  if (slots.length>1 || /\b(?:not|except|avoid)\s+(?:today|tomorrow|morning|afternoon|evening)\b/.test(text)) {
    state.schedule = undefined
    return reply('slot')
  }
  if (pending && yes && !slot && !dateRequested && !returning && !prepaid && !/\d|\b(?:but|not|instead|change|wrong|nahi|nahin|no)\b|नहीं|இல்லை/.test(text)) {
    if (pending.action==='reattempt' && !dateFor(pending.payload.date)) return reply('slot')
    return {...pending,text:t('done')+' '+pending.summary}
  }
  if (pending && no && !returning && !slot && !date) {
    state.schedule = undefined
    state.address = undefined
    return reply('choice')
  }
  function propose(action,payload,summary) {
    state.proposal = {action,payload,summary}
    return {text:summary+' '+t('confirm')}
  }
  if (returning) return propose('rto',{reason:'Customer requested return'},t('rto'))
  if (prepaid && /\b(?:no|not|don.t|cannot|can.t|nahi)\b.{0,20}(?:online|prepaid|upi)|ऑनलाइन नहीं/.test(text)) return reply('choice')
  if (prepaid || (yes && prompt(state.event)==='prepaid' && !slot && !dateRequested)) return propose('payment-mode',{mode:'prepaid'},t('prepaid'))
  if (slot || dateRequested || state.schedule || /delivery|deliver|retry|reschedule|dobara/.test(text)) {
    const schedule = state.schedule ||= {}
    if (dateRequested) schedule.date=date
    if (slot) schedule.slot=slot
    if (!schedule.date || !schedule.slot || !dateFor(schedule.date)) return reply('slot')
    return propose('reattempt',{...schedule,note:'Customer confirmed via chat'},schedule.date+' · '+t(schedule.slot))
  }
  if (state.address || prompt(state.event)==='address' || /address|landmark|pincode|पता|முகவரி|\d{5,}/.test(text)) {
    const address = collectAddress(state,input)
    if (!address.line1 || !address.landmark || !address.city) return reply('address')
    if (!/^[1-9]\d{5}$/.test(address.pincode) || !await check(address.pincode)) return reply('pin')
    return propose('address',{...address},Object.values(address).join(', '))
  }
  return reply(yes || no ? 'slot' : prompt(state.event))
}
