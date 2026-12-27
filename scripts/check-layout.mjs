import {readdirSync, readFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve, relative, dirname} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const excluded=new Set(['.git','node_modules','.local','.playwright-cli','__pycache__','dist','vendor','upstream','evidence']);
const errors=[];
let count=0, links=0;
function visit(directory){
 const seen=new Set();
 for(const entry of readdirSync(directory,{withFileTypes:true})){
  if(excluded.has(entry.name)||entry.name==='.DS_Store')continue;
  const path=resolve(directory,entry.name),rel=relative(root,path),key=entry.name.toLowerCase();
  if(!/^[\x21-\x7e]+$/.test(entry.name)||entry.name.includes('%'))errors.push('Invalid filename: '+rel);
  if(seen.has(key))errors.push('Case collision: '+rel);seen.add(key);
  if(entry.isDirectory()){visit(path);continue;}
  count++;
  if(!entry.name.endsWith('.md')||rel.startsWith('resources/'))continue;
  const text=readFileSync(path,'utf8');
  for(const match of text.matchAll(/\]\(([^\n]+?)\)/g)){
   const url=match[1].replace(/^<|>$/g,'');
   if(/^(?:[a-z]+:|#|\/)/i.test(url))continue;
   const target=decodeURIComponent(url.split('#')[0]);
   if(!target)continue;
   links++;
   if(!existsSync(resolve(dirname(path),target)))errors.push('Broken link in '+rel+': '+url);
  }
 }
}
visit(root);
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
else console.log(`Layout OK: ${count} files, ${links} local documentation links.`);
