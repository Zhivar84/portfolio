(()=>{
  if(window.top!==window)return;
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});
  }
  const tag=document.querySelector('meta[name=hub-release]');
  if(!tag)return;
  const child=document.documentElement.hasAttribute('data-hub');
  const owner=child||tag.dataset.owner==='true';
  let checking=false,waiting=false;
  function apply(){
    if(!waiting||document.hidden||window.hubBusy?.()||
       document.querySelector('dialog[open]')||
       document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))return;
    waiting=false;
    location.reload();
  }
  async function check(){
    if(document.hidden||checking)return;
    if(waiting)return apply();
    checking=true;
    try{
      const response=await fetch(child?'./api/version':'/hub-version',{cache:'no-store'});
      if(response.status===401){waiting=true;return}
      if(!response.ok)return;
      const latest=await response.json();
      if(latest.release!==tag.content||owner!==latest.owner){
        waiting=true;
      }else if(child){
        await window.hubSync?.(latest.revision);
      }else if(tag.dataset.revision&&Number(tag.dataset.revision)!==latest.revision){
        waiting=true;
      }
    }catch{
      // Keep the current page if connectivity drops.
    }finally{checking=false;apply()}
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)check()});
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',check);
  window.addEventListener('focus',check);
  document.addEventListener('close',apply,true);
  // Only the local flag is inspected here. No background network polling.
  setInterval(apply,2000);
  setInterval(check,86400000);
})();
