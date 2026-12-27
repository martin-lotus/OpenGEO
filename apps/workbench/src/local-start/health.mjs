import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const digest=value=>createHash('sha256').update(value).digest('hex');
const canonical=value=>{const path=resolve(value);try{return realpathSync(path);}catch{return path;}};
const sourceRoot=fileURLToPath(new URL('../',import.meta.url));
export function localRevision(root=sourceRoot){
 const hash=createHash('sha256');
 function addFiles(directory){
  const entries=readdirSync(join(root,directory),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  for(const entry of entries){
   if(entry.name.startsWith('.')||['node_modules','tests'].includes(entry.name))continue;
   const relative=join(directory,entry.name);
   if(entry.isDirectory())addFiles(relative);
   else if(entry.isFile()){
    hash.update(JSON.stringify([relative,digest(readFileSync(join(root,relative)))]));
   }
  }
 }
 addFiles('');
 return hash.digest('hex');
}
export function restartKeyPath(port,databasePath=process.env.GEO_DB_PATH||'.local/v3.sqlite'){
 return canonical(databasePath)+'-launcher-'+port;
}
export function localIdentity(databasePath=process.env.GEO_DB_PATH||'.local/v3.sqlite'){
 return {app:'jellytech-geo-v3',protocol:1,workspace_id:digest(canonical(fileURLToPath(new URL('../../',import.meta.url)))),database_id:digest(databasePath===':memory:'?':memory:':canonical(databasePath)),persistent:databasePath!==':memory:'};
}
export async function probeLocal(origin,{databasePath,fetchImpl=fetch,timeout=1500}={}){
 try{
  const response=await fetchImpl(origin+'/api/local/health',{redirect:'error',signal:AbortSignal.timeout(timeout)});
  if(!response.ok)return null;const value=await response.json(),expected=localIdentity(databasePath);
  if(!value.ready||Object.keys(expected).some(k=>value[k]!==expected[k]))return null;
  return value;
 }catch{return null;}
}
