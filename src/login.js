document.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const status=document.querySelector('#loginStatus');
  const button=document.querySelector('button');
  button.disabled=true;
  try{
    const r=await fetch('/login',{method:'POST',headers:{'X-Zhivar':'edit'},body:document.querySelector('input').value});
    if(r.ok)location.replace('/');
    else status.textContent=r.status===429?'یک دقیقه بعد تلاش کن':'رمز را دوباره بررسی کن';
  }catch{status.textContent='ارتباط با سرور برقرار نشد'}
  finally{button.disabled=false}
};
