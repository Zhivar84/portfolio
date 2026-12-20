const initial={
  fa:'ژیوار',en:'Zhivar',
  city:{fa:'سنندج',en:'Sanandaj',lat:35.315,lon:46.999,tz:'Asia/Tehran'},
  works:[]
};
function json(data,status=200) {
  return Response.json(data,{status,headers:{'cache-control':'private,no-store','x-content-type-options':'nosniff'}});
}
// Additional editor lock scoped to the owner already authenticated by Sites.
// The temporary grant lives in the active editor's memory only.
const encoder=new TextEncoder();
const toHex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
function randomHex(n){return toHex(crypto.getRandomValues(new Uint8Array(n)))}
async function digest(s){return toHex(await crypto.subtle.digest('SHA-256',encoder.encode(s)))}
async function verifier(password,salt){
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-512'},key,256);
  return toHex(bits);
}
function checkPassword(s){
  if(typeof s!=='string'||s.trim().length<10||s.length>128)problem('رمز باید بین ۱۰ تا ۱۲۸ کاراکتر باشد.');
}
function same(a,b){
  if(a.length!==b.length)return false;
  let different=0;
  for(let i=0;i<a.length;i++)different|=a.charCodeAt(i)^b.charCodeAt(i);
  return different===0;
}
async function unlock(req,env){
  const {password,setup}=await req.json();
  checkPassword(password);
  const now=Date.now(),db=env.DB;
  const row=await db.prepare('SELECT * FROM panel_lock WHERE id=1').first();
  if(!row){
    if(setup!==true)problem('صفحه را تازه کن و رمز مدیریت را بساز.',409);
    const salt=randomHex(20);
    const saved=await db.prepare('INSERT OR IGNORE INTO panel_lock(id,salt,verifier,tries,retry) VALUES(1,?,?,0,0)').bind(salt,await verifier(password,salt)).run();
    if(!saved.meta.changes)problem('رمز قبلاً ساخته شده. صفحه را تازه کن.',409);
  }else{
    if(setup)problem('رمز قبلاً ساخته شده. صفحه را تازه کن.',409);
    if(row.retry>now)problem('لطفاً یک دقیقه صبر کن و دوباره امتحان کن.',429);
    if(!same(row.verifier,await verifier(password,row.salt))){
      await db.prepare('UPDATE panel_lock SET tries=tries+1, retry=CASE WHEN (tries+1)%5=0 THEN ? ELSE 0 END WHERE id=1').bind(now+60000).run();
      problem('رمز مدیریت درست نیست.',403);
    }
    await db.prepare('UPDATE panel_lock SET tries=0,retry=0 WHERE id=1').run();
  }
  const grant=randomHex(32);
  await db.prepare('DELETE FROM panel_grants WHERE expires<=?').bind(now).run();
  await db.prepare('INSERT INTO panel_grants(digest,owner,expires) VALUES (?,?,?)').bind(await digest(grant),req.headers.get('oai-authenticated-user-id'),now+28800000).run();
  return json({...await readData(env),grant});
}
async function approved(req,env){
  const grant=req.headers.get('x-panel');
  if(!grant||grant.length!==64)return false;
  return !!await env.DB.prepare('SELECT 1 FROM panel_grants WHERE digest=? AND owner=? AND expires>?').bind(await digest(grant),req.headers.get('oai-authenticated-user-id'),Date.now()).first();
}
async function lock(req,env){
  await env.DB.prepare('DELETE FROM panel_grants WHERE digest=?').bind(await digest(req.headers.get('x-panel'))).run();
  return json({closed:true});
}
async function changePassword(req,env){
  const {replacement}=await req.json();
  checkPassword(replacement);
  const salt=randomHex(20);
  await env.DB.prepare('UPDATE panel_lock SET salt=?,verifier=?,tries=0,retry=0 WHERE id=1').bind(salt,await verifier(replacement,salt)).run();
  await env.DB.prepare('DELETE FROM panel_grants WHERE digest<>?').bind(await digest(req.headers.get('x-panel'))).run();
  return json({changed:true});
}
function safeOwner(req,env){
  const id=req.headers.get('oai-authenticated-user-id');
  const email=req.headers.get('oai-authenticated-user-email');
  return !!(id && email && env.PORTFOLIO_OWNER && env.PORTFOLIO_OWNER.toLowerCase().trim()===email.toLowerCase().trim());
}
function problem(reason,status=400){throw Object.assign(new Error(reason),{status})}
function text(v,len=80,required=true){
  if(typeof v!=='string'||v.trim().length>len||required&&!v.trim())problem('مقدار متنی معتبر نیست.');
  return v.trim();
}
function num(n,min,max){if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)problem('عدد معتبر نیست.');return n}
const idFormat=/^(image|music|pdf|zip)-[a-f0-9-]{36}$/;
function media(key,type){
  if(!key)return '';
  if(typeof key!=='string'||!idFormat.test(key)||!key.startsWith(type+'-'))problem('فایل معتبر نیست.');
  return key;
}
// Profiles and playlists live in the versioned portfolio record with the original city and works.
function optional(value,length=300){return text(value??'',length,false)}
function web(value){
  const link=optional(value,1200);
  if(link){
    try{const u=new URL(link);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error()}
    catch{problem('نشانی وب باید با https:// یا http:// شروع شود.')}
  }
  return link;
}
function list(values,max){
  if(!Array.isArray(values)||values.length>max)problem('تعداد موارد باید حداکثر '+max+' باشد.');
  return values;
}
function digits(s){
  return s.replace(/[۰-۹٠-٩]/g,n=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(n)<0?'٠١٢٣٤٥٦٧٨٩'.indexOf(n):'۰۱۲۳۴۵۶۷۸۹'.indexOf(n));
}
function contacts(values){
  const data={};
  for(const key of ['email','telegram','phone','github','linkedin','instagram','website']){
    const field=values[key]||{};
    let value=optional(field.value,500);
    if(key==='email'&&value&&!/^[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/.test(value))problem('ایمیل معتبر نیست.');
    if(key==='telegram'||key==='instagram'){
      value=value.replace(/^@/,'').replace(/^https?:\/\/(?:www\.)?(?:t\.me|instagram\.com)\//i,'').replace(/\/$/,'');
      if(value&&!(key==='telegram'?/^[a-zA-Z0-9_]{5,32}$/:/^[a-zA-Z0-9_.]{1,30}$/).test(value))problem('نام کاربری تلگرام یا اینستاگرام معتبر نیست.');
    }
    if(key==='phone'&&value){
      value=digits(value).replace(/[\s()-]/g,'');
      if(!/^\+?[0-9]{7,15}$/.test(value))problem('شمارهٔ تماس را با کد کشور یا شهر وارد کن.');
    }
    if(['github','linkedin','website'].includes(key))value=web(value);
    data[key]={value,show:field.show!==false};
  }
  return data;
}
function defaults(env){
  // Optional site-specific contact defaults are overridden even by an explicitly emptied field.
  const contact=contacts(JSON.parse(env.INITIAL_CONTACTS||'{}'));
  return {contact,language:'fa',music:'piano',volume:32,track:'',trackName:'',library:[],rules:[],bio:portfolio.bio,interests:portfolio.interests};
}
function interest(item){
  const fa=optional(item.fa,160),en=optional(item.en,160);
  if(!fa&&!en)problem('برای هر علاقه یک عنوان بنویس.');
  return {fa,en,categoryFa:optional(item.categoryFa,100),categoryEn:optional(item.categoryEn,100),
    faText:optional(item.faText,1500),enText:optional(item.enText,1500)};
}
function fileInfo(f){
  if(!['zip','pdf'].includes(f.kind))problem('فایل پیوست باید PDF یا ZIP باشد.');
  const key=media(f.key,f.kind);
  if(!key)problem('فایل پیوست را بارگذاری کن.');
  return {key,kind:f.kind,name:text(f.name,190),size:num(f.size,1,20*1024*1024)};
}
function worksFor(input){
  const keys=new Set();
  return list(input,60).map(w=>{
    const id=text(w.id,80);
    if(!/^[a-z0-9-]+$/.test(id)||keys.has(id))problem('شناسهٔ پروژه معتبر نیست.');
    keys.add(id);
    const name={fa:optional(w.fa,100),en:optional(w.en,100)};
    if(!name.fa&&!name.en)problem('برای هر کار یک عنوان بنویس.');
    return {...name,id,faText:optional(w.faText,10000),enText:optional(w.enText,10000),
      methodFa:optional(w.methodFa,2500),methodEn:optional(w.methodEn,2500),
      outcomesFa:optional(w.outcomesFa,2500),outcomesEn:optional(w.outcomesEn,2500),
      summaryFa:optional(w.summaryFa),summaryEn:optional(w.summaryEn),categoryFa:optional(w.categoryFa,70),categoryEn:optional(w.categoryEn,70),
      year:optional(w.year,12),tools:optional(w.tools,220),link:web(w.link),source:web(w.source),image:media(w.image,'image'),
      files:list(w.files||[],8).map(fileInfo),draft:w.draft===true,featured:w.featured===true};
  });
}
function moment(value){
  if(!/^(?:sunrise|sunset|(?:[01]\d|2[0-3]):[0-5]\d)$/.test(value))problem('ساعت شروع و پایان هر بازه را انتخاب کن.');
  return value;
}
function musicSettings(input){
  const library=list(input.library,80).map(t=>{
    const key=media(t.key,'music');
    if(!key)problem('فایل آهنگ را انتخاب کن.');
    return {key,name:text(t.name,190),volume:num(t.volume,0,100)};
  });
  const ids=new Set(library.map(t=>t.key));
  if(ids.size!==library.length)problem('فایل آهنگ تکراری است.');
  const rules=list(input.rules,40).map(r=>{
    const tracks=[...new Set(list(r.tracks,80))];
    if(!tracks.length||tracks.some(t=>!ids.has(t)))problem('برای هر بازه دست‌کم یک آهنگ انتخاب کن.');
    if(!['any','sun','cloud','rain','snow','fog'].includes(r.weather))problem('وضعیت هوا معتبر نیست.');
    return {name:optional(r.name,60),from:moment(r.from),to:moment(r.to),weather:r.weather,shuffle:r.shuffle===true,tracks};
  });
  if(input.music==='schedule'&&!rules.length)problem('یک بازهٔ پخش تعریف کن.');
  return {library,rules};
}
function validate(input){
  const c=input?.city;
  if(!c||input.edition!==5||!['off','piano','track','schedule'].includes(input.music))problem('تنظیمات معتبر نیست.');
  const tz=text(c.tz,80);
  try{new Intl.DateTimeFormat('en',{timeZone:tz})}catch{problem('منطقهٔ زمانی پیدا نشد.')}
  const city={fa:text(c.fa),en:text(c.en),lat:num(c.lat,-90,90),lon:num(c.lon,-180,180),tz};
  const track=media(input.track,'music');
  if(input.music==='track'&&!track)problem('اول آهنگ را بارگذاری کن.');
  const date=input.date||'';
  if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))problem('تاریخ میلادی معتبر نیست.');
  const b=input.bio||{};
  const bio={nameFa:optional(b.nameFa,100),nameEn:optional(b.nameEn,100),roleFa:optional(b.roleFa,250),roleEn:optional(b.roleEn,250),cv:media(b.cv,'pdf'),fa:optional(b.fa,1500),en:optional(b.en,1500),nowFa:optional(b.nowFa,500),nowEn:optional(b.nowEn,500),skillsFa:optional(b.skillsFa,400),skillsEn:optional(b.skillsEn,400),photo:media(b.photo,'image')};
  const data={musicCollection:1,date,fa:text(input.fa,28),en:text(input.en,35),language:input.language==='en'?'en':'fa',city,bio,contact:contacts(input.contact||{}),
    music:input.music,volume:num(input.volume,0,100),track,trackName:optional(input.trackName,190),...musicSettings(input),
    edition:5,interests:list(input.interests,30).map(interest),works:worksFor(input.works)};
  if(JSON.stringify(data).length>180000)problem('حجم متن‌ها خیلی زیاد است.');
  return data;
}
async function readData(env){
  const row=await env.DB.prepare('SELECT content, revision FROM portfolio WHERE id=1').first();
  const saved=row?JSON.parse(row.content):initial;
  const data={...defaults(env),...saved};
  delete data.samples;
  if(!saved.library&&saved.track)data.library=[{key:saved.track,name:saved.trackName||'آهنگ من',volume:100}];

  if(env.catalog&&!saved.musicCollection){
    const fresh=data.music==='piano'&&!data.library.length&&!data.rules.length;
    const available=env.catalog.filter(t=>!data.library.some(existing=>existing.key===t.key));
    data.library=[...data.library,...available.map(t=>({key:t.key,name:t.name+' · Scott Buckley',volume:85}))].slice(0,80);
    data.musicCollection=1;
    if(fresh){
      data.music='schedule';
      const keys=data.library.map(t=>t.key);
      data.rules=[['صبح','06:00','12:00'],['بعدازظهر','12:00','19:00'],['شب','19:00','06:00']].map(([name,from,to],i)=>({
        name,from,to,weather:'any',shuffle:false,tracks:[...keys.slice(i),...keys.slice(0,i)]
      }));
    }
  }
  data.works=saved.works.map((w,i)=>({id:'project-'+(i+1),files:[],...w}));
  // Merge once for older records. A subsequent save preserves edits and removals.
  if(!saved.edition){
    data.edition=5;
    data.bio={...portfolio.bio,...Object.fromEntries(['photo','nowFa','nowEn','cv'].filter(k=>saved.bio?.[k]).map(k=>[k,saved.bio[k]]))};
    const existing=new Set(data.works.map(w=>w.id));
    const imported=portfolio.works.filter(w=>!existing.has(w.id)).map(w=>({...w,files:[]}));
    data.works=[...imported,...data.works];
  }
  return {data,revision:row?.revision||0};
}
function forVisitors(data){
  const works=data.works.filter(w=>!w.draft).sort((a,b)=>Number(!!b.featured)-Number(!!a.featured));
  const contact=Object.fromEntries(Object.entries(data.contact).filter(([,c])=>c.show&&c.value));
  const rules=data.music==='schedule'?data.rules.map(({name,...r})=>r):[];
  const used=new Set(rules.flatMap(r=>r.tracks));
  const library=data.library.filter(t=>used.has(t.key)).map(({key,volume})=>({key,volume}));
  const volume=data.music==='track'?data.volume*(data.library.find(t=>t.key===data.track)?.volume??100)/100:data.volume;
  return {...data,volume,works,contact,rules,library,track:data.music==='track'?data.track:'',trackName:''};
}
async function save(req,env){
  const {revision,data}=await req.json();
  if(!Number.isSafeInteger(revision)||revision<0)problem('نسخه نامعتبر است.');
  const model=validate(data);
  const current=await readData(env);
  if(revision!==current.revision)problem('تنظیمات در صفحهٔ دیگری عوض شده. صفحه را تازه کن.',409);
  const serialized=JSON.stringify(model);
  const result=revision===0 ? await env.DB.prepare('INSERT OR IGNORE INTO portfolio (id,content,revision) VALUES (1,?,1)').bind(serialized).run()
   : await env.DB.prepare('UPDATE portfolio SET content=?,revision=revision+1 WHERE id=1 AND revision=?').bind(serialized,revision).run();
  if(!result.meta.changes)problem('تغییرات هم‌زمان ذخیره شده است. صفحه را تازه کن.',409);
  return json({data:model,revision:revision+1});
}
async function upload(req,env){
  const mime=req.headers.get('content-type')?.split(';')[0];
  const music=['audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/x-m4a','audio/aac','audio/webm'].includes(mime);
  const doc=mime==='application/pdf'?'pdf':['application/zip','application/x-zip-compressed'].includes(mime)?'zip':'';
  if(!music&&!doc&&!['image/jpeg','image/png','image/webp','image/avif'].includes(mime))problem('نوع فایل پشتیبانی نمی‌شود.');
  const limit=(music||doc?20:6)*1024*1024;
  const len=Number(req.headers.get('content-length'));
  if(!len||len>limit)problem('حجم فایل نامعتبر است.',413);
  const key=(music?'music':doc||'image')+'-'+crypto.randomUUID();
  await env.BUCKET.put(key,req.body,{httpMetadata:{contentType:mime}});
  return json({key});
}
async function serveMedia(req,env,key,isOwner){
  if(typeof key!=='string'||!idFormat.test(key))return new Response(null,{status:404});
  if(!isOwner){
    const {data}=await readData(env);
    const show=forVisitors(data);
    if(show.bio.cv!==key&&show.track!==key&&show.bio.photo!==key&&!show.library.some(t=>t.key===key)&&!show.works.some(w=>w.image===key||w.files.some(f=>f.key===key)))return new Response(null,{status:404});
  }
  const obj=await env.BUCKET.get(key,{range:req.headers});
  if(!obj)return new Response(null,{status:404});
  const h=new Headers({'Accept-Ranges':'bytes','Cache-Control':'private,max-age=3600','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});
  obj.writeHttpMetadata(h);
  if(/^(pdf|zip)-/.test(key))h.set('Content-Disposition','attachment');
  const r=obj.range;
  if(r&&r.length!==undefined&&r.offset!==undefined){
    h.set('Content-Range','bytes '+r.offset+'-'+(r.offset+r.length-1)+'/'+obj.size);
    h.set('Content-Length',r.length);
    return new Response(obj.body,{status:206,headers:h});
  }
  h.set('Content-Length',obj.size);
  return new Response(obj.body,{headers:h});
}
async function lookup(url){
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),5500);
  try{
    const res=await fetch(url,{signal:ac.signal});
    if(!res.ok)throw new Error('upstream');
    return await res.json();
  }finally{clearTimeout(timer)}
}
async function forecast(env,override=null){
  const {data,revision}=await readData(env);
  const city=override||data.city;
  const respond=w=>json({...w,city,revision,date:data.date||''});
  const place=city.lat+','+city.lon, now=Date.now();
  const row=await env.DB.prepare('SELECT weather,refreshed FROM climate WHERE id=1 AND place=?').bind(place).first();
  if(row&&now-row.refreshed<900000&&'wind' in JSON.parse(row.weather))return respond(JSON.parse(row.weather));
  try{
    const url='https://api.open-meteo.com/v1/forecast?latitude='+city.lat+'&longitude='+city.lon+'&current=temperature_2m,weather_code,cloud_cover,apparent_temperature,wind_speed_10m&daily=sunrise,sunset&timezone=auto&timeformat=unixtime&forecast_days=2';
    const {current:v,daily}=await lookup(url);
    if(!Number.isFinite(v?.weather_code)||!Number.isFinite(v.temperature_2m))throw new Error('weather');
    const weather={code:v.weather_code,temp:v.temperature_2m,cloud:v.cloud_cover,feels:v.apparent_temperature,wind:v.wind_speed_10m,sunrise:daily?.sunrise,sunset:daily?.sunset,stamp:now,place};
    if(!override)await env.DB.prepare('INSERT OR REPLACE INTO climate (id,place,weather,refreshed) VALUES (1,?,?,?)').bind(place,JSON.stringify(weather),now).run();
    return respond(weather);
  }catch{
    if(row&&now-row.refreshed<10800000)return respond({...JSON.parse(row.weather),stale:true});
    return respond({unavailable:true,place});
  }
}
async function findCity(name){
  if(!name||name.length<2||name.length>75)problem('نام شهر را بنویس.');
  const base='https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(name)+'&count=12&language=';
  const [en,fa]=await Promise.all([lookup(base+'en'),lookup(base+'fa').catch(()=>({}))]);
  const values=(en.results||[]).filter(v=>v.timezone&&v.feature_code?.startsWith('PPL')).map(v=>{
    const local=fa.results?.find(e=>e.id===v.id);
    return {en:v.name,fa:local?.name||v.name,region:[local?.admin1||v.admin1,local?.country||v.country].filter(Boolean).join('، '),lat:v.latitude,lon:v.longitude,tz:v.timezone};
  });
  return json(values);
}
function asset(path){
  const font=path.endsWith('.woff2'),ext=path.split('.').pop();
  const mime={js:'text/javascript',css:'text/css',woff2:'font/woff2',txt:'text/plain'}[ext];
  if(!mime||!Object.hasOwn(assets,path))return new Response('Not found',{status:404});
  return new Response(font?Uint8Array.from(atob(assets[path]),c=>c.charCodeAt(0)):assets[path],{headers:{'Content-Type':mime,'X-Content-Type-Options':'nosniff','Cache-Control':font?'public,max-age=2592000':'no-cache'}});
}
async function route(req,env){
  const url=new URL(req.url);
  const path=url.pathname.replace(/\/+$/,'')||'/';
  const owner=safeOwner(req,env);
  if(path==='/admin'||path.startsWith('/api/admin/')||path==='/admin.js'||path==='/admin.css'){
    if(!req.headers.get('oai-authenticated-user-id'))return Response.redirect(new URL('/signin-with-chatgpt?returnTo=%2Fadmin',url).toString(),302);
    if(!owner)return new Response('این بخش فقط برای مالک سایت است.',{status:403,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'private,no-store'}});
  }
  if(req.method==='POST'&&(!owner||req.headers.get('origin')!==url.origin||req.headers.get('x-zhivar')!=='edit'))return json({error:'دسترسی غیرمجاز'},403);
  if(path==='/api/admin/unlock'&&req.method==='POST'&&req.headers.get('content-type')?.startsWith('application/json'))return unlock(req,env);
  if(path.startsWith('/api/admin/')&&!await approved(req,env))return json({error:'برای ادامه دوباره وارد مدیریت شو.'},401);
  if(req.method==='POST'){
    if(path==='/api/admin/lock')return lock(req,env);
    if(path==='/api/admin/password')return changePassword(req,env);
    if(path==='/api/admin/save'&&req.headers.get('content-type')?.startsWith('application/json'))return save(req,env);
    if(path==='/api/admin/upload')return upload(req,env);
    return json({error:'نشانی نامعتبر'},404);
  }
  if(!['HEAD','GET'].includes(req.method))return new Response(null,{status:405});
  if(path==='/api/admin/current'&&env.HUB_MODE)return json(await readData(env));
  if(path==='/api/admin/cities')return findCity(url.searchParams.get('q')?.trim());
  if(path==='/api/admin/weather'){
    if(!url.searchParams.get('lat')||!url.searchParams.get('lon'))problem('مختصات لازم است.');
    return forecast(env,{lat:num(Number(url.searchParams.get('lat')),-90,90),lon:num(Number(url.searchParams.get('lon')),-180,180)});
  }
  if(path==='/api/weather')return forecast(env);
  if(path.startsWith('/media/'))return serveMedia(req,env,path.slice(7),owner);
  const project=path.match(/^\/work\/([a-z0-9-]+)$/);
  if(path==='/'||path==='/work'||path==='/about'||path==='/interests'||project||path==='/admin'){
    const settings=path==='/admin'?{setup:!await env.DB.prepare('SELECT 1 FROM panel_lock WHERE id=1').first()}:await readData(env);
    if(path!=='/admin'){
      const {lat,lon}=settings.data.city;
      const cache=await env.DB.prepare('SELECT weather FROM climate WHERE id=1 AND place=? AND refreshed>?').bind(lat+','+lon,Date.now()-900000).first();
      if(cache)settings.weather=JSON.parse(cache.weather);
      settings.data=forVisitors(settings.data);
      settings.data.credits=(env.catalog||[]).filter(t=>t.key===settings.data.track||settings.data.library.some(item=>item.key===t.key));
      if(project&&!settings.data.works.some(w=>w.id===project[1]))return Response.redirect(new URL('/work',url).toString(),302);
    }
    if(env.HUB_MODE&&path==='/admin')settings.hub=true;
    const dot=env.HUB_MODE?(url.searchParams.has('preview')?'':owner?assets['/hub.html']:'<a href="/login" class="z-dot" aria-label="ورود به مدیریت"></a>'):owner&&!url.searchParams.has('preview')?'<a href="/admin" class="z-dot" aria-label="ورود به مدیریت"></a>':'';
    let body=assets[path==='/admin'?'/admin.html':'/index.html'].replace('<!--OWNER_ENTRY-->',dot).replace('@@STATE@@',()=>JSON.stringify(settings).replaceAll('<','\\u003c'));
    if(env.HUB_MODE)body=body.replace('</head>','<meta name="hub-release" content="'+env.RELEASE+'" data-owner="'+owner+'" data-revision="'+(settings.revision??'')+'"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png"><script defer src="/install.js"></script></head>');
    return new Response(body,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private,no-store','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",'X-Content-Type-Options':'nosniff'}});
  }
  return asset(path);
}
export default {async fetch(request,env){
  try{return await route(request,env)}
  catch(e){if(!e.status)console.error('Request failed',e.name);return json({error:e.status?e.message:'دریافت اطلاعات ممکن نشد. دوباره امتحان کن.'},e.status||502)}
}};
