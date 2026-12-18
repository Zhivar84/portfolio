import {existsSync,cpSync,readFileSync as read,writeFileSync as write,mkdirSync as mkdir,readdirSync as list} from "node:fs";
const assets={};
for(const item of [...list('src').filter(f=>f.endsWith('.css')||f.endsWith('.html')||f.endsWith('.js')),...list('src/fonts').map(f=>'fonts/'+f)]){
  assets['/'+item]=read('src/'+item,item.endsWith('woff2')?'base64':'utf8');
}
mkdir('dist/server',{recursive:true});
if(existsSync('.openai/hosting.json'))cpSync('.openai','dist/.openai',{recursive:true});
cpSync('drizzle','dist/drizzle',{recursive:true});
write('dist/server/index.js','const portfolio='+JSON.stringify(JSON.parse(read('src/portfolio.json','utf8')))+';\nconst assets='+JSON.stringify(assets)+';\n'+read('src/server.mjs','utf8'));
