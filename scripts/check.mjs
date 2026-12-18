import {strict as assert} from 'node:assert';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
for(const name of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+name,'utf8'));
const DB={prepare(sql){
  const q=db.prepare(sql);let args=[];
  return {bind(...vals){args=vals;return this},first:()=>q.get(...args),run:()=>({meta:q.run(...args)})};
}};
const env={DB,PORTFOLIO_OWNER:'owner@example.test'};
const origin='https://portfolio.example.test';
let grant="";
async function hit(path,identity,body,src=origin){
  const headers={'x-panel':grant,'content-type':'application/json','x-zhivar':'edit',origin:src};
  if(identity){
    headers['oai-authenticated-user-id']=identity;
    headers['oai-authenticated-user-email']=identity+'@example.test';
  }
  return worker.fetch(new Request(origin+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),env);
}
const password=crypto.randomUUID();
async function get(setup=false){
  const response=await hit('/api/admin/unlock','owner',{password,setup});
  assert.equal(response.status,200);
  const {grant:proof,...cfg}=await response.json();
  grant=proof;
  return cfg;
}
assert.equal((await hit('/admin')).status,302);
assert.equal((await hit('/admin','viewer')).status,403);
assert.equal((await hit('/admin','owner')).status,200);
assert.equal((await hit('/work')).status,200);
assert.equal((await hit('/api/admin/cities?q=Paris','owner')).status,401);
assert.equal((await hit('/api/admin/unlock','viewer',{password,setup:true})).status,403);
assert.ok(!(await (await hit('/','viewer')).text()).includes('class="z-dot"'));
assert.ok((await (await hit('/','owner')).text()).includes('class="z-dot"'));
assert.ok(!(await (await hit('/admin','owner')).text()).includes('"revision"'));
const cfg=await get(true);
assert.equal((await hit('/api/admin/unlock','owner',{password:crypto.randomUUID()})).status,403);
assert.equal((await hit('/api/admin/unlock','owner',{password,setup:true})).status,409);
assert.equal(cfg.data.fa,'ژیوار');
const save='/api/admin/save';
assert.equal((await hit(save,'viewer',cfg)).status,403);
assert.equal((await hit(save,'owner',cfg,'https://example.test')).status,403);
cfg.data.city.tz='Invalid/TZ';
assert.equal((await hit(save,'owner',cfg)).status,400);
cfg.data.city.tz='Asia/Tehran';
cfg.data.date='2026-02-31';
assert.equal((await hit(save,'owner',cfg)).status,400);
cfg.data.date='2026-02-28';
cfg.data.en='Sunrise';
assert.equal((await hit(save,'owner',cfg)).status,200);
assert.equal((await hit(save,'owner',cfg)).status,409);
assert.equal((await get()).data.en,'Sunrise');
assert.equal((await get()).revision,1);
assert.equal((await hit('/api/admin/lock','owner',{})).status,200);
assert.equal((await hit(save,'owner',cfg)).status,401);
assert.equal((await get()).data.date,'2026-02-28');
console.log('Access, location validation, storage, and revision checks passed.');

import {skyName,solarTimes} from '../src/weather.js';
import {destination} from '../src/contacts.js';
import {matchRule} from '../src/sound.js';
const night={from:'sunset',to:'sunrise',tracks:['n'],weather:'any'};
const rainy={from:'21:00',to:'04:00',tracks:['r'],weather:'rain'};
const all={from:'00:00',to:'00:00',tracks:['d'],weather:'any'};
const choose=(minute,weather)=>matchRule([night,all,rainy],{sunset:1080,sunrise:360,minute},weather);
assert.equal(choose(1080,'sun'),night);
assert.equal(choose(359,'sun'),night);
assert.equal(choose(360,'sun'),all);
assert.equal(choose(1439,'rain'),rainy);
assert.equal(choose(90,'rain'),rainy);
assert.equal(choose(240,'rain'),night);
assert.equal(choose(1300,'snow'),night);
assert.equal(matchRule([night],{sunset:null,sunrise:null,minute:144},'sun'),undefined);
assert.equal(skyName({code:45}),'fog');
assert.equal(skyName({code:85}),'snow');
assert.equal(skyName({code:61}),'rain');
assert.equal(skyName({unavailable:true}),'');
const time=new Date('2026-06-01T23:30:00Z');
const sun=solarTimes(cfg.data.city,{sunrise:[Date.parse('2026-06-02T02:00:00Z')/1000],sunset:[Date.parse('2026-06-02T16:00:00Z')/1000]},time);
assert.deepEqual(sun,{sunrise:330,sunset:1170,minute:180});
assert.equal(destination('phone','09120000000'),'tel:+989120000000');
assert.equal(destination('email','name@example.test'),'mailto:name@example.test');
assert.equal(destination('telegram','@test123'),'https://t.me/test123');
const session=await get();
session.data.contact.phone={value:'۰۹۱۲ ۰۰۰ ۰۰۰۰',show:false};
session.data.contact.telegram={value:'@tester',show:true};
session.data.bio.nowFa='خبرها';
assert.equal(session.data.works.length,4);
assert.equal(session.data.interests.length,4);
assert.equal(session.data.bio.skillsEn.split('\n').length,5);
assert.equal((await hit('/interests','viewer')).status,200);
assert.equal(session.data.music,'piano');
for(const w of session.data.works){
  assert.equal((await hit('/work/'+w.id,'viewer')).status,200);
  for(const lang of ['Fa','En']){
    assert.ok(w['method'+lang]);assert.equal(w['outcomes'+lang].split('\n').length,3);
  }
}
session.data.interests[0].en='Research topic';
const audio='music-'+crypto.randomUUID(),spare='music-'+crypto.randomUUID();
session.data.music='schedule';
session.data.library=[audio,spare].map(key=>({key,volume:65,name:'private name'}));
session.data.rules=[{...night,tracks:[audio]}];
session.data.works=[{id:'hidden',fa:'private draft',draft:true},{id:'working',en:'Visible work',image:''}];
const saveNext=async()=>hit(save,'owner',session);
session.data.rules[0].from='25:30';
assert.equal((await saveNext()).status,400);
session.data.rules[0].from='sunset';
session.data.contact.website={value:'bad link',show:true};
assert.equal((await saveNext()).status,400);
session.data.contact.website.value='';
assert.equal((await saveNext()).status,200);
const html=await (await hit('/about','viewer')).text();
const model=JSON.parse(html.split('id="data" type="application/json">')[1].split('</script>')[0]).data;
assert.equal(model.contact.telegram.value,'tester');
assert.ok(!model.contact.phone);
assert.equal(model.interests[0].en,'Research topic');
assert.ok(!html.includes('private draft')&&!html.includes('private name')&&!html.includes(spare));
assert.equal(model.library.length,1);
assert.equal(model.library[0].key,audio);
assert.equal(model.works.length,1);
assert.equal(model.works[0].image,'');
assert.equal((await hit('/work/hidden','viewer')).status,302);
assert.equal((await hit('/work/working','viewer')).status,200);
assert.equal((await get()).data.contact.phone.value,'09120000000');
console.log('Local time, solar boundaries, weather, contact visibility, interests and work checks passed.');
