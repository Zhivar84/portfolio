export function soundtrack(data) {
  let ac,main,next,step=0,timer,playing=false,player;
function schedule(){
  if(!ac||!playing||ac.state!=='running')return;
  const seq=[[50,57,64,66,69,64,62,57],[47,54,61,62,66,61,57,54],[43,50,57,62,66,62,59,57],[45,52,57,61,64,69,66,64]];
  const tune=[78,76,73,74,71,69,73,69,66,69,74,76,73,71,69,64];
  if(next<ac.currentTime)next=ac.currentTime+.04;
  const note=(m,t,v,len)=>{
    const f=440*2**((m-69)/12);
    for(const [mult,vol,dec] of [[1,1,1],[2.001,.23,.65],[3.002,.054,.31]]){
      const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f*mult;
      g.gain.setValueAtTime(.00001,t);g.gain.exponentialRampToValueAtTime(v*vol,t+.045);
      g.gain.exponentialRampToValueAtTime(.00001,t+len*dec);
      o.connect(g).connect(main);o.start(t);o.stop(t+len*dec+.08);
    }
  };
  while(next<ac.currentTime+.43){
    const row=Math.floor(step/8)%4;
    if(step%8!==7)note(seq[row][step%8],next,step%4===0?.115:.062,4.6);
    if(step%4===0)note(tune[(step/4)%16],next+.065,.075,4);
    step++;next+=.57;
  }
}

  const volume=data.volume/100;
  if(data.music==='track'&&data.track){
    player=new Audio('/media/'+data.track);
    player.loop=true;player.volume=volume;
  }
  async function tryStart(){
    if(playing||!volume||data.music==='off')return;
    try{
      if(player){await player.play()}
      else{
        if(!ac){
          ac=new AudioContext();
          main=ac.createGain();main.gain.value=volume;main.connect(ac.destination);
          const delay=ac.createDelay();delay.delayTime.value=.435;
          const send=ac.createGain();send.gain.value=.21;main.connect(delay).connect(send);send.connect(delay);send.connect(ac.destination);
        }
        if(ac.state!=='running')await ac.resume();
        if(ac.state!=='running'||playing)return;
        next=ac.currentTime+.05;
      }
      playing=true;
      if(!player){schedule();timer=setInterval(schedule,220)}
      events.forEach(e=>window.removeEventListener(e,tryStart));
    }catch{}
  }
  const events=['pointerdown','keydown','touchend','click'];
  events.forEach(e=>window.addEventListener(e,tryStart,{passive:true}));
  tryStart();
  return ()=>{events.forEach(e=>window.removeEventListener(e,tryStart));playing=false;clearInterval(timer);if(player)player.pause();if(ac)ac.close().catch(()=>{})};
}

export function matchRule(rules,times,sky){
  const parse=x=>x==='sunrise'||x==='sunset'?times[x]:x?Number(x.slice(0,2))*60+Number(x.slice(3)):null;
  const fits=r=>{
    const a=parse(r.from),b=parse(r.to),m=times.minute;
    if(a===null||b===null||!r.tracks.length)return false;
    return a<b?m>=a&&m<b:m>=a||m<b;
  };
  return rules.find(r=>r.weather===sky&&fits(r))||rules.find(r=>r.weather==='any'&&fits(r));
}

export function scheduledPlayer(model,onChange=null){
  let enabled=!onChange;
  const volumes=new Map(model.library.map(t=>[t.key,t.volume/100*model.volume/100]));
  let rule=null,current=null,previous=null,timer=null,stamp=0,failed=new Set();
  const gestures=['pointerdown','keydown','touchend','click'];
  function release(t){
    if(!t)return;
    t.audio.onended=t.audio.onerror=null;
    t.audio.pause();t.audio.removeAttribute('src');t.audio.load();
  }
  function next(){
    const pool=rule?.tracks.filter(k=>volumes.has(k)&&!failed.has(k))||[];
    if(!pool.length)return null;
    if(rule.shuffle){
      const options=pool.length>1?pool.filter(k=>k!==current?.key):pool;
      return options[Math.floor(Math.random()*options.length)];
    }
    return pool[(pool.indexOf(current?.key)+1)%pool.length];
  }
  function retry(){if(current?.audio.paused&&!current.audio.ended)start(current)}
  function listen(value){
    for(const type of gestures)window[value?'addEventListener':'removeEventListener'](type,retry);
  }
  function start(t){
    onChange?.(t.key,'loading');
    t.audio.play().then(()=>{
      if(t!==current||!enabled)return;
      onChange?.(t.key,'playing');
      t.started=true;stamp=performance.now();listen(false);failed.clear();
    }).catch(e=>{
      if(t!==current||e.name==='AbortError')return;
      if(e.name==='NotAllowedError'&&onChange){
        enabled=false;onChange(null,'blocked');
      }else if(e.name==='NotAllowedError')listen(true);else skip(t);
    });
  }
  function skip(t){
    if(t!==current)return;
    failed.add(t.key);switchTo(next());
  }
  function switchTo(key){
    if(!key)onChange?.(null,failed.size?'error':'paused');
    listen(false);
    release(previous);previous=current;current=null;
    if(previous){
      previous.audio.onended=previous.audio.onerror=null;
      previous.level=previous.audio.volume;
    }
    stamp=performance.now();
    if(key){
      const audio=new Audio('/media/'+key);
      const t=current={audio,key,started:false,fade:!!previous&&!previous.audio.paused};
      audio.volume=t.fade?0:volumes.get(key);
      audio.onerror=()=>skip(t);
      audio.onended=()=>{if(t===current)switchTo(next())};
      start(t);
    }
    if(!timer)timer=setInterval(blend,100);
  }
  function blend(){
    const progress=Math.min(1,(performance.now()-stamp)/3200);
    if(previous){
      previous.audio.volume=previous.level*(1-progress);
      if(progress===1){release(previous);previous=null}
    }
    if(current?.started){
      const {audio,key}=current;
      audio.volume=volumes.get(key)*(current.fade?progress:1);
      if(progress===1&&audio.duration>6.5&&audio.duration-audio.currentTime<3.2&&!audio.paused)switchTo(next());
    }
    if(!previous&&!current){clearInterval(timer);timer=null}
  }
  const update=(times,sky)=>{
    const found=matchRule(model.rules,times,sky)||null;
    if(found===rule)return;
    rule=found;failed.clear();
    if(enabled)switchTo(next());
  };
  update.choices=()=>rule?.tracks||[];
  update.open=()=>{
    if(!enabled&&rule)update.toggle(current&&rule.tracks.includes(current.key)?current.key:rule.tracks[0]);
  };
  update.toggle=key=>{
    if(!update.choices().includes(key))return;
    if(current?.key===key&&enabled){
      enabled=false;listen(false);release(previous);previous=null;
      current.audio.pause();onChange?.(null,'paused');return;
    }
    enabled=true;failed.clear();
    if(current?.key===key){current.fade=false;current.audio.volume=volumes.get(key);start(current)}else switchTo(key);
  };
  return update;
}
