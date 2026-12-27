import {DatabaseSync,backup} from 'node:sqlite';
import {copyBundle} from './evidence/backup.mjs';
import {existsSync,chmodSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export async function copyDatabase(source,destination,{clearSessions=false}={}){
 source=resolve(source);destination=resolve(destination);
 if(!existsSync(source))throw Error('原数据库不存在');
 if(existsSync(destination))throw Error('目标已经存在，拒绝覆盖');
 const check=new DatabaseSync(source,{readOnly:true});let withEvidence;try{withEvidence=Boolean(check.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ei_files'").get());}finally{check.close()}
 if(withEvidence){const result=await copyBundle(source,destination,{restore:clearSessions});return {...result,path:destination};}
 mkdirSync(dirname(destination),{recursive:true,mode:0o700});
 const input=new DatabaseSync(source,{readOnly:true});try{await backup(input,destination)}finally{input.close()}
 chmodSync(destination,0o600);
 const output=new DatabaseSync(destination);try{if(clearSessions)output.exec('DELETE FROM sessions');const result=output.prepare('PRAGMA integrity_check').get();if(result.integrity_check!=='ok')throw Error('数据库完整性检查失败');return {integrity:result.integrity_check,path:destination};}finally{output.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,source,destination]=process.argv.slice(2);
 if(!['backup','restore-new'].includes(mode)||!source||!destination){console.error('使用: node src/maintenance.mjs backup|restore-new <源数据库> <新目标数据库>');process.exitCode=1;}
 else try{console.log(await copyDatabase(source,destination,{clearSessions:mode==='restore-new'}))}catch(e){console.error(e.message);process.exitCode=1}
}
