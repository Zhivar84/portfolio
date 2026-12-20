import {createHash} from 'node:crypto';
import {request} from 'node:http';
import {readFileSync} from 'node:fs';

const apps = ['planner','money','storage'];
const hash = text => createHash('sha256').update(text).digest('hex');
const assets = new Map([
  ['/manifest.webmanifest','application/manifest+json'], ['/sw.js','text/javascript'],
  ['/icon-192.png','image/png'], ['/icon-512.png','image/png']
]);

export function createHub(sqlite, origin, worker, env){
  const cookie = origin.protocol==='https:' ? '__Host-zhivar' : 'zhivar_local';
  const suffix = '; HttpOnly; SameSite=Lax; Path=/'+(origin.protocol==='https:'?'; Secure':'');
  const services = Object.fromEntries(apps.map(name=>{
    const key=process.env[name.toUpperCase()+'_KEY'];
    const target=new URL(process.env[name.toUpperCase()+'_URL']);
    if(!key||key.length<32||target.protocol!=='http:')throw Error('Missing internal service configuration');
    return [name,{key,target}];
  }));
  if(!sqlite.prepare('SELECT 1 FROM panel_lock WHERE id=1').get()){
    const [salt,verifier]=(process.env.INITIAL_LOCK||'').split(':');
    if(!/^[a-f0-9]{40}$/.test(salt)||!/^[a-f0-9]{64}$/.test(verifier))throw Error('Missing initial owner password');
    sqlite.prepare('INSERT INTO panel_lock VALUES(1,?,?,0,0)').run(salt,verifier);
  }
  sqlite.exec('CREATE TABLE IF NOT EXISTS devices (digest TEXT PRIMARY KEY, label TEXT, created INTEGER)');
  const attempts = [];
  function session(req){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    if(!token||!/^[a-f0-9]{64}$/.test(token))return '';
    return sqlite.prepare("SELECT 1 FROM panel_grants WHERE digest=? AND owner='local-owner' AND expires>?").get(hash(token),Date.now())?token:'';
  }
  async function handle(req,res,url,token){
    const path=url.pathname;
    const send=(status,body='',type='text/plain; charset=utf-8')=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
      res.end(body);return true;
    };
    const redirect=location=>{res.setHeader('Location',location);return send(303)};
    const post=req.method==='POST'&&req.headers.origin===origin.origin&&req.headers['x-zhivar']==='edit';
    if(path==='/hub-version'&&req.method==='GET'){
      const revision=sqlite.prepare('SELECT revision FROM portfolio WHERE id=1').get()?.revision||0;
      return send(200,JSON.stringify({release:env.RELEASE,owner:Boolean(token),revision}),'application/json');
    }
    if(assets.has(path))return send(200,readFileSync('hub'+path),assets.get(path));
    if(path==='/login'){
      if(token)return redirect('/');
      if(req.method==='GET'){
        res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
        return send(200,readFileSync('hub/login.html'),'text/html; charset=utf-8');
      }
      if(!post)return send(403);
      const now=Date.now();
      while(attempts.length&&attempts[0]<now-60000)attempts.shift();
      if(attempts.length>=8)return send(429);
      attempts.push(now);
      let body='';
      req.setEncoding('utf8');
      for await (const chunk of req){body+=chunk;if(body.length>1024)return send(413)}
      const headers={'oai-authenticated-user-id':'local-owner','oai-authenticated-user-email':env.PORTFOLIO_OWNER,
        'x-zhivar':'edit','origin':origin.origin,'content-type':'application/json'};
      const response=await worker.fetch(new Request(new URL('/api/admin/unlock',origin),{
        method:'POST',headers,body:JSON.stringify({password:body,setup:false})
      }),env);
      if(!response.ok)return send(response.status);
      const {grant}=await response.json();
      const id=hash(grant);
      sqlite.prepare('UPDATE panel_grants SET expires=? WHERE digest=?').run(now+7*86400000,id);
      sqlite.exec('DELETE FROM devices WHERE digest NOT IN (SELECT digest FROM panel_grants)');
      sqlite.prepare('INSERT INTO devices VALUES(?,?,?)').run(id,(req.headers['user-agent']||'').slice(0,200),now);
      res.setHeader('Set-Cookie',cookie+'='+grant+'; Max-Age=604800'+suffix);
      return send(204);
    }
    const match=path.match(/^\/apps\/(planner|money|storage)(\/.*)?$/);
    if(!token&&(match||path.startsWith('/admin')||path.startsWith('/api/admin/')||path.startsWith('/owner/'))){
      return req.method==='GET'&&!path.includes('/api/')&&!path.startsWith('/owner/')?redirect('/login'):send(401);
    }
    if(!token)return false;
    if(path==='/owner/devices'&&req.method==='GET'){
      const rows=sqlite.prepare('SELECT d.label,d.created,d.digest=? AS current FROM devices d JOIN panel_grants g ON g.digest=d.digest WHERE g.expires>? ORDER BY d.created DESC').all(hash(token),Date.now());
      return send(200,JSON.stringify(rows),'application/json');
    }
    if(path==='/owner/revoke'&&post){
      sqlite.prepare('DELETE FROM panel_grants WHERE digest<>?').run(hash(token));
      return send(204);
    }
    if(path==='/owner/logout'||match?.[2]==='/api/logout'||path==='/api/admin/lock'){
      if(!post&&!(match&&req.method==='POST'&&req.headers.origin===origin.origin&&req.headers['x-app']?.toLowerCase()===match[1]))return send(403);
      sqlite.prepare('DELETE FROM panel_grants WHERE digest=?').run(hash(token));
      res.setHeader('Set-Cookie',cookie+'=; Max-Age=0'+suffix);
      return send(200,'{}','application/json');
    }
    if(path.startsWith('/api/admin/unlock'))return send(403);
    if(!match)return false;
    const [,name,route]=match;
    if(!route)return redirect(path+'/');
    if(route!=='/'&&!route.startsWith('/api/'))return send(404);
    if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==origin.origin)return send(403);
    const {target,key}=services[name];
    const headers={'x-hub-key':key};
    for(const h of ['content-length','content-type','range','origin','x-app'])if(req.headers[h])headers[h]=req.headers[h];
    const upstream=request(target,{method:req.method,path:route+url.search,headers},r=>{
      const responseHeaders={};
      for(const h of ['content-type','content-length','content-disposition','content-range','accept-ranges','cache-control','content-security-policy','x-frame-options','x-content-type-options']){
        if(r.headers[h])responseHeaders[h]=r.headers[h];
      }
      res.writeHead(r.statusCode,responseHeaders);
      r.on('error',()=>res.destroy());r.pipe(res);
    });
    upstream.on('error',()=>{if(!res.headersSent)send(502);else res.destroy()});
    res.on('close',()=>upstream.destroy());
    req.pipe(upstream);
    return true;
  }
  return {session,handle};
}
