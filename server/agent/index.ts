import type {Context,Decision,Classification,Action} from '../../packages/shared/index.js'
const copy:Record<string,string[]> = {
slot:['Choose today or the next three days except Sunday, morning, afternoon or evening.','आज से अगले तीन दिनों में रविवार छोड़कर सुबह, दोपहर या शाम चुनें।','Aaj se agle teen din mein Sunday chhodkar subah, dopahar ya shaam chunein.','இன்று முதல் மூன்று நாட்களில் ஞாயிறு தவிர காலை, மதியம் அல்லது மாலை தேர்வு செய்யுங்கள்.'],
address:['Share house number, street, city, landmark and six-digit pincode.','घर नंबर, गली, शहर, पहचान और छह अंकों का पिनकोड दें।','House number, street, city, landmark aur 6 digit pincode dein.','வீட்டு எண், தெரு, நகரம், அடையாளம் மற்றும் ஆறு இலக்க பின்கோடு தரவும்.'],
payment:['Switch to prepaid?','प्रीपेड करें?','Prepaid karein?','முன்பணம் செலுத்தலாமா?'],
rto:['Return to sender?','वापस भेजें?','Wapas bhejein?','திருப்பி அனுப்பவா?'],
confirm:['Confirm yes or no.','हाँ या नहीं बताएं।','Haan ya nahi batayein.','ஆம் அல்லது இல்லை சொல்லுங்கள்.'],
human:['Our team will review this.','हमारी टीम इसकी जाँच करेगी।','Hamari team check karegi.','எங்கள் குழு இதை ஆய்வு செய்யும்.'],
close:['Understood. Thank you.','समझ गए। धन्यवाद।','Samajh gaye. Dhanyavaad.','புரிந்தது. நன்றி.'],
intro:['Delivery failed.','डिलीवरी नहीं हुई।','Delivery nahi hui.','டெலிவரி முடியவில்லை.'],
reminder:['Reminder','याद दिलाना','Reminder','நினைவூட்டல்'],
choice:['Retry or return?','दोबारा भेजें या वापस करें?','Dobara bhejein ya wapas karein?','மீண்டும் அனுப்பவா அல்லது திருப்பவா?']
}
Object.assign(copy,{
 policy:['We can only help with delivery options.','हम केवल डिलीवरी विकल्पों में मदद कर सकते हैं।','Hum sirf delivery options mein madad kar sakte hain.','டெலிவரி விருப்பங்களுக்கு மட்டும் உதவலாம்.'],
 done:['Confirmed by the delivery system.','डिलीवरी सिस्टम में पुष्टि हो गई।','Delivery system mein confirm ho gaya.','டெலிவரி அமைப்பில் உறுதி செய்யப்பட்டது.'],
 pending:['Request noted. We will confirm once verified.','अनुरोध दर्ज है। जाँच के बाद पुष्टि करेंगे।','Request mil gayi. Check karke confirm karenge.','கோரிக்கை பதிவானது. சரிபார்த்தபின் உறுதி செய்வோம்.'],
 stop:['Opted out.','संदेश बंद कर दिए गए हैं।','Messages band kar diye hain.','செய்திகள் நிறுத்தப்பட்டன.'],
 verify:['Could someone in your household have ordered it?','क्या किसी घरवाले ने ऑर्डर किया था?','Kya ghar mein kisi ne order kiya tha?','வீட்டில் வேறு யாராவது ஆர்டர் செய்தார்களா?'],
 why:['May we ask why you declined?','क्या आप मना करने का कारण बता सकते हैं?','Mana karne ki wajah bata sakte hain?','மறுத்ததற்கான காரணம் கூற முடியுமா?'],
 open:['How can we help with this delivery?','डिलीवरी में कैसे मदद करें?','Delivery mein kaise madad karein?','டெலிவரிக்கு எப்படி உதவலாம்?']
})
const romanTamil:Record<string,string>={
 policy:'Delivery viruppangalukku mattum uthavalam.',slot:'Indru mudhal moondru naatkalil, Sunday thavira kaalai, madhiyam allathu maalai sollunga.',
 address:'Veettu enn, theru, oor, landmark matrum aaru ilakka pincode sollunga.',
 payment:'Prepaid ku maaralama?',rto:'Thiruppi anuppalama?',confirm:'Aam allathu illai sollunga.',
 human:'Engal kuzhu paarthukollum.',close:'Purindhathu. Nandri.',intro:'Delivery mudiyavillai.',
 reminder:'Ninaivootal',choice:'Meendum anuppalama allathu thiruppalama?',done:'Delivery uruthi seiyappattathu.',
 pending:'Korikkai pathivu seiyappattathu. Saripaartha pin uruthi seivom.',stop:'Seithigal niruthappattana.',
 verify:'Veettil veru yaaravathu order seithaargala?',why:'Marutha kaaranam solla mudiyuma?',open:'Delivery ku eppadi uthavalam?'
}
const say=(c:Context,k:string)=>c.locale.script==='latin'&&c.locale.language==='ta'?romanTamil[k]:copy[k][['en','hi','hinglish','ta'].indexOf(c.locale.language==='hi'&&c.locale.script==='latin'?'hinglish':c.locale.language)]
function question(c:Context){
 const key=({ADDRESS_ISSUE:'address',COD_NOT_READY:'payment',CUSTOMER_REFUSED:'why',FUTURE_DELIVERY_REQUESTED:'slot',CUSTOMER_NOT_REACHABLE:'slot',NOT_ORDERED:'verify'} as Record<string,string>)[c.reason] || 'open'
 return say(c,key)
}
export const outcome=(c:Context,k:string)=>say(c,k)
export const opening=(c:Context)=>'Dellivery · '+(c.policy.tone==='friendly'?'👋 ':'')+say(c,'intro')+' '+question(c)
export const reminder=(c:Context)=>say(c,'reminder')+' · '+question(c)
export function render(d:Decision):string[]{
 return d.templateIds.map(id=>{
 const a=d.next.proposal
 if(id==='proposal' && a){
 if(a.kind==='rto')return say(d.next,'rto')
 if(a.kind==='payment-mode')return say(d.next,'payment')
 return Object.values(a.payload).slice(0,a.kind==='reattempt'?2:4).join(' · ')
 }
 return say(d.next,id)
 })
}
function date(phrase:string,today:string){
 const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
 const start=Date.parse(today+'T00:00:00Z')
 const offset=/day after tomorrow|parso|परसों|நாளை மறுநாள்/i.test(phrase)?2:/tomorrow|naalaikku|நாளை/i.test(phrase)?1:/today|aaj|आज|இன்று/i.test(phrase)?0:-1
 for(let day=0;day<=3;day++){
 const d=new Date(start+day*86400000)
 const iso=d.toISOString().slice(0,10)
 if(d.getUTCDay() && (phrase===iso||offset===day||weekdays[d.getUTCDay()]===phrase.toLowerCase()))return iso
 }
}
export function decide(context:Context,input:Classification,todayIST:string,checkedPin?:string):Decision{
 const next=structuredClone(context)
 const result=(state:Context['state'],...templateIds:string[]):Decision=>({next:Object.assign(next,{state}),templateIds})
 if(!['OPENED','AWAITING_REPLY','COLLECTING','AWAITING_CONFIRMATION'].includes(next.state))return {next,templateIds:[]}
 if(next.policy.languages.includes(input.locale.language))next.locale=input.locale
 const prior=next.proposal
 delete next.proposal
 const intent=input.intent
 if(intent==='policy')return result('COLLECTING','policy')
 if(intent==='abuse')return ++next.abuseCount>=2?result('REFUSED','close'):result('COLLECTING','open')
 if(intent==='off_topic'){
 if(next.redirected)return result('HUMAN','human')
 next.redirected=true
 return result('COLLECTING','open')
 }
 if(intent==='not_ordered'&&!next.askedReason){
 next.askedReason=true
 return result('COLLECTING','verify')
 }
 if(intent==='confirm'&&!prior){
 if(next.failures++>=1)return result('HUMAN','human')
 return result('COLLECTING','open')
}
 if(intent==='reject'&&next.askedReason&&!prior){
 next.askedReason=false
 return result('COLLECTING','rto')
}
 if(intent==='reject'&&context.reason==='CUSTOMER_REFUSED'&&!prior)return result('REFUSED','close')
 if(intent==='reject'){
 next.draft={}
 return result('COLLECTING','choice')
 }
 let action:Action|undefined
 if(intent==='confirm' && context.state==='AWAITING_CONFIRMATION') action=prior
 if(intent==='return'||intent==='not_ordered')action={kind:'rto',payload:{reason:'Customer requested return'}}
 if(intent==='prepaid')action={kind:'payment-mode',payload:{mode:'prepaid'}}
 const draft=next.draft
 if(intent==='schedule'||intent==='correct'&&(input.slot||input.datePhrase)){
 if(input.datePhrase&&/^(kal|कल)$/i.test(input.datePhrase)){
  delete draft.date
  if(input.slot)draft.slot=input.slot
  return result('COLLECTING','slot')
 }
 if(input.datePhrase)draft.date=date(input.datePhrase,todayIST)
 if(input.slot)draft.slot=input.slot
 if(!draft.date||!draft.slot||!date(draft.date,todayIST))return result('COLLECTING','slot')
 action={kind:'reattempt',payload:{date:draft.date,slot:draft.slot,note:'Customer confirmed via chat'}}
 }
 if(intent==='address'||intent==='correct'&&!action){
 const {line1,city,landmark,pincode}=draft
 if(!line1||!city||!landmark||!pincode||!/[0-9]/.test(line1)||!/^[1-9]\d{5}$/.test(pincode)||checkedPin!==pincode)return result('COLLECTING','address')
 action={kind:'address',payload:{line1,city,landmark,pincode}}
 }
 if(!action)return ++next.failures>=2?result('HUMAN','human'):result('COLLECTING','choice')
 if(action.kind==='opt-out'||!next.policy.allowed.includes(action.kind))return result('HUMAN','human')
 if(action.kind==='reattempt'&&!date(action.payload.date,todayIST))return result('COLLECTING','slot')
 if(action.kind==='address'&&action.payload.pincode!==checkedPin)return result('COLLECTING','address')
 next.proposal=action
 next.failures=0
 if(intent==='confirm'&&prior)return {...result('WRITING'),write:action}
 return result('AWAITING_CONFIRMATION','proposal','confirm')
}
