if('serviceWorker' in navigator&&window.top===window)navigator.serviceWorker.register('/sw.js');
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
