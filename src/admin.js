import {soundtrack,matchRule} from '/sound.js';
import {solarTimes,skyName} from '/weather.js';
import {channels} from '/contacts.js';
const $=s=>document.querySelector(s);
const {setup,hub}=JSON.parse($('#data').textContent);
if(setup){
  $('#entryTitle').textContent='ساخت رمز مدیریت';
  $('#verify').hidden=$('#setupNote').hidden=false;
  $('#confirm').required=true;
  $('#password').autocomplete='new-password';
  $('#entry button').textContent='ساخت رمز و ورود';
}
$('#entry').onsubmit=async e=>{
  e.preventDefault();
  const message=$('#loginStatus'),button=$('#entry button'),password=$('#password').value;
  button.disabled=true;message.hidden=true;
  try{
    if(setup&&password!==$('#confirm').value)throw Error('رمز و تکرارش یکسان نیستند.');
    const r=await fetch('/api/admin/unlock',{method:'POST',headers:{'Content-Type':'application/json','X-Zhivar':'edit'},body:JSON.stringify({setup,password})});
    if(!r.headers.get('content-type')?.includes('application/json'))throw Error('حساب مالک را بررسی کن و دوباره وارد شو.');
    const {grant,error,...cfg}=await r.json();
    if(!r.ok||!grant)throw Error(error||'ورود انجام نشد.');
    $('#entry').reset();$('.entry').hidden=true;$('header').hidden=$('main').hidden=false;
    initialize(cfg,grant);
  }catch(err){message.textContent=err.message;message.hidden=false;button.disabled=false}
};
window.addEventListener('pageshow',e=>{if(!hub&&e.persisted)location.reload()});
function initialize(cfg,grant){
  $('.brand strong').textContent=cfg.data.fa;
const adminFetch=(url,options={})=>fetch(url,{...options,headers:{...options.headers,'X-Panel':grant}});
const draft=cfg.data;
let pending=0, dirty=false, saving=false, timer, manual=false;
if(hub)window.hubBusy=()=>dirty||saving||pending>0;
function changed(){dirty=true;$('#save').textContent='ذخیرهٔ تغییرات •'}
function warn(message,error=false){
  const s=$('#status');s.textContent=message;s.hidden=false;s.className=error?'error':'';
  clearTimeout(timer);timer=setTimeout(()=>s.hidden=true,error?7000:3500);
}
function busy(){$('#save').disabled=saving||pending>0}
async function post(endpoint,body,type){
  const res=await adminFetch('/api/admin/'+endpoint,{method:'POST',body,headers:{'Content-Type':type,'X-Zhivar':'edit'}});
  if(!res.headers.get('content-type')?.includes('application/json'))throw Error('نشست معتبر نیست. دوباره وارد مدیریت شو.');
  const value=await res.json();if(!res.ok)throw Error(value.error||'ذخیره انجام نشد.');return value;
}
let nextRoute=null,previewLang=null;
let stop=null;
function showPane(name){
  if(stop)stopMusic();
  nextRoute=name==='profile'?'/about':name==='interests'?'/interests':name==='works'?'/work':'/';
  preview();

  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===name));
  document.querySelectorAll('.pane').forEach(p=>p.hidden=p.id!==name);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>showPane(b.dataset.id));
const zones=Intl.supportedValuesOf?.('timeZone')||[];
function addZone(value){
  if(![...$('#timezone').options].some(opt=>opt.value===value))$('#timezone').add(new Option(value.replaceAll('_',' '),value));
}
for(const z of ['UTC',...zones])addZone(z);
function loadCity(c){
  draft.city={fa:c.fa,en:c.en,lat:c.lat,lon:c.lon,tz:c.tz};
  addZone(c.tz);
  $('#cityFa').value=c.fa;$('#cityEn').value=c.en;$('#lat').value=c.lat;$('#lon').value=c.lon;$('#timezone').value=c.tz;
}
const presets=[
 ['سنندج','Sanandaj',35.315,46.999],['تهران','Tehran',35.6892,51.389],['شیراز','Shiraz',29.5918,52.5837],['سقز','Saqqez',36.2499,46.2735],['مریوان','Marivan',35.526,46.177],['کرمانشاه','Kermanshah',34.314,47.065],['رشت','Rasht',37.28,49.58],['تبریز','Tabriz',38.08,46.29],['اصفهان','Isfahan',32.65,51.67],['مشهد','Mashhad',36.3,59.61],['ساری','Sari',36.564,53.06],['بانه','Baneh',35.997,45.885],['مهاباد','Mahabad',36.765,45.723],['کرج','Karaj',35.83,50.99],['لندن','London',51.507,-.128,'Europe/London'],['استانبول','Istanbul',41.01,28.97,'Europe/Istanbul'],['سلیمانیه','Sulaymaniyah',35.56,45.44,'Asia/Baghdad']
].map(([fa,en,lat,lon,tz='Asia/Tehran'])=>({fa,en,lat,lon,tz}));
const frame=$('iframe');
let weather=null,weatherTimer,weatherSequence=0;
function report(){
  const seq=++weatherSequence;
  const {fa,en,lat,lon}=draft.city;
  $('#place').textContent=fa+' · '+en;
  clearTimeout(weatherTimer);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){$('#report').textContent='مختصات نامعتبر';return}
  if(weather?.place!==lat+','+lon)weather=null;
  $('#report').textContent='دریافت هوا…';
  weatherTimer=setTimeout(async()=>{
    try{
      const res=await adminFetch('/api/admin/weather?lat='+lat+'&lon='+lon);
      if(!res.ok)throw Error();
      const value=await res.json();
      if(seq!==weatherSequence)return;
      if(value.unavailable)throw Error();
      weather=value;
      const mode=[45,48].includes(value.code)?'مه‌آلود':(value.code>=71&&value.code<=77)||[85,86].includes(value.code)?'برفی':value.code>=51?'بارانی':value.code>=2||value.cloud>=60?'ابری':'صاف';
      const temp=document.createElement('bdi');temp.dir='ltr';
      temp.textContent=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(Math.abs(value.temp)<.5?0:value.temp)+'°C';
      $('#report').replaceChildren(mode+' · ',temp,value.stale?' (قبلی)':'');
    }catch{
      if(seq!==weatherSequence)return;
      weather={unavailable:true,place:lat+','+lon};$('#report').textContent='هوا فعلاً در دسترس نیست';
    }
    preview();
  },300);
}
$('#dateMode').value=draft.date?'custom':'now';
$('#customDate').value=draft.date||'';
$('#calendarField').hidden=!draft.date;
$('#dateMode').onchange=()=>{
  const custom=$('#dateMode').value==='custom';
  $('#calendarField').hidden=!custom;
  if(custom&&!$('#customDate').value)$('#customDate').value=new Intl.DateTimeFormat('sv-SE',{timeZone:draft.city.tz,calendar:'gregory'}).format(new Date());
  draft.date=custom?$('#customDate').value:'';changed();preview();
};
$('#customDate').oninput=()=>{draft.date=$('#customDate').value;changed();preview()};
$('#lock').onclick=async()=>{
  if(dirty&&!confirm('تغییرات ذخیره‌نشده کنار گذاشته بشه؟'))return;
  dirty=false;
  try{await post('lock','{}','application/json')}finally{location.replace('/')}
};
$('#change').onsubmit=async e=>{
  e.preventDefault();const replacement=$('#newPass').value;
  if(replacement!==$('#repeatPass').value)return warn('رمز جدید و تکرارش یکسان نیستند.',true);
  try{await post('password',JSON.stringify({replacement}),'application/json');$('#change').reset();warn('رمز مدیریت عوض شد.')}
  catch(err){warn(err.message,true)}
};
let nextPaint;
function preview(){
  clearTimeout(nextPaint);
  nextPaint=setTimeout(()=>{
    const city=draft.city;
    if(!Number.isFinite(city.lat)||!Number.isFinite(city.lon)||Math.abs(city.lat)>90||Math.abs(city.lon)>180)return;
    if(!manual){
      const now=new Intl.DateTimeFormat('en-GB',{timeZone:city.tz,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date());
      const [h,m]=now.split(':').map(Number);$('#clock').value=60*h+m;
    }
    const minute=+$('#clock').value;
    $('#hour').textContent=[Math.floor(minute/60),minute%60].map(v=>String(v).padStart(2,'0')).join(':');

    audioStatus();
    frame.contentWindow?.postMessage({type:'landscape',season:$('#season').value===''?null:+$('#season').value,city,weather,route:nextRoute,lang:previewLang,bio:draft.bio,interests:draft.interests,contact:draft.contact,date:draft.date||'',fa:draft.fa,en:draft.en,time:manual?minute:null,sky:$('#sky').value===''?null:+$('#sky').value},location.origin);
    nextRoute=previewLang=null;
  },36);
}
frame.onload=()=>{
  const pane=$('nav [aria-pressed=true]').dataset.id;
  nextRoute=pane==='profile'?'/about':pane==='interests'?'/interests':pane==='works'?'/work':'/';previewLang=draft.language;preview();
};frame.src=frame.dataset.src;
$('#clock').oninput=()=>{manual=true;preview()};
$('#sky').onchange=$('#season').onchange=preview;
$('#reset').onclick=()=>{manual=false;$('#season').value=$('#sky').value='';report();preview()};
$('#lookup').onsubmit=async e=>{
  e.preventDefault();const q=$('#query').value.trim().toLowerCase();
  if(q.length<2){warn('حداقل دو حرف از نام شهر رو بنویس.',true);return}
  const results=$('#results');results.textContent='در حال جست‌وجو…';
  const list=presets.filter(c=>c.fa.includes(q)||c.en.toLowerCase().includes(q));
  try{
    const req=await adminFetch('/api/admin/cities?q='+encodeURIComponent(q));
    if(req.ok)for(const c of await req.json()){
      if(!list.some(v=>Math.abs(v.lat-c.lat)+Math.abs(v.lon-c.lon)<.18))list.push(c);
    }
  }catch{}
  if(q!==$('#query').value.trim().toLowerCase())return;
  results.textContent=list.length?'':'شهری پیدا نشد. املای انگلیسی یا ورود دستی مختصات رو امتحان کن.';
  for(const c of list.slice(0,7)){
    const b=document.createElement('button');b.type='button';
    const main=document.createElement('span'),small=document.createElement('small');
    main.textContent=c.fa===c.en?c.fa:c.fa+' · '+c.en;small.textContent=c.region||c.tz; b.append(main,small);
    b.onclick=()=>{loadCity(c);manual=false;$('#season').value=$('#sky').value='';report();results.replaceChildren();$('#query').value='';changed();preview()};
    results.append(b);
  }
};
$('#query').oninput=()=>$('#results').replaceChildren();
loadCity(draft.city);report();setInterval(()=>{if(!document.hidden)report()},900000);
for(const [id,key] of [['cityFa','fa'],['cityEn','en'],['timezone','tz'],['lat','lat'],['lon','lon']]){
  const field=$('#'+id);
  field.oninput=()=>{
    draft.city[key]=field.type==='number'?field.valueAsNumber:field.value.trim();
    changed();
    if(field.type==='number')report();
    else $('#place').textContent=draft.city.fa+' · '+draft.city.en;
    if(field.checkValidity()&&field.value!=='')preview();
  };
}
for(const [id,key] of [['nameFa','fa'],['nameEn','en']]){
  const field=$('#'+id);field.value=draft[key];field.oninput=()=>{draft[key]=field.value.trim();changed();preview()};
}
function node(tag,value,cls){
  const el=document.createElement(tag);
  if(value)el.textContent=value;
  if(cls)el.className=cls;
  return el;
}
function button(label,action,cls){
  const b=node('button',label,cls);b.type='button';b.onclick=action;return b;
}
$('#language').value=draft.language;
$('#language').onchange=e=>{draft.language=e.target.value;previewLang=draft.language;changed();preview()};
for(const f of document.querySelectorAll('[data-bio]')){
  f.value=draft.bio[f.dataset.bio];
  f.oninput=()=>{draft.bio[f.dataset.bio]=f.value.trim();changed();preview()};
}
for(const [key,[name,,hint]] of Object.entries(channels)){
  const current=draft.contact[key],row=node('div','','channel');
  const label=node('label',name),field=node('input');
  field.type=key==='email'?'email':key==='phone'?'tel':['github','linkedin','website'].includes(key)?'url':'text';
  field.id='contact-'+key;field.dir='ltr';field.maxLength=500;field.placeholder=hint;
  field.value=current.value;label.append(field);
  const toggle=node('label','','check'),box=node('input');
  box.type='checkbox';box.checked=current.show;box.setAttribute('aria-label','نمایش '+name);toggle.append(box,'نمایش');
  field.oninput=()=>{current.value=field.value.trim();changed();preview()};
  box.onchange=()=>{current.show=box.checked;changed();preview()};
  row.append(label,toggle);$('#channels').append(row);
}
function stopMusic(){
  if(stop)stop();stop=null;
  $('#listen').textContent='شنیدن آهنگ';
  document.querySelectorAll('#tracks .test').forEach(b=>b.textContent='پخش');
}
function testSound(b,config){
  const already=b.dataset.playing==='true';
  if(!already&&!config.volume)return warn('برای شنیدن آهنگ، بلندی صدا رو بیشتر کن.');
  stopMusic();
  if(already){audioStatus();return}
  const end=soundtrack(config);stop=()=>{end();b.dataset.playing='false'};
  b.dataset.playing='true';b.textContent='توقف';
}
function plannedTrack(){
  const mode=draft.music;
  if(mode==='off'||mode==='piano')return null;
  let key=draft.track;
  if(mode==='schedule'){
    const times=solarTimes(draft.city,weather);
    if(manual)times.minute=+$('#clock').value;
    const sky=$('#sky').value;
    const rule=matchRule(draft.rules,times,sky===''?skyName(weather):['sun','cloud','rain','snow','fog'][+sky]);
    key=rule?.tracks[0];
    const label=rule?.name||'بازهٔ فعال';
    $('#playing').textContent=rule?label+' · '+(draft.library.find(t=>t.key===key)?.name||'')+(rule.shuffle?' (پخش تصادفی)':''):'برای این ساعت و هوا آهنگی انتخاب نشده.';
  }
  return draft.library.find(t=>t.key===key);
}
function audioStatus(){
  $('#playing').textContent='';
  const t=plannedTrack();
  $('#listen').disabled=!stop&&(draft.volume===0||draft.music!=='piano'&&!t);
}
function updateAudio(){
  $('#music').value=draft.music;
  $('#volume').value=draft.volume;
  $('#level').textContent=draft.volume+'٪';
  $('#audioTest').hidden=draft.music==='off';
  $('#single').hidden=draft.music!=='track';
  $('#schedule').hidden=draft.music!=='schedule';
  $('#singleTrack').replaceChildren(...draft.library.map(t=>new Option(t.name,t.key)));
  $('#singleTrack').value=draft.track;
  audioStatus();
}
$('#music').onchange=e=>{stopMusic();draft.music=e.target.value;changed();updateAudio()};
$('#volume').oninput=e=>{stopMusic();draft.volume=+e.target.value;changed();updateAudio()};
$('#singleTrack').onchange=e=>{stopMusic();draft.track=e.target.value;changed();audioStatus()};
$('#listen').onclick=()=>{
  const track=plannedTrack();
  testSound($('#listen'),track?{music:'track',track:track.key,volume:draft.volume*track.volume/100}:draft);
};
async function upload(file,kind){
  const limit=(kind==='image'?6:20)*1024*1024;
  if(!file||!file.size||file.size>limit)throw Error('حجم فایل باید حداکثر '+limit/1024/1024+' مگابایت باشه.');
  let type=file.type;
  if(kind==='doc'){
    if(!/\.(zip|pdf)$/i.test(file.name))throw Error('فایل باید از نوع PDF یا ZIP باشه.');
    type=/\.zip$/i.test(file.name)?'application/zip':'application/pdf';
  }else if(kind==='music'){
    if(!type&&/\.mp3$/i.test(file.name))type='audio/mpeg';
    if(!type?.startsWith('audio/'))throw Error('یک فایل صوتی انتخاب کن.');
  }else if(!type?.startsWith('image/'))throw Error('یک تصویر انتخاب کن.');
  pending++;busy();warn('در حال بارگذاری…');
  try{
    const key=(await post('upload',file,type)).key;
    changed();warn('فایل بارگذاری شد. برای اعمال روی سایت، تغییرات رو ذخیره کن.');return key;
  }finally{pending--;busy()}
}
function imageField(item,key,input,img,clear){
  function draw(){
    img.hidden=clear.hidden=!item[key];
    if(item[key])img.src='/media/'+item[key];else img.removeAttribute('src');
  }
  draw();
  input.onchange=async()=>{
    if(!input.files.length)return;
    input.disabled=true;
    try{item[key]=await upload(input.files[0],'image');draw();preview()}
    catch(e){warn(e.message,true)}finally{input.disabled=false;input.value=''}
  };
  clear.onclick=()=>{item[key]='';changed();draw();preview()};
}
imageField(draft.bio,'photo',$('#avatar'),$('#photo'),$('#noAvatar'));
function listTracks(){
  const box=$('#tracks');box.replaceChildren();
  for(const track of draft.library){
    const row=node('article'),line=node('div','','line'),name=node('input');
    name.type='text';name.value=track.name;name.dir='auto';name.maxLength=190;name.setAttribute('aria-label','نام آهنگ');
    name.oninput=()=>{track.name=name.value.trim();changed();updateAudio();listRules()};
    const test=button('پخش',()=>testSound(test,{music:'track',track:track.key,volume:track.volume*draft.volume/100}),'test');
    const remove=button('حذف',()=>{
      if(!confirm('آهنگ از کتابخانه و همهٔ بازه‌ها برداشته بشه؟'))return;
      stopMusic();
      draft.library=draft.library.filter(t=>t!==track);
      for(const r of draft.rules)r.tracks=r.tracks.filter(k=>k!==track.key);
      if(draft.track===track.key)draft.track=draft.library[0]?.key||'';
      if(!draft.track&&draft.music==='track')draft.music='off';
      changed();listTracks();listRules();updateAudio();
    },'remove');
    line.append(name,test,remove);
    const set=node('label','','track-volume'),range=node('input'),value=node('output',track.volume+'٪');
    range.type='range';range.dir='ltr';range.value=track.volume;range.setAttribute('aria-label','بلندی صدای '+track.name);
    range.oninput=()=>{stopMusic();track.volume=+range.value;value.textContent=range.value+'٪';changed()};
    set.append(range,value);row.append(line,set);box.append(row);
  }
}
$('#track').onchange=async e=>{
  const field=e.target,files=[...field.files];if(!files.length)return;
  stopMusic();field.disabled=true;
  try{
    for(const f of files){
      if(draft.library.length>=80)throw Error('حداکثر ۸۰ آهنگ قابل ذخیره است.');
      const key=await upload(f,'music');
      draft.library.push({key,name:f.name.slice(0,190),volume:100});
      if(!draft.track)draft.track=key;
    }
  }catch(err){warn(err.message,true)}
  finally{field.disabled=false;field.value='';listTracks();listRules();updateAudio()}
};
function order(el,arr,i,refresh,what){
  const find=s=>el.querySelector(s);
  const move=d=>{const [item]=arr.splice(i,1);arr.splice(i+d,0,item);changed();refresh()};
  find('.up').disabled=i===0;find('.down').disabled=i===arr.length-1;
  find('.up').onclick=()=>move(-1);find('.down').onclick=()=>move(1);
  find('.remove').onclick=()=>{if(confirm('این '+what+' رو از فهرست بردارم؟')){arr.splice(i,1);changed();refresh()}};
}
function listRules(){
  const list=$('#rules');list.replaceChildren();
  draft.rules.forEach((r,i)=>{
    const el=$('#rule').content.firstElementChild.cloneNode(true);
    const find=s=>el.querySelector(s);
    find('b').textContent='بازهٔ '+(i+1).toLocaleString('fa');
    const update=()=>{stopMusic();changed();audioStatus()};
    for(const key of ['from','to']){
      const selector=find('.'+key),clock=find('.'+key+'Time');
      selector.value=['sunrise','sunset'].includes(r[key])?r[key]:'fixed';
      clock.hidden=selector.value!=='fixed';
      clock.value=clock.hidden?(key==='from'?'06:00':'18:00'):r[key];
      clock.oninput=()=>{r[key]=clock.value;update()};
      selector.onchange=()=>{clock.hidden=selector.value!=='fixed';r[key]=clock.hidden?selector.value:clock.value;update()};
    }
    find('.name').value=r.name;find('.name').oninput=e=>{r.name=e.target.value.trim();update()};
    find('.weather').value=r.weather;find('.weather').onchange=e=>{r.weather=e.target.value;update()};
    find('.shuffle').checked=r.shuffle;find('.shuffle').onchange=e=>{r.shuffle=e.target.checked;update()};
    const choices=find('.choices');
    choices.append(node('small',draft.library.length?'آهنگ‌ها رو به ترتیب دلخواه تیک بزن.':'اول یک آهنگ به کتابخانه اضافه کن.'));
    for(const t of draft.library){
      const label=node('label','','check'),box=node('input'),info=node('bdi');
      box.type='checkbox';box.checked=r.tracks.includes(t.key);
      const number=()=>{const n=r.tracks.indexOf(t.key);info.textContent=(n<0?'':(n+1).toLocaleString('fa')+' · ')+t.name};
      number();choices.addEventListener('number',number);
      box.onchange=()=>{
        if(box.checked)r.tracks.push(t.key);else r.tracks=r.tracks.filter(k=>k!==t.key);
        choices.dispatchEvent(new Event('number'));update();
      };
      label.append(box,info);choices.append(label);
    }
    order(el,draft.rules,i,()=>{listRules();audioStatus()},'بازه');
    list.append(el);
  });
  audioStatus();
}
$('#addRule').onclick=()=>{
  if(draft.rules.length>=40)return warn('حداکثر ۴۰ بازه می‌تونی داشته باشی.',true);
  const [name,from,to]=[['صبح','sunrise','12:00'],['ظهر','12:00','16:00'],['عصر','16:00','sunset'],['شب','sunset','sunrise']][draft.rules.length]||['','00:00','00:00'];
  draft.rules.push({name,from,to,weather:'any',tracks:[],shuffle:false});
  changed();listRules();$('#rules article:last-child .name').focus();
};
listTracks();listRules();updateAudio();
$('#clearCv').hidden=!draft.bio.cv;
$('#clearCv').onclick=()=>{draft.bio.cv='';$('#clearCv').hidden=true;changed();preview()};
$('#cv').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    if(!/\.pdf$/i.test(f.name))throw Error('رزومه باید PDF باشه.');
    draft.bio.cv=await upload(f,'doc');$('#clearCv').hidden=false;preview();
  }catch(err){warn(err.message,true)}finally{e.target.value=''}
};
function listTopics(){
  const list=$('#topics');list.replaceChildren();
  draft.interests.forEach((item,i)=>{
    const el=$('#topic').content.firstElementChild.cloneNode(true);
    const label=el.querySelector('b');
    const title=()=>label.textContent=item.fa||item.en||'علاقهٔ جدید';
    title();
    for(const f of el.querySelectorAll('[data-key]')){
      const key=f.dataset.key;f.value=item[key]||'';
      f.oninput=()=>{item[key]=f.value.trim();title();changed();preview()};
    }
    order(el,draft.interests,i,()=>{listTopics();preview()},'علاقه');list.append(el);
  });
}
$('#newInterest').onclick=()=>{
  if(draft.interests.length>=30)return warn('حداکثر ۳۰ علاقه قابل ذخیره است.',true);
  draft.interests.unshift({});listTopics();changed();$('#topics input').focus();
};
listTopics();
function listWorks(){
  const list=$('#items');list.replaceChildren();
  draft.works.forEach((item,i)=>{
    const el=$('#project').content.firstElementChild.cloneNode(true);
    const find=s=>el.querySelector(s);
    find('b').textContent='کار '+(i+1).toLocaleString('fa');
    function link(){
      find('.permalink').hidden=!savedIds.has(item.id)||item.draft;
      find('.permalink').href='/work/'+item.id;
    }
    link();
    for(const f of el.querySelectorAll('[data-key]')){
      const key=f.dataset.key,check=f.type==='checkbox';
      if(check)f.checked=!!item[key];else f.value=item[key]||'';
      f.oninput=()=>{item[key]=check?f.checked:f.value.trim();changed();link()};
    }
    imageField(item,'image',find('.cover'),find('img'),find('.clear'));
    function files(){
      const list=find('.attachments');list.replaceChildren();
      for(const f of item.files){
        const row=node('div','','line'),label=node('a',f.name);label.dir='auto';label.href='/media/'+f.key;label.download=f.name;
        row.append(label,button('برداشتن',()=>{item.files=item.files.filter(v=>v!==f);files();changed()}));list.append(row);
      }
    }
    files();
    const docs=find('.docs');
    docs.onchange=async()=>{
      docs.disabled=true;
      try{
        for(const f of [...docs.files]){
          if(item.files.length>=8)throw Error('حداکثر ۸ پیوست برای هر کار مجازه.');
          const key=await upload(f,'doc');
          item.files.push({key,name:f.name.slice(0,190),kind:key.split('-')[0],size:f.size});files();
        }
      }catch(err){warn(err.message,true)}finally{docs.disabled=false;docs.value=''}
    };
    order(el,draft.works,i,listWorks,'کار');
    list.append(el);
  });
}
$('#new').onclick=()=>{
  if(draft.works.length>=60){warn('حداکثر ۶۰ کار قابل ذخیره است.',true);return}
  draft.works.unshift({id:crypto.randomUUID(),fa:'',en:'',faText:'',enText:'',link:'',image:'',files:[]});
  changed();listWorks();$('#items [data-key="fa"]').focus();
};
let savedIds=new Set(draft.works.filter(w=>!w.draft).map(w=>w.id));
listWorks();preview();
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
$('#save').onclick=async()=>{
  if(pending||saving)return;
  if($('#dateMode').value==='custom'&&(!draft.date||!$('#customDate').checkValidity())){showPane('location');warn('تاریخ میلادی معتبر را وارد کن.',true);return}
  if(!draft.fa||!draft.en){showPane('profile');warn('هر دو نام رو وارد کن.',true);return}
  if(!draft.city.fa||!draft.city.en||!Number.isFinite(draft.city.lat)||!Number.isFinite(draft.city.lon)||Math.abs(draft.city.lat)>90||Math.abs(draft.city.lon)>180){showPane('location');warn('نام و مختصات شهر رو بررسی کن.',true);return}
  if(draft.interests.some(i=>!i.fa&&!i.en)){showPane('interests');warn('برای هر علاقه دست‌کم یک عنوان بنویس.',true);return}
  if(draft.works.some(w=>!w.fa&&!w.en)){showPane('works');warn('برای هر کار دست‌کم یک عنوان بنویس.',true);return}
  if(draft.music==='track'&&!draft.track){showPane('audio');warn('اول فایل آهنگ رو انتخاب کن.',true);return}
  if(draft.library.some(t=>!t.name)){showPane('audio');warn('برای هر آهنگ یک نام بنویس.',true);return}
  if(draft.rules.some(r=>!r.from||!r.to||!r.tracks.length)||draft.music==='schedule'&&!draft.rules.length){
    showPane('audio');$('#schedule').hidden=false;warn('ساعت شروع، پایان و آهنگ هر بازه رو مشخص کن یا بازهٔ خالی رو بردار.',true);return
  }
  draft.trackName=draft.library.find(t=>t.key===draft.track)?.name||'';
  saving=true;busy();const body=JSON.stringify(cfg);
  try{
    const value=await post('save',body,'application/json');
    if(body===JSON.stringify(cfg)){dirty=false;$('#save').textContent='ذخیرهٔ تغییرات'}
    savedIds=new Set(value.data.works.filter(w=>!w.draft).map(w=>w.id));listWorks();
    cfg.revision=value.revision;warn('تغییرات روی سایت ذخیره شد.');
    frame.src='/?preview&v='+cfg.revision;
  }catch(e){warn(e.message,true)}finally{saving=false;busy()}
};

}

if(hub){
  document.querySelector('.entry').hidden=true
  fetch('/api/admin/current').then(async response=>{
    if(!response.ok)throw Error()
    const cfg=await response.json()
    $('header').hidden=$('main').hidden=false
    initialize(cfg,'session')
    const home=document.querySelector('a[href="/"]')
    if(home){home.removeAttribute('target');home.textContent='خانه'}
  }).catch(()=>location.replace('/'))
}
