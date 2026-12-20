const el=id=>document.getElementById(id);
async function request(path,post=false){
  const res=await fetch(path,post?{method:'POST',headers:{'X-Zhivar':'edit'}}:{});
  if(res.status===401)location.replace('/login');
  if(!res.ok)throw Error('Request failed');
  return res.status===204?null:res.json();
}
const today=()=>+new Intl.DateTimeFormat('en-US-u-ca-persian',{day:'2-digit',month:'2-digit',year:'numeric'}).formatToParts(new Date()).filter(x=>x.type!=='literal').sort((a,b)=>['year','month','day'].indexOf(a.type)-['year','month','day'].indexOf(b.type)).map(x=>x.value).join('');
async function devices(){
  const target=el('devices');
  target.replaceChildren();
  for(const d of await request('/owner/devices')){
    const p=document.createElement('p');
    p.textContent=(d.current?'این دستگاه · ':'')+new Date(d.created).toLocaleString('fa-IR')+' · '+d.label;
    target.append(p);
  }
}
el('personal').addEventListener('close',()=>el('finance').textContent='نمایش خالص ماه');
el('account').onclick=async()=>{
  el('personal').showModal();
  el('finance').textContent='نمایش خالص ماه';
  el('todayInfo').textContent='در حال دریافت…';
  devices().catch(()=>el('devices').textContent='فهرست در دسترس نیست');
  try{
    const {data}=await request('/apps/planner/api/state');
    const tasks=(data?.tasks||[]).filter(t=>t.k===today()&&t.status!==2);
    el('todayInfo').textContent=tasks.length?tasks.length.toLocaleString('fa-IR')+' کار باز برای امروز':'برای امروز کار بازی نداری';
  }catch{el('todayInfo').textContent='برنامه در دسترس نیست'}
};
el('finance').onclick=async()=>{
  try{
    const {data}=await request('/apps/money/api/state');
    const net=(data?.tx||[]).filter(t=>Math.floor(t.k/100)===Math.floor(today()/100)).reduce((a,t)=>a+(t.type===0?-t.v:t.type===1?t.v:0),0);
    el('finance').textContent='خالص ماه · '+net.toLocaleString('fa-IR')+' تومان';
  }catch{el('finance').textContent='گزارش در دسترس نیست'}
};
el('revoke').onclick=async()=>{await request('/owner/revoke',true);await devices()};
el('exit').onclick=async()=>{await request('/owner/logout',true);location.replace('/')};
