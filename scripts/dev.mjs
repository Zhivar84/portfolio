// Loopback-only harness for the Worker. Local records and uploads never ship.
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import './build.mjs';
import {pathToFileURL} from 'node:url';
const worker=(await import(pathToFileURL(process.cwd()+'/dist/server/index.js'))).default;
const port=Number(process.env.PORT||3824);
const host='127.0.0.1:'+port;
mkdirSync('.local',{recursive:true});
const sqlite=new DatabaseSync('.local/data.sqlite');
sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
  if(!sqlite.prepare('SELECT 1 FROM local_migrations WHERE name=?').get(name)){
    sqlite.exec(readFileSync('drizzle/'+name,'utf8'));
    sqlite.prepare('INSERT INTO local_migrations VALUES (?)').run(name);
  }
}
const DB={prepare(sql){let args=[];const s=sqlite.prepare(sql);return {
   bind(...vals){args=vals;return this},first(){return s.get(...args)},run(){return {meta:s.run(...args)}}
}}};
const BUCKET={
  async put(key,stream,opt){
    const bytes=await new Response(stream).arrayBuffer();
    writeFileSync('.local/'+key,Buffer.from(bytes));writeFileSync('.local/'+key+'.mime',opt.httpMetadata.contentType)
  },
  async get(key,opt){
    if(!existsSync('.local/'+key))return null;
    let body=readFileSync('.local/'+key),size=body.length;
    const r=opt.range.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
    let range;
    if(r){body=body.subarray(+r[1],r[2]?+r[2]+1:size);range={offset:+r[1],length:body.length}}
    return {body,size,range,writeHttpMetadata:h=>h.set('content-type',readFileSync('.local/'+key+'.mime','utf8'))};
  }
};
const env={DB,BUCKET,PORTFOLIO_OWNER:'owner@example.test'};
if(process.env.LOCAL_CURL==='1'){
  globalThis.fetch=async url=>{
    const host=new URL(url).hostname;
    if(!['api.open-meteo.com','geocoding-api.open-meteo.com'].includes(host))throw Error();
    return new Response(execFileSync('curl',['-fsSL','--max-time','6',url]));
  }
}
createServer(async(req,res)=>{
  if(req.headers.host!==host){res.writeHead(400);res.end();return}
  const headers=new Headers(req.headers);
  headers.set('oai-authenticated-user-id','local-user');
  headers.set('oai-authenticated-user-email',process.env.LOCAL_VIEWER?'viewer@example.test':env.PORTFOLIO_OWNER);
  const r=await worker.fetch(new Request('http://'+host+req.url,{headers,method:req.method,body:req.method==='POST'?Readable.toWeb(req):undefined,duplex:'half'}),env);
  res.writeHead(r.status,Object.fromEntries(r.headers));
  if(r.body)Readable.fromWeb(r.body).pipe(res);else res.end();
}).listen(port,'127.0.0.1',()=>console.log('Local http://'+host));
