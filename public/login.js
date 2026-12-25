document.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 const button=e.submitter
 button.disabled=true
 try{
 const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))})
 if(response.ok)return location.replace('/')
 document.querySelector('p').textContent='Check your username and password.'
 }catch{document.querySelector('p').textContent='Connection failed. Try again.'}
 finally{button.disabled=false}
}
