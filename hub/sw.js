// Network only. Never keep a private response in Cache Storage.
self.addEventListener('fetch',event=>{
  if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>new Response(
    '<html lang="fa" dir="rtl"><meta charset="utf-8"><title>ژیوار</title><p>برای دسترسی به اطلاعاتت به اینترنت وصل شو.</p><a href="/">تلاش دوباره</a></html>',
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
