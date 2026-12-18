export function skyName(w){
  if(!w||w.unavailable)return '';
  if([45,48].includes(w.code))return 'fog';
  if((w.code>=71&&w.code<=77)||[85,86].includes(w.code))return 'snow';
  if(w.code>=51)return 'rain';
  return w.code>=2||w.cloud>=60?'cloud':'sun';
}
export function solarTimes(city,weather,now=new Date()){
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:city.tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23',year:'numeric',day:'numeric',month:'numeric'});
  const read=d=>Object.fromEntries(clock.formatToParts(d).filter(t=>t.type!=='literal').map(t=>[t.type,+t.value]));
  const day=read(now);
  const sameDay=p=>p.day===day.day&&p.month===day.month&&p.year===day.year;
  const minute=day.hour*60+day.minute;
  // Local estimate if today's daily forecast is missing.
  const n=(Date.UTC(day.year,day.month-1,day.day)-Date.UTC(day.year,0,0))/86400000;
  const g=2*Math.PI/365.2422*(n-1),{sin,cos}=Math;
  const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g));
  const dec=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g);
  const lat=city.lat*Math.PI/180;
  const half=Math.acos((cos(90.833*Math.PI/180)-sin(lat)*sin(dec))/(cos(lat)*cos(dec)))*720/Math.PI;
  const noon=720-4*city.lon-eq+minute-now.getUTCHours()*60-now.getUTCMinutes();
  const result={minute};
  for(const name of ['sunrise','sunset']){
    const dayEvent=(weather?.[name]||[]).filter(Number.isFinite).map(t=>read(new Date(t*1000))).find(sameDay);
    result[name]=dayEvent?dayEvent.hour*60+dayEvent.minute:Number.isFinite(half)?(Math.round(noon+(name==='sunrise'?-half:half))+4320)%1440:null;
  }
  return result;
}
