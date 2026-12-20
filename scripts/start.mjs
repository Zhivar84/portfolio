import {createHub} from './hub.mjs';
// Self-hosted Node 24 entry point. Run behind an HTTPS reverse proxy on the same host.
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync,createWriteStream,createReadStream} from 'node:fs';
import {stat,writeFile} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {resolve,join} from 'node:path';
import {timingSafeEqual} from 'node:crypto';
import worker from '../dist/server/index.js';

const port=Number(process.env.PORT||3824);
const origin=new URL(process.env.SITE_ORIGIN||'http://127.0.0.1:'+port);
if(origin.protocol!=='https:'&&!(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)))throw Error('Use HTTPS for your public origin.');
const password=process.env.ADMIN_GATE_PASSWORD||'';
const suite=process.env.HUB_MODE==='1';
if(!suite&&password.length<20)throw Error('Set a random ADMIN_GATE_PASSWORD (at least 20 characters) before starting.');
const gate=Buffer.from('Basic '+Buffer.from('admin:'+password).toString('base64'));
const data=resolve(process.env.DATA_DIR||'data');
process.umask(0o077);
mkdirSync(join(data,'media'),{recursive:true});
const sqlite=new DatabaseSync(join(data,'portfolio.sqlite'));
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
  if(sqlite.prepare('SELECT 1 FROM local_migrations WHERE name=?').get(name))continue;
  sqlite.exec('BEGIN IMMEDIATE');
  try{
    sqlite.exec(readFileSync('drizzle/'+name,'utf8'));
    sqlite.prepare('INSERT INTO local_migrations VALUES (?)').run(name);
    sqlite.exec('COMMIT');
  }catch(e){sqlite.exec('ROLLBACK');throw e}
}
const DB={prepare(sql){
  const q=sqlite.prepare(sql);let values=[];
  return {bind(...args){values=args;return this},first(){return q.get(...values)},run(){return {meta:q.run(...values)}}};
}};
function mediaPath(key){
  if(!/^(pdf|zip|image|music)-[a-f0-9-]{36}$/.test(key))throw Error('Invalid media path');
  return join(data,'media',key);
}
const catalog=JSON.parse(readFileSync('src/music/catalog.json','utf8'));
const BUCKET={
  async put(key,stream,opt){
    const file=mediaPath(key);
    await pipeline(Readable.fromWeb(stream),createWriteStream(file,{flags:'wx'}));
    await writeFile(file+'.mime',opt.httpMetadata.contentType);
  },
  async get(key,{range:headers}){
    const bundled=catalog.find(t=>t.key===key);
    const file=bundled?join('src/music',bundled.slug+'.mp3'):mediaPath(key);
    try{
      const {size}=await stat(file);
      const mime=bundled?'audio/mpeg':readFileSync(file+'.mime','utf8');
      const match=headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
      let range,options;
      if(match){
        const start=Number(match[1]),end=match[2]?Math.min(size-1,Number(match[2])):size-1;
        if(start<=end){options={start,end};range={offset:start,length:end-start+1}}
      }
      return {size,range,body:Readable.toWeb(createReadStream(file,options)),writeHttpMetadata:h=>h.set('content-type',mime)};
    }catch(e){if(e.code==='ENOENT')return null;throw e}
  }
};
const env={DB,BUCKET,catalog,PORTFOLIO_OWNER:'owner@localhost'};
const hub=suite?createHub(sqlite,origin,worker,env):null;
env.HUB_MODE=suite;
env.RELEASE=process.env.HUB_RELEASE||'local';
if(!/^[a-zA-Z0-9._-]+$/.test(env.RELEASE))throw Error('Invalid release');
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,origin);
    if(url.origin!==origin.origin){res.writeHead(400);res.end();return}
    const auth=Buffer.from(req.headers.authorization||'');
    const token=hub?.session(req);
    if(hub&&await hub.handle(req,res,url,token))return;
    const owner=hub?Boolean(token):auth.length===gate.length&&timingSafeEqual(auth,gate);
    if(!owner&&/^\/(?:admin(?:\/|\.|$)|api\/admin(?:\/|$))/.test(url.pathname)){
      res.writeHead(401,{'WWW-Authenticate':'Basic realm="Portfolio admin"','Cache-Control':'no-store'});res.end();return;
    }
    // Do not accept identity headers sent by a client or proxy.
    const headers=new Headers();
    for(const key of ['origin','content-type','content-length','x-panel','x-zhivar','range']){
      if(req.headers[key])headers.set(key,req.headers[key]);
    }
    if(hub)headers.delete('x-panel');
    if(owner){
      if(hub)headers.set('x-panel',token);
      headers.set('oai-authenticated-user-id','local-owner');
      headers.set('oai-authenticated-user-email',env.PORTFOLIO_OWNER);
    }
    const options={method:req.method,headers};
    if(req.method==='POST'){
      const n=Number(req.headers['content-length']);
      const limit=url.pathname==='/api/admin/upload'?20*1024*1024:1024*1024;
      if(!n||n>limit){res.writeHead(413);res.end();return}
      options.body=Readable.toWeb(req);options.duplex='half';
    }
    const response=await worker.fetch(new Request(url,options),env);
    const outgoing=Object.fromEntries(response.headers);
    res.writeHead(response.status,outgoing);
    if(response.body&&req.method!=='HEAD')await pipeline(Readable.fromWeb(response.body),res);
    else{await response.body?.cancel();res.end()}
  }catch(e){
    if(!res.headersSent)res.writeHead(500);
    res.end();
  }
}).listen(port,process.env.BIND_ADDRESS||'127.0.0.1',()=>console.log('Portfolio listening on 127.0.0.1:'+port));
