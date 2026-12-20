const root=document.getElementById('zhivar');
const $=s=>root.querySelector(s);
const screen=$('.z-screen'), land=$('.z-land'), air=$('.z-air');
const motion=matchMedia('(prefers-reduced-motion: reduce)');

const boot=JSON.parse(document.getElementById('data').textContent);
const model=boot.data;
let publicRevision=boot.revision;
const scenes={spring:[0,0,555],summer:[1,0,800],autumn:[2,0,945],winter:[3,3,620],rain:[2,2,820]};
const sceneKey=new URLSearchParams(location.search).get('scene');
const scene=Object.hasOwn(scenes,sceneKey)?scenes[sceneKey]:null;
const preview=!!scene||window.parent!==window&&new URLSearchParams(location.search).has('preview');
let lang=model.language;
try{const stored=localStorage.getItem('zh-language');if(!preview&&['fa','en'].includes(stored))lang=stored}catch{}
const state={lang,dark:false,season:2,sky:0,night:0,sunset:0,phase:.68};
let page='home', chosen=-1, W=840, H=600, D=1, frame=0, active=true;
let condition=null,previewTime=null,skyOverride=null,seasonOverride=null;
if(scene){
  [seasonOverride,skyOverride,previewTime]=scene;
  const exit=document.createElement('a');
  exit.href='/';exit.className='z-exit';screen.append(exit);
}
const pi=Math.PI, sin=Math.sin, cos=Math.cos;
const seeded=s=>()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
function mix(a,b,p) {
  const u=rgb(a),v=rgb(b);
  return '#'+u.map((x,i)=>Math.round(x+(v[i]-x)*p).toString(16).padStart(2,'0')).join('');
}
let puddles=[];
function paint(){
  const {dark,season:s,sky:k}=state;
  const winter=s===3, rainy=k===2, cloudy=k!==0;
  const covered=k===3||winter&&!rainy;
  const palette=[
   ['#8cc8ce','#fff6db','#536d76','#446b65','#789656','#263f3c','#f4c9bb','#bad6d0'],
   ['#79b8d8','#fff2cf','#49748d','#346862','#879636','#163f3e','#b6ba51','#87c3c2'],
   ['#9dbec3','#fff0cc','#786f72','#47716f','#ae6433','#223f3b','#f1b041','#abc4bd'],
   ['#95b6cf','#fef5eb','#70809c','#477183','#dce8ec','#243f53','#f1f7f7','#b4cdd8']
  ][s];
  let [top,haze,rock,hills,bank,ink,leaf,water]=palette;
  if(cloudy) {
    top=mix(top,'#536879',rainy?.76:.42);
    haze=mix(haze,'#dde9ec',rainy?.85:.61);
    rock=mix(rock,'#344957',.48); water=mix(water,'#617c8d',.54);
    hills=mix(hills,'#40586a',.59); ink=mix(ink,'#1e3444',.44);
    bank=mix(bank,'#70818c',winter?.15:.27); leaf=mix(leaf,'#70818c',.29);
  }

  const {night,sunset,phase}=state;
  const warmth=sunset*(rainy?.34:1);
  top=mix(mix(top,'#253262',warmth),'#091634',night);
  haze=mix(mix(haze,'#ff885e',warmth),cloudy?'#3b5769':'#58699b',night);
  rock=mix(mix(rock,'#4a284d',warmth),'#1c3149',night);
  hills=mix(hills,'#132d3a',night);
  bank=mix(bank,winter?'#7591ab':mix(bank,'#132435',.76),night);
  ink=mix(ink,'#091922',night);leaf=mix(leaf,'#1a3550',night*(winter?.45:.71));
  water=mix(mix(water,'#e6a692',sunset),'#264657',night);
  if(rainy){bank=mix(bank,ink,.46);leaf=mix(leaf,ink,.25);water=mix(water,ink,.18)}
  hills=mix(hills,'#181e42',warmth);
  ink=mix(ink,'#09162d',Math.max(warmth,night));
  bank=mix(bank,'#41243b',warmth*.85);
  water=mix(water,'#592e58',warmth);
  const ctx=land.getContext('2d');
  ctx.setTransform(D,0,0,D,0,0);
  let rand=seeded(25193);
  const rect=(x,y,w,h,c,a=1)=>{ctx.fillStyle=c;ctx.globalAlpha=a;ctx.fillRect(x,y,w,h)};
  const oval=(x,y,r,t,c,a=1,ang=0)=>{
    ctx.globalAlpha=a;ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,r,t,ang,0,2*pi);ctx.fill();
  };
  const line=(x,y,u,v,c,w,a=1)=>{
    ctx.globalAlpha=a;ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
  };
  const poly=(points,c,a=1)=>{
    ctx.globalAlpha=a;ctx.fillStyle=c;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
  };
  const wash=(y,Y,colors)=>{
    const g=ctx.createLinearGradient(0,y,0,Y);colors.forEach(([p,c])=>g.addColorStop(p,c));return g;
  };
  const glow=(x,y,r,c,a)=>{
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,c);g.addColorStop(1,c+'00');rect(x-r,y-r,2*r,2*r,g,a);
  };

  const small=W<600, Y=449, sx=W*(.20+.60*phase), sy=small?194-87*sin(pi*phase):273-159*sin(pi*phase);
  const pale=dark?'#fbefd8':'#fff9df';
  rect(0,0,W,H,wash(0,Y,[[0,top],[.58,mix(top,haze,.82-.38*night)],[.9,haze],[1,mix(haze,rock,.17)]]));
  glow(W*.49,265,Math.min(330,W*.6),haze,.54*(1-night));
  rect(0,0,W,Y,wash(0,Y,[[0,'#0e1a3b'],[.32,'#563458'],[.53,'#e34c58'],[.68,'#ff9b61'],[1,'#ffbd91']]),warmth);
  glow(sx,sy,215,'#ff5839',warmth*.96);
  glow(sx,sy,96,'#ffb050',warmth*.78);
  const skyRand=seeded(1922);
  for(let i=0;i<(cloudy?60:230);i++){
    const x=skyRand()*W,y=skyRand()*355,r=.32+skyRand()*.67;
    oval(x,y,r,r,'#fcfaff',(.1+skyRand()*.85)*(1-y/430)*night);
  }
  {
    const r=(small?19:28)*(dark?.84:1+warmth*.42),a=rainy||k===3?.40:cloudy?.71:1;
    glow(sx,sy,r*5,dark?'#b9daff':'#ffefbc',a*.48);
    oval(sx,sy,r,r,wash(sy-r,sy+r,[[0,pale],[1,mix(pale,'#ff9142',warmth)]]),a*.98);
    if(dark) for(let j=0;j<12;j++) oval(sx+(skyRand()-.5)*r*1.1,sy+(skyRand()-.5)*r*1.1,skyRand()*3,skyRand()*4,'#b5a799',.16*a);
  }
  // Stamp one soft brush per color instead of allocating a gradient for every stroke.
  const brushes=new Map();
  function brushFor(color){
    if(brushes.has(color))return brushes.get(color);
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=128;
    const c=stamp.getContext('2d');
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,color);g.addColorStop(1,color+'00');
    c.fillStyle=g;c.fillRect(0,0,128,128);brushes.set(color,stamp);
    return stamp;
  }
  // Thin veils of cloud, painted in overlapping soft-edged strokes.
  const cloud=(x,y,w,h,color,op)=>{
    const stamp=brushFor(color);
    ctx.save();ctx.translate(x,y);ctx.scale(1,h/w);
    for(let i=0;i<26;i++){
      const t=rand()-.5,dy=(rand()-.5)*w*(.42-Math.abs(t)*.6),r=w*(.1+rand()*.26);
      ctx.globalAlpha=op*(.35+rand()*.65);ctx.drawImage(stamp,t*w-r,dy-r,2*r,2*r);
    }
    ctx.restore();
  };
  for(let i=0;i<(cloudy?27:10);i++){
    const x=rand()*W,y=55+rand()*(cloudy?243:175);
    cloud(x,y,90+rand()*W*.32,(cloudy?65:16)*(1+rand()),dark?'#99b7cc':pale,cloudy?.115:.078);
  }
  if(cloudy) for(let i=0;i<11;i++)cloud(rand()*W,rand()*173,260+rand()*230,50+rand()*155,dark?'#1b3245':'#758da1',.085);
  if(cloudy)rect(0,0,W,160,wash(0,160,[[0,dark?'#08152888':'#ebf3fc84'],[.52,dark?'#08152855':'#ebf3fc60'],[1,dark?'#08152800':'#ebf3fc00']]));
  if(warmth>.04||night>.5){
    const trace=seeded(186);
    for(let i=0;i<32;i++){
      const x=trace()*W,y=70+trace()*190,w=24+trace()*140,h=1+trace()*7;
      const tint=mix('#ff8766','#829fc6',night);
      for(let j=0;j<14;j++){
        const dx=(trace()-.5)*w*1.6;
        oval(x+dx,y-dx*.09+trace()*h,w*trace()*.46,.25+h*trace()*.34,tint,(.025+trace()*.085)*(warmth+.22*night),-.09);
      }
    }
  }
  rand=seeded(10423);
  if(cloudy){
    const r=(small?19:28)*(dark?.84:1+warmth*.42);
    glow(sx,sy,r*2.45,pale,.18);
    oval(sx,sy,r,r,pale,dark?.51:.32);
  }
  // Build each ridge from a broken skyline with fine rock strata.
  function contour(controls,jitter){
    const out=new Float32Array(Math.ceil(W)+2);
    function split(a,b,l,r,j){
      if(b-a<=1){out[a]=l;out[b]=r;return}
      const m=Math.floor((a+b)/2),v=(l+r)/2+(rand()-.5)*j;
      split(a,m,l,v,j*.61);split(m,b,v,r,j*.61);
    }
    for(let i=1;i<controls.length;i++){
      let [a,l]=controls[i-1],[b,r]=controls[i];
      split(Math.round(a*W),Math.ceil(b*W),l,r,jitter);
    }
    return out;
  }
  function ridge(f,c,yEnd,alpha=1){
    ctx.globalAlpha=alpha;ctx.beginPath();ctx.moveTo(0,yEnd);
    for(let i=0;i<=Math.ceil(W);i++)ctx.lineTo(i,f[i]);
    ctx.lineTo(W,yEnd);ctx.closePath();ctx.fillStyle=c;ctx.fill();
  }
  const peak=contour([[0,270],[.12,226],[.28,326],[.33,308],[.45,357],[.51,350],[.565,358],[.681,293],[.745,317],[.87,231],[.915,252],[1,215]],31);
  // Keep the skyline continuous without exaggerating the valley on narrow screens.
  const relief=Math.min(1,.34+W/950);
  for(let i=0;i<peak.length;i++)peak[i]=307+(peak[i]-307)*relief;
  const snow=mix(mix('#fffdf3','#ff9573',warmth),'#9ebdd6',night);
  ridge(peak,wash(247,Y,[[0,mix(haze,rock,.48)],[1,mix(haze,rock,.05)]]),Y);
  for(let i=0;i<W;i+=1+Math.floor(rand()*6)){
    const x=i,y=peak[x], d=(W/2-x)>0?1:-1, long=13+rand()*74;
    poly([[x,y],[x+d*long*.52,y+long],[x+d*long*.19,y+long*.31],[x+d*5,y+8]],rock,rand()*.075);
    const limit=(covered?365:287)+rand()*35;
    if(y<limit){
      const h=(limit-y)*(.2+.7*rand());
      poly([[x,y],[x-d*5,peak[Math.min(Math.ceil(W),Math.max(0,x-d*5))]],[x-d*5+d*h*.37,y+h],[x+d*h*.24,y+h*.38],[x+d*h*.56,y+h*.82]],snow,(covered?.56:.3)*rand()+.07);
    }
  }
  rand=seeded(110);
  const ranges=[
    [[0,268],[.10,300],[.18,291],[.36,372],[.49,407],[.63,369],[.71,363],[.845,302],[.92,326],[1,267]],
    [[0,305],[.20,358],[.28,361],[.45,414],[.59,423],[.79,372],[.89,345],[1,342]],
    [[0,366],[.13,375],[.21,395],[.27,401],[.48,437],[.58,438],[.81,396],[.93,375],[1,364]],
    [[0,391],[.17,403],[.34,434],[.57,451],[.66,444],[.9,412],[1,402]]
  ];
  const pine=(x,y,h,c,alpha=1,ice=false)=>{
    if(h<2)return;
    const w=h*(.09+rand()*.12);
    poly([[x-h*.014,y],[x,y-h*1.03],[x+h*.014,y]],c,alpha);
    const n=h<12?5:h<40?9:16;
    for(let t=0;t<n;t++){
      const u=t/n, v=y-h+h*u*.86;
      for(let dir of [-1,1]){
        const a=(.2+u)*w*dir*(.52+rand()*.62);
        const dy=h*(.043+rand()*.073);
        poly([[x,v],[x+a*.55,v+dy*.62],[x+a,v+dy],[x+a*.67,v+dy*.9],[x+a*.8,v+dy*1.3],[x,v+dy*.84]],c,alpha);
        if(ice&&t%3!==1&&t>0){
          const tip=v+dy*.95;
          const b=dy*(.16+.1*sin(x+t*5+dir));
          poly([[x,v],[x+a*.54,v+dy*.51],[x+a,tip],[x+a*.65,v+dy*.72+b],[x+a*.48,v+dy*.49+b],[x+a*.31,v+dy*.46+b],[x,v+b]],snow,alpha*.86);
        }
      }
    }
  };
  ranges.forEach((arr,j)=>{
    const f=contour(arr,23-j*4),t=[.38,.56,.69,.84][j];
    const c=mix(haze,j<2?rock:hills,t);
    ridge(f,wash(300+j*28,Y,[[0,c],[1,mix(haze,c,.29+j*.15)]]),Y+1);
    for(let x=0;x<W;x+=rand()*2.9+1){
      const y=f[Math.floor(x)];
      if(j>0) pine(x,y+1.7,1+rand()*(j*2.9+2),c,.58);
    }
    for(let i=0;i<5;i++)cloud(rand()*W,360+j*19+rand()*42,180+rand()*310,17+rand()*30,haze,.08);
  });
  // Lake, streaks of reflected light, and low islands.
  rect(0,Y,W,H-Y,wash(Y,H,[[0,mix(haze,water,.32)],[.42,water],[1,mix(water,ink,.6)]]));
  for(let i=0;i<1500;i++){
    const x=rand()*W,y=Y+rand()*(H-Y),v=(y-Y)/(H-Y);
    const bright=Math.abs(x-sx)<rand()*(20+v*75);
    const shade=rand()>.52?haze:ink;
    rect(x,y,rand()*(24+v*46),.22+rand()*.87,bright?pale:shade,(bright?.36:.12)*rand());
  }
  const shimmer=seeded(90);
  for(let i=0;i<330;i++){
    const d=shimmer(),dx=(shimmer()-.5)*(12+d*79);
    rect(sx+dx,Y+d*109,shimmer()*16,.2+shimmer(),i%3?'#ffc078':'#ff7057',warmth*shimmer()*.75);
  }
  // The moving reflection should never change the trees on shore.
  rand=seeded(167);
  for(let side=0;side<2;side++){
    ctx.save();if(side){ctx.translate(W,0);ctx.scale(-1,1)}
    const stop=W*(side?.335:.42),base=side?467:458;
    const landcolor=mix(haze,hills,side?.95:.8);
    for(let i=0;i<stop;i+=1.2){
      const f=1-i/stop, h=(13+8*sin(i*.035))*f;
      rect(i,base-h,1.5,h,landcolor);
      const t=(rand()*.7+.3)*(26*f+2);
      pine(i,base-h+2,t,landcolor,.94);
      rect(i,base,1.7,t*.64+h*.83,landcolor,.18+rand()*.14);
    }
    for(let j=0;j<74;j++)rect(rand()*stop,base+rand()*17,rand()*39,.8,water,rand()*.62);
    ctx.restore();
  }
  rand=seeded(512);
  // A small timber cabin on the headland.
  const cx=W*(small?.81:.79),cy=465,sc=small?.67:.86;
  ctx.save();ctx.translate(cx,cy);ctx.scale(sc,sc);
  const roof=covered?snow:dark||warmth>.45?'#57383a':'#b8522f',wood=dark||warmth>.45?'#382b2b':'#e9cda3',lit=dark?'#ffcd74':'#ffc263';
  for(let j=0;j<12;j++)pine(38+rand()*107,12,38+rand()*55,ink,.84,covered);
  for(let j=0;j<5;j++)pine(-58+rand()*25,6,21+rand()*26,ink,.9,covered);
  rect(10,-47,6,19,ink);rect(9,-48,8,3,ink);
  rect(-32,-23,65,25,wood);poly([[-32,-23],[-17,-41],[0,-23]],wood);
  rect(-1,-23,34,25,mix(wood,ink,.35));
  poly([[-17,-42],[21,-42],[39,-20],[0,-20]],roof);
  line(-37,-19,-17,-43,ink,3);line(-17,-43,1,-20,ink,2.6);line(0,-20,38,-20,ink,1.8);
  rect(-21,-13,9,15,ink);rect(-18,-11,4,6,lit);
  for(let i=0;i<2;i++){rect(5+15*i,-15,9,10,ink);rect(6+15*i,-14,7,8,lit);rect(9+15*i,-14,.7,8,ink)}
  if(dark||warmth>.45)glow(16,-10,28,lit,.5);
  line(-48,2,64,2,ink,4);
  for(let i=0;i<38;i++)rect(-33+rand()*66,9+rand()*29,rand()*10,1,i%2===0?roof:lit,.37*rand());
  ctx.restore();
  // Close shore with overlapping conifers, stippled deciduous leaves and grasses.
  function broadleaf(x,y,h,index){
    const treeRand=seeded(500+index*159);
    const tones=[['#c47772','#f5b1aa','#fff2dd'],['#355431','#65943f','#b1c659'],['#913820','#e17723','#ffcc54'],['#695448','#8d7863','#dddad0']][s];
    const colors=tones.map(t=>mix(mix(t,ink,rainy?.26:.02),ink,night*.6));
    const bark=mix(ink,'#79503a',.26);
    function branch(x,y,len,a,l){
      const X=x+sin(a)*len,Y=y-cos(a)*len;
      line(x,y,X,Y,bark,Math.max(.5,h*.0105*l),.98);
      if(covered&&Math.abs(a)>.28)line(x,y-1.1,X,Y-1.1,snow,.52*l,.94);
      if(l>1){
        const skew=(treeRand()-.5)*.24;
        branch(X,Y,len*(.68+treeRand()*.15),a*.82+skew-.37,l-1);
        branch(X,Y,len*(.64+treeRand()*.2),a*.84+skew+.45,l-1);
        return;
      }
      if(winter||k===3)return;
      const r=h*(.055+.065*treeRand());
      const tint=Math.floor(treeRand()*2);
      oval(X,Y,r,r*.91,colors[tint],.85);
      for(let j=0;j<52;j++){
        const turn=treeRand()*2*pi,radius=Math.sqrt(treeRand())*r*1.27;
        const dy=radius*sin(turn);
        const color=colors[treeRand()<(dy<0?.65:.12)?2:tint];
        oval(X+radius*cos(turn),Y+dy,h*(.009+.017*treeRand()),h*.014,color,.55+.44*treeRand(),turn);
      }
    }
    branch(x,y,h*.33,-.03,6);
  }
  rand=seeded(351);
  const left=contour([[0,442],[.12,465],[.20,490],[.31,508],[.41,513],[.49,528],[.61,552],[.68,573],[1,652]],9);
  const right=contour([[0,687],[.23,620],[.4,583],[.59,558],[.73,530],[.86,512],[1,473]],11);
  const landBase=covered?mix(snow,ink,.23):mix(bank,ink,.52);
  ridge(left,landBase,H+70);
  for(let i=0;i<W*.47;i+=3+rand()*6){
    const h=(.52-i/W)*76;
    pine(i,left[Math.floor(i)]+4,rand()*h+3,mix(ink,hills,rand()*.53),1,covered);
  }
  const at=(f,h,o=3)=>[W*f,left[Math.round(W*f)]+o,h*(small?.76:1)];
  for(let [f,h] of [[.01,126],[.055,153],[.095,118],[.12,67],[.18,62],[.23,37]])pine(...at(f,h),ink,1,covered);
  broadleaf(...at(.153,105),1);broadleaf(...at(.265,65),2);
  broadleaf(...at(.338,42),3);
  ridge(right,landBase,H+100);
  for(let i=W*.71;i<W;i+=4+rand()*5)pine(i,right[Math.floor(i)]+5,(rand()*.8+.27)*(i/W-.67)*148,mix(ink,hills,rand()*.4),1,covered);
  for(let [f,h] of [[.93,133],[.975,167],[.889,89],[.854,66]])pine(W*f,right[Math.round(W*f)]+6,h*(small?.73:1),ink,1,covered);
  broadleaf(W*.97,528,100,4);
  broadleaf(W*.852,right[Math.round(W*.852)]+4,small?34:73,5);
  rand=seeded(402);
  const floor=contour([[0,473],[.15,497],[.345,518],[.49,554],[.6,570],[.73,557],[.85,532],[1,503]],10);
  const soil=mix(bank,ink,rainy?.65:.12);
  const frostShadow=mix(snow,mix(hills,'#7391ae',.57),.47);
  ridge(floor,covered?wash(481,611,[[0,snow],[.6,frostShadow],[1,mix(frostShadow,ink,.29)]]):wash(489,601,[[0,soil],[1,mix(soil,ink,.78)]]),H+60);
  rand=seeded(72);
  for(let j=0;j<1800;j++){
    const x=rand()*W,y=Math.min(left[Math.floor(x)],right[Math.floor(x)]);
    const h=(.15+.85*rand())*(covered?2.5:7);
    line(x,y+3,x+h*.5,y-h,covered?snow:rand()>.37?landBase:bank,.4+rand(),.76);
    if(rand()>.89)oval(x+h*.5,y-h,1.3,.74,covered?snow:leaf,.72);
  }
  if(covered){
    // Blue hollows below rounded drifts, with bright windblown crests.
    rand=seeded(804);
    for(let i=0;i<42;i++){
      const x=rand()*W,y=floor[Math.floor(x)]+6+rand()*65;
      const radius=9+rand()*62;
      ctx.save();ctx.translate(x,y);ctx.rotate((rand()-.5)*.24);ctx.scale(1,.17);
      glow(0,0,radius,frostShadow,.46);
      glow(0,-29,radius,snow,.62);
      ctx.restore();
    }
    for(let i=0;i<870;i++){
      const x=rand()*W,y=floor[Math.floor(x)]+rand()*90;
      if(rand()<.09)line(x,y,x-1,y-2-rand()*6,ink,.7,.5);
      else oval(x,y,rand()*2,.65,snow,.64);
    }
  }else{
    rand=seeded(1034);
    for(let j=0;j<3800;j++){
      const x=rand()*W,y=floor[Math.floor(x)]+rand()*133;
      if(y>602)continue;
      const l=rand()*(2+(y-460)*.033), c=rand()>.44?ink:leaf;
      line(x,y,x+rand()*l,y-l*rand(),c,.4+rand()*1.3,rand()*(rainy?.22:.54));
      if(rand()>.95)oval(x,y,1+rand()*2.8,1.1,leaf,rainy?.35:.77);
    }
    if(s===2||s===0)for(let i=0;i<260;i++){
      const x=rand()*W,y=floor[Math.floor(x)]+rand()*68;
      const tint=s===2?(rand()>.5?'#b84217':'#ed9723'):'#ffd0c2';
      oval(x,y,1.7+rand()*2.9,1.17,mix(tint,ink,night*.65),.74,rand()*1.5-.75);
    }
  }
  puddles=[];
  if(rainy){
    rand=seeded(282);
    for(const [f,offset,span] of [[.096,29,.061],[.172,42,.038],[.308,27,.10],[.456,30,.055],[.795,24,.073],[.918,19,.044]]){
      const x=W*f,y=floor[Math.floor(x)]+offset,r=span*W,h=3+r*.044;
      const gleam=mix(haze,water,.21);
      puddles.push({x,y,r,h});
      ctx.save();ctx.beginPath();
      for(let j=0;j<70;j++){
        const a=j*2*pi/70,q=.93+rand()*.23+.09*sin(7*a);
        ctx.lineTo(x+r*q*cos(a),y+h*sin(a)*q+.036*r*sin(4*a));
      }
      ctx.closePath();ctx.clip();
      const depth=mix(ink,water,.4);
      rect(x-r*1.3,y-h*2,r*2.6,4*h,wash(y-h,y+h,[[0,depth],[.73,gleam],[1,water]]),.92);
      for(let j=0;j<80;j++){
        const dx=(rand()-.5)*r*2;
        rect(x+dx,y-h*2,r*.018,h*(1.9+rand()*1.5),ink,.1+rand()*.45);
        rect(x+dx,y-h+rand()*h*2,rand()*r*.36,.63,rand()>.5?ink:pale,.28);
      }
      ctx.restore();
    }
    for(let i=0;i<580;i++){
      const x=rand()*W,y=floor[Math.floor(x)]+rand()*65;
      rect(x,y,.4+rand()*4,.65,haze,.52*rand());
    }
  }
  ctx.globalAlpha=1;
  const seed=seeded(618),noise=document.createElement('canvas');noise.width=noise.height=180;
  const n=noise.getContext('2d'),im=n.createImageData(180,180);
  for(let i=0;i<im.data.length;i+=4){im.data[i]=im.data[i+1]=im.data[i+2]=seed()>.5?255:0;im.data[i+3]=seed()*(dark?10:15)}
  n.putImageData(im,0,0);ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=ctx.createPattern(noise,'repeat');ctx.fillRect(0,0,land.width,land.height);
  atmosphere(motion.matches?0:performance.now()*.001);
}
const prng=seeded(329);
const dots=Array.from({length:185},()=>[prng(),prng(),prng(),prng()]);
function atmosphere(t) {
  const ctx=air.getContext('2d'), {season:s,sky:k,dark}=state;
  ctx.setTransform(D,0,0,D,0,0);ctx.clearRect(0,0,W,H);
  if(k===2) {
    ctx.strokeStyle=dark?'#c6eaff':'#ffffff';
    dots.forEach(([x,y,a,b])=>{
      const ty=(y*660+t*(350+510*a))%660-25;
      const tx=(x*(W+175)-ty*.19+W+175)%(W+175)-20;
      ctx.globalAlpha=.2+.34*b;ctx.lineWidth=.51+a*.68;ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(tx-2-3*a,ty+10+a*16);ctx.stroke();
    });
    for(let i=0;i<20;i++){
      const [x,y,a]=dots[i],m=(a+t*1.35)%1;
      ctx.globalAlpha=(1-m)*.55;ctx.beginPath();ctx.ellipse(W*(.32+x*.41),467+y*35,m*12,m*2,0,0,2*pi);ctx.stroke();
    }
    for(let i=0;i<puddles.length;i++){
      const {x,y,r,h}=puddles[i];
      for(let j=0;j<3;j++){
        const [u,v,a]=dots[50+i*3+j],m=(t*(1.45+a)+u)%1;
        ctx.globalAlpha=(1-m)*.74;ctx.lineWidth=.62;ctx.beginPath();
        ctx.ellipse(x+r*(u-.5),y+h*(v-.5),m*Math.min(11,r*.34),m*1.5,0,0,2*pi);ctx.stroke();
      }
    }
  }else{
    const snow=k===3, count=snow?141:s===0?19:s===2?13:0;
    for(let i=0;i<count;i++){
      const [x,y,a,b]=dots[i],dy=(y*635+t*((snow?18:14)+a*24))%635-12;
      const dx=(x*(W+65)+dy*.27+sin(t*(.65+b)+x*18)*(snow?9:26))%(W+65)-30;
      const size=(snow?1.7:3.2)*(.42+a);
      ctx.globalAlpha=(.4+.5*b)*(Math.abs(dx-W*.5)<W*.15?.34:1);
      ctx.fillStyle=snow?'#ffffff':s===0?'#ffc8bc':b<.4?'#ba5327':'#dc9134';ctx.beginPath();
      ctx.ellipse(dx,dy,size,snow?size:Math.max(.3,size*.52*Math.abs(sin(t+b*8))),t*.87+i*1.2,0,2*pi);ctx.fill();
    }
  }
  ctx.fillStyle=dark?'#e9f6ff':'#fff8de';
  for(let i=0;i<45;i++){
    const [x,y,a,b]=dots[i];ctx.globalAlpha=(.3+.25*sin(3*a*t+51*x))*(k===2?.32:1);
    ctx.fillRect(W*(.338+x*.42)+sin(t*.42+y*52)*7,468+35*y,2+b*12,.7);
  }
  drawBirds(ctx,t);
  const sc=W<600?.67:.86;
  for(let i=0;i<11;i++){
    const age=(i/11+t*.09)%1;
    const x=W*(W<600?.81:.79)+13*sc+age*30+sin(t*.4-age*9)*3;
    const y=465-48*sc-age*47;
    ctx.globalAlpha=(1-age)*.145;ctx.fillStyle='#f2ede0';
    ctx.beginPath();ctx.ellipse(x,y,2+age*8,3+age*5,0,0,2*pi);ctx.fill();
  }
  ctx.globalAlpha=1;
}
function drawBirds(ctx,t) {
  for(let flock=0;flock<2;flock++){
    const u=(t/37+.28+flock*.53)%1;
    if(u>.81)continue;
    const sign=flock?-1:1;
    const bx=-79+(W+158)*u/.81;
    for(let i=0;i<(flock?3:5);i++){
      const a=(i%2?1:-1),spread=Math.ceil(i/2);
      const x=(flock?W-bx:bx)-sign*spread*21+sin(t*.54+i)*5;
      const y=165+flock*27+sin(7*u+flock)*25+a*spread*8+sin(t*.93+i)*2;
      const flap=sin(t*(4.6+i*.37)+i*2.1),glide=.22+.78*Math.max(0,sin(t*.89+i*.2));
      const wing=(.24+flap*glide*.65),size=(flock?3.5:5.9)-i*.45;
      ctx.save();ctx.translate(x,y);ctx.rotate(sign*cos(u*7)*.125);
      ctx.lineWidth=1.1;ctx.lineCap='round';ctx.strokeStyle=state.dark?'#d3e4eb':'#253c40';
      ctx.globalAlpha=state.dark?.54:.74;
      ctx.beginPath();ctx.moveTo(-size,-size*wing);
      ctx.quadraticCurveTo(-size*.42,-size*(wing+.18),0,size*.22);
      ctx.quadraticCurveTo(size*.36,-size*(wing+.16),size,-size*wing);ctx.stroke();ctx.restore();
    }
  }
}
let last=-100, renderFrame=0, resizeTimer=0, canvasSize='';
function queuePaint(){
  if(renderFrame)return;
  renderFrame=requestAnimationFrame(()=>{renderFrame=0;paint()});
}
function animate(ms){
  if(!active||motion.matches||document.hidden){frame=0;return}
  if(ms-last>42){atmosphere(ms*.001);last=ms}
  frame=requestAnimationFrame(animate);
}
function playFrames(){
  if(frame)cancelAnimationFrame(frame);
  frame=requestAnimationFrame(animate);
}
function size(){
  const w=screen.clientWidth,h=screen.clientHeight;if(!w||!h)return;
  const next=[w,h,devicePixelRatio].join('/');
  if(canvasSize===next)return;
  canvasSize=next;
  W=H*w/h;
  // Limit the two canvas backing stores on high density screens.
  D=Math.min(3.45,Math.min(2,(devicePixelRatio||1)*1.35)*h/H,Math.sqrt(6500000/(W*H)));
  for(const c of [land,air]){c.width=Math.ceil(W*D);c.height=Math.ceil(H*D)}
  if(renderFrame){cancelAnimationFrame(renderFrame);renderFrame=0}
  paint();
}
const icons={
  moon:'<path d="M20.5 14.5A9 9 0 0 1 9.5 3.4a9 9 0 1 0 11 11.1Z"/>',
  sun:'<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/>',
  cloud:'<path d="M6.5 18a4.5 4.5 0 0 1-.4-9A6.5 6.5 0 0 1 18.5 10 4 4 0 0 1 18 18Z"/>',
  rain:'<path d="M5 15a4.5 4.5 0 0 1 1-8 6.5 6.5 0 0 1 12.5 2A4 4 0 0 1 19 16M10 14l-2 5m6-5-3 8m6-8-2 5"/>',
  snow:'<path d="M12 2v20M4 7l16 10M4 17 20 7M9 4l3 2 3-2M9 20l3-2 3 2M4 10l3-1V6m10 0v3l3 1M4 14l3 1v3m10 0v-3l3-1"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  home:'<path d="M3 10 12 3l9 7v10H3Z M9 20v-7h6v7"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/>',
  fog:'<path d="M5 7h15M2 12h14m3 0h2M6 17h13"/>',
  up:'<path d="m6 15 6-6 6 6"/>'
};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>';
const tr=(fa,en)=>state.lang==='fa'?fa:en;
const moods=['sun','cloud','rain','snow','fog'];
const seasons=()=>tr(['بهار','تابستان','پاییز','زمستان'],['Spring','Summer','Fall','Winter']);
const weather=()=>tr(['صاف','ابری','بارانی','برفی','مه‌آلود'],['Clear','Cloudy','Rainy','Snowy','Foggy']);
import {solarTimes,skyName} from '/weather.js';
import {channels,destination} from '/contacts.js';
import {soundtrack,scheduledPlayer} from '/sound.js';
const credits=model.credits||[];
const manual=credits.length>0&&model.library.length===credits.length;
const updatePlayer=!preview&&model.music==='schedule'&&model.volume>0?scheduledPlayer(model,manual?syncMusic:null):null;
let nowPlaying='',musicState='paused';
function syncMusic(key,status=musicState){
  musicState=status;
  const output=$('#listening output');
  if(output){
    const name=credits.find(song=>song.key===key)?.name||'';
    output.textContent=({
      loading:tr('در حال بارگذاری…','Loading…'),
      playing:tr('در حال پخش · ','Playing · ')+name,
      paused:tr('پخش متوقف است','Paused'),
      blocked:tr('برای شروع، روی نام آهنگ بزن','Tap a track to play'),
      error:tr('آهنگ بارگذاری نشد. برای تلاش دوباره روی نام آن بزن.','Could not load music. Tap a track to retry.')
    })[status];
  }
  nowPlaying=key;
  $('.z-music').classList.toggle('playing',!!key);
  for(const button of root.querySelectorAll('#listening [data-song]')){
    const active=key===button.dataset.song;
    button.setAttribute('aria-pressed',String(active));
    button.querySelector('span').innerHTML=active
      ?'<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3 2h3v12H3zm7 0h3v12h-3z"/></svg>'
      :'<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 1.5 15 8 4 14.5z"/></svg>';
    button.setAttribute('aria-label',(active?tr('مکث','Pause'):tr('پخش','Play'))+' '+button.dataset.name);
  }
}
function musicPanel(){
  const panel=$('#listening');
  popHeading(panel,tr('موسیقی پس‌زمینه','Soundtrack'));
  const keys=updatePlayer?.choices?.()||[];
  const songs=manual?keys.map(key=>credits.find(t=>t.key===key)).filter(Boolean):credits;
  for(const song of songs){
    const row=element('div','','row');
    row.dir='ltr';
    const link=element('a',manual?'↗':song.name);
    link.href='https://www.scottbuckley.com.au/library/'+song.slug+'/';
    link.setAttribute('aria-label',tr('منبع آهنگ ','Track source ')+song.name);
    link.target='_blank';link.rel='noopener';
    if(manual){
      const button=element('button');
      button.dataset.song=song.key;button.dataset.name=song.name;
      button.append(element('span'),element('bdi',song.name));
      button.onclick=()=>updatePlayer.toggle(song.key);
      row.append(button);
    }
    row.append(link);
    panel.append(row);
  }
  if(manual&&songs.length)panel.append(element('output'));
  if(manual&&!songs.length)panel.append(element('p',tr('در این ساعت قطعه‌ای تنظیم نشده است.','No track scheduled now.')));
  const credit=element('a','Scott Buckley · CC BY 4.0','source');
  credit.href='https://creativecommons.org/licenses/by/4.0/';credit.target='_blank';credit.rel='noopener';credit.dir='ltr';
  panel.append(credit,element('small',tr('صدا هم‌سطح و برای وب فشرده شده است.','Volume normalized and encoded for web.')));
  syncMusic(nowPlaying);
}
const time=$('time'),dateLabel=$('.z-calendar span');
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
let localClock,localDate,cityDate;
const compactDate=matchMedia('(max-width: 385px)');
compactDate.addEventListener('change',()=>{formatters();tick(true)});
const monthStyle=()=>state.lang==='en'&&compactDate.matches?'short':'long';
function formatters(){
  const tz=model.city.tz;
  localClock=new Intl.DateTimeFormat(tr('fa-IR','en-GB'),{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  localDate=new Intl.DateTimeFormat(tr('fa-IR-u-ca-gregory','en-GB'),{calendar:'gregory',timeZone:tz,day:'numeric',month:monthStyle(),year:'numeric'});
  cityDate=new Intl.DateTimeFormat('en-GB-u-ca-gregory',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
function parts(date){
  return Object.fromEntries(cityDate.formatToParts(date).filter(v=>v.type!=='literal').map(v=>[v.type,+v.value]));
}
// NOAA fractional-year approximation. Longitude corrects civil noon to local solar noon.
function lightAt(instant,local){
  const dto=Date.UTC(local.year,local.month-1,local.day);
  const day=(dto-Date.UTC(local.year,0,0))/86400000;
  const angle=2*pi/365.2422*(day-1+(local.hour-12)/24);
  const eq=229.18*(.000075+.001868*cos(angle)-.032077*sin(angle)-.014615*cos(2*angle)-.040849*sin(2*angle));
  const dec=.006918-.399912*cos(angle)+.070257*sin(angle)-.006758*cos(2*angle)+.000907*sin(2*angle)-.002697*cos(3*angle)+.00148*sin(3*angle);
  const lat=clamp(model.city.lat,-89.99,89.99)*pi/180;
  const hourAngle=Math.acos(clamp((cos(90.833*pi/180)-sin(lat)*sin(dec))/(cos(lat)*cos(dec)),-1,1));
  const half=hourAngle*720/pi;
  const minutes=instant.getUTCHours()*60+instant.getUTCMinutes()+instant.getUTCSeconds()/60;
  const solar=((minutes+4*model.city.lon+eq)%1440+1440)%1440;
  const elapsed=solar-720;
  const alt=Math.asin(clamp(sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(elapsed*pi/720),-1,1))*180/pi;
  const daylight=half>=720||half>0&&Math.abs(elapsed)<=half;
  const phase=daylight?(elapsed+half)/(2*half):((solar+1440-(720+half))%1440)/(1440-2*half);
  const dusk=clamp((4-alt)/13,0,1);
  const night=dusk*dusk*(3-2*dusk),sunset=clamp(1-Math.abs(alt-1)/13,0,1);
  const monthDay=local.month*100+local.day;
  const north=monthDay<320||monthDay>=1221?3:monthDay<621?0:monthDay<923?1:2;
  return {night,sunset,phase:clamp(phase,0,1),dark:night>.51,season:(north+(lat<0?2:0))%4};
}
let paintKey='';
function tick(force=false){
  let now=new Date(),p=parts(now);
  if(previewTime!==null){
    now=new Date(+now+(previewTime-p.hour*60-p.minute)*60000);
    p=parts(now);
  }
  time.dateTime=now.toISOString();
  time.textContent=localClock.format(now);
  const displayDate=model.date?new Date(model.date+'T12:00:00Z'):now;
  dateLabel.textContent=model.date?new Intl.DateTimeFormat(tr('fa-IR','en-GB'),{calendar:'gregory',timeZone:'UTC',day:'numeric',month:monthStyle(),year:'numeric'}).format(displayDate):localDate.format(now);
  if(scene)dateLabel.textContent=seasons()[seasonOverride];
  const key=[Math.floor(+now/60000),p.day,state.sky,seasonOverride,model.city.lat,model.city.lon,model.city.tz].join('/');
  if(paintKey!==key){
    paintKey=key;
    Object.assign(state,lightAt(now,p));
    if(seasonOverride!==null)state.season=seasonOverride;
    root.dataset.dark=state.dark;root.dataset.bright=state.night<.35&&state.sunset<.54;
    if(canvasSize)queuePaint();
  }else if(!force)return;
  if(updatePlayer)updatePlayer(solarTimes(model.city,condition,now),skyName(condition));
  const v=condition?.temp;
  const sky=state.sky;
  if(opened?.panel.id==='forecast'){
    const focused=opened.panel.contains(document.activeElement),offset=opened.panel.scrollTop;
    forecastPanel();opened.panel.scrollTop=offset;
    if(focused)opened.panel.querySelector('button').focus({preventScroll:true});
  }
  $('.z-symbol').hidden=!!condition?.unavailable&&skyOverride===null;
  $('.z-symbol').innerHTML=icon(!sky&&state.dark?'moon':moods[sky]);
  $('.z-place bdi').textContent=tr(model.city.fa,model.city.en);
  const value=skyOverride===null&&Number.isFinite(v)?new Intl.NumberFormat(tr('fa-IR','en'),{maximumFractionDigits:0}).format(Math.abs(v)<.5?0:v)+'°':'';
  const description=condition?.unavailable&&skyOverride===null?seasons()[state.season]:weather()[sky];
  const small=$('.z-place small');
  const label=document.createElement('span');
  label.textContent=description+(condition?.stale?tr(' (قبلی)',' (earlier)'):'');
  small.replaceChildren(label);
  if(value){
    const temp=document.createElement('bdi');temp.dir='ltr';
    temp.textContent=value+'C';label.textContent+=' · ';
    label.className='with-temp';
    if(condition?.stale)temp.textContent+='*';
    small.append(temp);
  }
  $('.z-weather').title=[tr(model.city.fa,model.city.en),small.textContent,seasons()[state.season],model.city.tz].join(' · ');
}
function forecastMode(w){return Math.max(0,moods.indexOf(skyName(w)))}
let weatherRequest;
async function loadWeather(){
  weatherRequest?.abort();
  const request=new AbortController();
  weatherRequest=request;
  const timeout=setTimeout(()=>request.abort(),10000);
  try{
    const r=await fetch('/api/weather',{signal:request.signal});
    if(!r.ok)throw Error();
    const w=await r.json();
    if(request!==weatherRequest||w.revision<publicRevision)return;
    if(w.city&&w.revision>publicRevision){
      publicRevision=w.revision;model.city=w.city;model.date=w.date||'';formatters();
    }
    if(w.place!==model.city.lat+','+model.city.lon)return;
    condition=w;
  }catch{
    if(request!==weatherRequest)return;
    const recent=condition?.stamp>Date.now()-10800000;
    condition=recent?{...condition,stale:true}:{unavailable:true};
  }finally{
    clearTimeout(timeout);
    if(weatherRequest===request)weatherRequest=null;
  }
  state.sky=skyOverride??forecastMode(condition);tick(true);
}
if(preview&&!scene){
  window.addEventListener('message',e=>{
    if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='landscape')return;
    const cfg=e.data;
    if(cfg.city){model.city=cfg.city;formatters()}
    model.date=cfg.date||'';
    if(cfg.weather?.place===model.city.lat+','+model.city.lon)condition=cfg.weather;
    previewTime=cfg.time;
    skyOverride=cfg.sky;
    seasonOverride=cfg.season??null;
    model.fa=cfg.fa||model.fa;model.en=cfg.en||model.en;
    if(cfg.lang)state.lang=cfg.lang;
    if(cfg.contact)model.contact=cfg.contact;
    if(cfg.interests)model.interests=cfg.interests;
    if(cfg.bio)model.bio=cfg.bio;
    if(cfg.route&&location.pathname!==cfg.route){
      history.replaceState({},'',cfg.route+'?preview');navigate();
    }
    if(skyOverride===null&&condition?.place!==model.city.lat+','+model.city.lon)condition={unavailable:true};
    state.sky=skyOverride??forecastMode(condition);
    controls();tick(true);
  });
}
const scroller=$('.z-gallery'),grid=$('.z-grid'),detail=$('.z-detail');
const localized=(a,b)=>tr(a||b,b||a)||'';
const items=model.works;
let gridOffset=0;
function element(tag,value,cls){
  const el=document.createElement(tag);
  if(value)el.textContent=value;
  if(cls)el.className=cls;
  return el;
}
function photo(key,alt){
  const img=new Image();img.src='/media/'+key;img.alt=alt;return img;
}
function addCv(box){
  box.querySelector('.cv')?.remove();
  if(!model.bio.cv)return;
  const link=element('a',tr('دریافت رزومه (PDF)','Download CV (PDF)'),'cv');
  link.href='/media/'+model.bio.cv;link.download=model.en+'-CV.pdf';box.append(link);
}
function lines(text){
  const ul=element('ul');
  for(const line of text.split('\n').map(t=>t.trim()).filter(Boolean))ul.append(element('li',line));
  return ul;
}
function about(){
  const box=$('.z-intro'),b=model.bio;
  box.replaceChildren();
  const head=element('div','','project-head');
  head.append(element('span',tr('دربارهٔ من','About me'),'kicker'));addCv(head);box.append(head);
  if(b.photo)box.append(photo(b.photo,model[state.lang]));
  box.append(element('h2',localized(b.nameFa,b.nameEn)||model[state.lang]));
  const role=localized(b.roleFa,b.roleEn),bio=localized(b.fa,b.en),skills=localized(b.skillsFa,b.skillsEn),now=localized(b.nowFa,b.nowEn);
  if(role)box.append(element('p',role,'role'));
  if(bio)box.append(element('p',bio));
  if(skills)box.append(element('h3',tr('تخصص‌های اصلی','Core engineering specialties')),lines(skills));
  if(now)box.append(element('h3',tr('این روزها','These days')),element('p',now));
}
function focusAreas(){
  const box=$('.z-focus'),list=element('div','','areas');
  box.replaceChildren(element('h2',tr('حوزه‌های پژوهشی و علایق','Research areas & interests')),list);
  for(const t of model.interests){
    const card=element('article'),label=localized(t.categoryFa,t.categoryEn),body=localized(t.faText,t.enText);
    if(label)card.append(element('span',label,'kicker'));
    card.append(element('h3',localized(t.fa,t.en)));
    if(body)card.append(element('p',body));
    list.append(card);
  }
  if(!list.childElementCount)list.textContent=tr('به‌زودی','Coming soon');
}
function projectTitle(w){return localized(w.fa,w.en)}
function metadata(w){
  const year=w.year&&/^\d{4}$/.test(w.year)?new Intl.NumberFormat(state.lang,{useGrouping:false}).format(+w.year):w.year;
  return [w.featured?tr('برگزیده','Featured'):'',year,localized(w.categoryFa,w.categoryEn)].filter(Boolean).join('  ·  ');
}
function follow(e){
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
  e.preventDefault();
  history.pushState({fromList:e.currentTarget.parentNode===grid},'',e.currentTarget.href);
  navigate();
}
function work(){
  const selected=items[chosen],title=$('.z-projects h2');
  title.textContent=tr('کارهای من','My work');
  addCv(title.parentElement);title.parentElement.hidden=grid.hidden=!!selected;detail.hidden=!selected;
  if(!selected){
    if(!items.length){grid.textContent=tr('به‌زودی','Coming soon');return}
    items.forEach((w,i)=>{
      let a=grid.children[i];
      if(!a){
        a=element('a');a.href='/work/'+w.id;a.onclick=follow;grid.append(a);
      }
      const summary=localized(w.summaryFa,w.summaryEn);
      a.replaceChildren(element('strong',projectTitle(w)));
      if(metadata(w))a.prepend(element('span',metadata(w),'meta'));
      if(w.tools)a.append(element('bdi',w.tools,'tools'));
      if(summary)a.append(element('p',summary));
    });
    return;
  }
  const w=selected,back=element('button',tr('همهٔ کارها','All work'));
  back.onclick=()=>{
    if(history.state?.fromList)history.back();
    else{history.replaceState({},'','/work');navigate()}
  };
  detail.replaceChildren(back);
  if(metadata(w))detail.append(element('span',metadata(w),'meta'));
  detail.append(element('h2',projectTitle(w)));
  const summary=localized(w.summaryFa,w.summaryEn),body=localized(w.faText,w.enText);
  if(summary)detail.append(element('p',summary));
  if(w.image)detail.append(photo(w.image,projectTitle(w)));
  if(body)detail.append(element('p',body));
  const method=localized(w.methodFa,w.methodEn),outcomes=localized(w.outcomesFa,w.outcomesEn);
  if(method)detail.append(element('h3',tr('روش اجرا','Engineering methodology')),element('p',method));
  if(outcomes)detail.append(element('h3',tr('دستاوردها و نتایج','Key deliverables & outcomes')),lines(outcomes));
  if(w.tools)detail.append(element('bdi',w.tools,'tools'));
  const links=element('div','','resources');
  for(const [url,title] of [[w.link,tr('دیدن پروژه','View project')],[w.source,tr('کد منبع','Source code')]]){
    if(!url)continue;
    const a=element('a',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);
  }
  if(links.childElementCount)detail.append(links);
  for(const f of w.files){
    const row=element('div','','file'),a=element('a',f.name);
    a.dir='auto';a.href='/media/'+f.key;a.download=f.name;
    const size=f.size>=1048576?(f.size/1048576).toFixed(1)+' MB':Math.ceil(f.size/1024)+' KB';
    row.append(a,element('small',f.kind.toUpperCase()+' · '+size));detail.append(row);
  }
}
function gallery(){
  const inside=page!=='home',isAbout=page==='about',isWork=page==='work';
  const isFocus=page==='interests';
  scroller.dataset.centered=isWork&&!items.length;
  scroller.hidden=!inside;$('.z-center').hidden=inside;root.dataset.work=inside;
  $('.z-intro').hidden=!isAbout;$('.z-projects').hidden=!isWork;
  $('.z-focus').hidden=!isFocus;
  const primary=$('.z-link');
  primary.href=inside?'/':'/work';
  primary.textContent=inside?tr('بازگشت','Back'):tr('کارها','Works');
  $('.z-interests').hidden=inside;
  $('.z-about').hidden=inside;
  $('.z-interests').textContent=tr('علایق','Interests');
  $('.z-about').textContent=tr('دربارهٔ من','About me');
  if(isFocus)focusAreas();
  if(isAbout)about();
  if(isWork)work();
  const label=isFocus?tr('علایق','Interests'):isAbout?tr('دربارهٔ من','About me'):isWork?(items[chosen]?projectTitle(items[chosen]):tr('کارهای من','My work')):'';
  document.title=label?label+' | '+model[state.lang]:tr(model.fa+' | '+model.en,model.en+' | '+model.fa);
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
function navigate(){
  closePop();
  const previous=chosen,prevPage=page;
  if(page==='work'&&chosen===-1)gridOffset=scroller.scrollTop;
  const [,route,id]=location.pathname.split('/');
  page=['about','interests','work'].includes(route)?route:'home';
  const index=id?items.findIndex(w=>w.id===id):/^#\d+$/.test(location.hash)?Number(location.hash.slice(1))-1:-1;
  chosen=page==='work'&&items[index]?index:-1;
  gallery();fit();tick(true);
  if(page!=='home'){
    scroller.scrollTop=page==='work'&&chosen===-1?gridOffset:0;
    if(page==='work'&&chosen===-1&&previous>=0)grid.children[previous]?.focus({preventScroll:true});
    if(chosen>=0)detail.querySelector('button').focus({preventScroll:true});
  }
  if(!motion.matches&&(page!=='home'||prevPage!=='home')){
    const el=page==='home'?$('.z-center'):$('.z-body');
    el.animate([{opacity:0,transform:'translateY(12px)',filter:'blur(3px)'},{opacity:1,transform:'none',filter:'blur(0px)'}],{duration:660,easing:'ease-out'});
  }
}
root.querySelectorAll('.z-link').forEach(el=>el.onclick=follow);
window.addEventListener('popstate',navigate);
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(opened)return closePop(true);
  if(chosen>=0)detail.querySelector('button').click();
  else if(page!=='home')$('.z-link[href="/"]').click();
});

let opened=null;
function closePop(restore=false){
  if(!opened)return;
  const {panel,button}=opened;
  panel.hidden=true;button.setAttribute('aria-expanded','false');
  if(restore)button.focus({preventScroll:true});
  opened=null;
}
function popHeading(panel,title){
  const head=element('header'),close=element('button');
  close.innerHTML=icon('close');close.setAttribute('aria-label',tr('بستن','Close'));
  close.onclick=()=>closePop(true);
  panel.setAttribute('aria-label',title);
  head.append(element('h2',title),close);panel.replaceChildren(head);
}
function contactPanel(){
  const panel=$('#contact'),status=element('output');
  popHeading(panel,tr('راه‌های ارتباطی','Get in touch'));
  for(const [key,field] of Object.entries(model.contact)){
    if(!field.show||!field.value||!channels[key])continue;
    const val=field.value,label=tr(...channels[key]),href=destination(key,val);
    if(!href)continue;
    const row=element('div','','row'),a=element('a','','action'),copy=element('button'),info=element('div');
    a.href=href;
    if(href.startsWith('https://')||href.startsWith('http://')){a.target='_blank';a.rel='noopener noreferrer'}
    a.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+channels[key][3]+'</svg>';
    const display=['telegram','instagram'].includes(key)?'@'+val.replace(/^@/,''):val;
    const bdi=element('bdi',display);bdi.dir='ltr';
    info.append(element('small',label),bdi);a.append(info);
    copy.innerHTML=icon('copy');copy.title=tr('کپی ','Copy ')+label;copy.setAttribute('aria-label',copy.title);
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(display);status.textContent=tr('کپی شد.','Copied.')}
      catch{
        getSelection().selectAllChildren(bdi);
        status.textContent=tr('متن انتخاب شد. از گزینهٔ کپی استفاده کن.','Selected. Use Copy to save it.');
      }
    };
    row.append(a,copy);panel.append(row);
  }
  panel.append(status);
}
function forecastPanel(){
  const panel=$('#forecast'),w=condition,city=model.city;
  const has=w&&!w.unavailable&&skyOverride===null;
  const fmt=v=>new Intl.NumberFormat(state.lang,{maximumFractionDigits:1}).format(v);
  const clock=m=>new Intl.DateTimeFormat(tr('fa-IR','en-GB'),{timeZone:'UTC',hourCycle:'h23',minute:'2-digit',hour:'2-digit'}).format(new Date(m*60000));
  popHeading(panel,city[state.lang]);
  const row=(label,value)=>{
    const r=element('div','','row'),d=element('bdi',value);
    r.append(element('span',label),d);panel.append(r);
  };
  if(has){
    row(weather()[state.sky],fmt(w.temp)+'°C');
    if(Number.isFinite(w.feels))row(tr('دمای محسوس','Feels like'),fmt(w.feels)+'°C');
    if(Number.isFinite(w.wind))row(tr('سرعت باد','Wind speed'),fmt(w.wind)+' km/h');
  }else panel.append(element('p',skyOverride===null?tr('هوا فعلاً در دسترس نیست.','Weather is unavailable.'):weather()[state.sky]));
  const times=solarTimes(city,w);
  if(times.sunrise!==null)row(tr('طلوع','Sunrise'),clock(times.sunrise));
  if(times.sunset!==null)row(tr('غروب','Sunset'),clock(times.sunset));
  if(has&&w.stamp)row(w.stale?tr('آخرین دادهٔ قبلی','Last known update'):tr('به‌روزرسانی','Updated'),localClock.format(w.stamp));
  const a=element('a','Open-Meteo · GeoNames','source');
  a.href='https://open-meteo.com/';a.target='_blank';a.rel='noopener';panel.append(a);
}
for(const button of root.querySelectorAll('[aria-controls]')){
  const panel=document.getElementById(button.getAttribute('aria-controls'));
  button.onclick=()=>{
    const same=opened?.button===button;closePop();if(same)return;
    if(panel.id==='contact')contactPanel();else if(panel.id==='listening'){musicPanel();if(manual)updatePlayer.open();}else forecastPanel();
    panel.hidden=false;panel.scrollTop=0;button.setAttribute('aria-expanded','true');
    opened={panel,button};
    panel.querySelector('button').focus({preventScroll:true});
    if(!motion.matches)panel.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
  };
}
document.addEventListener('pointerdown',e=>{
  if(opened&&!opened.panel.contains(e.target)&&!opened.button.contains(e.target))closePop();
});
document.addEventListener('focusin',e=>{
  if(opened&&!opened.panel.contains(e.target)&&!opened.button.contains(e.target))closePop();
});
function controls(){
  const offset=scroller.scrollTop;
  root.lang=document.documentElement.lang=state.lang;root.dir=document.documentElement.dir=tr('rtl','ltr');
  if($('.z-dot')){
    $('.z-dot').hidden=preview;
    $('.z-dot').setAttribute('aria-label',tr('ورود به مدیریت','Admin sign-in'));
  }
  $('.z-music').hidden=preview||!credits.length||!model.volume;
  $('.z-music').setAttribute('aria-label',tr('موسیقی','Music'));
  $('.z-lang').lang=tr('en','fa');
  $('.z-lang').textContent=tr('EN','فا');
  $('.z-lang').setAttribute('aria-label',tr('English','فارسی'));
  if(scene)$('.z-exit').textContent=tr('خروج از پیش‌نمایش','Exit preview');
  const contact=$('.z-contact');
  contact.hidden=!Object.values(model.contact).some(f=>f.show&&f.value);
  contact.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+channels.email[3]+'</svg>';
  contact.append(tr('ارتباط با من','Get in touch'));
  if(opened?.panel.id==='contact'){
    if(contact.hidden)closePop();else contactPanel();
  }
  $('.z-fa').textContent=model.fa;$('.z-en').textContent=model.en;
  formatters();gallery();fit();scroller.scrollTop=offset;
}
function fit(){
  if(page!=='home')return;
  const h=$('h1');
  h.style.transform='none';
  const r=h.getBoundingClientRect();
  const factor=Math.min(1,screen.clientWidth*.81/r.width,screen.clientHeight*.46/r.height);
  h.style.transform='scale('+factor+')';
}
let switching=false;
$('.z-lang').onclick=async()=>{
  if(switching)return;
  switching=true;closePop();
  const elements=[$('.z-center'),$('.z-body'),$('.z-head'),$('.z-foot')].filter(x=>x.getClientRects().length);
  const run=(el,show)=>{
    const frames=[{opacity:0,transform:'translateY('+(show?'10':'-9')+'px)',filter:'blur(3px)'},{opacity:1,transform:'none',filter:'blur(0px)'}];
    return el.animate(show?frames:frames.reverse(),{duration:show?710:360,easing:show?'cubic-bezier(.2,.7,.25,1)':'ease-in'}).finished;
  };
  try{
    if(!motion.matches)await Promise.all(elements.map(el=>run(el,false)));
    state.lang=tr('en','fa');
    try{if(!preview)localStorage.setItem('zh-language',state.lang)}catch{}
    controls();tick(true);
    if(!motion.matches)await Promise.all(elements.map(el=>run(el,true)));
  }finally{switching=false}
};
condition=boot.weather||{unavailable:true};
state.sky=skyOverride??forecastMode(condition);
controls();navigate();size();playFrames();
new ResizeObserver(()=>{
  fit();clearTimeout(resizeTimer);
  resizeTimer=setTimeout(size,95);
}).observe(screen);
document.fonts.ready.then(fit);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();if(!preview)loadWeather()}playFrames()});
motion.addEventListener('change',playFrames);
setInterval(()=>{
  if(!document.hidden)tick();
  else if(updatePlayer)updatePlayer(solarTimes(model.city,condition),skyName(condition));
},5000);
if(!preview){if(!boot.weather)loadWeather();setInterval(()=>{if(!document.hidden)loadWeather()},60000)}
if(!preview&&model.music!=='schedule')soundtrack(model);
